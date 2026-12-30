'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, Menu, dialog, globalShortcut, ipcMain, nativeImage, protocol, screen, session, shell, systemPreferences } = require('electron');
const { Bridge } = require('./bridge');
const { createEmbedder } = require('./embed');
const { Fade } = require('./fade');
const { COLUMN, createPreview, findItem } = require('./preview');
const { Engine } = require('./engine');
const { GameState } = require('./game-state');
const { Mirror } = require('./mirror');
const { Translation } = require('./translation');
const { LoginArt } = require('./login-art');
const { titleScreen } = require('./title');
const { TRAY, PluginManager } = require('./plugins');
const { PLATE, inside, offPlate, plateSide, trayPlace, menuSize, gameSize } = require('./place');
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

const PANEL = { width: 200, closed: 32, head: 24, row: 18, end: 3, rows: 14 };
const TRAY_BOX = { button: 34, bar: 40, edge: 3, cell: 35, end: 8 }; // o botão flutuante e a barrinha dele, idem
const ENTRY = { width: 190, height: 64, buttons: 112, size: 34, tip: 26 }; // os três botões da tela de login e o nome em cima deles, idem, e em embed.js
const option = (name) => app.commandLine.getSwitchValue(name);
if (option('profile')) app.setPath('userData', path.resolve(option('profile')));
if (!app.requestSingleInstanceLock()) app.quit();

let win;
let manager; // janela de plugins, criada no primeiro uso
let page = null; // janela de um plugin, com abas e cartões, criada no primeiro uso
let news = null; // janela de novidades, criada no primeiro uso
let pageOf = null; // o plugin que está nela
let badge = null; // botão redondo sobre o jogo; sem foco, para não tirar o teclado dele
let scene = null; // o fundo do login se mexendo; só existe na tela de login, sem foco e sem mouse
let configButton = null; // "Configurações", na tela de login; sem foco
let dropIcon = null; // "sempre aceitar" na lista de drops do jogo; sem foco
let skillCover = null; // recebe o mouse no lugar da barra de skills do jogo, para a descrição não abrir; sem foco
let plate = null; // moldura na placa do personagem, de um plugin; sem foco e sem mouse
let mark = null; // "Acompanhar", na prévia do inventário do jogo; sem foco
const panels = []; // menus dos plugins sobre o jogo, { window, id }, que o jogador recolhe; sem foco
let popup = null; // sugestões de mapas em cima do chat; sem foco
const uiWindows = () => [win, manager, page, news, scene, badge, configButton, popup, dropIcon, plate, skillCover, ...panels.map((one) => one.window), mark].filter((w) => w && !w.isDestroyed());
const toUi = (name, data) => { for (const w of uiWindows()) w.webContents.send(`ui:${name}`, data); };

