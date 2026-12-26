'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, Menu, dialog, globalShortcut, ipcMain, protocol, screen, session, shell } = require('electron');
const { Bridge } = require('./bridge');
const { createEmbedder } = require('./embed');
const { Engine } = require('./engine');
const { GameState } = require('./game-state');
const { Mirror } = require('./mirror');
const { PluginManager } = require('./plugins');
const { createQuestLog } = require('./quest-log');

const UI_DIR = path.join(__dirname, '..', 'ui');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const ICON = path.join(__dirname, '..', 'assets', 'icon.png');
const EMBEDS = process.platform === 'win32';
const PANEL_WIDTH = 280; // o mesmo de ui/style.css
const UI_CSP = "default-src 'none'; script-src launcher:; style-src launcher:";

protocol.registerSchemesAsPrivileged([
  { scheme: 'launcher', privileges: { standard: true, secure: true } },
  { scheme: 'plugin', privileges: { standard: true, secure: true } },
]);

const option = (name) => app.commandLine.getSwitchValue(name);
if (option('profile')) app.setPath('userData', path.resolve(option('profile')));
if (!app.requestSingleInstanceLock()) app.quit();

let win;
const toUi = (name, data) => { if (win && !win.isDestroyed()) win.webContents.send(`ui:${name}`, data); };

function createConfig(file) {
  let data = {};
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* primeira execução */ }
  const plugins = new Map(Object.entries(data.plugins ?? {}));
  let engine = typeof data.engine === 'string' ? data.engine : null;
  const save = () => {
    fs.writeFileSync(`${file}.tmp`, JSON.stringify({ engine, plugins: Object.fromEntries(plugins) }, null, 2));
    fs.renameSync(`${file}.tmp`, file);
  };
  return {
    get: (id) => plugins.get(id) ?? {},
    set: (id, value) => { plugins.set(id, value); save(); },
    get engine() { return engine && fs.existsSync(engine) ? engine : null; },
    set engine(value) { engine = value; save(); },
  };
}

function serveFile(root, name, headers = {}) {
  const file = path.resolve(root, `.${path.posix.normalize(`/${decodeURIComponent(name)}`)}`);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return new Response('Não encontrado', { status: 404 });
  }
  return new Response(fs.readFileSync(file), {
    headers: { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', ...headers },
  });
}

function lockDown(contents) {
  contents.on('will-navigate', (event) => event.preventDefault());
  contents.on('will-attach-webview', (event) => event.preventDefault());
}

