'use strict';
// Descobre, valida e executa plugins. Cada um roda em uma janela oculta e
// isolada: sem Node, sem arquivos, sem internet, só com a API "aqw".
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const PERMISSIONS = {
  drops: 'Ver e aceitar drops',
  quests: 'Ver e completar quests',
  chat: 'Ler o chat',
  maps: 'Sugerir mapas quando você escreve /join',
  nameplate: 'Pôr uma moldura na placa do seu personagem',
  skills: 'Esconder a descrição das skills',
};
const EVENT_PERMISSION = {
  drop: 'drops', 'drop:result': 'drops', 'drop:free': 'drops',
  'quest:accepted': 'quests', 'quest:ready': 'quests', 'quest:result': 'quests',
  chat: 'chat', map: null,
};
const SETTING_DEFAULTS = { boolean: false, text: '', list: [], key: '', delay: 1000, choice: '', button: null };
// Limites da espera, em ms. Abaixo de 400 o próprio jogo já não coleta mais rápido.
const DELAY = { min: 400, max: 60000 };
const MAX_ICON = 200 * 1024;
const MAX_IMAGE = 1024 * 1024; // as outras imagens do plugin
const IMAGE = /^[a-z0-9][a-z0-9-]{0,60}\.(svg|png)$/; // imagem na pasta do plugin
// Efeitos da moldura, desenhados por ui/nameplate.js. As medidas são as do palco, no canto de 215x104.
const EFFECTS = ['pulse', 'shine', 'embers'];
function cleanEffects(list) {
  const number = (value, min, max, fallback) => (Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback);
  return (Array.isArray(list) ? list : []).filter((one) => EFFECTS.includes(one?.type)).slice(0, 8).map(({ type, x, y, size, color }) => ({
    type, x: number(x, 0, 215, 0), y: number(y, 0, 104, 0), size: number(size, 1, 30, 6),
    color: /^#[0-9a-f]{6}$/i.test(color) ? color : '#ffffff',
  }));
}
// Só teclas que não atrapalham quem está escrevendo no chat.
const KEY = /^(F([1-9]|10)|(Ctrl|Alt)\+[A-Z0-9])$/;

function fail(message) { throw new Error(message); }

function cleanSetting(def, value) {
  if (def.type === 'button') return null; // só avisa o plugin, não guarda nada
  if (def.type === 'boolean') return value === true;
  if (def.type === 'key') return KEY.test(value) ? value : '';
  if (def.type === 'delay') {
    const ms = Math.round(Number(value));
    return value !== '' && Number.isFinite(ms) ? Math.min(DELAY.max, Math.max(DELAY.min, ms)) : SETTING_DEFAULTS.delay;
  }
  if (def.type === 'choice') return def.options.some((o) => o.value === value) ? value : def.options[0].value;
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
  if (!options.length || options.some((o) => !o.value)) fail(`A opção "${key}" precisa de "options", cada uma com "value".`);
  return options;
}

const imageUrl = (id, { name, changed }) => `plugin-image/${id}/${name}?${changed}`;

