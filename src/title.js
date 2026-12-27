'use strict';
// Monta o fundo da tela de login: um SWF com uma foto só. O jogo abre o arquivo, procura nele
// uma classe chamada TitleScreen e a põe atrás do painel de login. O palco tem 960x550.
const zlib = require('node:zlib');
const [WIDTH, HEIGHT] = [960 * 20, 550 * 20]; // em twips

const u16 = (n) => Buffer.from([n & 255, n >> 8]);
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const tag = (code, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u16((code << 6) | 63), u32(body.length), body]); };

/** Campos de bits: pares [valor, quantos bits]. */
function bits(...fields) {
  const text = fields.map(([value, size]) => (value < 0 ? value + 2 ** size : value).toString(2).padStart(size, '0')).join('');
  return Buffer.from(text.padEnd(Math.ceil(text.length / 8) * 8, '0').match(/.{8}/g).map((b) => parseInt(b, 2)));
}
const rect = (left, right) => bits([16, 5], [left, 16], [right, 16], [0, 16], [HEIGHT, 16]);

function jpegSize(jpeg) {
  for (let at = 2; at + 9 < jpeg.length && jpeg[at] === 0xff;) {
    const mark = jpeg[at + 1];
    if (mark >= 0xc0 && mark <= 0xc2) return { height: jpeg.readUInt16BE(at + 5), width: jpeg.readUInt16BE(at + 7) };
    at += 2 + jpeg.readUInt16BE(at + 2);
  }
  throw new Error('a imagem não é um JPEG');
}

// class TitleScreen extends flash.display.MovieClip {}
const name = (text) => Buffer.concat([Buffer.from([text.length]), Buffer.from(text)]);
const body = (method, stack, scope, code) => Buffer.from([method, stack, 1, 0, scope, code.length, ...code, 0, 0]);
const CLASS = Buffer.concat([
  Buffer.from([16, 0, 46, 0, 0, 0, 0]), // versão; sem números
  Buffer.from([5]), name(''), name('TitleScreen'), name('flash.display'), name('MovieClip'),
  Buffer.from([3, 0x16, 1, 0x16, 3, 0]), // pacotes: o principal e flash.display
  Buffer.from([3, 7, 1, 2, 7, 2, 4]), // nomes: 1 = TitleScreen, 2 = MovieClip
  Buffer.from([3, ...Array(12).fill(0), 0]), // três métodos sem parâmetros
  Buffer.from([1, 1, 2, 0, 0, 2, 0, 1, 0]), // a classe
  Buffer.from([1, 0, 1, 1, 4, 0, 0]), // o programa, que só registra a classe
  Buffer.from([3]),
  body(0, 2, 3, [0xd0, 0x30, 0x65, 0, 0x60, 2, 0x30, 0x60, 2, 0x58, 0, 0x1d, 0x68, 1, 0x47]),
  body(1, 1, 1, [0xd0, 0x30, 0x47]),
  body(2, 1, 1, [0xd0, 0x30, 0xd0, 0x49, 0, 0x47]),
]);

/** Foto sem perdas, a partir dos pontos BGRA do Electron. */
function lossless({ width, height, bgra }) {
  const pixels = Buffer.alloc(width * height * 4); // o SWF quer 0, R, G, B
  for (let at = 0; at < pixels.length; at += 4) {
    pixels[at + 1] = bgra[at + 2];
    pixels[at + 2] = bgra[at + 1];
    pixels[at + 3] = bgra[at];
  }
  return tag(20, u16(1), Buffer.from([5]), u16(width), u16(height), zlib.deflateSync(pixels, { level: 1 }));
}

/** photo: um JPEG ou { width, height, bgra }. */
function titleScreen(photo) {
  const jpeg = Buffer.isBuffer(photo);
  const { width, height } = jpeg ? jpegSize(photo) : photo;
  // A foto ocupa a altura do palco. O que passar dos lados o motor corta.
  const wide = Math.max(WIDTH, Math.min(32000, Math.round(HEIGHT * width / height)));
  const left = -Math.round((wide - WIDTH) / 2);
  const fixed = (n) => Math.round(n * 65536);
  const fill = Buffer.concat([
    Buffer.from([1, 0x41]), u16(1), // a foto, suavizada
    bits([1, 1], [24, 5], [fixed(wide / width), 24], [fixed(HEIGHT / height), 24], [0, 1], [16, 5], [left, 16], [0, 16]), Buffer.from([0]),
  ]);
  const line = (dx, dy) => [[3, 2], [14, 4], [1, 1], [dx, 16], [dy, 16]];
  const shape = bits([1, 4], [0, 4], [0b000101, 6], [16, 5], [left, 16], [0, 16], [1, 1],
    ...line(wide, 0), ...line(0, HEIGHT), ...line(-wide, 0), ...line(0, -HEIGHT), [0, 6]);
  const show = tag(1);
  const end = tag(0);
  const content = Buffer.concat([
    rect(0, WIDTH), u16(24 << 8), u16(1),
    tag(69, u32(8)), tag(9, Buffer.from([0, 0, 0])),
    jpeg ? tag(21, u16(1), photo) : lossless(photo),
    tag(2, u16(2), rect(left, left + wide), fill, shape),
    tag(39, u16(3), u16(1), tag(26, Buffer.from([6]), u16(1), u16(2), Buffer.from([0])), show, end),
    tag(82, u32(1), Buffer.from([0]), CLASS),
    tag(76, u16(1), u16(3), Buffer.from('TitleScreen\0')),
    tag(26, Buffer.from([6]), u16(1), u16(3), Buffer.from([0])), // o jogo mostra o arquivo aberto, e não uma peça nova
    show, end,
  ]);
  return Buffer.concat([Buffer.from('FWS\x0a', 'latin1'), u32(content.length + 8), content]);
}

module.exports = { titleScreen };
