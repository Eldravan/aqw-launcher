'use strict';
// Descobre, valida e executa plugins. Cada um roda em uma janela oculta e
// isolada: sem Node, sem arquivos, sem internet, só com a API "aqw".
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const lang = require('../ui/lang');

const { t } = lang;

const PERMISSIONS = {
  drops: 'Ver e aceitar drops',
  quests: 'Ver e completar quests',
  chat: 'Ler o chat',
  maps: 'Sugerir mapas quando você escreve /join',
  nameplate: 'Pôr uma moldura na placa do seu personagem',
  skills: 'Esconder a descrição das skills',
  items: 'Ver quantos itens você tem',
  panel: 'Mostrar um menu sobre o jogo',
  window: 'Abrir uma janela de texto com um botão sobre o jogo',
  translate: 'Trocar os textos do jogo pela tradução',
};
const EVENT_PERMISSION = {
  drop: 'drops', 'drop:result': 'drops', 'drop:free': 'drops',
  'quest:accepted': 'quests', 'quest:ready': 'quests', 'quest:result': 'quests',
  chat: 'chat', map: null, language: null, items: 'items',
};
const SETTING_DEFAULTS = { boolean: false, text: '', list: [], key: '', delay: 1000, choice: '', button: null };
// Limites da espera, em ms. Abaixo de 400 o próprio jogo já não coleta mais rápido.
const DELAY = { min: 400, max: 60000 };
const MAX_ICON = 200 * 1024;
const MAX_IMAGE = 1024 * 1024; // as outras imagens do plugin
const IMAGE = /^[a-z0-9][a-z0-9-]{0,60}\.(svg|png)$/; // imagem na pasta do plugin
// Efeitos da moldura, desenhados por ui/nameplate.js. As medidas são as do palco, no canto de 215x104.
const EFFECTS = ['pulse', 'shine', 'embers', 'glow', 'flame'];
function cleanEffects(list) {
  const number = (value, min, max, fallback) => (Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback);
  return (Array.isArray(list) ? list : []).filter((one) => EFFECTS.includes(one?.type)).slice(0, 12).map(({ type, x, y, size, color, lean }) => ({
    type, x: number(x, 0, 215, 0), y: number(y, 0, 104, 0), size: number(size, 1, 30, 6),
    color: /^#[0-9a-f]{6}$/i.test(color) ? color : '#ffffff',
    ...(type === 'flame' && { lean: number(lean, -1, 1, 0) }),
  }));
}
// Só teclas que não atrapalham quem está escrevendo no chat.
const KEY = /^(F([1-9]|10)|(Ctrl|Alt)\+[A-Z0-9])$/;

// Menu sobre o jogo (ui/panel.js), com linhas de texto.
function cleanPanel(arg) {
  const text = (value, max) => String(value ?? '').slice(0, max);
  return {
    title: text(arg?.title, 30),
    rows: (Array.isArray(arg?.rows) ? arg.rows : []).slice(0, 100).map((row) => ({ text: text(row?.text, 80), value: text(row?.value, 30), full: row?.full === true, empty: row?.empty === true })),
  };
}

/** A janela de um plugin (ui/page.js): abas com cartões. Cada linha do cartão é [rótulo, texto, ícones]; os ícones, opcionais, são [palavra do texto, imagem]. `find` acha uma imagem da pasta do plugin. */
function cleanPage(arg, find) {
  const text = (value, max) => String(value ?? '').slice(0, max);
  const list = (value, max) => (Array.isArray(value) ? value : []).slice(0, max);
  return {
    title: text(arg?.title, 40),
    tabs: list(arg?.tabs, 8).map((tab) => ({
      title: text(tab?.title, 30), note: text(tab?.note, 400),
      cards: list(tab?.cards, 100).map((card) => ({
        title: text(card?.title, 60), tag: text(card?.tag, 40), image: card?.image ? find(String(card.image)) : null, picture: card?.picture ? find(String(card.picture)) : null,
        lines: list(card?.lines, 12).map((line) => list(line, 3)).map(([label, value, icons]) => {
          const found = list(icons, 6).map((icon) => [text(icon?.[0], 40), icon?.[1] ? find(String(icon[1])) : null]).filter(([word, image]) => word && image);
          return [text(label, 20), text(value, 300), ...(found.length ? [found] : [])];
        }),
      })),
    })),
  };
}

function fail(text, values) { throw new Error(t(text, values)); }
function failNewer(text, values) { throw Object.assign(new Error(t(text, values)), { newer: true }); } // pede algo que este launcher não tem

