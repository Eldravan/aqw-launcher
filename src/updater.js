'use strict';
// Atualiza o launcher instalado, quando o jogador pede: procura a versão mais recente no
// GitHub, baixa o instalador, confere com o SHA-256 que o GitHub informa e só então o abre.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const lang = require('../ui/lang');

const { t } = lang;

const LATEST = 'https://api.github.com/repos/Eldravan/aqw-launcher/releases/latest';
// A mesma resposta, em um arquivo publicado com cada versão (tools/versao.js). Baixar não entra no limite de 60 buscas
// por hora que o GitHub dá a cada internet; a busca acima fica de reserva.
const LIST = 'https://github.com/Eldravan/aqw-launcher/releases/latest/download/versao.json';
const DOWNLOADS = 'https://github.com/Eldravan/aqw-launcher/releases/download/';
const MAX_SIZE = 500 * 1024 * 1024;
const MAX_CODE = 20 * 1024 * 1024;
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
  try {
    const response = await fetch(LIST, { signal: AbortSignal.timeout(10000) });
    const list = response.ok ? await response.json() : null;
    if (isVersion(list?.tag_name) && Array.isArray(list.assets)) return list;
  } catch { /* sem o arquivo, ou ilegível: pergunta ao GitHub */ }
  const response = await fetch(LATEST, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'AQW-Launcher' }, signal: AbortSignal.timeout(20000) });
  if (response.status === 403 || response.status === 429) {
    const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
    const when = reset > Date.now() ? t('depois das {time}', { time: new Date(reset + 60000).toLocaleTimeString(lang.locale, { hour: '2-digit', minute: '2-digit' }) }) : t('mais tarde');
    throw new Error(t('o GitHub limita quantas buscas cada internet faz por hora; tente de novo {when}', { when }));
  }
  if (!response.ok) throw new Error(t('o GitHub respondeu {status}', response));
  return response.json();
}

/** O erro em palavras simples. */
function explain(error) {
  const offline = error.name === 'TimeoutError' || error.name === 'AbortError' || error.message === 'fetch failed' || error.message === 'terminated';
  return offline ? t('a conexão falhou') : error.message;
}

/** O arquivo publicado com esse nome, se der para conferir: { url, size, sha256 }. */
function findAsset(release, name, max) {
  const asset = (release.assets ?? []).find((a) => a.name === name);
  const sha256 = asset?.digest?.match(/^sha256:([0-9a-f]{64})$/)?.[1];
  const ok = sha256 && asset.browser_download_url.startsWith(DOWNLOADS) && asset.size > 0 && asset.size <= max;
  return ok ? { url: asset.browser_download_url, size: asset.size, sha256 } : null;
}

/**
 * Dados da versão publicada: { version, url, size, sha256, code }. `code` é só o nosso código, para
 * a atualização leve, e só existe se foi feito para o mesmo Electron do programa instalado.
 */
function readRelease(release, electron) {
  const version = numbers(release?.tag_name)?.join('.');
  if (!version) throw new Error(t('o GitHub respondeu em um formato diferente'));
  const code = electron ? findAsset(release, `AQW-Launcher-${version}-codigo-electron-${electron}.asar`, MAX_CODE) : null;
  return { version, ...findAsset(release, `AQW-Launcher-${version}-instalador.exe`, MAX_SIZE), ...(code ? { code } : {}) };
}

class Updater extends EventEmitter {
  /** canInstall: só no Windows, com o launcher instalado. run(arquivo) abre o instalador e fecha o
   * launcher. light { dir, electron } e restart(): onde guardar o código da atualização leve, e abrir de novo. */
  constructor({ version, dir, canInstall, fetch, run, light = null, restart }) {
    super();
    Object.assign(this, { version, dir, canInstall, fetch, run, light, restart, release: null, busy: false });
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
      const release = readRelease(await fetchRelease(this.fetch), this.light?.electron);
      if (!isNewer(release.version, this.version)) { this.#set({ step: 'current' }); return; }
      // Se o código desta versão já foi baixado e não abriu aqui, vai pelo instalador.
      if (release.code && require('./light').failed(this.light.dir, release.version, this.version)) delete release.code;
      this.release = release;
      this.#set({ step: 'found', version: release.version, install: Boolean(this.canInstall && (release.code || release.url)), light: Boolean(release.code) });
    });
  }

  install() {
    return this.#work(async () => {
      const { release } = this;
      if (!this.canInstall || !(release?.code || release?.url)) return;
      const { version } = release;
      this.#set({ step: 'downloading', version, percent: 0 });
      const { code } = release;
      const file = path.join(this.dir, code ? 'codigo.novo' : `AQW-Launcher-${version}-instalador.exe`);
      try {
        await this.#download(code ?? release, file, (percent) => this.#set({ step: 'downloading', version, percent }));
        this.#set({ step: 'installing', version });
        if (code) {
          require('./light').save(this.light.dir, { version, electron: this.light.electron, sha256: code.sha256 }, fs.readFileSync(file));
          await this.restart();
        } else await this.run(file);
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
      if (!response.ok) throw new Error(t('o GitHub respondeu {status}', response));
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
      if (got !== size || hash.digest('hex') !== sha256) throw new Error(t('o arquivo baixado não confere com o do GitHub, e nada foi instalado'));
    } finally {
      clearTimeout(timer);
      await out.close();
    }
  }
}

module.exports = { DOWNLOADS, Updater, explain, fetchRelease, isNewer, isVersion, readRelease };
