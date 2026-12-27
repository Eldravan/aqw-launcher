'use strict';
// Atualização leve: em vez de reinstalar, baixa só o nosso código, em um arquivo .asar, e o
// programa instalado passa a abrir por ele. Fica em `codigo`, no perfil, com o codigo.json:
// { version, electron, sha256, starts }. `starts` conta as aberturas que não chegaram ao fim.
const crypto = require('node:crypto');
const path = require('node:path');
const { isNewer } = require('./updater');

// O fs do Electron trata um .asar como pasta; aqui ele é um arquivo comum.
let fs;
try { fs = require('original-fs'); } catch { fs = require('node:fs'); }

const MAX_STARTS = 2;
const infoFile = (dir) => path.join(dir, 'codigo.json');
const codeFile = (dir, version) => path.join(dir, `${version}.asar`);

function read(dir) {
  try {
    const info = JSON.parse(fs.readFileSync(infoFile(dir), 'utf8'));
    return /^\d+\.\d+\.\d+$/.test(info.version) ? info : null;
  } catch { return null; }
}

function write(dir, info) {
  fs.writeFileSync(`${infoFile(dir)}.tmp`, JSON.stringify(info));
  fs.renameSync(`${infoFile(dir)}.tmp`, infoFile(dir));
}

/** Guarda o código baixado, já conferido, para a próxima abertura. */
function save(dir, { version, electron, sha256 }, data) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(codeFile(dir, version), data);
  write(dir, { version, electron, sha256, starts: 0 });
}

/** O .asar que deve abrir, ou null para usar o código instalado. */
function pick(dir, { version, electron }) {
  try {
    const info = read(dir);
    // Uma instalação completa mais nova dispensa o que foi baixado antes.
    if (!info || !isNewer(info.version, version)) { fs.rmSync(dir, { recursive: true, force: true }); return null; }
    for (const name of fs.readdirSync(dir)) {
      if (name.endsWith('.asar') && name !== `${info.version}.asar`) fs.rmSync(path.join(dir, name), { force: true });
    }
    if (info.electron !== electron || !(info.starts < MAX_STARTS)) return null;
    const file = codeFile(dir, info.version);
    if (crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== info.sha256) return null;
    write(dir, { ...info, starts: info.starts + 1 });
    return file;
  } catch { return null; }
}

/** A versão abriu até o fim: zera a conta. */
function settle(dir, version) {
  const info = read(dir);
  if (info?.version === version && info.starts) write(dir, { ...info, starts: 0 });
}

/** A versão baixada não funcionou aqui? Então a próxima tentativa é com o instalador. */
function failed(dir, version, running) {
  return read(dir)?.version === version && running !== version;
}

module.exports = { failed, pick, save, settle };
