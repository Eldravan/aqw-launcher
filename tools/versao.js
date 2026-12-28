'use strict';
// Faz o versao.json, que vai junto com os arquivos de cada versão: o launcher o baixa para saber qual é a mais nova.
// Rode por último, com todos os outros arquivos já na pasta: node tools/versao.js <pasta>
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { version } = require('../package.json');

function describe(dir) {
  const tag = `v${version}`;
  return { tag_name: tag, assets: fs.readdirSync(dir).filter((name) => name !== 'versao.json').sort().map((name) => {
    const data = fs.readFileSync(path.join(dir, name));
    return { name, size: data.length, digest: `sha256:${crypto.createHash('sha256').update(data).digest('hex')}`,
      browser_download_url: `https://github.com/Eldravan/aqw-launcher/releases/download/${tag}/${name}` };
  }) };
}

if (require.main === module) {
  const dir = path.resolve(process.argv[2]);
  fs.writeFileSync(path.join(dir, 'versao.json'), JSON.stringify(describe(dir), null, 1));
}
module.exports = { describe };