/** O plugin com os textos no idioma em uso. O português é o do próprio plugin.json; o inglês vem do bloco "en", se houver. */
function localize(plugin) {
  const { en } = plugin;
  if (lang.language !== 'en' || !en) return plugin;
  return {
    ...plugin, name: en.name || plugin.name, description: en.description || plugin.description,
    ...(plugin.settings && { settings: plugin.settings.map((def) => {
      const own = en.settings?.[def.key];
      return own ? { ...def, label: own.label || def.label, help: own.help || def.help,
        ...(def.options && { options: def.options.map((o) => ({ ...o, label: own.options[o.value] || o.label })) }) } : def;
    }) }),
  };
}

/** O bloco "en" do plugin.json, só com textos e nos mesmos tamanhos dos outros. */
function readEnglish(en) {
  const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  const texts = (value, read) => Object.assign(Object.create(null), Object.fromEntries(Object.entries(value && typeof value === 'object' ? value : {}).map(([key, one]) => [key, read(one)])));
  return {
    name: text(en?.name, 60), description: text(en?.description, 300),
    settings: texts(en?.settings, (def) => ({ label: text(def?.label, 500), help: text(def?.help, 1000), options: texts(def?.options, (label) => text(label, 60)) })),
  };
}

function cleanSetting(def, value) {
  if (def.type === 'button') return null; // só avisa o plugin, não guarda nada
  if (def.type === 'boolean') return value === true;
  if (def.type === 'key') return KEY.test(value) ? value : '';
  if (def.type === 'delay') {
    const ms = Math.round(Number(value));
    return value !== '' && Number.isFinite(ms) ? Math.min(DELAY.max, Math.max(DELAY.min, ms)) : SETTING_DEFAULTS.delay;
  }
  // Até a 1.0.13, toda moldura do jogador tinha uma "-animada" sem arquivo: sem ela, vale a estática.
  if (def.type === 'choice') return [value, String(value).replace(/-animada$/, '')].find((one) => def.options.some((o) => o.value === one)) ?? def.options[0].value;
  if (def.type === 'text') return String(value ?? '').slice(0, 500);
  return (Array.isArray(value) ? value : []).map((v) => String(v).trim().slice(0, 200)).filter(Boolean).slice(0, 1000);
}

/** Nomes de mapa para sugerir: só o que o /join aceita, sem repetir. Pode ter a sala: "battleon-9999". */
function cleanMaps(list) {
  const maps = new Map();
  for (const map of (Array.isArray(list) ? list : []).slice(0, 5000)) {
    const name = String(map?.name ?? '').trim().toLowerCase();
    if (/^[a-z0-9]{1,40}(-[0-9]{1,6})?$/.test(name) && !maps.has(name)) maps.set(name, { name, title: String(map.title ?? '').slice(0, 80) });
  }
  return [...maps.values()];
}

/** Imagem na pasta do plugin, ou null se não existir ou for grande demais. */
function findImage(dir, name, max = MAX_IMAGE) {
  if (!IMAGE.test(name)) return null;
  const stat = fs.lstatSync(path.join(dir, name), { throwIfNoEntry: false });
  return stat?.isFile() && stat.size <= max ? { name, changed: Math.round(stat.mtimeMs) } : null;
}

/** Ícone do plugin, se houver: icon.svg ou icon.png, na pasta dele. */
const findIcon = (dir) => findImage(dir, 'icon.svg', MAX_ICON) ?? findImage(dir, 'icon.png', MAX_ICON);

/** Alternativas de uma opção "choice": [{ value, label, image }]. */
function readOptions(dir, key, def) {
  const options = (Array.isArray(def.options) ? def.options : []).slice(0, 50).map((o) => ({
    value: String(o?.value ?? '').slice(0, 60), label: String(o?.label ?? o?.value ?? '').slice(0, 60), image: findImage(dir, String(o?.image ?? '')),
  }));
  if (!options.length || options.some((o) => !o.value)) fail('A opção "{key}" precisa de "options", cada uma com "value".', { key });
  return options;
}

const imageUrl = (id, { name, changed }, place = 'plugin') => `${place}-image/${id}/${name}?${changed}`;

// Molduras do próprio jogador, em uma opção com "own": "nameplate". Ficam fora da pasta do plugin, que é trocada
// ao atualizar. ui/own-plate.js já entrega a imagem no tamanho certo e sem cobrir nada do jogo.
const OWN = 'minha:';
const OWN_SIZE = [1075, 520];
const OWN_MOVING = [645, 312]; // a animada, um PNG com vários quadros, é menor para pesar pouco
const MAX_OWN = 30;
const MAX_OWN_FILE = 16 * 1024 * 1024;
/** 'estatica', 'animada' ou null, se não for uma moldura preparada por ui/own-plate.js. */
function plateKind(data) {
  if (!(data instanceof Uint8Array) || data.length > MAX_OWN_FILE || data.length < 33) return null;
  const png = Buffer.from(data.buffer, data.byteOffset, data.length);
  if (png.subarray(0, 16).toString('hex') !== '89504e470d0a1a0a0000000d49484452') return null;
  const is = ([w, h]) => png.readUInt32BE(16) === w && png.readUInt32BE(20) === h;
  return is(OWN_SIZE) ? 'estatica' : is(OWN_MOVING) ? 'animada' : null;
}

