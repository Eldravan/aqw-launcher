'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, Menu, dialog, globalShortcut, ipcMain, nativeImage, protocol, screen, session, shell } = require('electron');
const { Bridge } = require('./bridge');
const { createEmbedder } = require('./embed');
const { COLUMN, createPreview, findItem } = require('./preview');
const { Engine } = require('./engine');
const { GameState } = require('./game-state');
const { Mirror } = require('./mirror');
const { LoginArt } = require('./login-art');
const { titleScreen } = require('./title');
const { PluginManager } = require('./plugins');
const { createQuestLog } = require('./quest-log');
const { Suggester } = require('./suggest');
const { createTyping } = require('./typing');
const { Updater } = require('./updater');
const { PluginUpdater } = require('./plugin-updater');
const { PluginHub } = require('./plugin-hub');
const { WikiItems } = require('./wiki-items');
const { WikiMaps } = require('./wiki-maps');
const lang = require('../ui/lang');
const { version } = require('../package.json'); // app.getVersion() é a do programa instalado, que pode ser mais antiga

const { t } = lang;
const UI_DIR = path.join(__dirname, '..', 'ui');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.bmp': 'image/bmp', '.gif': 'image/gif', '.avif': 'image/avif', '.ttf': 'font/ttf' };
const ICON = path.join(__dirname, '..', 'assets', 'icon.png');
const EMBEDS = process.platform === 'win32';
const UI_CSP = "default-src 'none'; script-src launcher:; style-src launcher:; img-src launcher:; font-src launcher:; connect-src launcher:"; // connect: nameplate.js lê os quadros da moldura animada

protocol.registerSchemesAsPrivileged([
  { scheme: 'launcher', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'plugin', privileges: { standard: true, secure: true } },
]);

const PANEL = { width: 200, closed: 32, head: 24, row: 18, end: 3, rows: 14 }; // menu sobre o jogo, como em ui/style.css
const option = (name) => app.commandLine.getSwitchValue(name);
if (option('profile')) app.setPath('userData', path.resolve(option('profile')));
if (!app.requestSingleInstanceLock()) app.quit();

let win;
let manager; // janela de plugins, criada no primeiro uso
let badge = null; // botão redondo sobre o jogo; sem foco, para não tirar o teclado dele
let configButton = null; // "Configurações", na tela de login; sem foco
let dropIcon = null; // "sempre aceitar" na lista de drops do jogo; sem foco
let skillCover = null; // recebe o mouse no lugar da barra de skills do jogo, para a descrição não abrir; sem foco
let plate = null; // moldura na placa do personagem, de um plugin; sem foco e sem mouse
let mark = null; // "Acompanhar", na prévia do inventário do jogo; sem foco
let panel = null; // menu de um plugin sobre o jogo, que o jogador recolhe; sem foco
let popup = null; // sugestões de mapas em cima do chat; sem foco
const uiWindows = () => [win, manager, badge, configButton, popup, dropIcon, plate, skillCover, panel, mark].filter((w) => w && !w.isDestroyed());
const toUi = (name, data) => { for (const w of uiWindows()) w.webContents.send(`ui:${name}`, data); };

function createConfig(file) {
  let data = {};
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* primeira execução */ }
  const plugins = new Map(Object.entries(data.plugins ?? {}));
  let engine = typeof data.engine === 'string' ? data.engine : null;
  let login = typeof data.login === 'string' ? data.login : ''; // imagem do login; veja login-art.js
  let language = ['pt', 'en'].includes(data.language) ? data.language : ''; // vazio: o do Windows
  let updatePlugins = data.updatePlugins === true; // o launcher foi atualizado: faltam os plugins
  const save = () => {
    fs.writeFileSync(`${file}.tmp`, JSON.stringify({ engine, ...(language ? { language } : {}), ...(login ? { login } : {}), ...(updatePlugins ? { updatePlugins } : {}), plugins: Object.fromEntries(plugins) }, null, 2));
    fs.renameSync(`${file}.tmp`, file);
  };
  return {
    get: (id) => plugins.get(id) ?? {},
    set: (id, value) => { plugins.set(id, value); save(); },
    get engine() { return engine && fs.existsSync(engine) ? engine : null; },
    set engine(value) { engine = value; save(); },
    get login() { return login; },
    set login(value) { login = value; save(); },
    get language() { return language; },
    set language(value) { language = value; save(); },
    get updatePlugins() { return updatePlugins; },
    set updatePlugins(value) { updatePlugins = value; save(); },
  };
}

function serveFile(root, name, headers = {}) {
  const file = path.resolve(root, `.${path.posix.normalize(`/${decodeURIComponent(name)}`)}`);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return new Response('Não encontrado', { status: 404 });
  }
  return new Response(fs.readFileSync(file), {
    headers: { 'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream', ...headers },
  });
}

