'use strict';
// Mensagens do jogo: textos UTF-8 terminados em \0.
const zlib = require('node:zlib');

class Framer {
  #rest = Buffer.alloc(0);

  /** Devolve as mensagens completas; o pedaço final fica para a próxima. */
  push(chunk) {
    let data = this.#rest.length ? Buffer.concat([this.#rest, chunk]) : chunk;
    const frames = [];
    let end;
    while ((end = data.indexOf(0)) !== -1) {
      frames.push(data.subarray(0, end));
      data = data.subarray(end + 1);
    }
    this.#rest = Buffer.from(data);
    return frames;
  }
}

const frame = (text) => Buffer.concat([Buffer.from(text, 'utf8'), Buffer.from([0])]);

/** Mensagens grandes chegam como "Z" + base64(zlib). */
function unpack(text) {
  if (text[0] !== 'Z') return text;
  return zlib.inflateSync(Buffer.from(text.slice(1), 'base64')).toString('utf8');
}

/** Muda os dados de uma mensagem JSON e a monta de novo, no mesmo formato em que veio. */
function repack(raw, data) {
  const msg = JSON.parse(unpack(raw));
  msg.b.o = data;
  const text = JSON.stringify(msg);
  return raw[0] === 'Z' ? `Z${zlib.deflateSync(Buffer.from(text, 'utf8')).toString('base64')}` : text;
}

/** Servidor -> { cmd, data } (JSON) ou { cmd, args } (texto). null se não interessa. */
function parseServer(raw) {
  const text = unpack(raw);
  if (text[0] === '{') {
    const msg = JSON.parse(text);
    const data = msg?.t === 'xt' ? msg.b?.o : null;
    return data?.cmd ? { cmd: data.cmd, data } : null;
  }
  if (text[0] === '%') {
    const parts = text.slice(1, -1).split('%');
    return parts[0] === 'xt' ? { cmd: parts[1], args: parts.slice(2) } : null;
  }
  return null;
}

/** Cliente -> { cmd, room, args } para comandos do jogo (%xt%zm%cmd%sala%...%). */
function parseClient(text) {
  if (!text.startsWith('%xt%zm%')) return null;
  const parts = text.slice(1, -1).split('%');
  return { cmd: parts[2], room: Number(parts[3]), args: parts.slice(4) };
}

const command = (cmd, room, args) => `%xt%zm%${[cmd, room, ...args].join('%')}%`;

module.exports = { Framer, frame, unpack, repack, parseServer, parseClient, command };