function createConfig(file) {
  let data = {};
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* primeira execução */ }
  const plugins = new Map(Object.entries(data.plugins ?? {}));
  let engine = typeof data.engine === 'string' ? data.engine : null;
  let login = typeof data.login === 'string' ? data.login : ''; // imagem do login; veja login-art.js
  let language = ['pt', 'en'].includes(data.language) ? data.language : ''; // vazio: o do Windows
  let updatePlugins = data.updatePlugins === true; // o launcher foi atualizado: faltam os plugins
  let newsSeen = typeof data.newsSeen === 'string' ? data.newsSeen : ''; // a versão em que as novidades já abriram
  const save = () => {
    fs.writeFileSync(`${file}.tmp`, JSON.stringify({ engine, ...(language ? { language } : {}), ...(login ? { login } : {}), ...(updatePlugins ? { updatePlugins } : {}), ...(newsSeen ? { newsSeen } : {}), plugins: Object.fromEntries(plugins) }, null, 2));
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
    get newsSeen() { return newsSeen; },
    set newsSeen(value) { newsSeen = value; save(); },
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

const stillWindows = () => systemPreferences.getAnimationSettings().prefersReducedMotion; // o Windows sem animações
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
  const text = new Translation();
  const bridge = new Bridge(state, { text });
  const plugins = new PluginManager({ dir: pluginsDir, ownDir: path.join(userData, 'minhas-nameplates'), config, bridge, state, createHost: createPluginHost,
    wiki: new WikiMaps(path.join(userData, 'mapas-da-wiki.json'), (url, init) => fetch(url, init)),
    wikiItems: new WikiItems(path.join(userData, 'itens-da-wiki.json'), (url, init) => fetch(url, init)),
  });
  const loginArt = new LoginArt({
    dir: path.join(userData, 'imagens-do-login'), ready: path.join(userData, 'login.jpg'), own: path.join(UI_DIR, 'art', 'login.jpg'), config, build: loginScreen,
  });
  const mirror = new Mirror({
    bridge, fetch: (url, init) => game.fetch(url, init), title: () => loginArt.screen(), text,
  });
  plugins.text = text;
  text.wanted = () => Boolean(plugins.translation); // o plugin pode ainda estar abrindo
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
    version, update: updater.state, pluginUpdate: pluginUpdater.state, hub: hub.view(), embedded: Boolean(embedder), plugins: plugins.list(), tray: plugins.canTray ? plugins.trayOn : null, recentDrops, activity, login: loginArt.state(),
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
    if (online) endScene(); else scene?.hide();
    plateSeen = false; // até a tela nova aparecer
    for (const { fade } of panels) fade.cut();
    mark?.hide();
    embedder?.look(view);
  };
  // A animação da moldura para quando ela não está à vista ou o jogador está em outra janela.
  let plateSeen = false;
  const syncMotion = () => {
    const watched = active || Boolean(manager?.isFocused() || page?.isFocused() || news?.isFocused());
    plate?.webContents.send('ui:motion', plateSeen && watched);
    scene?.webContents.send('ui:motion', watched);
  };
  // O fundo do login do Doomgate respira. Na tela do jogo ele não existe mais, para não gastar nada.
  const endScene = () => { embedder?.scene(null); scene?.destroy(); scene = null; };
  const syncScene = (visible) => {
    if (!visible || !embedder || !engine.running || loginArt.current() !== '' || stillWindows()) { scene?.hide(); return; }
    if (scene) { scene.showInactive(); syncMotion(); return; }
    const window = new BrowserWindow({
      parent: win, width: 960, height: 550, minWidth: 1, minHeight: 1, show: false, frame: false, transparent: true, hasShadow: false, thickFrame: false,
      focusable: false, skipTaskbar: true, webPreferences: uiPreferences,
    });
    scene = window;
    lockDown(window.webContents);
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.setIgnoreMouseEvents(true); // os cliques vão para o jogo
    window.on('closed', () => { if (scene === window) scene = null; });
    embedder.scene(window.getNativeWindowHandle());
    window.once('ready-to-show', () => { if (scene !== window || view !== 'login' || !sceneSeen) return; sizeBadge(); window.showInactive(); syncMotion(); });
    window.loadURL('launcher://app/scene.html').catch(() => { /* fechado antes */ });
  };
  let sceneSeen = false; // o login está à vista
  let welcome = () => {}; // as novidades, na primeira vez que esta versão abre
  let prepare = () => {}; // deixa prontas as janelas de plugins e dos guias
  const onView = (name, visible) => {
    if (name !== view) return; // resposta de antes da troca
    if (visible) prepare();
    if (visible && view === 'login') welcome();
    sceneSeen = view === 'login' && visible;
    syncScene(sceneSeen);
    plateSeen = view === 'jogo' && visible;
    syncMotion();
    syncPanels();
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
  // Os menus aparecem junto do retrato: somem no login, na escolha do servidor e nas cutscenes. Cada plugin tem a sua janela,
  // criada quando ele a pede e reaproveitada quando outro sai.
  const syncPanels = () => {
    if (!win || win.isMinimized()) return; // fechando, não há mais onde mostrar os menus; minimizado, embed.js os esconde, e 'restore' passa por aqui de novo
    const looks = online && embedder && plateSeen ? plugins.openPanels : [];
    for (const one of panels) if (!looks.some(({ id }) => id === one.id)) { one.id = null; clearTimeout(one.folding); if (looks.length) one.fade.hide(); else one.fade.cut(); } // em uma cutscene, some na hora
    if (!plugins.canPanel) return;
    const boxes = placePanels(looks);
    for (const [index, look] of looks.entries()) {
      const one = panels.find(({ id }) => id === look.id) ?? panels.find(({ id }) => id === null) ?? createPanel();
      one.id = look.id;
      showPanel(one, look, boxes[index]);
      if (!one.fade.open) one.fade.show();
    }
  };
  plugins.on('panel', syncPanels);
  plugins.on('change', syncPanels); // o menu de plugins mostra os ligados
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
  bridge.on('status', (value) => { online = value; refresh(); syncKeys(); syncTyping(); syncDrops(); syncPlate(); syncSkills(); syncBadge(); syncPanels(); syncPreview(); });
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
    // Um mapa já guardado pelo motor não passaria de novo por aqui: ao ligar, desligar ou atualizar a tradução, ele baixa outra vez.
    const mark = path.join(userData, 'traducao.txt');
    let before = ''; try { before = fs.readFileSync(mark, 'utf8'); } catch { /* nunca houve tradução */ }
    if (before !== plugins.translation) {
      try { fs.rmSync(path.join(userData, 'motor-cache'), { recursive: true, force: true }); fs.writeFileSync(mark, plugins.translation); } catch (error) { console.warn('[tradução]', error.message); }
    }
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
    news?.setTitle(t('Novidades do Doomgate'));
    plugins.relanguage(); // também manda o estado novo às telas
    syncPanels();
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
  fromUi('toggle-panel', (id) => plugins.togglePanel(String(id)));
  fromUi('item-names', () => state.itemNames());
  fromUi('close-plugins', () => hideWindow(manager));
  fromUi('close-page', () => hideWindow(page));
  fromUi('open-news', () => openNews());
  fromUi('close-news', () => hideWindow(news));
  fromUi('open-hub', () => openHub());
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
    ...gameSize(screen.getPrimaryDisplay().workArea), minWidth: 560, minHeight: 380, // a proporção do jogo
    useContentSize: true, backgroundColor: '#000000', title: 'Doomgate', icon: ICON, show: false,
    webPreferences: uiPreferences,
  });
  // Solto em um monitor menor do que ele, o launcher encolhe para caber.
  win.on('moved', () => {
    if (win.isMaximized() || win.isFullScreen()) return;
    const { width, height } = win.getBounds();
    const { workArea } = screen.getDisplayMatching(win.getBounds());
    if (width <= workArea.width && height <= workArea.height) return;
    const size = gameSize(workArea);
    win.setContentSize(size.width, size.height);
    const now = win.getBounds();
    win.setPosition(inside(now.x - workArea.x, workArea.width - now.width) + workArea.x, inside(now.y - workArea.y, workArea.height - now.height) + workArea.y);
  });
  lockDown(win.webContents);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // O jogo cobre a janela do launcher, então os plugins ficam em uma janela própria.
  // Fechar só esconde: guarda a posição, o plugin aberto e o que ainda está sendo salvo.
  const hideWindow = (window) => {
    if (window.isFocused()) win.focus(); // senão o Windows passa a vez para outro programa
    window.fade.hide();
  };
  /** Janela com a moldura dourada, no meio do launcher. Nasce escondida: quem a abre é showWindow. */
  const openWindow = (file, wide, tall, title) => {
    const middle = () => {
      const { workArea } = screen.getDisplayMatching(win.getBounds());
      const { scale, x, y } = stage();
      const near = { x, y, width: 960 * scale, height: 550 * scale }; // o jogo, sem as faixas pretas
      const { width, height } = menuSize({ wide, tall }, workArea, near);
      const inside = (at, size, start, room) => Math.round(Math.max(start, Math.min(at, start + room - size)));
      return { width, height, x: inside(near.x + (near.width - width) / 2, width, workArea.x, workArea.width), y: inside(near.y + (near.height - height) / 2, height, workArea.y, workArea.height) };
    };
    const window = new BrowserWindow({
      parent: win, minimizable: false, // do launcher: em tela cheia, não chama a barra de tarefas
      ...middle(), frame: false, transparent: true, hasShadow: false, resizable: false, title, icon: ICON, show: false,
      webPreferences: uiPreferences,
    });
    window.ready = false; // já desenhada
    window.wanted = false; // pedida antes de ficar pronta
    // Feita antes do uso: o launcher pode ter mudado de lugar. Depois, só sai de onde o jogador a deixou se o monitor ou o tamanho do jogo mudar.
    let placed = '';
    window.place = () => {
      const { x, y, width, height } = screen.getDisplayMatching(win.getBounds()).workArea;
      const area = [x, y, width, height, stage().scale.toFixed(3)].join();
      if (area === placed) return;
      placed = area;
      window.setBounds(middle());
    };
    lockDown(window.webContents);
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.fade = new Fade(window, { still: stillWindows });
    window.once('ready-to-show', () => { window.ready = true; if (window.wanted) showWindow(window); });
    window.on('show', () => embedder?.cover(window.getNativeWindowHandle())); // só uma delas fica aberta por vez
    window.on('focus', syncMotion); // com ela na frente, dá para ver a moldura escolhida se mexer
    window.on('blur', syncMotion);
    window.on('close', (event) => { event.preventDefault(); hideWindow(window); });
    window.loadURL(`launcher://app/${file}`);
    return window;
  };
  let fitting = 0;
  const fitMenus = () => { // mudou o tamanho do launcher, a resolução ou a escala do Windows
    clearTimeout(fitting);
    fitting = setTimeout(() => { if (win && !win.isDestroyed() && !win.isMinimized()) for (const window of [manager, page, news]) if (window?.fade.open) window.place(); }, 150);
  };
  screen.on('display-metrics-changed', fitMenus);
  for (const event of ['resize', 'moved']) win.on(event, fitMenus);
  const showWindow = (window) => {
    window.wanted = !window.ready;
    if (window.wanted) return;
    window.place();
    window.fade.show();
    window.focus();
  };
  const createManager = () => {
    manager = openWindow('plugins.html', 780, 580, t('Plugins do Doomgate'));
    manager.on('closed', () => { manager = null; embedder?.cover(null); });
    manager.on('hide', () => { capturing = false; syncKeys(); if (!page?.fade.open && !news?.fade.open) embedder?.focus(); newLogin(); });
  };
  const toggleManager = () => {
    if (manager?.fade.open && manager.isFocused()) { hideWindow(manager); return; }
    page?.fade.hide();
    leaveNews();
    clearTimeout(drawing?.timer); // um guia pedido há pouco dá lugar a esta
    drawing = null;
    if (page) page.wanted = false;
    if (!manager) createManager();
    if (manager.isMinimized()) manager.restore();
    showWindow(manager);
  };
  // Novidades: abre sozinha uma vez em cada versão, no login, e pelo botão de lá. Só uma das três janelas fica aberta por vez.
  const leaveNews = () => { news?.fade.hide(); if (news) news.wanted = false; };
  const openNews = () => {
    config.newsSeen = version;
    if (news?.fade.open && news.isFocused()) { hideWindow(news); return; }
    for (const window of [manager, page]) if (window) { window.fade.hide(); window.wanted = false; }
    if (!news) {
      news = openWindow('news.html', 860, 600, t('Novidades do Doomgate'));
      news.on('closed', () => { news = null; });
      news.on('hide', () => { if (!manager?.fade.open && !page?.fade.open) embedder?.focus(); });
    }
    showWindow(news);
  };
  let greeting = null;
  welcome = () => {
    if (greeting || config.newsSeen === version) return;
    greeting = setTimeout(() => {
      greeting = null;
      if (win && !online && ![manager, page].some((window) => window?.fade.open)) openNews();
    }, 900);
  };
  const openHub = () => {
    if (!manager?.fade.open) toggleManager();
    const tell = () => manager?.webContents.send('ui:tab', 'hub');
    if (manager.webContents.isLoading()) manager.webContents.once('did-finish-load', tell); else tell();
  };
  // A janela de um plugin (aqw.window). O botão dela sobre o jogo, ou a tecla, abre e fecha.
  const syncPage = () => {
    const look = pageOf && plugins.page(pageOf);
    if (look) { page?.setTitle(look.title); page?.webContents.send('ui:page', look); } else page?.fade.hide();
  };
  const createPage = () => {
    page = openWindow('page.html', 1020, 620, 'Doomgate');
    page.webContents.on('did-finish-load', () => { warmPages(); syncPage(); });
    page.on('closed', () => { page = null; plugins.showPage(null); });
    page.on('show', () => plugins.showPage(pageOf));
    page.on('hide', () => { plugins.showPage(null); if (!manager?.fade.open && !news?.fade.open) embedder?.focus(); }); // a outra pode ter aberto no lugar
  };
  // As imagens dos guias já ficam carregadas: senão, na primeira vez, o fade começa com eles pela metade.
  const warmPages = () => page?.webContents.send('ui:warm', [...plugins.pages.values()].flatMap(({ tabs }) => tabs.flatMap(({ cards }) => cards.flatMap(({ image, picture }) => [{ src: image, wide: 50 }, { src: picture, tall: 180 }]))).filter(({ src }) => src));
  // A página avisa que o guia pedido está desenhado. Se demorar, abre assim mesmo.
  let drawing = null;
  const pageDrawn = (id) => {
    if (!drawing || (id && id !== drawing.id)) return;
    clearTimeout(drawing.timer);
    drawing = null;
    if (page && pageOf && plugins.pages.has(pageOf)) showWindow(page);
  };
  fromUi('page-drawn', (id) => pageDrawn(String(id)));
  // Criar uma janela demora: com o jogo já na tela, as duas ficam prontas, uma de cada vez, antes do primeiro clique.
  let prepared = false;
  prepare = () => {
    if (prepared) return;
    prepared = true;
    setTimeout(() => { if (win && !manager) createManager(); }, 1500);
    setTimeout(() => { if (win && !page && plugins.pages.size) createPage(); }, 3000);
  };
  plugins.on('page', (id) => { if (id === pageOf) syncPage(); warmPages(); });
  plugins.on('open-page', (id) => {
    if (page?.fade.open && pageOf === id) { hideWindow(page); return; }
    pageOf = id;
    plugins.showPage(id);
    manager?.fade.hide();
    if (manager) manager.wanted = false;
    leaveNews();
    if (!page) createPage();
    clearTimeout(drawing?.timer);
    drawing = { id, timer: setTimeout(pageDrawn, 400) };
    syncPage();
  });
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
    shapeEntry();
    configButton?.webContents.send('ui:size', scale);
    plate?.webContents.send('ui:size', scale);
    scene?.webContents.send('ui:size', scale);
    scene?.setSize(Math.ceil(960 * scale), Math.ceil(550 * scale));
    plate?.setSize(Math.ceil(215 * scale), Math.ceil(104 * scale)); // o canto do palco que a moldura pode usar
    skillCover?.setSize(Math.ceil(270 * scale), Math.ceil(43 * scale));
  };
  let entryTip = false;
  const shapeEntry = () => { // sem o nome à vista, o que está em cima dos botões é do jogo
    if (!configButton || configButton.isDestroyed()) return;
    const { scale } = stage();
    const box = (x, y, width, height) => ({ x: Math.floor(x * scale), y: Math.floor(y * scale), width: Math.ceil(width * scale) + 1, height: Math.ceil(height * scale) + 1 });
    configButton.setShape([box(ENTRY.width - ENTRY.buttons, ENTRY.height - ENTRY.size, ENTRY.buttons, ENTRY.size), ...(entryTip ? [box(0, 0, ENTRY.width, ENTRY.tip)] : [])]);
  };
  fromUi('entry-tip', (on) => { entryTip = on === true; shapeEntry(); });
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
  let grab = null; // enquanto o jogador arrasta um menu
  // A janela tem sempre o tamanho do menu aberto. Recolhido, só o canto do ícone existe para o mouse e para a tela (setShape):
  // assim a animação é só da página, sem mudar a janela de tamanho no meio. `skip` é onde o ícone começa, dentro dela.
  // O botão flutuante gruda em um dos lados, e a barrinha cresce dele para baixo ou, sem espaço, para cima. A janela fica parada
  // ao abrir: `skip` e `skipY` são onde começa o que se vê, dentro dela, e `by` é onde o botão está.
  const trayBox = (look, { y, right }) => {
    const { button, bar, edge, cell, end } = TRAY_BOX;
    const gap = (bar - button) / 2;
    const h = bar + (look.tray.length + 1) * cell + end; // mais um: a engrenagem
    const { up, by, start } = trayPlace({ y, right }, { h, gap, button });
    const [seenW, seenH, side] = look.open ? [bar, h, 0] : [button, button, gap];
    return { h, seenW, seenH, small: button, skip: right ? PANEL.width - side - seenW : side, skipY: look.open ? 0 : by, by, up, right,
      left: right ? 960 - edge - side - seenW : edge + side, top: look.open ? start : start + by };
  };
  const panelBox = (look, at = look.at) => {
    if (look.tray) return trayBox(look, at);
    const h = Math.max(PANEL.closed, PANEL.head + Math.min(PANEL.rows, look.rows.length) * PANEL.row + PANEL.end);
    const [seenW, seenH] = look.open ? [PANEL.width, h] : [PANEL.closed, PANEL.closed];
    const spot = offPlate({ left: inside(at.right ? at.x - seenW : at.x, 960 - seenW), top: inside(at.y, 550 - seenH) });
    return { h, seenW, seenH, small: PANEL.closed, skipY: 0, skip: at.right && !look.open ? PANEL.width - PANEL.closed : 0, right: at.right, // na metade direita, vale a borda direita: a setinha não sai do lugar
      ...spot };
  };
  // Os que o jogador ainda não arrastou ficam um embaixo do outro; o que não couber vai para o lado.
  const placePanels = (looks) => {
    const first = looks.some((look) => look.tray && !look.at?.right) ? 50 : 8; // ao lado da barrinha, para não pular quando ela abre
    let [x, y, wide] = [first, 200, 0];
    return looks.map((look) => {
      if (look.at || look.tray) return panelBox(look, look.at ?? { y: 200, right: false });
      const { seenW, seenH } = panelBox(look, { x, y, right: false });
      if (y > 200 && y + seenH > 550) [x, y, wide] = [x + wide + 4, 200, 0];
      const box = panelBox(look, { x, y, right: false });
      [y, wide] = [y + seenH + 4, Math.max(wide, seenW)];
      return box;
    });
  };
  // Da barrinha aberta, só ela e o nome do ícone em que o mouse está existem para o mouse: o resto do clique é do jogo.
  const shapeTray = (one, box, scale) => {
    one.reshape = () => { if (!one.window.isDestroyed()) one.window.setShape([{ x: Math.floor(box.skip * scale), y: 0, width: Math.ceil(TRAY_BOX.bar * scale), height: Math.ceil(box.h * scale) }, ...(one.hint ? [one.hint] : [])]); };
    one.reshape();
  };
  const showPanel = (one, look, box) => {
    const { window } = one;
    const { scale, x, y } = stage();
    const size = { width: Math.ceil(PANEL.width * scale), height: Math.ceil(box.h * scale) };
    const put = (left, top) => window.setBounds({ x: Math.round(x + (left - box.skip) * scale), y: Math.round(y + (top - box.skipY) * scale), ...size });
    const small = () => { if (!window.isDestroyed()) window.setShape([{ x: Math.floor(box.skip * scale), y: Math.floor(box.skipY * scale), width: Math.ceil(box.small * scale), height: Math.ceil(box.small * scale) }]); };
    clearTimeout(one.folding);
    const { glide } = one;
    if (grab?.one !== one) {
      clearInterval(one.gliding);
      one.glide = null;
      if (glide && !stillWindows()) { // solto no meio da tela, desliza até o lado
        const start = Date.now();
        const around = box.left < PLATE.width && glide.left >= PLATE.width && glide.top < PLATE.height; // ao lado da placa: primeiro desce, para não passar por cima dela
        const step = () => {
          if (window.isDestroyed()) { clearInterval(one.gliding); return; }
          const part = Math.min(1, (Date.now() - start) / 220);
          const rest = (from, to) => (1 - Math.min(1, Math.max(0, (part - from) / (to - from)))) ** 3;
          put(box.left + (glide.left - box.left) * rest(around ? 0.4 : 0, 1), box.top + (glide.top - box.top) * rest(0, around ? 0.4 : 1));
          if (part === 1) clearInterval(one.gliding);
        };
        one.gliding = setInterval(step, 12);
        step();
      } else put(box.left, box.top);
    }
    if (!look.open) one.hint = null;
    if (glide) small();
    else if (look.tray && look.open) shapeTray(one, box, scale);
    else if (look.open) window.setShape([{ x: 0, y: 0, ...size }]);
    else if (window.isVisible()) one.folding = setTimeout(small, 240); // depois da animação de style.css
    else small();
    window.webContents.send('ui:size', scale);
    window.webContents.send('ui:panel', { ...look, height: box.h, right: box.right, by: box.by, up: box.up });
  };
  const createPanel = () => {
    const window = new BrowserWindow({
      parent: win, width: 220, height: 200, minWidth: 1, minHeight: 1, show: false, frame: false, transparent: true, hasShadow: false, thickFrame: false,
      focusable: false, skipTaskbar: true, webPreferences: { ...uiPreferences, backgroundThrottling: false },
    });
    lockDown(window.webContents);
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.loadURL('launcher://app/panel.html').then(syncPanels, () => { /* o launcher fechou antes */ });
    const one = { window, id: null, folding: null, glide: null, gliding: null, hint: null, reshape: null, fade: new Fade(window, { still: stillWindows, reveal: () => window.showInactive() }) };
    window.on('closed', () => panels.splice(panels.indexOf(one), 1));
    panels.push(one);
    embedder?.panel(window.getNativeWindowHandle());
    return one;
  };
  fromUi('set-tray', (on) => { plugins.trayOn = on === true; });
  fromUi('set-in-tray', (id, on) => plugins.setInTray(String(id), on === true));
  fromUi('sort-tray', (ids) => plugins.sortTray(ids));
  fromUi('tap-tray', (id) => plugins.tapTray(String(id)));
  fromUi('tray-hint', (at) => {
    const one = panels.find(({ id }) => id === TRAY);
    if (!one?.reshape || !plugins.openPanels.some((look) => look.tray && look.open)) return;
    const part = (key) => Math.round(inside(Number(at?.[key]) || 0, 2000));
    one.hint = at ? { x: part('x'), y: part('y'), width: part('width'), height: part('height') } : null;
    if (one.hint && !page?.fade.open && !manager?.fade.open && !news?.fade.open) one.window.moveTop(); // o nome passa por cima dos outros menus
    one.reshape();
  });
  fromUi('pin-panel', (id) => plugins.pinPanel(String(id)));
  fromUi('drag-panel', (id) => {
    const looks = plugins.openPanels;
    const look = looks.find((one) => one.id === id);
    const one = panels.find((other) => other.id === id);
    if (grab || !look || look.pinned || (look.tray && look.open) || !one?.window.isVisible()) return;
    clearInterval(one.gliding);
    const { window } = one;
    const [from, start, box] = [screen.getCursorScreenPoint(), window.getBounds(), placePanels(looks)[looks.indexOf(look)]];
    grab = { one, moved: false, side: null, sticks: Boolean(look.tray), seenW: box.seenW, timer: setInterval(() => {
      const now = screen.getCursorScreenPoint();
      if (window.isDestroyed()) { clearInterval(grab.timer); grab = null; return; }
      if (Math.hypot(now.x - from.x, now.y - from.y) > 4) grab.moved = true;
      if (!grab.moved) return;
      const { scale, x, y } = stage();
      const free = { left: inside((start.x + now.x - from.x - x) / scale + box.skip, 960 - box.seenW), top: inside((start.y + now.y - from.y - y) / scale + box.skipY, 550 - box.seenH) };
      grab.side = plateSide(free, grab.side);
      Object.assign(grab, offPlate(free, grab.side)); // para na borda da placa do personagem
      window.setBounds({ ...start, x: Math.round(x + (grab.left - box.skip) * scale), y: Math.round(y + (grab.top - box.skipY) * scale) });
    }, 12) };
  });
  // Devolve se o menu mudou de lugar: sem mudar, foi só um clique.
  fromUi('drop-panel', () => {
    if (!grab) return false;
    const { one, moved, left, top, seenW, sticks, timer } = grab;
    clearInterval(timer);
    if (!sticks) grab = null; // o que gruda ainda não vai para o lugar novo: desliza até ele
    if (moved && one.id) {
      const right = left + seenW / 2 > 480;
      plugins.movePanel(one.id, { x: Math.round((right ? left + seenW : left) * 10) / 10, y: Math.round(top * 10) / 10, right });
      if (sticks) one.glide = { left, top };
    }
    grab = null;
    syncPanels();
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
  for (const event of ['resize', 'move', 'restore']) win.on(event, () => { syncPanels(); syncMark(); });
  if (EMBEDS) {
    createPanel(); // a primeira já fica pronta
    // Filha do menu: o Windows a deixa sempre por cima dele, que já fica por cima do jogo.
    mark = new BrowserWindow({
      parent: panels[0].window, width: 40, height: 40, minWidth: 1, minHeight: 1, show: false, frame: false, transparent: true, hasShadow: false, thickFrame: false,
      focusable: false, skipTaskbar: true, webPreferences: { ...uiPreferences, backgroundThrottling: false },
    });
    lockDown(mark.webContents);
    mark.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mark.loadURL('launcher://app/mark.html').then(syncMark);
    mark.on('closed', () => { mark = null; });
    plugins.canPanel = true;
    plugins.canTray = true;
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
      parent: win, width: 800, height: 480, show: false, frame: false, transparent: true, hasShadow: false, thickFrame: false,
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
        scene?.destroy();
        plugins.nameplates = false;
        plugins.skillTips = false;
        plugins.canPanel = false;
        plugins.canTray = false;
        syncPanels();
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
  win.on('closed', () => { win = null; manager?.destroy(); page?.destroy(); news?.destroy(); app.quit(); });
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
  for (const { window } of panels) embedder?.panel(window.getNativeWindowHandle());
  if (configButton) embedder?.config(configButton.getNativeWindowHandle());
  syncBadge(true);
  plugins.scan();
  if (config.updatePlugins) { config.updatePlugins = false; updatePlugins(); }
  await win.loadURL('launcher://app/');
  app.emit('launcher-opened'); // src/boot.js espera por isto
  if (!embedder && config.engine) welcome();
  play();
});

app.on('window-all-closed', () => app.quit());