// O motor encolhe imagens pulando pontos, e as linhas ficam serrilhadas. Por isso a do login
// vai do tamanho que o jogo tem em tela cheia neste monitor.
function loginScreen(jpeg) {
  const image = nativeImage.createFromBuffer(jpeg);
  if (image.isEmpty()) return titleScreen(jpeg);
  const { size, scaleFactor } = win && !win.isDestroyed() ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
  const height = Math.round(Math.min(size.width / 960, size.height / 550) * scaleFactor * 550);
  const fitted = image.resize({ height, width: Math.round(height * image.getAspectRatio()), quality: 'best' });
  return titleScreen({ ...fitted.getSize(), bgra: fitted.toBitmap() });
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
  lang.language = config.language || lang.detect(app.getLocale()); // o idioma da tela do Windows; a lista de idiomas dele começa pelo do teclado
  if (option('engine')) config.engine = path.resolve(option('engine'));

  const game = session.fromPartition('persist:game');
  const state = new GameState();
  const bridge = new Bridge(state);
  const plugins = new PluginManager({ dir: pluginsDir, ownDir: path.join(userData, 'minhas-nameplates'), config, bridge, state, createHost: createPluginHost,
    wiki: new WikiMaps(path.join(userData, 'mapas-da-wiki.json'), (url, init) => fetch(url, init)),
    wikiItems: new WikiItems(path.join(userData, 'itens-da-wiki.json'), (url, init) => fetch(url, init)),
  });
  const loginArt = new LoginArt({
    dir: path.join(userData, 'imagens-do-login'), ready: path.join(userData, 'login.jpg'), own: path.join(UI_DIR, 'art', 'login.jpg'), config, build: loginScreen,
  });
  const mirror = new Mirror({
    bridge, fetch: (url, init) => game.fetch(url, init), title: () => loginArt.screen(),
  });
  const engine = new Engine(userData);
  const updater = new Updater({
    version, light: { dir: path.join(userData, 'codigo'), electron: process.versions.electron }, dir: path.join(userData, 'atualizacao'), fetch: (url, init) => fetch(url, init),
    canInstall: process.platform === 'win32' && app.isPackaged,
    // Atualização leve: o código novo já está guardado; src/boot.js abre por ele.
    restart: () => { config.updatePlugins = true; app.relaunch(); win?.close(); },
    // O instalador espera o launcher fechar, instala por cima e abre de novo.
    run: (file) => new Promise((resolve, reject) => {
      config.updatePlugins = true; // ao abrir de novo, os plugins também são atualizados
      const child = spawn(file, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' });
      child.once('error', () => { config.updatePlugins = false; reject(new Error(t('o Windows não deixou abrir o instalador'))); });
      child.once('spawn', () => { child.unref(); resolve(); win?.close(); });
    }),
  });
  const pluginUpdater = new PluginUpdater({
    plugins, temp: path.join(userData, 'atualizacao-plugins'), backup: path.join(userData, 'plugins-anteriores'), fetch: (url, init) => fetch(url, init),
  });
  const hub = new PluginHub({ plugins, temp: path.join(userData, 'hub'), fetch: (url, init) => fetch(url, init) });
  const updatePlugins = async () => {
    await pluginUpdater.run();
    if (pluginUpdater.state.changed) note(pluginUpdater.state.text);
  };
  await mirror.listen();

  let online = false;
  let embedder = null; // null: o jogo abre em uma janela própria
  let active = !EMBEDS; // o jogo ou o launcher está na frente
  let capturing = false; // o jogador está escolhendo uma tecla
  const recentDrops = [];
  const activityFile = path.join(userData, 'atividade.json');
  let activity = []; // avisos, do mais novo para o mais antigo; continuam ao reabrir
  try {
    const saved = JSON.parse(fs.readFileSync(activityFile, 'utf8'));
    if (Array.isArray(saved)) activity = saved.filter((a) => a && Number.isFinite(a.time) && a.plugin && a.text).slice(0, 50);
  } catch { /* nenhum aviso ainda */ }
  const snapshot = () => ({
    engine: config.engine, running: engine.running, trouble: engine.trouble && t(engine.trouble), online,
    version, update: updater.state, pluginUpdate: pluginUpdater.state, hub: hub.view(), embedded: Boolean(embedder), plugins: plugins.list(), recentDrops, activity, login: loginArt.state(),
  });
  const refresh = () => toUi('state', snapshot());
  const note = (text, plugin = 'Launcher') => {
    activity.unshift({ time: Date.now(), plugin, text });
    activity.length = Math.min(activity.length, 50);
    fs.writeFile(activityFile, JSON.stringify(activity), () => { /* sem gravar, só não aparece ao reabrir */ });
    refresh();
  };

  updater.on('change', refresh);
  pluginUpdater.on('change', refresh);
  hub.on('change', refresh);
  plugins.on('notify', (n) => note(n.text, n.plugin));
  // As teclas só valem com o jogo conectado e na frente; fora dele, ficam livres para o Windows.
  const refused = new Set();
  let gameFull = false;
  const syncKeys = () => {
    globalShortcut.unregisterAll();
    if (!active) return;
    // A tela cheia do motor estica só a janela dele e desencaixa o jogo; a do launcher leva tudo junto.
    // Se foi o jogo que entrou, pelo botão Full Screen dele, a tecla é dele: ele sai e o launcher sai junto.
    if (embedder && !gameFull) globalShortcut.register('Alt+Enter', () => win?.setFullScreen(!win.isFullScreen()));
    if (!online || capturing) return;
    for (const key of plugins.keys()) {
      if (globalShortcut.register(key, () => plugins.press(key))) refused.delete(key);
      else if (!refused.has(key)) { refused.add(key); note(t('A tecla {key} já é usada por outro programa. Escolha outra.', { key })); }
    }
  };
  // Sugestões de mapas ao escrever /join. Só escuta o teclado com a conta conectada, o jogo
  // preso à janela e um plugin que sugere mapas ligado.
  const suggester = new Suggester();
  let typing = null;
  const showMaps = () => {
    const { items, selected } = suggester;
    typing?.items(items.length > 0);
    if (!popup) return;
    if (!items.length) { popup.hide(); return; }
    popup.webContents.send('ui:suggest', { items, selected });
    placePopup();
    popup.showInactive();
    popup.moveTop();
  };
  const hideMaps = () => { suggester.clear(); showMaps(); };
  const syncTyping = () => {
    const wanted = online && embedder && popup && engine.running && suggester.maps.length > 0;
    if (!wanted) { typing?.close(); typing = null; hideMaps(); return; }
    typing ??= createTyping(engine.pid, {
      onText: (text) => { suggester.type(text); showMaps(); },
      onTab: (step) => {
        const edit = suggester.tab(step);
        if (edit) { typing.write(edit.erase, edit.write); showMaps(); }
      },
      onEnd: hideMaps,
      onProblem: (text) => {
        console.warn('[sugestões]', text);
        hideMaps();
        note(t('As sugestões de mapas não funcionaram neste computador.')); // typing fica preenchido: não tenta de novo
      },
    });
  };
  plugins.on('maps', () => { suggester.setMaps(plugins.maps()); hideMaps(); syncTyping(); });
  // Ícone "sempre aceitar": o clique aceita o drop pelo botão do jogo, e o pedido que o jogo
  // manda em seguida diz qual foi o item.
  let alwaysUntil = 0;
  // Jogando, o botão redondo, junto do retrato. No login, o "Configurações". Na escolha do
  // servidor e nas cutscenes não há retrato nem painel de login, então não aparece nenhum.
  let view = '';
  const syncBadge = (again = false) => {
    const next = online ? 'jogo' : 'login';
    if (next === view && !again) return;
    view = next;
    badge?.hide();
    configButton?.hide();
    plateSeen = false; // até a tela nova aparecer
    panel?.hide();
    mark?.hide();
    embedder?.look(view);
  };
  // A animação da moldura para quando ela não está à vista ou o jogador está em outra janela.
  let plateSeen = false;
  const syncMotion = () => plate?.webContents.send('ui:motion', plateSeen && (active || Boolean(manager?.isFocused())));
  const onView = (name, visible) => {
    if (name !== view) return; // resposta de antes da troca
    plateSeen = view === 'jogo' && visible;
    syncMotion();
    syncPanel();
    syncPreview();
    const button = view === 'jogo' ? badge : configButton;
    if (visible && engine.running) button?.showInactive(); else button?.hide();
  };
  // O Windows faz um fade de 0,2 s ao mostrar uma janela. Para o ícone ser instantâneo, a dele
  // fica aberta e invisível durante o jogo, e embed.js só muda a opacidade.
  const syncDrops = () => {
    const wanted = Boolean(online && plugins.takesDrops && dropIcon);
    if (wanted && embedder && !dropIcon.isVisible()) { dropIcon.setOpacity(0); dropIcon.showInactive(); }
    if (!wanted) dropIcon?.hide();
    embedder?.drops(wanted ? dropIcon.getNativeWindowHandle() : null);
  };
  // A moldura também fica aberta e invisível: embed.js a mostra junto do retrato e a esconde nas
  // cutscenes, no login e na escolha do servidor.
  const syncPlate = () => {
    const look = plugins.nameplate;
    const wanted = Boolean(online && look && plate && embedder);
    if (look) plate?.webContents.send('ui:nameplate', look);
    if (wanted && !plate.isVisible()) { plate.setOpacity(0); plate.webContents.send('ui:bag', false); plate.webContents.send('ui:cut', ''); plate.showInactive(); }
    embedder?.frame(wanted ? plate.getNativeWindowHandle() : null);
    if (!wanted) plate?.hide();
  };
  plugins.on('nameplate', syncPlate);
  const syncSkills = () => {
    const wanted = Boolean(online && plugins.tipless.size && skillCover && embedder);
    if (wanted && !skillCover.isVisible()) skillCover.showInactive();
    embedder?.skills(wanted ? skillCover.getNativeWindowHandle() : null);
    if (!wanted) skillCover?.hide();
  };
  plugins.on('skills', syncSkills);
  // O menu aparece junto do retrato: some no login, na escolha do servidor e nas cutscenes.
  const syncPanel = () => {
    const look = online && embedder && panel ? plugins.panel : null;
    if (!look || !plateSeen) { panel?.hide(); return; }
    placePanel(look);
    if (!panel.isVisible()) panel.showInactive();
  };
  plugins.on('panel', syncPanel);
  let preview = null; // processo que lê o item da prévia do inventário
  let noReader = false; // este Windows não lê texto de imagens
  let syncPreview = () => {};
  const onDrop = (what) => {
    if (what === 'always') { alwaysUntil = Date.now() + 2000; return; }
    if (!dropIcon) return;
    if (what === 'hover' || what === 'out') dropIcon.webContents.send('ui:hover', what === 'hover');
  };
  bridge.on('message', (from, { cmd, args }) => {
    if (from !== 'jogo' || cmd !== 'getDrop' || Date.now() > alwaysUntil) return;
    alwaysUntil = 0;
    const name = state.names.get(Number(args[0]));
    if (name) { plugins.addDrop(name); note(t('{name}: entrou na lista de sempre aceitar.', { name })); }
  });
  plugins.on('change', syncDrops);
  plugins.on('keys', syncKeys);
  plugins.on('change', () => { refresh(); syncKeys(); });
  bridge.on('status', (value) => { online = value; refresh(); syncKeys(); syncTyping(); syncDrops(); syncPlate(); syncSkills(); syncBadge(); syncPanel(); syncPreview(); });
  state.on('event', (name, drop) => {
    if (name !== 'drop' || !drop.name) return;
    const old = recentDrops.indexOf(drop.name);
    if (old !== -1) recentDrops.splice(old, 1);
    recentDrops.unshift(drop.name);
    recentDrops.length = Math.min(recentDrops.length, 6);
    refresh();
  });
  for (const source of [bridge, mirror]) source.on('problem', (text) => console.warn('[rede]', text));
  // O jogo só lê a imagem do login ao abrir. Na tela de login ele reabre sozinho; jogando, ninguém é desconectado.
  // A janela nova do jogo toma a frente das outras, então isso espera a de plugins fechar.
  let shownLogin = '';
  const loginNow = () => JSON.stringify([config.login, loginArt.state().images.find(({ name }) => name === config.login)]);
  const newLogin = async () => {
    if (manager?.isVisible() || !engine.running || online || loginNow() === shownLogin) return;
    await engine.stop();
    play();
  };
  engine.on('start', () => { shownLogin = loginNow(); refresh(); });
  mirror.on('bank', (items) => state.onServer({ cmd: 'loadBank', data: { items } })); // para contar o que sair do banco
  mirror.on('asked', () => engine.asked());
  mirror.on('game-loading', () => { engine.loading(); embedder?.game(engine.pid); });
  engine.on('trouble', (text) => { if (text) note(t(text)); else refresh(); });
  engine.on('exit', (problem, log) => {
    online = false;
    syncPlate();
    syncBadge(true);
    syncKeys();
    syncTyping();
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
    const [, published] = pathname.match(/^\/hub-icon\/([a-z0-9-]+)$/) ?? [];
    if (published) {
      const icon = hub.icons.get(published);
      return new Response(icon ?? null, { status: icon ? 200 : 404, headers: { 'content-type': MIME['.svg'], 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } });
    }
    const [, plugin] = pathname.match(/^\/plugin-icon\/([a-z0-9-]+)$/) ?? [];
    if (plugin) {
      const icon = plugins.iconFile(plugin); // aparece só como imagem, então não roda nada
      return icon ? serveFile(path.dirname(icon), path.basename(icon), { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" }) : new Response(null, { status: 404 });
    }
    const [, place, owner, image] = pathname.match(/^\/(plugin|own)-image\/([a-z0-9-]+)\/([a-z0-9-]+\.(?:svg|png))$/) ?? [];
    if (owner) {
      const file = place === 'own' ? plugins.ownFile(owner, image) : plugins.imageFile(owner, image);
      return file ? serveFile(path.dirname(file), image, { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" }) : new Response(null, { status: 404 });
    }
    if (pathname.startsWith('/login-image/')) return serveFile(loginArt.dir, pathname.slice('/login-image/'.length));
    return serveFile(UI_DIR, pathname === '/' ? '/index.html' : pathname, { 'content-security-policy': UI_CSP });
  });

  const fromUi = (name, fn) => ipcMain.handle(`ui:${name}`, (event, ...args) => {
    if (!uiWindows().some((w) => w.webContents === event.sender)) throw new Error('Origem inválida');
    return fn(...args);
  });
  ipcMain.on('ui:language', (event) => { event.returnValue = lang.language; }); // ui-preload.js pergunta ao abrir cada tela
  fromUi('set-language', (next) => {
    lang.language = next;
    config.language = lang.language;
    toUi('language', lang.language);
    manager?.setTitle(t('Plugins do Doomgate'));
    plugins.relanguage(); // também manda o estado novo às telas
    syncPanel();
    syncMark();
  });
  fromUi('state', snapshot);
  fromUi('play', play);
  fromUi('choose-engine', async () => {
    const windows = process.platform === 'win32';
    const { filePaths } = await dialog.showOpenDialog(manager?.isVisible() ? manager : win, {
      title: t('Escolha o Artix Games Launcher'), properties: ['openFile'],
      filters: windows ? [{ name: 'Artix Games Launcher', extensions: ['exe'] }] : [{ name: 'AppImage', extensions: ['AppImage'] }],
    });
    if (!filePaths[0] || (engine.running && filePaths[0] === config.engine)) return;
    config.engine = filePaths[0];
    await engine.stop(); // o jogo abre sozinho, então a troca quase sempre é com ele aberto
    refresh();
    play();
  });
  // A lista de imagens acompanha a pasta: basta colocar o arquivo lá.
  let loginWatch = null;
  const watchLogin = () => {
    fs.mkdirSync(loginArt.dir, { recursive: true });
    if (loginWatch) return;
    let timer;
    loginWatch = fs.watch(loginArt.dir, () => { clearTimeout(timer); timer = setTimeout(refresh, 500); });
    loginWatch.on('error', () => { loginWatch?.close(); loginWatch = null; refresh(); }); // apagaram a pasta
  };
  try { watchLogin(); } catch (error) { console.warn('[login]', error.message); }
  fromUi('open-login-folder', () => { watchLogin(); return shell.openPath(loginArt.dir); });
  fromUi('choose-login', async (name, jpeg) => {
    loginArt.choose(String(name), jpeg);
    refresh();
    await newLogin();
  });
  fromUi('add-plate', (id, name, png) => plugins.addOwn(String(id), String(name), png));
  fromUi('remove-plate', (id, value) => plugins.removeOwn(String(id), String(value), (file) => shell.trashItem(file)));
  fromUi('plate-guide', () => shell.openExternal(`https://github.com/Eldravan/aqw-launcher/blob/main/plugins/moldura/${lang.language === 'en' ? 'CREATE' : 'CRIAR'}-NAMEPLATE.md`));
  fromUi('set-enabled', (id, on) => plugins.setEnabled(id, on));
  fromUi('set-setting', (id, key, value) => plugins.setSetting(id, key, value));
  fromUi('capturing-key', (on) => { capturing = Boolean(on); syncKeys(); });
  fromUi('rescan', () => plugins.scan());
  fromUi('toggle-plugins', () => toggleManager());
  fromUi('tap-skill', () => embedder?.tap());
  fromUi('toggle-panel', () => plugins.togglePanel());
  fromUi('item-names', () => state.itemNames());
  fromUi('close-plugins', () => hideManager());
  fromUi('check-update', () => updater.check());
  fromUi('install-update', () => updater.install());
  fromUi('update-plugins', updatePlugins);
  fromUi('load-hub', (again) => hub.load(again === true));
  fromUi('install-plugin', async (id) => {
    const name = await hub.install(String(id));
    if (name) note(t('{name}: baixado do hub. Ligue na aba Plugins.', { name }));
    return Boolean(name);
  });
  fromUi('open-release', () => shell.openExternal('https://github.com/Eldravan/aqw-launcher/releases/latest'));
  fromUi('open-folder', () => shell.openPath(pluginsDir));
  ipcMain.handle('plugin:call', async (event, method, arg) => {
    try { return { value: await plugins.call(pluginWindows.get(event.sender.id), String(method), arg) }; }
    catch (error) { return { error: error.message }; }
  });

  const uiPreferences = {
    session: ui, preload: path.join(__dirname, 'ui-preload.js'),
    sandbox: true, contextIsolation: true, nodeIntegration: false,
  };
  win = new BrowserWindow({
    width: 1138, height: 652, minWidth: 560, minHeight: 380, // a proporção do jogo
    useContentSize: true, backgroundColor: '#000000', title: 'Doomgate', icon: ICON, show: false,
    webPreferences: uiPreferences,
  });
  lockDown(win.webContents);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // O jogo cobre a janela do launcher, então os plugins ficam em uma janela própria.
  // Fechar só esconde: guarda a posição, o plugin aberto e o que ainda está sendo salvo.
  const hideManager = () => {
    if (manager.isFocused()) win.focus(); // senão o Windows passa a vez para outro programa
    manager.hide();
  };
  const toggleManager = () => {
    if (manager?.isVisible() && manager.isFocused()) { hideManager(); return; }
    if (!manager) {
      const [width, height] = [780, 580];
      const near = win.getBounds();
      const { workArea } = screen.getDisplayMatching(near);
      const inside = (at, size, start, room) => Math.round(Math.max(start, Math.min(at, start + room - size)));
      manager = new BrowserWindow({
        parent: win, minimizable: false, // do launcher: em tela cheia, não chama a barra de tarefas
        width, height, frame: false, transparent: true, hasShadow: false, resizable: false, title: t('Plugins do Doomgate'), icon: ICON, show: false,
        x: inside(near.x + (near.width - width) / 2, width, workArea.x, workArea.width),
        y: inside(near.y + (near.height - height) / 2, height, workArea.y, workArea.height),
        webPreferences: uiPreferences,
      });
      lockDown(manager.webContents);
      manager.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      manager.once('ready-to-show', () => manager.show());
      embedder?.cover(manager.getNativeWindowHandle());
      manager.on('focus', syncMotion); // com a janela de plugins na frente, dá para ver a moldura escolhida se mexer
      manager.on('blur', syncMotion);
      manager.on('closed', () => { manager = null; embedder?.cover(null); });
      manager.on('close', (event) => { event.preventDefault(); hideManager(); });
      manager.on('hide', () => { capturing = false; syncKeys(); embedder?.focus(); newLogin(); });
      manager.loadURL('launcher://app/plugins.html');
      return;
    }
    if (manager.isMinimized()) manager.restore();
    manager.show();
    manager.focus();
  };
  win.once('ready-to-show', () => win.show());
  // O Windows não aceita uma janela tão pequena quanto o botão: ela sobra, e o recorte
  // deixa passar para o jogo os cliques fora dele.
  const sizeBadge = () => {
    if (!badge) return;
    const { width, height } = win.getContentBounds();
    const size = 21 * Math.min(width / 960, height / 550);
    badge.setShape([{ x: 0, y: 0, width: Math.ceil(size), height: Math.ceil(size) }]);
    badge.webContents.send('ui:size', size);
    const scale = size / 21;
    dropIcon?.webContents.send('ui:size', scale);
    configButton?.setShape([{ x: 0, y: 0, width: Math.ceil(150 * scale), height: Math.ceil(34 * scale) }]);
    configButton?.webContents.send('ui:size', scale);
    plate?.webContents.send('ui:size', scale);
    plate?.setSize(Math.ceil(215 * scale), Math.ceil(104 * scale)); // o canto do palco que a moldura pode usar
    skillCover?.setSize(Math.ceil(270 * scale), Math.ceil(43 * scale));
  };
  win.on('resize', sizeBadge);
  // Logo acima da caixa do chat, nas medidas do palco do jogo (960x550, centralizado).
  const placePopup = () => {
    const { x, y, width, height } = win.getContentBounds();
    const scale = Math.min(width / 960, height / 550);
    const [w, h] = [Math.round(Math.max(260, 230 * scale)), 260];
    popup.setBounds({ x: Math.round(x + (width - 960 * scale) / 2 + 72 * scale), y: Math.round(y + (height - 550 * scale) / 2 + 503 * scale - h), width: w, height: h });
  };
  // Menu do plugin, nas medidas do palco. A janela tem só o tamanho do menu: o resto do clique é do jogo.
  // Começa à esquerda, abaixo de onde o menu do personagem alcança (y=193) e longe do inventário e do Game Menu.
  const stage = () => {
    const { x, y, width, height } = win.getContentBounds();
    const scale = Math.min(width / 960, height / 550);
    return { scale, x: x + (width - 960 * scale) / 2, y: y + (height - 550 * scale) / 2 };
  };
  const inside = (value, max) => Math.min(Math.max(value, 0), max);
  let grab = null; // enquanto o jogador arrasta o menu
  let folding = null; // enquanto o menu encolhe até o ícone
  // A janela tem sempre o tamanho do menu aberto. Recolhido, só o canto do ícone existe para o mouse e para a tela (setShape):
  // assim a animação é só da página, sem mudar a janela de tamanho no meio. `skip` é onde o ícone começa, dentro dela.
  const panelBox = (look) => {
    const h = PANEL.head + Math.min(PANEL.rows, look.rows.length) * PANEL.row + PANEL.end;
    const [seenW, seenH] = look.open ? [PANEL.width, h] : [PANEL.closed, PANEL.closed];
    const at = look.at ?? { x: 8, y: 200, right: false }; // na metade direita, vale a borda direita: a setinha não sai do lugar
    return { h, seenW, seenH, skip: at.right && !look.open ? PANEL.width - PANEL.closed : 0, right: at.right,
      left: inside(at.right ? at.x - seenW : at.x, 960 - seenW), top: inside(at.y, 550 - seenH) };
  };
  const placePanel = (look) => {
    const { scale, x, y } = stage();
    const box = panelBox(look);
    const size = { width: Math.ceil(PANEL.width * scale), height: Math.ceil(box.h * scale) };
    if (!grab) panel.setBounds({ x: Math.round(x + (box.left - box.skip) * scale), y: Math.round(y + box.top * scale), ...size });
    const small = () => panel?.setShape([{ x: Math.floor(box.skip * scale), y: 0, width: Math.ceil(PANEL.closed * scale), height: Math.ceil(PANEL.closed * scale) }]);
    clearTimeout(folding);
    if (look.open) panel.setShape([{ x: 0, y: 0, ...size }]);
    else if (panel.isVisible()) folding = setTimeout(small, 240); // depois da animação de style.css
    else small();
    panel.webContents.send('ui:size', scale);
    panel.webContents.send('ui:panel', { ...look, height: box.h, right: box.right });
  };
  fromUi('pin-panel', () => plugins.pinPanel());
  fromUi('drag-panel', () => {
    const look = plugins.panel;
    if (grab || !look || look.pinned || !panel?.isVisible()) return;
    const [from, start, box] = [screen.getCursorScreenPoint(), panel.getBounds(), panelBox(look)];
    grab = { moved: false, timer: setInterval(() => {
      const now = screen.getCursorScreenPoint();
      if (!panel || panel.isDestroyed()) { clearInterval(grab.timer); grab = null; return; }
      if (Math.hypot(now.x - from.x, now.y - from.y) > 4) grab.moved = true;
      if (!grab.moved) return;
      const { scale, x, y } = stage();
      grab.left = inside((start.x + now.x - from.x - x) / scale + box.skip, 960 - box.seenW);
      grab.top = inside((start.y + now.y - from.y - y) / scale, 550 - box.seenH);
      panel.setBounds({ ...start, x: Math.round(x + (grab.left - box.skip) * scale), y: Math.round(y + grab.top * scale) });
    }, 12) };
  });
  // Devolve se o menu mudou de lugar: sem mudar, foi só um clique.
  fromUi('drop-panel', () => {
    if (!grab) return false;
    const { moved, left, top, timer } = grab;
    clearInterval(timer);
    grab = null;
    if (moved && plugins.panel) {
      const { seenW } = panelBox(plugins.panel);
      const right = left + seenW / 2 > 480;
      plugins.movePanel({ x: Math.round((right ? left + seenW : left) * 10) / 10, y: Math.round(top * 10) / 10, right });
    }
    syncPanel();
    return moved;
  });

  // "Acompanhar", na prévia do inventário, em cima dos botões do próprio jogo.
  let shownItem = null; // { name, count } do item na prévia
  const syncMark = () => {
    if (!mark) return;
    if (!shownItem || !plateSeen || !preview) { mark.hide(); return; }
    const { scale, x, y } = stage();
    const size = { width: Math.ceil(COLUMN.size * scale), height: Math.ceil(COLUMN.size * scale) };
    mark.setBounds({ x: Math.round(x + COLUMN.x * scale), y: Math.round(y + (COLUMN.last - COLUMN.pitch * shownItem.count) * scale), ...size });
    mark.setShape([{ x: 0, y: 0, ...size }]);
    mark.webContents.send('ui:size', scale);
    mark.webContents.send('ui:mark', plugins.hasItem(shownItem.name));
    if (!mark.isVisible()) mark.showInactive();
  };
  fromUi('toggle-item', () => { if (shownItem) { plugins.toggleItem(shownItem.name); syncMark(); } });
  syncPreview = () => {
    const wanted = Boolean(online && embedder && mark && plugins.takesItems && !noReader);
    if (wanted && !preview) {
      preview = createPreview(win.getNativeWindowHandle(), {
        onItem: (item) => {
          const names = item ? state.itemNames({ gear: true }) : [];
          const name = item && findItem(item.lines, names, new Map(state.count(names).map((one) => [one.name, one])));
          shownItem = name && state.itemNames().includes(name) ? { name, count: item.count } : null;
          syncMark();
        },
        onProblem: (text) => { console.warn('[prévia]', text); noReader = true; preview = null; shownItem = null; syncMark(); },
      });
    } else if (!wanted && preview) { preview.close(); preview = null; shownItem = null; }
    syncMark();
  };
  plugins.on('change', () => syncPreview());
  for (const event of ['resize', 'move']) win.on(event, () => { if (panel?.isVisible() && plugins.panel) placePanel(plugins.panel); syncMark(); });
  if (EMBEDS) {
    panel = new BrowserWindow({
      parent: win, width: 220, height: 200, minWidth: 1, minHeight: 1, show: false, frame: false, transparent: true, hasShadow: false, thickFrame: false,
      focusable: false, skipTaskbar: true, webPreferences: { ...uiPreferences, backgroundThrottling: false },
    });
    lockDown(panel.webContents);
    panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    panel.loadURL('launcher://app/panel.html').then(syncPanel);
    panel.on('closed', () => { panel = null; });
    // Filha do menu: o Windows a deixa sempre por cima dele, que já fica por cima do jogo.
    mark = new BrowserWindow({
      parent: panel, width: 40, height: 40, minWidth: 1, minHeight: 1, show: false, frame: false, transparent: true, hasShadow: false, thickFrame: false,
      focusable: false, skipTaskbar: true, webPreferences: { ...uiPreferences, backgroundThrottling: false },
    });
    lockDown(mark.webContents);
    mark.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mark.loadURL('launcher://app/mark.html').then(syncMark);
    mark.on('closed', () => { mark = null; });
    plugins.canPanel = true;
    popup = new BrowserWindow({
      parent: win, width: 260, height: 260, show: false, frame: false, transparent: true, hasShadow: false, thickFrame: false,
      resizable: false, focusable: false, skipTaskbar: true, webPreferences: { ...uiPreferences, backgroundThrottling: false },
    });
    lockDown(popup.webContents);
    popup.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    popup.setIgnoreMouseEvents(true);
    popup.loadURL('launcher://app/suggest.html');
    popup.on('closed', () => { popup = null; });
    dropIcon = new BrowserWindow({
      parent: win, width: 160, height: 80, show: false, frame: false, transparent: true, hasShadow: false, thickFrame: false,
      resizable: false, focusable: false, skipTaskbar: true, webPreferences: { ...uiPreferences, backgroundThrottling: false },
    });
    lockDown(dropIcon.webContents);
    dropIcon.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    dropIcon.setIgnoreMouseEvents(true); // o jogo só mostra os botões da linha se ele mesmo receber o mouse
    dropIcon.loadURL('launcher://app/drop.html').then(sizeBadge);
    dropIcon.on('closed', () => { dropIcon = null; });
    plate = new BrowserWindow({
      parent: win, width: 255, height: 124, minWidth: 1, minHeight: 1, show: false, frame: false, transparent: true, hasShadow: false, thickFrame: false,
      focusable: false, skipTaskbar: true, webPreferences: { ...uiPreferences, backgroundThrottling: false },
    });
    lockDown(plate.webContents);
    plate.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    plate.setIgnoreMouseEvents(true); // os cliques vão para o jogo
    plate.loadURL('launcher://app/nameplate.html').then(() => { sizeBadge(); syncPlate(); syncMotion(); });
    plate.on('closed', () => { plate = null; });
    plugins.nameplates = true;
    skillCover = new BrowserWindow({
      parent: win, x: -32000, y: -32000, width: 270, height: 43, minWidth: 1, minHeight: 1, show: false, frame: false, transparent: true, hasShadow: false, thickFrame: false,
      focusable: false, skipTaskbar: true, webPreferences: uiPreferences,
    });
    lockDown(skillCover.webContents);
    skillCover.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    skillCover.setOpacity(1 / 255); // invisível: com zero, o Windows deixaria o mouse passar
    skillCover.loadURL('launcher://app/skills.html').then(() => { sizeBadge(); syncSkills(); });
    skillCover.on('closed', () => { skillCover = null; });
    plugins.skillTips = true;
    badge = new BrowserWindow({
      parent: win, width: 100, height: 100, show: false, frame: false, transparent: true, hasShadow: false, thickFrame: false,
      resizable: false, focusable: false, skipTaskbar: true, webPreferences: { ...uiPreferences, backgroundThrottling: false },
    });
    lockDown(badge.webContents);
    badge.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    badge.loadURL('launcher://app/button.html').then(sizeBadge);
    badge.on('closed', () => { badge = null; });
    configButton = new BrowserWindow({
      parent: win, width: 620, height: 150, show: false, frame: false, transparent: true, hasShadow: false, thickFrame: false,
      resizable: false, focusable: false, skipTaskbar: true, webPreferences: { ...uiPreferences, backgroundThrottling: false },
    });
    lockDown(configButton.webContents);
    configButton.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    configButton.loadURL('launcher://app/config.html').then(sizeBadge);
    configButton.on('closed', () => { configButton = null; });
    embedder = createEmbedder(win.getNativeWindowHandle(), {
      onEmbedded: () => { console.log('[janela] jogo preso à janela do launcher'); sizeBadge(); },
      onDrop,
      onView,
      onBag: (visible) => plate?.webContents.send('ui:bag', visible),
      onCut: (holes) => plate?.webContents.send('ui:cut', holes), // pedaços da moldura que saem da frente do jogo
      onTip: (visible) => badge?.webContents.send('ui:behind', visible), // o aviso "Mailbox" abre em cima do botão
      onActive: (value) => { active = value; syncKeys(); syncMotion(); },
      onFull: (value) => { gameFull = value; syncKeys(); if (win && win.isFullScreen() !== value) win.setFullScreen(value); },
      onProblem: (text) => {
        console.warn('[janela]', text);
        embedder = null;
        badge?.hide();
        configButton?.hide();
        plugins.nameplates = false;
        plugins.skillTips = false;
        plugins.canPanel = false;
        syncPanel();
        syncPreview();
        syncPlate();
        syncSkills();
        syncTyping();
        active = true;
        syncKeys();
        note(t('Não deu para juntar as janelas; o jogo abre em uma janela separada.'));
        refresh();
      },
    });
  }
  win.on('closed', () => { win = null; manager?.destroy(); app.quit(); });
  app.on('second-instance', () => { if (win) { win.restore(); win.focus(); } });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); typing?.close(); preview?.close(); embedder?.close(); plugins.stopAll(); engine.stop(); mirror.close(); bridge.close(); });

  if (app.commandLine.hasSwitch('quest-log')) {
    createQuestLog(path.join(userData, 'quests.log'), { bridge, state, plugins, chat: app.commandLine.hasSwitch('chat-log') });
    // Em teste, plugin editado recarrega sozinho, sem fechar o jogo.
    let reload;
    fs.mkdirSync(pluginsDir, { recursive: true });
    fs.watch(pluginsDir, { recursive: true }, () => { clearTimeout(reload); reload = setTimeout(() => plugins.scan(), 500); });
  }
  if (badge) embedder?.button(badge.getNativeWindowHandle());
  if (panel) embedder?.panel(panel.getNativeWindowHandle());
  if (configButton) embedder?.config(configButton.getNativeWindowHandle());
  syncBadge(true);
  plugins.scan();
  if (config.updatePlugins) { config.updatePlugins = false; updatePlugins(); }
  await win.loadURL('launcher://app/');
  app.emit('launcher-opened'); // src/boot.js espera por isto
  play();
});

app.on('window-all-closed', () => app.quit());
