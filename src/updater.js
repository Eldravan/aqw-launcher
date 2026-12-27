'use strict';
// Atualiza o launcher instalado, quando o jogador pede: procura a versão mais recente no
// GitHub, baixa o instalador, confere com o SHA-256 que o GitHub informa e só então o abre.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const LATEST = 'https://api.github.com/repos/Eldravan/aqw-launcher/releases/latest';
const DOWNLOADS = 'https://github.com/Eldravan/aqw-launcher/releases/download/';
const MAX_SIZE = 500 * 1024 * 1024;
const STALL = 30000; // ms sem receber nada

const numbers = (version) => String(version).match(/^v?(\d+)\.(\d+)\.(\d+)$/)?.slice(1).map(Number) ?? null;

const isVersion = (version) => numbers(version) !== null;

/** A versão a é mais nova que a b? */
function isNewer(a, b) {
  const [x, y] = [numbers(a), numbers(b)];
  if (!x || !y) return false;
  const at = x.findIndex((n, i) => n !== y[i]);
  return at !== -1 && x[at] > y[at];
}

/** A versão mais recente, como o GitHub responde. */
async function fetchRelease(fetch) {
  const response = await fetch(LATEST, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'AQW-Launcher' }, signal: AbortSignal.timeout(20000) });
  if (response.status === 403 || response.status === 429) throw new Error('muitas buscas seguidas; tente de novo mais tarde');
  if (!response.ok) throw new Error(`o GitHub respondeu ${response.status}`);
  return response.json();
}

/** O erro em palavras simples. */
function explain(error) {
  const offline = error.name === 'TimeoutError' || error.name === 'AbortError' || error.message === 'fetch failed' || error.message === 'terminated';
  return offline ? 'a conexão falhou' : error.message;
}

/** Dados da versão publicada: { version, url, size, sha256 }. */
function readRelease(release) {
  const version = numbers(release?.tag_name)?.join('.');
  if (!version) throw new Error('o GitHub respondeu em um formato diferente');
  const asset = (release.assets ?? []).find((a) => a.name === `AQW-Launcher-${version}-instalador.exe`);
  const sha256 = asset?.digest?.match(/^sha256:([0-9a-f]{64})$/)?.[1];
  const ok = sha256 && asset.browser_download_url.startsWith(DOWNLOADS) && asset.size > 0 && asset.size <= MAX_SIZE;
  return { version, ...(ok ? { url: asset.browser_download_url, size: asset.size, sha256 } : {}) };
}

class Updater extends EventEmitter {
  /** canInstall: só no Windows, com o launcher instalado. run(arquivo) abre o instalador e fecha o launcher. */
  constructor({ version, dir, canInstall, fetch, run }) {
    super();
    Object.assign(this, { version, dir, canInstall, fetch, run, release: null, busy: false });
    this.state = { step: 'idle' };
    this.#clean();
    setTimeout(() => { if (!this.busy) this.#clean(); }, 20000).unref(); // logo após atualizar, ele ainda está aberto
  }

  /** Apaga o instalador baixado; se ele estiver em uso, fica para a próxima. */
  #clean() {
    try { fs.rmSync(this.dir, { recursive: true, force: true }); } catch { /* em uso */ }
  }

  #set(state) { this.state = state; this.emit('change'); }

  async #work(job) {
    if (this.busy) return;
    this.busy = true;
    try { await job(); }
    catch (error) { this.#set({ step: 'error', text: explain(error) }); }
    finally { this.busy = false; }
  }

  check() {
    return this.#work(async () => {
      this.release = null;
      this.#set({ step: 'checking' });
      const release = readRelease(await fetchRelease(this.fetch));
      if (!isNewer(release.version, this.version)) { this.#set({ step: 'current' }); return; }
      this.release = release;
      this.#set({ step: 'found', version: release.version, install: Boolean(this.canInstall && release.url) });
    });
  }

  install() {
    return this.#work(async () => {
      const { release } = this;
      if (!this.canInstall || !release?.url) return;
      const { version } = release;
      this.#set({ step: 'downloading', version, percent: 0 });
      const file = path.join(this.dir, `AQW-Launcher-${version}-instalador.exe`);
      try {
        await this.#download(release, file, (percent) => this.#set({ step: 'downloading', version, percent }));
        this.#set({ step: 'installing', version });
        await this.run(file);
      } catch (error) {
        this.#clean();
        throw error;
      }
    });
  }

  async #download({ url, size, sha256 }, file, progress) {
    fs.mkdirSync(this.dir, { recursive: true });
    const stop = new AbortController();
    let timer = setTimeout(() => stop.abort(), STALL);
    const out = await fs.promises.open(file, 'w');
    try {
      const response = await this.fetch(url, { signal: stop.signal });
      if (!response.ok) throw new Error(`o GitHub respondeu ${response.status}`);
      const hash = crypto.createHash('sha256');
      let got = 0;
      let shown = 0;
      for await (const chunk of response.body) {
        clearTimeout(timer);
        timer = setTimeout(() => stop.abort(), STALL);
        got += chunk.length;
        if (got > size) break;
        hash.update(chunk);
        await out.writeFile(chunk);
        const percent = Math.floor((got / size) * 100);
        if (percent !== shown) { shown = percent; progress(percent); }
      }
      if (got !== size || hash.digest('hex') !== sha256) throw new Error('o arquivo baixado não confere com o do GitHub, e nada foi instalado');
    } finally {
      clearTimeout(timer);
      await out.close();
    }
  }
}

module.exports = { DOWNLOADS, Updater, explain, fetchRelease, isNewer, isVersion, readRelease };