function readManifest(dir) {
  const raw = JSON.parse(fs.readFileSync(path.join(dir, 'plugin.json'), 'utf8').replace(/^\uFEFF/, ''));
  const id = path.basename(dir);
  if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(id)) fail('O nome da pasta só pode ter letras minúsculas, números e hífen.');
  if (typeof raw.name !== 'string' || !raw.name.trim()) fail('Falta "name" no plugin.json.');
  const permissions = raw.permissions ?? [];
  if (!Array.isArray(permissions)) fail('"permissions" precisa ser uma lista.');
  for (const p of permissions) if (!Object.hasOwn(PERMISSIONS, p)) failNewer('Permissão desconhecida: {name}', { name: p });

  let main = null;
  if (raw.main != null) {
    main = path.resolve(dir, String(raw.main));
    if (!main.startsWith(dir + path.sep) || !fs.existsSync(main)) fail('Arquivo não encontrado: {name}', { name: raw.main });
    if (!fs.realpathSync(main).startsWith(fs.realpathSync(dir) + path.sep)) fail('"main" precisa ficar dentro da pasta do plugin.');
  }
  const settings = Object.entries(raw.settings ?? {}).map(([key, def]) => {
    if (!Object.hasOwn(SETTING_DEFAULTS, def?.type)) failNewer('Tipo inválido na opção "{key}".', { key });
    const options = def.type === 'choice' ? readOptions(dir, key, def) : null;
    return {
      key, type: def.type, ...(options && { options }), label: String(def.label ?? key), help: String(def.help ?? ''),
      suggest: def.type === 'list' && ['drops', 'items'].includes(def.suggest) ? def.suggest : null,
      ...(options && def.own === 'nameplate' && permissions.includes('nameplate') && { own: 'nameplate' }),
      ...(def.type === 'delay' ? DELAY : {}),
      ...(def.type === 'boolean' && def.quick === true && { quick: true }),
      default: cleanSetting(options ? { ...def, options } : def, def.default ?? SETTING_DEFAULTS[def.type]),
    };
  });
  if (!main) fail('Falta "main" no plugin.json.');
  return {
    id, main, settings, permissions, icon: findIcon(dir),
    name: raw.name.trim().slice(0, 60),
    description: String(raw.description ?? '').slice(0, 300),
    author: String(raw.author ?? '').slice(0, 60),
    version: String(raw.version ?? '').slice(0, 20),
    en: raw.en ? readEnglish(raw.en) : null,
  };
}

// O menu de plugins do próprio launcher, sobre o jogo: um botão flutuante, que abre uma barrinha com os ícones deles. As opções dele ficam junto das dos plugins, com este nome.
const TRAY = '#plugins';

