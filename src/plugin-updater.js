'use strict';
// Atualiza os plugins do jogador, quando ele pede: baixa do GitHub o zip de cada um que também
// está no hub, confere com o SHA-256 informado e troca a pasta se a versão for mais nova.
// As opções ficam no config.json, fora da pasta. A versão trocada fica guardada em `backup`.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { EventEmitter } = require('node:events');
const { DOWNLOADS, explain, fetchRelease, isNewer, isVersion } = require('./updater');
const { PERMISSIONS, localize, readManifest } = require('./plugins');
const { t } = require('../ui/lang');

const MAX_ZIP = 5 * 1024 * 1024;
const MAX_FILES = 200;
const MAX_CONTENT = 20 * 1024 * 1024;

/** Arquivos de um zip simples: [{ name, data }]. Recusa nomes que sairiam da pasta. */
function unzip(zip) {
  const bad = () => { throw new Error(t('o zip está com problema')); };
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) bad();
  const count = zip.readUInt16LE(end + 10);
  if (count > MAX_FILES) bad();
  const files = [];
  let at = zip.readUInt32LE(end + 16);
  let left = MAX_CONTENT;
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(at) !== 0x02014b50) bad();
    const method = zip.readUInt16LE(at + 10);
    const [packed, size] = [zip.readUInt32LE(at + 20), zip.readUInt32LE(at + 24)];
    const [nameLength, extra, comment] = [28, 30, 32].map((offset) => zip.readUInt16LE(at + offset));
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extra + comment;
    if (name.endsWith('/')) continue;
    if (!/^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(name) || (left -= size) < 0) bad();
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const raw = zip.subarray(start, start + packed);
    const data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, size) }) : bad();
    if (data.length !== size) bad();
    files.push({ name, data });
  }
  return files;
}

/** Baixa o zip de um plugin publicado, confere com o SHA-256 do GitHub e devolve os arquivos dele. */
async function download(fetch, { browser_download_url: url, size, digest }) {
  if (!String(url).startsWith(DOWNLOADS) || !/^sha256:[0-9a-f]{64}$/.test(digest) || !(size > 0 && size <= MAX_ZIP)) throw new Error(t('o GitHub respondeu em um formato diferente'));
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(t('o GitHub respondeu {status}', response));
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length !== size || `sha256:${crypto.createHash('sha256').update(data).digest('hex')}` !== digest) throw new Error(t('o arquivo baixado não confere com o do GitHub'));
  return unzip(data);
}

/** Grava os arquivos em uma pasta nova. */
function unpack(files, dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  for (const { name, data } of files) {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  }
}

class PluginUpdater extends EventEmitter {
  /** plugins: o PluginManager. temp e backup: pastas próprias, fora da de plugins. */
  constructor({ plugins, temp, backup, fetch }) {
    super();
    Object.assign(this, { plugins, temp, backup, fetch });
    this.state = { step: 'idle' };
  }

  #set(state) { this.state = state; this.emit('change'); }

  /** Atualiza o que tiver versão mais nova e conta o resultado em `state.text`. */
  async run() {
    if (this.state.step === 'working') return;
    this.#set({ step: 'working' });
    try {
      const { assets = [] } = await fetchRelease(this.fetch);
      const known = [...this.plugins.plugins.values()].map((plugin) => ({ plugin, asset: assets.find((a) => a.name === `${plugin.id}.zip`) })).filter((p) => p.asset);
      const [changed, problems] = [[], []];
      for (const { plugin, asset } of known) {
        try {
          const next = await this.#update(plugin, asset);
          if (next) changed.push(next);
        } catch (error) { problems.push(`${localize(plugin).name}: ${explain(error)}`); }
      }
      if (changed.length) this.plugins.scan();
      const text = [
        changed.length && t('Atualizado: {list}.', { list: changed.join('; ') }),
        problems.length && t('Não deu para atualizar {list}.', { list: problems.join('; ') }),
        !changed.length && !problems.length && (known.length ? t('Seus plugins já estão em dia.') : t('Nenhum dos seus plugins está no hub.')),
      ].filter(Boolean).join(' ');
      this.#set({ step: problems.length ? 'error' : 'done', changed: changed.length > 0, text });
    } catch (error) {
      this.#set({ step: 'error', changed: false, text: t('Não deu para atualizar: {why}.', { why: explain(error) }) });
    } finally {
      fs.rmSync(this.temp, { recursive: true, force: true, maxRetries: 3 });
    }
  }

  async #update(plugin, asset) {
    const fresh = path.join(this.temp, plugin.id);
    unpack(await download(this.fetch, asset), fresh);
    const next = readManifest(fresh); // recusa um plugin que não abriria
    // Sem uma versão para comparar, só troca o que já não funciona.
    if (isVersion(plugin.version) ? !isNewer(next.version, plugin.version) : !plugin.error) return null;
    this.#swap(path.join(this.plugins.dir, plugin.id), fresh, path.join(this.backup, plugin.id));
    const asks = plugin.error ? [] : next.permissions.filter((p) => !plugin.permissions.includes(p)).map((p) => t(PERMISSIONS[p]));
    return `${localize(next).name} ${next.version}${asks.length ? ` ${t('(agora também pode: {list})', { list: asks.join(', ') })}` : ''}`;
  }

  /** Guarda a pasta antiga e põe a nova no lugar; se falhar no meio, volta a antiga. */
  #swap(current, fresh, saved) {
    fs.rmSync(saved, { recursive: true, force: true });
    fs.cpSync(current, saved, { recursive: true });
    try {
      fs.rmSync(current, { recursive: true, force: true, maxRetries: 3 });
      fs.cpSync(fresh, current, { recursive: true });
    } catch (error) {
      fs.cpSync(saved, current, { recursive: true, force: true });
      throw error;
    }
  }
}

module.exports = { PluginUpdater, download, unpack, unzip };