const pluginWindows = new Map(); // webContents.id -> id do plugin
function createPluginHost(plugin) {
  const ses = session.fromPartition(`plugin-${plugin.id}-${Date.now()}`);
  const root = path.dirname(plugin.main);
  const entry = path.basename(plugin.main);
  const csp = "default-src 'none'; script-src plugin:";
  ses.protocol.handle('plugin', (request) => {
    const { pathname } = new URL(request.url);
    if (pathname !== '/') return serveFile(root, pathname);
    return new Response(`<!doctype html><meta charset="utf-8"><script type="module" src="/${encodeURIComponent(entry)}"></script>`, {
      headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': csp },
    });
  });
  ses.webRequest.onBeforeRequest((details, done) => done({ cancel: !details.url.startsWith('plugin://') && !details.url.startsWith('devtools://') }));
  ses.setPermissionRequestHandler((_c, _p, done) => done(false));
  ses.setPermissionCheckHandler(() => false);

  const host = new BrowserWindow({
    show: false,
    webPreferences: {
      session: ses, preload: path.join(__dirname, 'plugin-preload.js'),
      sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false,
    },
  });
  const { webContents } = host;
  const key = webContents.id;
  pluginWindows.set(key, plugin.id);
  webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  lockDown(webContents);
  webContents.on('console-message', (event) => console.log(`[${plugin.id}] ${event.message}`));
  const loaded = host.loadURL('plugin://app/').catch((error) => console.error(`[${plugin.id}]`, error.message));
  return {
    send: (name, data) => loaded.then(() => { if (!host.isDestroyed()) webContents.send('plugin:event', name, data); }),
    close: () => { pluginWindows.delete(key); if (!host.isDestroyed()) host.destroy(); },
  };
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  app.setAppUserModelId('launcher.aqw.plugins');
  const userData = app.getPath('userData');
  const pluginsDir = option('plugins') ? path.resolve(option('plugins')) : path.join(userData, 'plugins');
  const config = createConfig(path.join(userData, 'config.json'));
  if (option('engine')) config.engine = path.resolve(option('engine'));

  const game = session.fromPartition('persist:game');
  const state = new GameState();
  const bridge = new Bridge(state);
  const plugins = new PluginManager({ dir: pluginsDir, config, bridge, state, createHost: createPluginHost });
  const mirror = new Mirror({
    bridge, fetch: (url, init) => game.fetch(url, init),
  });
  const engine = new Engine(userData);
  await mirror.listen();

  let online = false;
  let embedder = null; // null: o jogo abre em uma janela própria
  let active = !EMBEDS; // o jogo ou o launcher está na frente
  let capturing = false; // o jogador está escolhendo uma tecla
  const recentDrops = [];
  let panelOpen = !EMBEDS;
  let grown = { width: 0, x: 0 }; // quanto a janela cresceu e andou para mostrar o menu
  // Com zoom no Windows, o tamanho lido vem arredondado: guarda o pedido para a janela não crescer a cada clique.
  let size = { width: 0, height: 0 };
  const near = (read, asked) => (Math.abs(read - asked) > 3 ? read : asked);
  const resizeForPanel = () => {
    if (win.isMaximized() || panelOpen === grown.width > 0) return;
    const bounds = win.getBounds();
    const { workArea } = screen.getDisplayMatching(bounds);
    const old = { width: near(bounds.width, size.width), height: near(bounds.height, size.height) };
    let { x } = bounds;
    if (panelOpen) {
      const width = Math.max(old.width, Math.min(old.width + PANEL_WIDTH, workArea.width));
      x = Math.max(workArea.x, bounds.x - (width - old.width));
      grown = { width: width - old.width, x: bounds.x - x };
      size = { ...old, width };
    } else {
      x += grown.x;
      size = { ...old, width: old.width - grown.width };
      grown = { width: 0, x: 0 };
    }
    win.setBounds({ ...size, x, y: bounds.y });
  };
  const snapshot = () => ({
    engine: config.engine, running: engine.running, online,
    embedded: Boolean(embedder), panelOpen, plugins: plugins.list(), recentDrops,
  });
  const refresh = () => toUi('state', snapshot());
  const note = (text, plugin = 'Launcher') => toUi('notify', { plugin, text });

  plugins.on('notify', (n) => note(n.text, n.plugin));
  // As teclas só valem com o jogo conectado e na frente; fora dele, ficam livres para o Windows.
  const refused = new Set();
  const syncKeys = () => {
    globalShortcut.unregisterAll();
    if (!online || !active || capturing) return;
    for (const key of plugins.keys()) {
      if (globalShortcut.register(key, () => plugins.press(key))) refused.delete(key);
      else if (!refused.has(key)) { refused.add(key); note(`A tecla ${key} já é usada por outro programa. Escolha outra.`); }
    }
  };
  plugins.on('keys', syncKeys);
  plugins.on('change', () => { refresh(); syncKeys(); });
  bridge.on('status', (value) => { online = value; refresh(); syncKeys(); });
  state.on('event', (name, drop) => {
    if (name !== 'drop' || !drop.name) return;
    const old = recentDrops.indexOf(drop.name);
    if (old !== -1) recentDrops.splice(old, 1);
    recentDrops.unshift(drop.name);
    recentDrops.length = Math.min(recentDrops.length, 6);
    refresh();
  });
  for (const source of [bridge, mirror]) source.on('problem', (text) => console.warn('[rede]', text));
  engine.on('start', refresh);
  mirror.on('game-loading', () => embedder?.game(engine.pid));
  engine.on('exit', (problem, log) => {
    online = false;
    syncKeys();
    if (problem) { console.warn('[motor]', problem, log); note(problem); }
    refresh();
  });

  const play = () => {
    if (!config.engine) return;
    engine.start(config.engine, mirror.gameUrl);
  };

  const ui = session.fromPartition('launcher-ui');
  ui.protocol.handle('launcher', (request) => {
    const { pathname } = new URL(request.url);
    return serveFile(UI_DIR, pathname === '/' ? '/index.html' : pathname, { 'content-security-policy': UI_CSP });
  });

  const fromUi = (name, fn) => ipcMain.handle(`ui:${name}`, (event, ...args) => {
    if (event.sender !== win?.webContents) throw new Error('Origem inválida');
    return fn(...args);
  });
  fromUi('state', snapshot);
  fromUi('play', play);
  fromUi('set-left', (left) => embedder?.left(Number(left) * screen.getDisplayMatching(win.getBounds()).scaleFactor));
  // Ao abrir o menu a janela cresce para a esquerda, até onde couber, para o jogo mudar o mínimo.
  fromUi('toggle-panel', (open) => {
    panelOpen = Boolean(open);
    resizeForPanel();
    if (!panelOpen) embedder?.focus();
    return panelOpen;
  });
  fromUi('choose-engine', async () => {
    const windows = process.platform === 'win32';
    const { filePaths } = await dialog.showOpenDialog(win, {
      title: 'Escolha o Artix Games Launcher', properties: ['openFile'],
      filters: windows ? [{ name: 'Artix Games Launcher', extensions: ['exe'] }] : [{ name: 'AppImage', extensions: ['AppImage'] }],
    });
    if (filePaths[0]) { config.engine = filePaths[0]; refresh(); play(); }
  });
  fromUi('set-enabled', (id, on) => plugins.setEnabled(id, on));
  fromUi('set-setting', (id, key, value) => plugins.setSetting(id, key, value));
  fromUi('capturing-key', (on) => { capturing = Boolean(on); syncKeys(); });
  fromUi('rescan', () => plugins.scan());
  fromUi('open-folder', () => shell.openPath(pluginsDir));
  ipcMain.handle('plugin:call', async (event, method, arg) => {
    try { return { value: await plugins.call(pluginWindows.get(event.sender.id), String(method), arg) }; }
    catch (error) { return { error: error.message }; }
  });

  win = new BrowserWindow({
    width: 1120, height: 652, minWidth: 560, minHeight: 420, useContentSize: true, backgroundColor: '#14110f', title: 'AQW Launcher', icon: ICON, show: false,
    webPreferences: {
      session: ui, preload: path.join(__dirname, 'ui-preload.js'),
      sandbox: true, contextIsolation: true, nodeIntegration: false,
    },
  });
  lockDown(win.webContents);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.once('ready-to-show', () => win.show());
  win.on('unmaximize', resizeForPanel); // o menu pode ter mudado com a janela maximizada
  if (EMBEDS) {
    embedder = createEmbedder(win.getNativeWindowHandle(), {
      onEmbedded: () => console.log('[janela] jogo preso à janela do launcher'),
      onActive: (value) => { active = value; syncKeys(); },
      onProblem: (text) => {
        console.warn('[janela]', text);
        embedder = null;
        active = true;
        syncKeys();
        note('Não deu para juntar as janelas; o jogo abre em uma janela separada.');
        refresh();
      },
    });
  }
  win.on('closed', () => { win = null; app.quit(); });
  app.on('second-instance', () => { if (win) { win.restore(); win.focus(); } });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); embedder?.close(); plugins.stopAll(); engine.stop(); mirror.close(); bridge.close(); });

  if (app.commandLine.hasSwitch('quest-log')) {
    createQuestLog(path.join(userData, 'quests.log'), { bridge, state, plugins, chat: app.commandLine.hasSwitch('chat-log') });
    // Em teste, plugin editado recarrega sozinho, sem fechar o jogo.
    let reload;
    fs.mkdirSync(pluginsDir, { recursive: true });
    fs.watch(pluginsDir, { recursive: true }, () => { clearTimeout(reload); reload = setTimeout(() => plugins.scan(), 500); });
  }
  plugins.scan();
  await win.loadURL('launcher://app/');
  play();
});

app.on('window-all-closed', () => app.quit());
