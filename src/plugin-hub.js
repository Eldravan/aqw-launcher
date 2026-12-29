'use strict';
// O hub dentro do launcher: mostra os plugins publicados e baixa só o que o jogador escolher.
// A lista usa apenas o plugin.json e o ícone de cada um, lidos do código da versão publicada.
// O zip só é baixado e conferido no clique, em uma pasta à parte, e então vai para a de plugins.
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { explain, fetchRelease, isVersion } = require('./updater');
const { download, unpack } = require('./plugin-updater');
const { PERMISSIONS, localize, readManifest } = require('./plugins');
const { t } = require('../ui/lang');

const SOURCE = 'https://raw.githubusercontent.com/Eldravan/aqw-launcher';
const NAME = /^([a-z0-9][a-z0-9-]{0,40})\.zip$/;
const ALL = 'todos-os-plugins.zip'; // junta os outros
const MAX_INFO = 200 * 1024;
const NEWER = 'Precisa de um Doomgate mais novo. Atualize na aba Launcher.';

class PluginHub extends EventEmitter {
  /** plugins: o PluginManager. temp: pasta própria, onde o escolhido é conferido. */
  constructor({ plugins, temp, fetch }) {
    super();
    Object.assign(this, { plugins, temp, fetch });
    this.assets = new Map(); // id -> arquivo publicado
    this.icons = new Map(); // id -> SVG
    this.state = { step: 'idle', items: [] };
  }

  #set(state) { this.state = { ...this.state, ...state }; this.emit('change'); }
  #change(id, change) { this.#set({ items: this.state.items.map((item) => (item.id === id ? { ...item, ...change } : item)) }); }

  /** Procura no GitHub. Sem `again`, só se a lista ainda não estiver pronta. */
  async load(again = false) {
    if (this.state.step === 'working' || this.state.items.some((item) => item.working) || (!again && this.state.step === 'done')) return;
    this.#set({ step: 'working', text: '' });
    try {
      const { assets = [], tag_name: tag } = await fetchRelease(this.fetch);
      if (!isVersion(tag)) throw new Error(t('o GitHub respondeu em um formato diferente'));
      this.assets = new Map(assets.filter((a) => NAME.test(a.name) && a.name !== ALL).map((a) => [a.name.match(NAME)[1], a]));
      this.icons.clear();
      this.#set({ step: 'done', items: await Promise.all([...this.assets.keys()].map((id) => this.#describe(id, `${SOURCE}/${tag}/plugins/${id}`))) });
    } catch (error) {
      this.#set({ step: 'error', text: t('Não deu para abrir o hub: {why}.', { why: explain(error) }) });
    }
  }

  /** O estado no idioma em uso, para a tela. */
  view() {
    const items = this.state.items.map((item) => ({ ...localize(item), permissions: item.permissions.map((p) => t(p)),
      ...(item.error && { error: t(item.error) }), ...(item.problem && { problem: t(item.problem) }) }));
    return { ...this.state, items };
  }

  async #read(url) {
    const response = await this.fetch(url, { signal: AbortSignal.timeout(20000) });
    const data = response.ok ? Buffer.from(await response.arrayBuffer()) : null;
    if (!data || data.length > MAX_INFO) throw new Error('sem informações');
    return data;
  }

  /** O que a lista mostra. Sem as informações, fica só o nome da pasta, e ainda dá para baixar. */
  async #describe(id, base) {
    const [info, icon] = await Promise.allSettled([this.#read(`${base}/plugin.json`), this.#read(`${base}/icon.svg`)]);
    if (icon.status === 'fulfilled') this.icons.set(id, icon.value);
    let raw = {};
    try { raw = JSON.parse(info.value.toString('utf8').replace(/^\uFEFF/, '')) ?? {}; } catch { /* fica só o nome */ }
    const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
    const asks = Array.isArray(raw.permissions) ? raw.permissions : [];
    return {
      id, name: text(raw.name, 60) || id, description: text(raw.description, 300), en: { name: text(raw.en?.name, 60), description: text(raw.en?.description, 300) }, version: text(raw.version, 20),
      icon: this.icons.has(id) ? `hub-icon/${id}` : null, permissions: asks.map((p) => PERMISSIONS[p]).filter(Boolean),
      ...(asks.some((p) => !Object.hasOwn(PERMISSIONS, p)) ? { error: NEWER } : {}),
    };
  }

  /** Baixa só este plugin e o põe na pasta, desligado: quem liga é o jogador. Devolve o nome, ou null se não deu. */
  async install(id) {
    const item = this.state.items.find((one) => one.id === id);
    if (!item || item.error || item.working || this.state.step === 'working' || this.plugins.plugins.has(id)) return null;
    const fresh = path.join(this.temp, id);
    this.#change(id, { working: true, problem: null });
    try {
      unpack(await download(this.fetch, this.assets.get(id)), fresh);
      const { name } = localize(readManifest(fresh)); // recusa um plugin que não abriria
      this.plugins.add(id, fresh);
      this.#change(id, { working: false });
      return name;
    } catch (error) {
      this.#change(id, { working: false, problem: error.newer ? NEWER : t('Não deu para baixar: {why}.', { why: explain(error) }) });
      return null;
    } finally { fs.rmSync(fresh, { recursive: true, force: true, maxRetries: 3 }); }
  }
}

module.exports = { PluginHub };