function readManifest(dir) {
  const raw = JSON.parse(fs.readFileSync(path.join(dir, 'plugin.json'), 'utf8').replace(/^\uFEFF/, ''));
  const id = path.basename(dir);
  if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(id)) fail('O nome da pasta só pode ter letras minúsculas, números e hífen.');
  if (typeof raw.name !== 'string' || !raw.name.trim()) fail('Falta "name" no plugin.json.');
  const permissions = raw.permissions ?? [];
  if (!Array.isArray(permissions)) fail('"permissions" precisa ser uma lista.');
  for (const p of permissions) if (!Object.hasOwn(PERMISSIONS, p)) fail(`Permissão desconhecida: ${p}`);

  let main = null;
  if (raw.main != null) {
    main = path.resolve(dir, String(raw.main));
    if (!main.startsWith(dir + path.sep) || !fs.existsSync(main)) fail(`Arquivo não encontrado: ${raw.main}`);
    if (!fs.realpathSync(main).startsWith(fs.realpathSync(dir) + path.sep)) fail('"main" precisa ficar dentro da pasta do plugin.');
  }
  const settings = Object.entries(raw.settings ?? {}).map(([key, def]) => {
    if (!Object.hasOwn(SETTING_DEFAULTS, def?.type)) fail(`Tipo inválido na opção "${key}".`);
    const options = def.type === 'choice' ? readOptions(dir, key, def) : null;
    return {
      key, type: def.type, ...(options && { options }), label: String(def.label ?? key), help: String(def.help ?? ''),
      suggest: def.type === 'list' && def.suggest === 'drops' ? 'drops' : null,
      ...(def.type === 'delay' ? DELAY : {}),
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
  };
}

class PluginManager extends EventEmitter {
  /** createHost(plugin) abre o ambiente isolado e devolve { send(event, data), close() }. */
  constructor({ dir, config, bridge, state, createHost, wiki }) {
    super();
    Object.assign(this, { dir, config, bridge, state, createHost, wiki });
    this.nameplates = false; // main.js liga quando dá para mostrar a moldura sobre o jogo
    this.plugins = new Map();
    this.hosts = new Map();
    this.suggested = new Map(); // id do plugin -> mapas para sugerir no /join
    this.skillTips = false; // main.js liga quando dá para esconder a descrição das skills
    this.tipless = new Set(); // plugins que a escondem
    this.plates = new Map(); // id do plugin -> { image, effects } da moldura da placa
    state.on('event', (name, data) => this.#broadcast(name, data));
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

  /** Caminho do ícone, ou null. */
  iconFile(id) {
    const icon = this.plugins.get(id)?.icon;
    return icon ? path.join(this.dir, id, icon.name) : null;
  }

  /** Caminho de uma imagem da pasta do plugin, ou null. */
  imageFile(id, name) {
    return this.plugins.has(id) && findImage(path.join(this.dir, id), name) ? path.join(this.dir, id, name) : null;
  }

  /** Moldura da placa do personagem: a do último plugin que pediu, ou null. */
  get nameplate() { return [...this.plates.values()].at(-1) ?? null; }

  isEnabled(id) {
    const plugin = this.plugins.get(id);
    return !!plugin && !plugin.error && this.config.get(id).enabled === true;
  }

  settings(id) {
    const saved = this.config.get(id).settings ?? {};
    return Object.fromEntries((this.plugins.get(id)?.settings ?? []).map((def) =>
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
    const settings = { ...this.settings(id), [key]: cleanSetting(def, value) };
    this.config.set(id, { ...this.config.get(id), settings });
    this.hosts.get(id)?.send('settings', settings);
    if (def.type === 'key') this.emit('keys');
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
    return [...this.plugins.values()].map((p) => ({
      id: p.id, name: p.name, icon: p.icon ? `plugin-icon/${p.id}?${p.icon.changed}` : null, error: p.error ?? null, description: p.description, author: p.author, version: p.version,
      permissions: (p.permissions ?? []).map((key) => PERMISSIONS[key]),
      enabled: this.isEnabled(p.id),
      settings: (p.settings ?? []).map((def) => ({
        ...def, value: this.settings(p.id)[def.key],
        ...(def.options && { options: def.options.map((o) => ({ ...o, image: o.image && imageUrl(p.id, o.image) })) }),
      })),
    }));
  }

  /** Pedido vindo de um plugin. */
  async call(id, method, arg) {
    const plugin = this.plugins.get(id);
    if (!plugin || !this.hosts.has(id)) fail('Plugin desligado.');
    const need = (p) => plugin.permissions.includes(p) || fail(`O plugin não pediu a permissão "${p}".`);
    switch (method) {
      case 'settings': return this.settings(id);
      case 'notify': this.emit('notify', { plugin: plugin.name, text: String(arg).slice(0, 200) }); return true;
      case 'drops.list': need('drops'); return this.state.dropList();
      case 'drops.accept': need('drops'); await this.bridge.acceptDrop(Number(arg), this.#delay(id)); return true;
      case 'quests.list': need('quests'); return [...this.state.active].map((q) => this.state.quest(q)).filter(Boolean);
      case 'quests.complete': need('quests'); await this.bridge.completeQuest(Number(arg), this.#delay(id)); return true;
      case 'maps.suggest': need('maps'); this.suggested.set(id, cleanMaps(arg)); this.emit('maps'); return this.suggested.get(id).length;
      case 'maps.found': need('maps'); return this.wiki.found();
      case 'maps.update': need('maps'); return this.wiki.update((Array.isArray(arg) ? arg : []).map(String));
      case 'nameplate.show': {
        need('nameplate');
        const image = findImage(path.join(this.dir, id), String(arg?.image)) ?? fail(`Imagem não encontrada: ${arg?.image}`);
        this.plates.delete(id); // volta para o fim: vale a última
        this.plates.set(id, { image: imageUrl(id, image), effects: cleanEffects(arg.effects) });
        this.emit('nameplate');
        return this.nameplates; // false: este computador não mostra a moldura
      }
      case 'skills.hideTips':
        need('skills');
        if (arg) this.tipless.add(id); else this.tipless.delete(id);
        this.emit('skills');
        return this.skillTips; // false: este computador não consegue
      case 'nameplate.hide': need('nameplate'); if (this.plates.delete(id)) this.emit('nameplate'); return true;
      default: return fail(`Função desconhecida: ${method}`);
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
  }

  stopAll() { for (const id of [...this.hosts.keys()]) this.#stop(id); }
}

module.exports = { PERMISSIONS, PluginManager, readManifest, cleanMaps };