class PluginManager extends EventEmitter {
  /** createHost(plugin) abre o ambiente isolado e devolve { send(event, data), close() }. */
  constructor({ dir, ownDir = null, config, bridge, state, createHost, wiki, wikiItems = null }) {
    super();
    Object.assign(this, { dir, ownDir, config, bridge, state, createHost, wiki, wikiItems });
    this.nameplates = false; // main.js liga quando dá para mostrar a moldura sobre o jogo
    this.plugins = new Map();
    this.hosts = new Map();
    this.suggested = new Map(); // id do plugin -> mapas para sugerir no /join
    this.skillTips = false; // main.js liga quando dá para esconder a descrição das skills
    this.tipless = new Set(); // plugins que a escondem
    this.text = null; // main.js põe a Translation aqui
    this.translating = null; // o plugin que está traduzindo
    this.plates = new Map(); // id do plugin -> { image, effects } da moldura da placa
    this.panels = new Map(); // id do plugin -> { title, rows } do menu sobre o jogo
    this.pages = new Map(); // id do plugin -> { title, tabs } da janela dele, com um botão sobre o jogo
    this.canPanel = false; // main.js liga quando dá para mostrar
    this.canTray = false; // idem, para o menu de plugins
    this.shownPage = null; // o plugin com a janela aberta
    state.on('event', (name, data) => this.#broadcast(name, data));
    // Várias mudanças juntas viram um aviso só.
    state.on('items', () => { this.itemsTimer ??= setTimeout(() => { this.itemsTimer = null; this.#broadcast('items', {}); }, 100); });
  }

  scan() {
    this.stopAll();
    this.plugins.clear();
    fs.mkdirSync(this.dir, { recursive: true });
    for (const entry of fs.readdirSync(this.dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (fs.existsSync(path.join(this.dir, entry.name, 'plugin.json'))) this.#read(entry.name);
    }
    for (const plugin of this.plugins.values()) if (this.isEnabled(plugin.id)) this.#start(plugin);
    this.emit('change');
  }

  #read(id) {
    try {
      this.plugins.set(id, readManifest(path.join(this.dir, id)));
    } catch (error) {
      this.plugins.set(id, { id, name: id, error: error.message });
    }
  }

  /** Copia um plugin novo para a pasta e o põe na lista, desligado, sem reiniciar os outros. */
  add(id, from) {
    const dir = path.join(this.dir, id);
    if (fs.existsSync(dir)) fail('já existe uma pasta com esse nome; clique nas duas setinhas, na aba Plugins');
    try {
      fs.cpSync(from, dir, { recursive: true });
    } catch (error) {
      fs.rmSync(dir, { recursive: true, force: true });
      throw error;
    }
    this.config.set(id, { ...this.config.get(id), enabled: false }); // as opções de antes continuam
    this.#read(id);
    this.emit('change');
  }

  /** Qual tradução está ligada, como "id@versão"; vazio se nenhuma. */
  get translation() { const one = [...this.plugins.values()].find((plugin) => plugin.permissions?.includes('translate') && this.isEnabled(plugin.id)); return one ? `${one.id}@${one.version}` : ''; }

  /** O jogador trocou o idioma: avisa os plugins ligados e lê de novo os que têm erro, para o texto dele mudar. */
  relanguage() {
    for (const { id, error } of [...this.plugins.values()]) if (error) this.#read(id);
    this.#broadcast('language', lang.language);
    this.emit('change');
  }

  #iconUrl(plugin) { return plugin?.icon ? `plugin-icon/${plugin.id}?${plugin.icon.changed}` : null; }

  /** Caminho do ícone, ou null. */
  iconFile(id) {
    const icon = this.plugins.get(id)?.icon;
    return icon ? path.join(this.dir, id, icon.name) : null;
  }

  /** Caminho de uma imagem da pasta do plugin, ou null. */
  imageFile(id, name) {
    return this.plugins.has(id) && findImage(path.join(this.dir, id), name) ? path.join(this.dir, id, name) : null;
  }

  /** Molduras que o jogador adicionou neste plugin: [{ name, changed }]. */
  #own(id) {
    let names = [];
    try { names = fs.readdirSync(path.join(this.ownDir, id)); } catch { /* nenhuma ainda */ }
    const order = (name) => name.replace(/\.png$/, ' ').replace('-animada ', '!'); // a animada logo depois da estática
    return names.filter((name) => name.endsWith('.png')).sort((a, b) => (order(a) < order(b) ? -1 : 1)).map((name) => findImage(path.join(this.ownDir, id), name, MAX_OWN_FILE)).filter(Boolean).slice(0, MAX_OWN);
  }

  /** A opção com as molduras do jogador no fim. */
  #withOwn(id, def) {
    if (!def.own) return def;
    const mine = this.#own(id).map((image) => {
      const name = image.name.slice(0, -4).replaceAll('-', ' ').replace(/^./, (first) => first.toUpperCase());
      const label = lang.language === 'en' ? name.replace(/ animada$/, ' (animated)') : name;
      return { value: OWN + image.name.slice(0, -4), label, image, own: true };
    });
    return { ...def, options: [...def.options, ...mine] };
  }

  ownFile(id, name) {
    return this.ownDir && this.plugins.has(id) && findImage(path.join(this.ownDir, id), name, MAX_OWN_FILE) ? path.join(this.ownDir, id, name) : null;
  }

  /** Guarda uma moldura do jogador e já a escolhe. */
  addOwn(id, name, png) {
    const def = this.plugins.get(id)?.settings?.find((s) => s.own);
    if (!def || !this.ownDir) fail('Este plugin não aceita molduras suas.');
    const kind = plateKind(png) ?? fail('Imagem inválida.');
    if (this.#own(id).length >= MAX_OWN) fail('Dá para ter até {max} molduras suas. Remova uma antes.', { max: MAX_OWN });
    const dir = path.join(this.ownDir, id);
    fs.mkdirSync(dir, { recursive: true });
    // "-animada" no fim é só da animada, e "-animated" vira a mesma coisa: com o mesmo nome, as duas versões ficam lado a lado.
    const base = name.replace(/\.[^.]*$/, '').normalize('NFD').replace(/[^a-z0-9]+/gi, (part) => (/^[\u0300-\u036f]+$/.test(part) ? '' : '-'))
      .toLowerCase().slice(0, 40).replace(/(-anima(da|ted))+-*$/, '').replace(/^-+|-+$/g, '') || 'moldura';
    const end = kind === 'animada' ? '-animada' : '';
    let file = base + end;
    for (let n = 2; fs.existsSync(path.join(dir, `${file}.png`)); n++) file = `${base}-${n}${end}`;
    fs.writeFileSync(path.join(dir, `${file}.png`), png);
    this.setSetting(id, def.key, OWN + file);
    this.emit('change');
  }

  /** Tira uma moldura do jogador; discard(arquivo) a manda para a lixeira. */
  async removeOwn(id, value, discard) {
    const def = this.plugins.get(id)?.settings?.find((s) => s.own);
    const option = def && this.#withOwn(id, def).options.find((o) => o.own && o.value === value);
    const file = option && this.ownFile(id, option.image.name);
    if (!file) return;
    const using = this.settings(id)[def.key] === value;
    await discard(file);
    if (using) this.setSetting(id, def.key, def.default);
    this.emit('change');
  }

  /** Moldura da placa do personagem: a do último plugin que pediu, ou null. */
  get nameplate() { return [...this.plates.values()].at(-1) ?? null; }

  /** Os menus sobre o jogo, um por plugin, sempre na mesma ordem. O plugin que tem uma janela ganha só o botão dela. O jogador os recolhe, e isso fica guardado. */
  get openPanels() {
    const buttons = [...this.pages].filter(([id]) => !this.panels.has(id)).map(([id, { title }]) => [id, { title, rows: [], button: true }]);
    const looks = [...this.panels, ...buttons].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, panel]) => {
      const { panelClosed, panelPinned, panelAt = null } = this.config.get(id);
      return { ...panel, id, open: !panel.button && panelClosed !== true, pinned: panelPinned === true, at: panelAt, icon: this.#iconUrl(this.plugins.get(id)) };
    });
    if (!this.hasTray) return looks;
    // No botão flutuante, os que têm janela não mostram ícone próprio na tela. Os que têm menu continuam nela, até o jogador esconder.
    return [this.#tray(), ...looks.filter(({ id, button }) => !this.inTray(id) || (!button && !this.#hidden(id)))];
  }

  /** O menu de plugins está na tela? O jogador pode escondê-lo. */
  get hasTray() { return this.canTray && this.plugins.size > 0 && this.trayOn; }

  get trayOn() { return this.config.get(TRAY).off !== true; }
  set trayOn(on) { this.config.set(TRAY, { ...this.config.get(TRAY), off: !on }); this.emit('panel'); this.emit('change'); }

  #needs(id, ...names) { return Boolean(this.plugins.get(id)?.permissions?.some((need) => names.includes(need))); }
  #quick(id) { return this.plugins.get(id)?.settings?.find((def) => def.quick); }

  /** Tem lugar no botão flutuante? Só os que têm algo para abrir ou uma chave rápida ("quick"). O jogador pode tirar. */
  canTap(id) { return this.#needs(id, 'panel', 'window') || Boolean(this.#quick(id)); }
  inTray(id) { return this.canTap(id) && this.config.get(id).tray !== false; }

  setInTray(id, on) {
    if (!this.canTap(id)) return;
    this.config.set(id, { ...this.config.get(id), tray: Boolean(on) });
    this.emit('change');
  }

  #hidden(id) { return this.config.get(id).panelHidden === true; }

  /** main.js diz de qual plugin é a janela aberta. */
  showPage(id) { if (this.shownPage !== id) { this.shownPage = id; this.emit('panel'); } }

  /** O clique em um ícone do botão flutuante: abre e fecha a janela, mostra e esconde o menu, ou muda a chave rápida. O plugin continua ligado. */
  tapTray(id) {
    if (!this.isEnabled(id)) return;
    if (this.panels.has(id)) { this.#setPanel(id, { panelHidden: !this.#hidden(id) }); return; }
    if (this.pages.has(id)) { this.togglePanel(id); return; }
    const def = this.#quick(id);
    if (def) { this.setSetting(id, def.key, !this.settings(id)[def.key]); this.emit('change'); }
  }

  /** A ordem da barrinha: a do jogador e, sem ela, primeiro os que abrem algo e depois os que têm chave. */
  #trayOrder() {
    const chosen = this.config.get(TRAY).order ?? [];
    const place = (id) => { const at = chosen.indexOf(id); return at < 0 ? chosen.length : at; };
    const opens = (id) => (this.#needs(id, 'panel', 'window') ? 0 : 1);
    return [...this.plugins.values()].map(localize).filter(({ id }) => this.canTap(id))
      .sort((a, b) => place(a.id) - place(b.id) || opens(a.id) - opens(b.id) || a.name.localeCompare(b.name));
  }

  /** O jogador arrastou um ícone. `ids` são os que estão na barrinha; os outros ficam no lugar em que estavam. */
  sortTray(ids) {
    const all = this.#trayOrder().map(({ id }) => id);
    const moved = [...new Set(Array.isArray(ids) ? ids : [])].filter((id) => all.includes(id));
    const next = [...moved];
    this.config.set(TRAY, { ...this.config.get(TRAY), order: all.map((id) => (moved.includes(id) ? next.shift() : id)) });
    this.emit('panel');
  }

  /** Só os plugins ligados, na ordem do jogador. */
  #tray() {
    const { panelClosed, panelAt = null } = this.config.get(TRAY);
    const apps = this.#trayOrder().filter(({ id }) => this.isEnabled(id) && this.inTray(id)).flatMap(({ id, name, settings }) => {
      const icon = this.#iconUrl(this.plugins.get(id));
      if (this.pages.has(id)) return [{ id, icon, name, opens: true, on: this.shownPage === id }];
      if (this.panels.has(id)) return [{ id, icon, name, opens: true, on: !this.#hidden(id) }];
      const def = settings.find((one) => one.quick);
      return def ? [{ id, icon, name: def.label, opens: false, on: this.settings(id)[def.key] }] : [];
    });
    return { id: TRAY, title: 'Plugins', rows: [], tray: apps, open: panelClosed === false, pinned: false, at: panelAt, icon: null };
  }

  #setPanel(id, change) {
    if (id !== TRAY && !this.panels.has(id) && !this.pages.has(id)) return;
    this.config.set(id, { ...this.config.get(id), ...change });
    this.emit('panel');
  }

  /** Preso, o menu não sai do lugar com o mouse. */
  pinPanel(id) { this.#setPanel(id, { panelPinned: this.config.get(id).panelPinned !== true }); }

  /** O jogador arrastou o menu: guarda o lugar, { x, y, right }, nas medidas do palco. */
  movePanel(id, at) { this.#setPanel(id, { panelAt: at }); }

  togglePanel(id) {
    if (id === TRAY) this.#setPanel(TRAY, { panelClosed: this.config.get(TRAY).panelClosed === false });
    else if (this.panels.has(id) && this.hasTray && this.inTray(id) && this.#hidden(id)) this.#setPanel(id, { panelHidden: false, panelClosed: false }); // pela tecla, com ele escondido
    else if (this.panels.has(id)) this.#setPanel(id, { panelClosed: this.config.get(id).panelClosed !== true });
    else if (this.pages.has(id)) this.emit('open-page', id);
  }

  /** A janela de um plugin, com os endereços das imagens, ou null. */
  page(id) {
    const page = this.pages.get(id);
    return page ? { id, ...page } : null;
  }

  /** Quantidades, lembrando o máximo de cada item: o jogo só o diz quando o item aparece. */
  #count(id, names) {
    const known = this.config.get(id).stacks ?? {};
    const news = {};
    const list = this.state.count(names).map((one) => {
      const key = one.name.trim().toLowerCase();
      if (one.max && known[key] !== one.max) news[key] = one.max;
      // O do jogo vale mais; a wiki, às vezes atrasada, só completa o que ele ainda não disse.
      return { ...one, max: one.max ?? known[key] ?? this.wikiItems?.max(one.name) ?? null };
    });
    if (Object.keys(news).length) this.config.set(id, { ...this.config.get(id), stacks: { ...known, ...news } });
    this.#askWiki(list.filter((one) => !one.max).map((one) => one.name));
    return list;
  }

  /** Pergunta à wiki o máximo destes itens. Espera um pouco: o jogador pode estar escrevendo o nome. */
  #askWiki(names) {
    if (!this.wikiItems) return;
    clearTimeout(this.wikiTimer);
    if (!names.length) return;
    this.wikiTimer = setTimeout(async () => { if ((await this.wikiItems.learn(names)).news) this.#broadcast('items', {}); }, 2500);
    this.wikiTimer.unref?.();
  }

  isEnabled(id) {
    const plugin = this.plugins.get(id);
    return !!plugin && !plugin.error && this.config.get(id).enabled === true;
  }

  settings(id) {
    const saved = this.config.get(id).settings ?? {};
    return Object.fromEntries((this.plugins.get(id)?.settings ?? []).map((one) => this.#withOwn(id, one)).map((def) =>
      [def.key, Object.hasOwn(saved, def.key) ? cleanSetting(def, saved[def.key]) : def.default]));
  }

  setEnabled(id, enabled) {
    const plugin = this.plugins.get(id);
    if (!plugin || plugin.error) return;
    this.config.set(id, { ...this.config.get(id), enabled: !!enabled });
    if (enabled) this.#start(plugin); else this.#stop(id);
    this.emit('change');
  }

  setSetting(id, key, value) {
    const def = this.plugins.get(id)?.settings?.find((s) => s.key === key);
    if (!def) return;
    if (def.type === 'button') { this.hosts.get(id)?.send('button', { setting: key }); return; }
    const settings = { ...this.settings(id), [key]: cleanSetting(this.#withOwn(id, def), value) };
    this.config.set(id, { ...this.config.get(id), settings });
    this.hosts.get(id)?.send('settings', settings);
    if (def.type === 'key') this.emit('keys');
    if (def.quick) this.emit('panel');
  }

  /** Espera escolhida no plugin; sem essa opção, vale a padrão da ponte. */
  #delay(id) {
    const def = this.plugins.get(id).settings.find((s) => s.type === 'delay');
    return def && this.settings(id)[def.key];
  }

  /** Teclas escolhidas nos plugins ligados. */
  keys() {
    const keys = new Set();
    for (const [id] of this.hosts) {
      const settings = this.settings(id);
      for (const def of this.plugins.get(id).settings) if (def.type === 'key' && settings[def.key]) keys.add(settings[def.key]);
    }
    return [...keys];
  }

  #dropLists() {
    return [...this.hosts.keys()].flatMap((id) => this.plugins.get(id).settings.filter((s) => s.suggest === 'drops').map((s) => ({ id, key: s.key })));
  }

  /** Algum plugin ligado tem uma lista de drops para completar? */
  get takesDrops() { return this.#dropLists().length > 0; }

  /** Põe o item nas listas de drops dos plugins ligados. */
  addDrop(name) {
    for (const { id, key } of this.#dropLists()) {
      const list = this.settings(id)[key];
      if (!list.some((item) => item.toLowerCase() === name.toLowerCase())) this.setSetting(id, key, [...list, name]);
    }
    this.emit('change');
  }

  #itemLists() {
    return [...this.hosts.keys()].flatMap((id) => this.plugins.get(id).settings.filter((s) => s.suggest === 'items').map((s) => ({ id, key: s.key })));
  }

  /** Algum plugin ligado acompanha itens do inventário? */
  get takesItems() { return this.#itemLists().length > 0; }

  hasItem(name) {
    return this.#itemLists().some(({ id, key }) => this.settings(id)[key].some((item) => item.trim().toLowerCase() === name.toLowerCase()));
  }

  /** Põe o item nas listas dos plugins ligados, ou tira, se já estiver. Devolve se ficou marcado. */
  toggleItem(name) {
    const add = !this.hasItem(name);
    for (const { id, key } of this.#itemLists()) {
      const others = this.settings(id)[key].filter((item) => item.trim().toLowerCase() !== name.toLowerCase());
      this.setSetting(id, key, add ? [...others, name] : others);
    }
    this.emit('change');
    return add;
  }

  /** Mapas que os plugins ligados sugerem. */
  maps() { return cleanMaps([...this.suggested.values()].flat()); }

  /** O jogador apertou uma tecla: avisa só os plugins que a escolheram. */
  press(key) {
    for (const [id, host] of this.hosts) {
      const settings = this.settings(id);
      for (const def of this.plugins.get(id).settings) if (def.type === 'key' && settings[def.key] === key) host.send('key', { setting: def.key });
    }
  }

  list() {
    return [...this.plugins.values()].map(localize).map((p) => ({
      id: p.id, name: p.name, icon: this.#iconUrl(p), error: p.error ?? null, description: p.description, author: p.author, version: p.version,
      permissions: (p.permissions ?? []).map((key) => t(PERMISSIONS[key])),
      enabled: this.isEnabled(p.id), tray: this.trayOn && this.canTray && this.canTap(p.id) ? this.inTray(p.id) : null,
      settings: (p.settings ?? []).map((one) => this.#withOwn(p.id, one)).map((def) => ({
        ...def, value: this.settings(p.id)[def.key],
        ...(def.options && { options: def.options.map((o) => ({ ...o, image: o.image && imageUrl(p.id, o.image, o.own ? 'own' : 'plugin') })) }),
      })),
    }));
  }

  /** Pedido vindo de um plugin. */
  async call(id, method, arg) {
    const plugin = this.plugins.get(id);
    if (!plugin || !this.hosts.has(id)) fail('Plugin desligado.');
    const need = (p) => plugin.permissions.includes(p) || fail('O plugin não pediu a permissão "{name}".', { name: p });
    switch (method) {
      case 'settings': return this.settings(id);
      case 'language': return lang.language;
      case 'notify': this.emit('notify', { plugin: localize(plugin).name, text: String(arg).slice(0, 200) }); return true;
      case 'drops.list': need('drops'); return this.state.dropList();
      case 'drops.accept': need('drops'); await this.bridge.acceptDrop(Number(arg), this.#delay(id)); return true;
      case 'quests.list': need('quests'); return [...this.state.active].map((q) => this.state.quest(q)).filter(Boolean);
      case 'quests.complete': need('quests'); await this.bridge.completeQuest(Number(arg), this.#delay(id)); return true;
      case 'maps.suggest': need('maps'); this.suggested.set(id, cleanMaps(arg)); this.emit('maps'); return this.suggested.get(id).length;
      case 'maps.found': need('maps'); return this.wiki.found();
      case 'maps.update': need('maps'); return this.wiki.update((Array.isArray(arg) ? arg : []).map(String));
      case 'nameplate.show': {
        need('nameplate');
        const name = String(arg?.image);
        const mine = name.startsWith(OWN); // "minha:nome": uma moldura do jogador
        const image = (mine ? this.#own(id).find((one) => one.name === `${name.slice(OWN.length)}.png`) : findImage(path.join(this.dir, id), name)) ?? fail('Imagem não encontrada: {name}', { name: arg?.image });
        this.plates.delete(id); // volta para o fim: vale a última
        this.plates.set(id, { image: imageUrl(id, image, mine ? 'own' : 'plugin'), effects: cleanEffects(arg.effects) });
        this.emit('nameplate');
        return this.nameplates; // false: este computador não mostra a moldura
      }
      case 'skills.hideTips':
        need('skills');
        if (arg) this.tipless.add(id); else this.tipless.delete(id);
        this.emit('skills');
        return this.skillTips; // false: este computador não consegue
      case 'translate.start':
        need('translate');
        if (!this.text || this.translating && this.translating !== id) return false; // um por vez
        this.text.start(path.join(this.dir, id), { quests: arg?.quests !== false, scenes: arg?.scenes !== false });
        this.translating = id;
        return true;
      case 'items.count': need('items'); return this.#count(id, (Array.isArray(arg) ? arg : []).slice(0, 200).map((name) => String(name).slice(0, 200)));
      case 'items.update': {
        need('items');
        if (!this.wikiItems) throw new Error(t('a busca na wiki não está disponível'));
        const names = (Array.isArray(arg) ? arg : []).slice(0, 200).map((name) => String(name).slice(0, 200));
        const { missing, failed } = await this.wikiItems.learn(names, { again: true });
        if (names.length && failed === names.length) throw new Error(t('sem resposta da wiki'));
        this.#broadcast('items', {});
        return { missing, failed };
      }
      case 'panel.show':
        need('panel');
        this.panels.set(id, cleanPanel(arg));
        this.emit('panel');
        return this.canPanel; // false: este computador não mostra o menu
      case 'panel.toggle': need('panel'); this.togglePanel(id); return true;
      case 'window.show':
        need('window');
        this.pages.set(id, cleanPage(arg, (name) => { const image = findImage(path.join(this.dir, id), name); return image && imageUrl(id, image); }));
        this.emit('panel');
        this.emit('page', id);
        return this.canPanel; // false: este computador não mostra o botão
      case 'window.toggle': need('window'); if (this.pages.has(id)) this.emit('open-page', id); return true;
      case 'window.hide': need('window'); if (this.pages.delete(id)) { this.emit('panel'); this.emit('page', id); } return true;
      case 'panel.hide': need('panel'); if (this.panels.delete(id)) this.emit('panel'); return true;
      case 'nameplate.hide': need('nameplate'); if (this.plates.delete(id)) this.emit('nameplate'); return true;
      default: return fail('Função desconhecida: {name}', { name: method });
    }
  }

  #broadcast(name, data) {
    if (!Object.hasOwn(EVENT_PERMISSION, name)) return;
    const need = EVENT_PERMISSION[name];
    for (const [id, host] of this.hosts) {
      if (!need || this.plugins.get(id).permissions.includes(need)) host.send(name, data);
    }
  }

  #start(plugin) {
    if (plugin.main && !this.hosts.has(plugin.id)) this.hosts.set(plugin.id, this.createHost(plugin));
  }

  #stop(id) {
    this.hosts.get(id)?.close();
    this.hosts.delete(id);
    if (this.suggested.delete(id)) this.emit('maps');
    if (this.plates.delete(id)) this.emit('nameplate');
    if (this.tipless.delete(id)) this.emit('skills');
    if (this.translating === id) { this.translating = null; this.text?.stop(); }
    if (this.panels.delete(id)) this.emit('panel');
    if (this.pages.delete(id)) { this.emit('panel'); this.emit('page', id); }
  }

  stopAll() { for (const id of [...this.hosts.keys()]) this.#stop(id); }
}

module.exports = { TRAY, PERMISSIONS, PluginManager, readManifest, localize, cleanMaps };
