'use strict';
// Lê e troca os textos de um SWF (cutscenes e mapas). O texto desenhado letra por letra
// (DefineText) é redesenhado letra por letra. A fonte que vem no arquivo costuma ter só as
// letras usadas em inglês, sem acentos: entra a mesma fonte tirada do próprio jogo, que tem
// todas, ou a Arial dele. Sem as fontes do jogo, vira um campo de texto com a letra do Windows;
// é o último recurso, porque as cenas trocam uma fala por outra no mesmo lugar, e o motor não
// faz essa troca com campos.
const zlib = require('node:zlib');
const { HERO, greetings, speakers, stacks, tables } = require('./glossary');
const { places } = require('./swf-places');

const [END, TEXT, TEXT2, EDIT, FONT2, FONT3, CODE] = [0, 11, 33, 37, 48, 75, 82];
const SHAPES = new Set([2, 22, 32, 83]);
const MARK = /\([^()]{0,2}\)/; // o "(!)" de uma fala: o mapa põe um balão desenhado em cima dele

class Bits {
  constructor(data, at = 0) { this.data = data; this.bit = at * 8; }
  u(size) {
    let value = 0;
    for (; size > 0; size--, this.bit++) {
      if (this.bit >> 3 >= this.data.length) throw new Error('SWF cortado');
      value = value * 2 + ((this.data[this.bit >> 3] >> (7 - (this.bit & 7))) & 1);
    }
    return value;
  }
  s(size) { const value = this.u(size); return size && value >= 2 ** (size - 1) ? value - 2 ** size : value; }
  align() { this.bit = (this.bit + 7) & ~7; return this.bit >> 3; }
  u16() { return this.u(8) | this.u(8) << 8; }
  s16() { const value = this.u16(); return value > 32767 ? value - 65536 : value; }
}

function readRect(r) {
  const size = r.u(5);
  const rect = [r.s(size), r.s(size), r.s(size), r.s(size)]; // esquerda, direita, cima, baixo
  r.align();
  return rect;
}

function writeRect(rect) {
  const text = '10010' + rect.map((n) => (n < 0 ? n + 2 ** 18 : n).toString(2).padStart(18, '0')).join('');
  return Buffer.from(text.padEnd(Math.ceil(text.length / 8) * 8, '0').match(/.{8}/g).map((b) => parseInt(b, 2)));
}

function readMatrix(r) {
  const m = { sx: 1, sy: 1, turned: false };
  if (r.u(1)) { const n = r.u(5); m.sx = r.s(n) / 65536; m.sy = r.s(n) / 65536; }
  if (r.u(1)) { const n = r.u(5); const [a, b] = [r.s(n), r.s(n)]; m.turned = Boolean(a || b); }
  const n = r.u(5);
  m.x = r.s(n); m.y = r.s(n);
  r.align();
  return m;
}

function readFont(tag, b) {
  const flags = b[2];
  let at = 5 + b[4];
  const count = b.readUInt16LE(at);
  at += 2;
  const name = b.toString('utf8', 5, 5 + b[4]).replace(/\0/g, '');
  const codes = [];
  const widths = new Map(); // letra -> largura, em partes do tamanho da fonte
  if (count) {
    at += flags & 8 ? b.readUInt32LE(at + 4 * count) : b.readUInt16LE(at + 2 * count);
    const wide = flags & 4 || tag === FONT3;
    for (let i = 0; i < count; i++, at += wide ? 2 : 1) codes.push(wide ? b.readUInt16LE(at) : b[at]);
    if (flags & 128) {
      at += 6;
      for (const code of codes) { widths.set(String.fromCharCode(code), b.readInt16LE(at) / (tag === FONT3 ? 20480 : 1024)); at += 2; }
    }
  }
  return { bold: Boolean(b[2] & 1), name, codes, widths };
}

/** O retângulo de uma letra, em partes do tamanho da fonte: { left, right, top, bottom }. O alto é negativo. */
function letterBox(tag, b, i) {
  const table = 7 + b[4]; const wide = b[2] & 8;
  const r = new Bits(b, table + (wide ? b.readUInt32LE(table + 4 * i) : b.readUInt16LE(table + 2 * i)));
  let fill = r.u(4); let line = r.u(4); let x = 0; let y = 0;
  const box = [Infinity, -Infinity, Infinity, -Infinity];
  const mark = (a, c) => { box[0] = Math.min(box[0], a); box[1] = Math.max(box[1], a); box[2] = Math.min(box[2], c); box[3] = Math.max(box[3], c); };
  for (;;) {
    if (!r.u(1)) {
      const flags = r.u(5);
      if (!flags) break;
      if (flags & 16) throw new Error('letra com estilos'); // não existe em fontes
      if (flags & 1) { const n = r.u(5); x = r.s(n); y = r.s(n); }
      if (flags & 2) r.u(fill);
      if (flags & 4) r.u(fill);
      if (flags & 8) r.u(line);
      continue;
    }
    const straight = r.u(1); const n = r.u(4) + 2;
    mark(x, y);
    if (!straight) {
      const [cx, cy] = [x + r.s(n), y + r.s(n)]; const [ax, ay] = [cx + r.s(n), cy + r.s(n)];
      for (const t of [0.25, 0.5, 0.75]) mark((1 - t) ** 2 * x + 2 * t * (1 - t) * cx + t * t * ax, (1 - t) ** 2 * y + 2 * t * (1 - t) * cy + t * t * ay);
      [x, y] = [ax, ay];
    } else if (r.u(1)) { x += r.s(n); y += r.s(n); } else if (r.u(1)) y += r.s(n); else x += r.s(n);
    mark(x, y);
  }
  const em = tag === FONT3 ? 20480 : 1024;
  return { left: box[0] / em, right: box[1] / em, top: box[2] / em, bottom: box[3] / em };
}

const ACUTE = { á: 'a', é: 'e', ó: 'o', ú: 'u' };
/** A fonte do próprio arquivo com a vírgula dela fazendo o acento agudo, para nomes em letra enfeitada. null se faltar alguma letra. */
function commaFont(tag, b, text, seen = new Map()) {
  const { codes, widths } = readFont(tag, b);
  const index = new Map(codes.map((code, i) => [String.fromCharCode(code), i])); const all = new Map([...widths, ...seen]); const accents = new Map();
  // Muitas dessas fontes vêm sem as larguras: a letra que o jogo não usou ali é medida pelo desenho.
  const known = (c) => { if (!all.has(c) && index.has(c) && c !== ' ') all.set(c, letterBox(tag, b, index.get(c)).right + 0.01); return all.has(c); };
  for (const c of new Set(text)) {
    if (known(c)) continue;
    const base = ACUTE[c];
    if (!base || !known(base) || !index.has(',')) return null;
    const [letter, comma] = [letterBox(tag, b, index.get(base)), letterBox(tag, b, index.get(','))];
    const scale = 0.85;
    index.set(c, index.get(base)); all.set(c, all.get(base));
    accents.set(c, { glyph: index.get(','), scale, x: (letter.left + letter.right) / 2 + 0.03 - (comma.left + comma.right) / 2 * scale, y: letter.top - 0.04 - comma.bottom * scale });
  }
  return accents.size ? { id: b.readUInt16LE(0), widths: all, index, accents } : null;
}

/** Um DefineText: { text, lines, bounds, font, size, color, y, centered }. null se não der para ler. */
function readText(tag, b, fonts) {
  const r = new Bits(b, 2);
  const bounds = readRect(r);
  const matrix = readMatrix(r);
  const [glyphBits, advanceBits] = [r.u(8), r.u(8)];
  let font = 0; let size = 0; let color = [0, 0, 0, 255]; let x = 0; let y = null;
  const lines = [];
  for (;;) {
    r.align();
    const type = r.u(1); r.u(3);
    const flags = r.u(4);
    if (!type && !flags) break;
    if (!type) return null;
    if (flags & 8) font = r.u16();
    if (flags & 4) { color = [r.u(8), r.u(8), r.u(8), 255]; if (tag === TEXT2) color[3] = r.u(8); }
    if (flags & 1) x = r.s16();
    const line = flags & 2 ? r.s16() : y;
    if (flags & 8) size = r.u16();
    if (line !== y || !lines.length) lines.push({ text: '', at: [], x: x * matrix.sx + matrix.x, y: (line ?? 0) * matrix.sy + matrix.y });
    y = line;
    const face = fonts.get(font); const codes = face?.codes;
    if (!codes?.length) return null;
    for (let left = r.u(8); left > 0; left--) {
      lines.at(-1).at.push(x * matrix.sx + matrix.x);
      const c = String.fromCharCode(codes[r.u(glyphBits)] ?? 0xfffd); const step = r.s(advanceBits);
      lines.at(-1).text += c;
      if (size && step > 0) (face.seen ??= new Map()).set(c, step / size); // a largura usada pelo próprio jogo
      x += step;
    }
    lines.at(-1).end = x * matrix.sx + matrix.x;
  }
  const text = lines.map((one) => one.text.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');
  if (matrix.turned || !text || /[\ufffd\0]/.test(text)) return null;
  let mark = null;
  for (const one of lines) { const found = one.text.match(MARK); if (found && !mark) mark = { x: (one.at[found.index] + (one.at[found.index + found[0].length] ?? one.at.at(-1))) / 2, y: one.y }; }
  const gaps = lines.slice(1).map((one, i) => one.y - lines[i].y).filter((gap) => gap > size * Math.abs(matrix.sy) * 0.8); // o menor: entre parágrafos há uma linha vazia
  return { text, rows: lines.map((one) => one.text.trim()), mark, middle: (lines[0].x + lines[0].end) / 2, lines: lines.length, bounds, font, size: size * Math.abs(matrix.sy), color, centered: lines.some((one) => Math.abs(one.x - lines[0].x) > 60), x: lines[0].x, top: lines[0].y, step: gaps.length ? Math.min(...gaps) : 0 };
}

// Largura média das letras da Arial, em partes do tamanho dela.
const plainWidth = (text) => [...text].reduce((sum, c) => sum + (/[iíjl.,;:'!|I ]/.test(c) ? 0.29 : /[mwMW]/.test(c) ? 0.87 : /[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]/.test(c) ? 0.7 : 0.54), 0);
function countLines(text, size, room, width) {
  let lines = 1; let used = 0;
  for (const word of text.split(' ')) {
    const wide = width(word) * size;
    if (used && used + 0.29 * size + wide > room) { lines++; used = wide; } else used += (used ? 0.29 * size : 0) + wide;
  }
  return lines;
}

/** O texto novo desenhado com as letras de `full`, no lugar e no estilo do antigo. `common` é a
 * largura que os balões dessa cena usam. */
function drawTag(id, old, text, full, common, bubble, place) {
  if (old.mark) text = text.replace(MARK, ' $& '); // o balão é mais largo que o "(!)"
  const wide = (word) => [...word].reduce((sum, c) => sum + full.widths.get(c), 0);
  const left = Math.min(...[old.bounds[0], old.x]); const own = old.bounds[1] - left;
  const single = old.lines === 1;
  const speaker = Object.hasOwn(speakers, old.text.toLowerCase()) || single && Boolean(place?.left) && bubble > 0 && !/[.!?…,:]$/.test(old.text); // à esquerda, e a letra diminui se passar do balão
  const button = single && !speaker && place?.button ? place.button * 0.88 : 0; // o fundo do botão, com uma folga nas bordas
  const label = single && !button && place?.center !== undefined; // etiqueta que acompanha um botão
  const short = Boolean(button) || label || single && !speaker && !place?.left && old.text.split(' ').length < 3 && !/[.!?…,]$/.test(old.text);
  const caption = single && !/^arial/i.test(old.name ?? ''); // narração, no meio da tela
  const middle = short || !speaker && (caption || old.centered); // o nome de quem fala começa sempre na margem do balão
  const narrow = !single && !old.centered && common > 10000 && common > own * 1.15; // mapas com janelas largas: ao lado da fala mais estreita há botões
  const room = short ? Infinity : narrow ? own * 0.98 : speaker ? Math.max(own, bubble) : single && !caption && common && own <= common * 1.02 ? common : caption ? own * Math.max(1.02, Math.min(1.25, 17600 / own)) : Math.max(own * (single ? 1.25 : old.centered ? 1 : 1.04), common); // a narração não passa da tela, de 19200
  const rows = text.split('\n').length; const longest = Math.max(...text.split('\n').map(wide)); // \n também divide títulos e botões
  const most = short || speaker ? rows : narrow ? old.lines : Math.max(old.lines, caption ? rows : old.centered && !single ? rows : common ? 4 : single ? 2 : 1);
  const wrap = (size) => {
    return text.split('\n').flatMap((part) => { // cada \n é um parágrafo
      const out = [''];
      for (const word of part.split(' ')) { const next = out.at(-1) ? `${out.at(-1)} ${word}` : word; if (out.at(-1) && wide(next) * size > room) out.push(word); else out[out.length - 1] = next; }
      return out;
    });
  };
  let size = old.size; let lines = wrap(size);
  while (lines.length > most && size > old.size * 0.72) { size *= 0.97; lines = wrap(size); }
  if (speaker) size = Math.min(old.size, room / wide(text));
  const edge = button && place.icon ? place.icon + 60 : -Infinity; // ícone à esquerda do botão: a tradução começa depois dele
  const space = place?.icon ? place.center + place.button * 0.47 - edge : button;
  if (button) size = Math.max(old.size * 0.6, Math.min(old.size, Math.min(space, button) / longest));
  if (short && !button) size = Math.max(old.size * 0.65, Math.min(old.size, Math.max(own * 1.22, 400) / longest)); // rótulo solto: não invade o que está ao lado
  if (short && !button && rows > 1) size = Math.min(size, old.size * 0.82); // título dividido em duas linhas: folga na moldura
  if (speaker) lines = [text];
  size = Math.round(size);
  const step = (old.step || old.size * (short ? 1 : 1.2)) * (size / old.size);
  const start = old.top - (old.size - size) * 0.75 - (short ? step * (rows - 1) / 2 : 0); // o alto das letras fica onde estava
  const center = button || label ? place.center : old.centered && !single ? old.middle : (old.bounds[0] + old.bounds[1]) / 2;
  const parts = [];
  let [l, r] = [old.bounds[0], old.bounds[1]];
  lines.forEach((line, i) => {
    const length = wide(line) * size;
    const x = Math.round(middle ? Math.max(edge, center - length / 2) : old.x);
    const mark = old.mark && line.match(MARK);
    if (mark && !old.moved) old.moved = { x: x + (wide(line.slice(0, mark.index)) + wide(mark[0]) / 2) * size - old.mark.x, y: start + i * step - old.mark.y };
    [l, r] = [Math.min(l, x), Math.max(r, x + length)];
    const letters = [...line];
    for (let from = 0; from < letters.length; from += 250) {
      const some = letters.slice(from, from + 250);
      const head = Buffer.alloc(16);
      head[0] = 0b10001111;
      head.writeUInt16LE(full.id, 1);
      Buffer.from(old.color).copy(head, 3);
      head.writeInt16LE(from ? Math.round(x + wide(letters.slice(0, from).join('')) * size) : x, 7);
      head.writeInt16LE(Math.round(start + i * step), 9);
      head.writeUInt16LE(size, 11);
      head[13] = some.length;
      const body = Buffer.alloc(some.length * 4);
      some.forEach((c, j) => { body.writeUInt16BE(full.index.get(c), j * 4); body.writeInt16BE(Math.round(full.widths.get(c) * size), j * 4 + 2); });
      parts.push(head.subarray(0, 14), body);
    }
    letters.forEach((c, j) => { // o acento feito com a vírgula, por cima da letra
      const accent = full.accents?.get(c);
      if (!accent) return;
      const one = Buffer.alloc(18); one[0] = 0b10001111;
      one.writeUInt16LE(full.id, 1); Buffer.from(old.color).copy(one, 3);
      one.writeInt16LE(Math.round(x + (wide(letters.slice(0, j).join('')) + accent.x) * size), 7);
      one.writeInt16LE(Math.round(start + i * step + accent.y * size), 9);
      one.writeUInt16LE(Math.round(size * accent.scale), 11); one[13] = 1; one.writeUInt16BE(accent.glyph, 14);
      parts.push(one);
    });
  });
  const number = Buffer.alloc(2); number.writeUInt16LE(id);
  const box = writeRect([l - 40, r + 40, Math.min(old.bounds[2], start - size), Math.max(old.bounds[3], start + (lines.length - 1) * step + size * 0.35)].map(Math.round));
  return Buffer.concat([number, box, Buffer.from([0, 16, 16]), ...parts, Buffer.from([0])]);
}

/** Uma coluna de `tables`: título em negrito vermelho e as linhas embaixo, com a mesma distância. null se as linhas não baterem com as do original. */
function tableTag(id, old, text, table, pick) {
  const rows = text.split('\n').map((one) => one.trim());
  const [strong, plain] = [pick('Arial Bold', text), pick('Arial', text)];
  if (rows.length !== old.rows.length || !strong || !plain) return null;
  const parts = []; let right = 0; let bottom = 0;
  rows.forEach((row, i) => {
    const head = table.head !== undefined && !i; const full = head || table.bold ? strong : plain;
    const size = head ? 320 : old.size; const y = head ? table.head : table.first + (i - (table.head === undefined ? 0 : 1)) * table.step;
    const start = Buffer.alloc(14); start[0] = 0b10001111; start.writeUInt16LE(full.id, 1);
    Buffer.from(head ? [153, 0, 0, 255] : old.color).copy(start, 3);
    start.writeInt16LE(table.x, 7); start.writeInt16LE(y, 9); start.writeUInt16LE(size, 11); start[13] = row.length;
    const body = Buffer.alloc(row.length * 4); let wide = 0;
    [...row].forEach((c, j) => { const step = Math.round(full.widths.get(c) * size); wide += step; body.writeUInt16BE(full.index.get(c), j * 4); body.writeInt16BE(step, j * 4 + 2); });
    parts.push(start, body); right = Math.max(right, table.x + wide); bottom = y + 90;
  });
  const number = Buffer.alloc(2); number.writeUInt16LE(id);
  return Buffer.concat([number, writeRect([table.x, right + 40, 0, bottom]), Buffer.from([0, 16, 16]), ...parts, Buffer.from([0])]);
}

/** Letras desenhadas à mão: polígonos cheios de uma cor só, em um DefineShape. */
function drawingTag(id, shapes, cor) {
  const all = shapes.flat(); const xs = all.map(([x]) => x); const ys = all.map(([, y]) => y);
  let bits = '00010000'; // uma cor, nenhuma linha
  const put = (n, size) => { bits += (n < 0 ? n + 2 ** size : n).toString(2).padStart(size, '0'); };
  for (const points of shapes) {
    bits += '000101' + '10010'; put(points[0][0], 18); put(points[0][1], 18); bits += '1'; // vai ao começo, com a cor de um lado
    points.forEach(([x, y], i) => {
      const [nx, ny] = points[(i + 1) % points.length];
      if (nx !== x || ny !== y) { bits += '11' + '1111' + '1'; put(nx - x, 17); put(ny - y, 17); }
    });
  }
  bits += '000000';
  const body = Buffer.from(bits.padEnd(Math.ceil(bits.length / 8) * 8, '0').match(/.{8}/g).map((one) => parseInt(one, 2)));
  const number = Buffer.alloc(2); number.writeUInt16LE(id);
  return Buffer.concat([number, writeRect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]), Buffer.from([1, 0, ...cor, 0]), body]);
}

/** Fala que veio como figura: { linhas: [{ texto, fonte }], cor }. As linhas dividem a altura da figura. */
function figureTag(id, box, { linhas, cor, largo = 1, centro = false }, pick) { // `largo`: quanto o texto pode passar da largura da figura
  const [left, , top, bottom] = box; const right = Math.round(left + (box[1] - left) * largo);
  const weights = linhas.map((one) => one.peso ?? 1);
  const total = weights.reduce((a, b) => a + b);
  const parts = []; let at = top;
  const sizeOf = ({ texto, fonte }, i) => { const full = pick(fonte, texto); return full ? Math.min((bottom - top) * weights[i] / total * 1.15, (right - left) / [...texto].reduce((sum, c) => sum + full.widths.get(c), 0)) : Infinity; };
  const same = centro ? Math.min(...linhas.map(sizeOf)) : 0; // no centro, todas as linhas têm o mesmo tamanho
  linhas.forEach(({ texto, fonte }, i) => {
    const full = pick(fonte, texto);
    if (!full) throw new Error(`sem a fonte ${fonte}`);
    const tall = (bottom - top) * weights[i] / total;
    const wide = [...texto].reduce((sum, c) => sum + full.widths.get(c), 0);
    const size = Math.round(same || Math.min(tall * 1.15, (right - left) / wide));
    const head = Buffer.alloc(14);
    head[0] = 0b10001111;
    head.writeUInt16LE(full.id, 1);
    Buffer.from([...cor, 255]).copy(head, 3);
    head.writeInt16LE(Math.round(centro ? (left + right - wide * size) / 2 : left), 7);
    head.writeInt16LE(Math.round(at + tall * 0.5 + size * 0.36), 9);
    head.writeUInt16LE(size, 11);
    head[13] = texto.length;
    const body = Buffer.alloc(texto.length * 4);
    [...texto].forEach((c, j) => { body.writeUInt16BE(full.index.get(c), j * 4); body.writeInt16BE(Math.round(full.widths.get(c) * size), j * 4 + 2); });
    parts.push(head, body);
    at += tall;
  });
  const number = Buffer.alloc(2); number.writeUInt16LE(id);
  return Buffer.concat([number, writeRect([left, right, top, bottom]), Buffer.from([0, 16, 16]), ...parts, Buffer.from([0])]);
}

/** O balão desenhado sobre o "(!)" anda junto com ele. `moves`: texto -> { mark, moved }; `box` dá a caixa de uma peça. */
function followMark(body, moves, box) {
  const parts = [...walk(body, 4)].map((tag) => {
    if (tag.type !== 26 && tag.type !== 70 || !(tag.body[0] & 2) || !(tag.body[0] & 4)) return tag;
    let at = 3;
    if (tag.type === 70) { at = 4; if (tag.body[1] & 8) at = tag.body.indexOf(0, at) + 1; }
    const r = new Bits(tag.body, at + 2);
    for (let i = 0; i < 2; i++) if (r.u(1)) { const n = r.u(5); r.u(n); r.u(n); }
    const cut = r.bit - (at + 2) * 8;
    return { ...tag, id: tag.body.readUInt16LE(at), at: at + 2, cut, m: readMatrix(new Bits(tag.body, at + 2)) };
  });
  const out = []; let changed = false;
  const near = parts.flatMap((tag) => {
    const move = tag.m && moves.get(tag.id);
    return move ? [{ x: move.mark.x * tag.m.sx + tag.m.x, y: move.mark.y * tag.m.sy + tag.m.y, dx: move.moved.x * tag.m.sx, dy: move.moved.y * tag.m.sy }] : [];
  });
  for (const tag of parts) {
    const b = tag.m && !moves.has(tag.id) && box({ id: tag.id, ...tag.m });
    const to = b && b[1] - b[0] < 1000 && b[3] - b[2] < 1000 && near.find((one) => b[0] <= one.x + 40 && b[1] >= one.x - 40 && b[2] <= one.y && b[3] >= one.y - 200);
    if (!to) { out.push(body.subarray(tag.start, tag.end)); continue; }
    const r = new Bits(tag.body, tag.at); let bits = '';
    for (let i = 0; i < tag.cut; i++) bits += r.u(1);
    for (const n of [Math.round(tag.m.x + to.dx), Math.round(tag.m.y + to.dy)]) bits += (bits.length === tag.cut ? '10100' : '') + (n < 0 ? n + 2 ** 20 : n).toString(2).padStart(20, '0');
    const old = new Bits(tag.body, tag.at); readMatrix(old);
    const matrix = Buffer.from(bits.padEnd(Math.ceil(bits.length / 8) * 8, '0').match(/.{8}/g).map((one) => parseInt(one, 2)));
    const next = Buffer.concat([tag.body.subarray(0, tag.at), matrix, tag.body.subarray(old.bit >> 3)]);
    const head = Buffer.alloc(6); head.writeUInt16LE(tag.type << 6 | 63, 0); head.writeUInt32LE(next.length, 2);
    out.push(head, next); changed = true;
  }
  return changed ? Buffer.concat([body.subarray(0, 4), ...out]) : null;
}

/** O campo de texto que entra no lugar do DefineText, com o mesmo número. */
function editTag(id, old, text) {
  const width = plainWidth;
  let [left, right, top, bottom] = old.bounds;
  const short = old.lines === 1 && old.text.split(' ').length < 3 && !/[.!?…,]$/.test(old.text); // botões e nomes crescem para os dois lados
  let extra = Math.max(200, Math.round((right - left) * (old.lines === 1 ? 0.25 : 0.06)));
  if (short) extra = Math.max(extra, Math.ceil((width(text) * old.size * 1.12 + 120 - (right - left)) / 2)); // cabe inteiro, sem cortar a palavra
  right += extra;
  if (short || old.centered) left -= extra;
  const tall = Math.max(bottom - top, old.lines * old.size * 1.15);
  let size = old.size;
  const smallest = old.size * 0.62;
  while (size > smallest && countLines(text, size, right - left - 80, width) * size * 1.17 > tall * 1.12) size *= 0.96;
  size = Math.max(20, Math.round(size));
  const need = countLines(text, size, right - left - 80, width) * size * 1.17 + 100;
  if (need > bottom - top) { const more = Math.ceil((need - (bottom - top)) / 2); top -= more; bottom += more; }
  const head = Buffer.alloc(2); head.writeUInt16LE(id);
  const font = Buffer.alloc(4); font.writeUInt16LE(old.font, 0); font.writeUInt16LE(size, 2);
  // Tem texto, quebra linhas, várias linhas, só leitura, cor e fonte; alinhado, sem seleção e com a letra do Windows.
  const flags = Buffer.from([0b11101101, 0b00110000]);
  const layout = Buffer.from([short || old.centered ? 2 : 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  return Buffer.concat([head, writeRect([left, right, top, bottom].map(Math.round)), flags, font, Buffer.from(old.color), layout, Buffer.from([0]), Buffer.from(`${text}\0`, 'utf8')]);
}

/** Onde estão o texto e as opções de um campo que já existe (DefineEditText). */
function readEdit(b) {
  const r = new Bits(b, 2);
  const box = readRect(r);
  const flagsAt = r.align();
  const [a, c] = [b[flagsAt], b[flagsAt + 1]];
  let at = flagsAt + 2; let font = 0; let sizeAt = 0;
  if (a & 1) { font = b.readUInt16LE(at); at += 2; }
  if (c & 0x80) at = b.indexOf(0, at) + 1; // classe da fonte
  if (a & 1 || c & 0x80) { sizeAt = at; at += 2; }
  if (a & 4) at += 4;
  if (a & 2) at += 2;
  let leadAt = 0; if (c & 0x20) { at += 9; leadAt = at - 2; }
  const name = b.indexOf(0, at);
  if (name < 0 || !(a & 0x80)) return null;
  const end = b.indexOf(0, name + 1);
  return end < 0 ? null : { flagsAt, start: name + 1, end, input: !(a & 8), box, font, sizeAt, leadAt, wrap: Boolean(a & 0x40), grows: Boolean(c & 0x40), html: Boolean(c & 2), text: b.toString('utf8', name + 1, end) };
}

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&nbsp;': ' ' };
/** O tamanho que um campo ocupa: { wide: a linha mais larga, tall, longest: a palavra mais larga }. `scale` muda todas as letras; `letter(c, negrito, fonte)` é a largura de uma. */
function measureEdit(edit, text, room, own, letter, scale = 1) {
  let wide = 0; let tall = 0; let x = 0; let word = 0; let high = 0; let longest = 0;
  const styles = [{ size: own.size * scale, bold: /bold|black|heavy/i.test(own.name), name: own.name, space: 0 }];
  const flush = () => { longest = Math.max(longest, word); if (edit.wrap && x && x + word > room) { wide = Math.max(wide, x); tall += high; x = 0; } x += word; word = 0; };
  const line = () => { flush(); wide = Math.max(wide, x); tall += high || styles.at(-1).size * 1.17; x = 0; high = 0; };
  for (const [part] of text.matchAll(edit.html ? /<[^>]*>|&[a-z]+;|[^]/gi : /[^]/g)) {
    const style = styles.at(-1);
    if (edit.html && /^<./.test(part)) {
      if (/^<(font|b)\b/i.test(part)) {
        const size = Number(part.match(/\bsize="(\d+)"/i)?.[1]); const name = part.match(/\bface="([^"]*)"/i)?.[1];
        styles.push({ size: size ? Math.floor(size * scale) * 20 : style.size, name: name ?? style.name, bold: style.bold || /^<b\b/i.test(part) || /bold|black|heavy/i.test(name ?? ''), space: Number(part.match(/letterSpacing="([\d.-]+)"/i)?.[1] ?? style.space) || 0 });
      } else if (/^<\/(font|b)>/i.test(part) && styles.length > 1) styles.pop();
      else if (/^<(\/p|\/li|br|sbr)\b/i.test(part)) line();
      continue;
    }
    if (part === '\n' || part === '\r') { line(); continue; }
    const c = ENTITIES[part.toLowerCase()] ?? part[0];
    high = Math.max(high, style.size * 1.17);
    if (c === ' ') flush();
    word += letter(c, style.bold, style.name) * style.size + style.space * 20;
  }
  if (x || word) line();
  return { wide, tall, longest };
}

/** Quanto as letras de um campo precisam diminuir para o texto novo caber no lugar do antigo (1 = nada). */
function fitEdit(edit, from, to, own, letter) {
  const room = (edit.box[1] - edit.box[0] - 80) * 0.9; // folga: nada encostado na borda
  const before = measureEdit(edit, from, room, own, letter);
  const widest = edit.wrap ? Infinity : Math.max(before.wide, edit.grows ? before.wide * 1.25 : room);
  const tallest = Math.max(before.tall, edit.box[3] - edit.box[2] - 80) * 1.02;
  for (let scale = 1; scale > 0.6; scale -= 0.03) {
    const now = measureEdit(edit, to, room, own, letter, scale);
    if (now.wide <= widest && now.tall <= tallest && (!edit.wrap || now.longest <= Math.max(room / 0.9 * 0.97, before.longest))) return scale; // palavra maior que a linha quebraria no meio
  }
  return 0.6;
}

const PHRASE = /[a-z]{2,}[^a-z]+[a-z]{2,}/i;

// Frase escrita no código do mapa: quatro palavras ou mais e pontuação no fim. O resto são
// nomes internos e mensagens de teste, que não podem mudar.
const sentence = (text) => /[.!?]$/.test(text) && !/[*{}<>=@]|!!|\n|https?:/.test(text) && (text.match(/[A-Za-z’']+/g) ?? []).length >= 4;

/** As frases do código (DoABC): [{ start, end, text }], com o lugar de cada uma na peça. */
// Só vale com vírgula e espaço no fim: assim é um pedaço de fala, e não um comando do jogo.
const greeting = (text) => { const word = text.match(/^([a-z ]+), $/i)?.[1]; return word && Object.hasOwn(greetings, word.toLowerCase()) ? `${greetings[word.toLowerCase()]}, ` : null; };

function readCode(b, halves = new Map()) { // `halves`: pedaços de fala em volta do nome do jogador
  let at = b.indexOf(0, 4) + 5; // opções, nome e versão
  const number = () => {
    let value = 0;
    for (let shift = 0; shift < 35; shift += 7) { const byte = b[at++]; value += (byte & 127) * 2 ** shift; if (byte < 128) return value; }
    throw new Error('código ilegível');
  };
  for (let list = 0; list < 2; list++) for (let left = number(); left > 1; left--) number();
  const doubles = number(); // antes da soma: number() também anda com `at`
  at += 8 * Math.max(0, doubles - 1);
  const found = [];
  for (let left = number(); left > 1; left--) {
    const start = at;
    const size = number();
    const text = b.toString('utf8', at, at + size);
    at += size;
    if (at > b.length) throw new Error('código cortado');
    if (halves.has(text) || sentence(text) || greeting(text)) found.push({ start, end: at, text });
  }
  return found;
}

function writeCode(body, phrases, translate, halves = new Map()) {
  const parts = []; let from = 0;
  for (const { start, end, text } of phrases) {
    // O que vem colado ao nome do jogador começa com vírgula ou espaço, e isso fica.
    const edge = halves.has(text) ? '' : text.match(/^[\s,]*/)[0];
    const to = halves.has(text) ? halves.get(text) : greeting(text) ?? translate(text.slice(edge.length));
    if (!to || edge + to === text) continue;
    const data = Buffer.from(edge + to, 'utf8');
    const size = [];
    for (let left = data.length; ; left >>>= 7) { size.push(left > 127 ? left & 127 | 128 : left); if (left < 128) break; }
    parts.push(body.subarray(from, start), Buffer.from(size), data);
    from = end;
  }
  return parts.length ? Buffer.concat([...parts, body.subarray(from)]) : null;
}

function* walk(data, from = 0) {
  for (let at = from; at + 2 <= data.length;) {
    const start = at;
    const head = data.readUInt16LE(at);
    at += 2;
    let size = head & 63;
    if (size === 63) { size = data.readUInt32LE(at); at += 4; }
    if (at + size > data.length) throw new Error('SWF cortado');
    yield { type: head >> 6, body: data.subarray(at, at + size), start, end: at + size };
    at += size;
    if (head >> 6 === END) return;
  }
}

function unpackSwf(file) {
  const kind = file.toString('latin1', 0, 3);
  if (kind !== 'CWS' && kind !== 'FWS') throw new Error(`SWF ${kind} não é lido`);
  const content = kind === 'CWS' ? zlib.inflateSync(file.subarray(8)) : file.subarray(8);
  const first = Math.ceil((5 + 4 * (content[0] >> 3)) / 8) + 4;
  return { version: file[3], content, first };
}

const ACCENTS = [...'áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ'];
/** As fontes com todos os acentos do português que vêm no jogo: nome -> { type, body, widths }. */
function fullFonts(file) {
  const { content, first } = unpackSwf(file);
  const fonts = new Map();
  for (const { type, body } of walk(content, first)) {
    if (type !== FONT2 && type !== FONT3) continue;
    try {
      const { name, codes, widths } = readFont(type, body);
      if (!fonts.has(name) && ACCENTS.every((c) => widths.has(c))) fonts.set(name, { type, body: Buffer.from(body), widths, index: new Map(codes.map((code, i) => [String.fromCharCode(code), i])) });
    } catch { /* fonte ilegível: fica a do Windows */ }
  }
  return fonts;
}

/** Acha os textos: { texts, replace, plain }. `library` são as fontes de fullFonts, e `plain` guarda as que faltaram nela. `replace(de => para)` devolve o SWF novo, ou null se nada mudou. */
/** Luz que acende e apaga sem parar: a mesma peça com um brilho só, em todos os quadros. Só mexe em peça que muda de brilho e nada mais. */
function steady(body) {
  const all = [...walk(body, 4)];
  const shades = all.filter(({ type, body: one }) => type === 26 && one[0] === 9).map(({ body: one }) => one.subarray(3)); // 9: mexe só na cor
  const placed = all.filter(({ type, body: one }) => type === 26 && one[0] !== 9);
  if (shades.length < 4 || placed.length !== 1 || !(placed[0].body[0] & 8) || all.some(({ type }) => ![0, 1, 26, 43, 45].includes(type))) return null;
  const shade = shades[Math.floor(shades.length / 3)]; const lit = Buffer.from(placed[0].body);
  if (shades.some((one) => one.length !== shade.length)) return null;
  shade.copy(lit, lit.length - shade.length);
  const parts = [body.subarray(0, 4)];
  for (const { type, body: one } of all) {
    if (type === 26 && one[0] === 9) continue;
    const data = type === 26 ? lit : one; const head = Buffer.alloc(6);
    head.writeUInt16LE(type << 6 | 63, 0); head.writeUInt32LE(data.length, 2);
    parts.push(type === 0 || type === 1 ? Buffer.from([type << 6 & 255, type << 6 >> 8]) : head, data);
  }
  return Buffer.concat(parts);
}

/** Nas cutscenes, a luz dos botões pisca sozinha: fica fixa e só aparece com o mouse em cima. Peça -> bytes novos. */
function calmButtons(content, first) {
  const all = [...walk(content, first)]; const out = new Map(); const lights = new Map();
  for (const { type, body, start } of all) if (type === 39) { const next = steady(body); if (next) lights.set(body.readUInt16LE(0), { start, next }); }
  for (const { type, body, start } of all) {
    // A luz é sempre a primeira peça do botão: estados normal, com o mouse e apertado (7).
    if (type !== 34 || body.length < 9 || (body[5] & 15) !== 7) continue;
    const light = lights.get(body.readUInt16LE(6));
    if (!light) continue;
    const next = Buffer.from(body); next[5] &= ~1; // some do estado normal
    out.set(start, next); out.set(light.start, light.next);
  }
  return out;
}

/** No fim de várias cutscenes há um "Next" solto por cima do botão "Next". `labels` são os textos "Next";
 * devolve os que só aparecem junto do botão. */
function looseLabels(content, first, labels) {
  const all = [...walk(content, first)]; const button = new Set(); const loose = new Set(); const alone = new Set();
  const inside = new Set(labels);
  for (const { type, body } of all) {
    if (type !== 34 && type !== 39) continue;
    const id = body.readUInt16LE(0);
    if (type === 34) { // peças do botão: estados (1 a 15), número da peça
      for (let at = 5; at + 3 <= body.length; at++) if (body[at] & 15 && body[at] < 64 && inside.has(body.readUInt16LE(at + 1))) { button.add(id); break; }
      continue;
    }
    const shown = new Map(); let has = false;
    for (const { type: kind, body: one } of walk(body, 4)) {
      if (kind === 28) shown.delete(one.readUInt16LE(0));
      if ((kind === 26 || kind === 70) && one[0] & 2) {
        let at = kind === 26 ? 3 : 4;
        if (kind === 70 && one[1] & 8) at = one.indexOf(0, at) + 1; // nome da classe
        const piece = one.readUInt16LE(at); shown.set(one.readUInt16LE(kind === 26 ? 1 : 2), piece);
        if (inside.has(piece)) inside.add(id);
        if (button.has(piece)) has = true;
      }
      if (kind !== 1) continue;
      const now = [...shown.values()]; const near = now.some((piece) => button.has(piece));
      for (const piece of now) if (labels.has(piece)) (near ? loose : alone).add(piece);
    }
    if (has) button.add(id);
  }
  return new Set([...loose].filter((id) => !alone.has(id)));
}

function openSwf(file, library = new Map(), figures = {}) {
  const { version, content, first } = unpackSwf(file);
  const fonts = new Map();
  const bodies = new Map(); // fonte -> [tipo, conteúdo]
  const found = new Map(); // início da peça -> { old | edit }
  const texts = new Set();
  const ids = new Set();
  const plain = new Set();
  const halves = new Map(); // o jogo monta "antes" + nome + "depois" no código, e o campo guarda a fala inteira
  for (const { type, body } of walk(content, first)) if (type === EDIT) try { const text = readEdit(body)?.text ?? ''; const both = text.split('@name'); if (both.length === 2) for (const one of both) if (/[a-z]{2}/i.test(one)) halves.set(one, text); } catch { /* campo estranho */ }
  for (const { type, body, start } of walk(content, first)) {
    if (body.length > 1) ids.add(body.readUInt16LE(0));
    try {
      if ((type === FONT2 || type === FONT3) && body.length > 7) { fonts.set(body.readUInt16LE(0), readFont(type, body)); bodies.set(body.readUInt16LE(0), [type, body]); }
      if (type === TEXT || type === TEXT2) {
        const old = readText(type, body, fonts);
        if (old) { found.set(start, { old }); texts.add(old.text); }
      }
      if (type === EDIT) {
        const edit = readEdit(body);
        if (edit && !edit.input && PHRASE.test(edit.text.replace(/<[^>]*>/g, ' '))) { found.set(start, { edit }); texts.add(edit.text); }
      }
      if (type === CODE) {
        const phrases = readCode(body, halves);
        if (phrases.length) { found.set(start, { phrases }); for (const { text } of phrases) if (!greeting(text) && !halves.has(text)) texts.add(text.replace(/^[\s,]*/, '')); }
      }
    } catch { /* uma peça estranha fica como está */ }
  }
  const replace = (translate) => {
    const parts = [content.subarray(0, first)];
    const paired = new Map(); // texto de um botão de duas linhas -> a linha dele em português
    const words = new Map([...found.values()].filter(({ old }) => old).map(({ old }) => [old.text.toLowerCase(), true]));
    if (Object.keys(stacks).some((key) => key.split('|').every((word) => words.has(word)))) {
      const names = new Map(drawnTexts().map(({ id, text }) => [id, text.toLowerCase()]));
      for (const [top, under] of spots().stacked ?? []) {
        const lines = stacks[`${names.get(top)}|${names.get(under)}`];
        if (lines && translate(names.get(top)) !== undefined) { paired.set(top, lines[0]); paired.set(under, lines[1]); }
      }
    }
    let calm = new Map(); // toda cutscene tem o botão "Next"
    if (words.has('next')) try { calm = calmButtons(content, first); } catch { /* os botões ficam como estavam */ }
    if (words.has('next')) try {
      const loose = looseLabels(content, first, new Set(drawnTexts().filter(({ text }) => /^next$/i.test(text)).map(({ id }) => id)));
      // O mesmo texto, sem nenhuma letra: moldura e posição vazias, 1 e 1 bits, fim.
      for (const { type, body, start } of walk(content, first)) if ((type === TEXT || type === TEXT2) && loose.has(body.readUInt16LE(0))) calm.set(start, Buffer.from([body[0], body[1], 0, 0, 1, 1, 0]));
    } catch { /* o texto solto fica */ }
    const moves = new Map(); // textos com "(!)" que mudou de lugar
    let changed = 0;
    const added = new Map(); // fonte já posta neste arquivo -> { id, widths }
    /** A fonte com acentos de mesmo nome, posta no arquivo na primeira vez. */
    const fontFor = (own, text) => {
      const fits = (one) => library.has(one) && [...text].every((c) => library.get(one).widths.has(c));
      const arial = /bold|black|heavy/i.test(own) ? ['Arial Bold', 'Arial'] : ['Arial', 'Arial Bold'];
      const name = [own, ...arial].find(fits);
      if (name !== own && !/^arial/i.test(own)) plain.add(own);
      if (!name) return null;
      const full = library.get(name);
      if (!added.has(name)) {
        let id = 65534;
        while (ids.has(id)) id--;
        ids.add(id);
        // Nome próprio: o motor acha a fonte pelo nome, e a da cena, sem as larguras, empilharia as letras.
        const title = Buffer.from(`${name} PT`);
        const copy = Buffer.concat([full.body.subarray(0, 4), Buffer.from([title.length]), title, full.body.subarray(5 + full.body[4])]);
        copy.writeUInt16LE(id, 0);
        const head = Buffer.alloc(6);
        head.writeUInt16LE(full.type << 6 | 63, 0);
        head.writeUInt32LE(copy.length, 2);
        parts.push(head, copy);
        added.set(name, { id, widths: full.widths, index: full.index });
      }
      return added.get(name);
    };
    for (const { type, body, start, end } of walk(content, first)) {
      const figure = SHAPES.has(type) && figures[body.readUInt16LE(0)];
      if (figure) {
        try {
          const drawn = figure.desenho?.texto === figure.linhas.map(({ texto }) => texto).join('\n'); // só vale se o texto não foi editado
          const next = drawn ? drawingTag(body.readUInt16LE(0), figure.desenho.contornos, figure.cor) : figureTag(body.readUInt16LE(0), readRect(new Bits(body, 2)), figure, fontFor);
          const head = Buffer.alloc(6);
          head.writeUInt16LE((drawn ? 2 : TEXT2) << 6 | 63, 0);
          head.writeUInt32LE(next.length, 2);
          parts.push(head, next);
          changed++;
          continue;
        } catch { /* sem as fontes do jogo a figura fica como está */ }
      }
      if (calm.has(start)) {
        const next = calm.get(start); const head = Buffer.alloc(6);
        head.writeUInt16LE(type << 6 | 63, 0); head.writeUInt32LE(next.length, 2);
        parts.push(head, next); changed++; continue;
      }
      if (type === 39 && moves.size) {
        let next = null;
        try { next = followMark(body, moves, spots().box); } catch { /* o balão fica onde estava */ }
        if (next) {
          const head = Buffer.alloc(6); head.writeUInt16LE(39 << 6 | 63, 0); head.writeUInt32LE(next.length, 2);
          parts.push(head, next); continue;
        }
      }
      const one = found.get(start);
      if (one?.phrases) {
        const ready = new Map([...halves].map(([half, whole]) => { const to = translate(whole)?.split('@name'); return [half, to?.length === 2 ? to[whole.startsWith(half) ? 0 : 1] : undefined]; }));
        const code = writeCode(body, one.phrases, translate, ready);
        if (!code) { parts.push(content.subarray(start, end)); continue; }
        const head = Buffer.alloc(6);
        head.writeUInt16LE(CODE << 6 | 63, 0);
        head.writeUInt32LE(code.length, 2);
        parts.push(head, code);
        changed++;
        continue;
      }
      const from = one?.old?.text ?? one?.edit?.text;
      const to = one && ((one.old && paired.get(body.readUInt16LE(0))) ?? translate(from));
      const table = one?.old && Object.hasOwn(tables, from) && tables[from]; // coluna só de comandos fica em inglês, mas alinhada com as outras
      if (table) {
        const next = tableTag(body.readUInt16LE(0), one.old, to && to !== from ? to : one.old.rows.join('\n'), table, (name, text) => fontFor(name, text.replace(/\n/g, ' ')));
        if (next) {
          const head = Buffer.alloc(6); head.writeUInt16LE(TEXT2 << 6 | 63, 0); head.writeUInt32LE(next.length, 2);
          parts.push(head, next); changed++; continue;
        }
      }
      if (!to || to === from) { parts.push(content.subarray(start, end)); continue; }
      let next; let kind = EDIT;
      const face = fonts.get(one.old?.font); // a Arial em negrito às vezes vem só como "Arial", com uma marca à parte
      let own = null; // nome de quem fala em letra enfeitada sem acentos
      if (one.old && Object.hasOwn(speakers, from.toLowerCase()) && bodies.has(one.old.font) && !library.has(face?.name)) try { own = commaFont(...bodies.get(one.old.font), to, face.seen); } catch { /* vai na Arial */ }
      const full = own ?? (one.old && fontFor(face?.bold && face.name === 'Arial' ? 'Arial Bold' : face?.name ?? '', to.replace(/\n/g, ' ')));
      if (full) {
        kind = TEXT2;
        const like = [...found.values()].filter(({ old }) => old && old.lines > 1 && old.font === one.old.font && Math.abs(old.size - one.old.size) < 1);
        const old = { ...one.old, name: fonts.get(one.old.font)?.name };
        next = drawTag(body.readUInt16LE(0), old, to, full, Math.max(0, ...like.map(({ old }) => old.bounds[1] - old.bounds[0])), Math.max(0, ...[...found.values()].filter(({ old }) => old && old.lines > 1).map(({ old }) => old.bounds[1] - old.bounds[0])), spots().get(body.readUInt16LE(0)));
        if (old.moved) moves.set(body.readUInt16LE(0), old);
      } else if (one.old) next = editTag(body.readUInt16LE(0), one.old, to.replace(/\n/g, ' '));
      else {
        // As letras diminuem quando a tradução é maior que o espaço do campo.
        const { edit } = one;
        const own = { size: edit.sizeAt ? body.readUInt16LE(edit.sizeAt) : 240, name: fonts.get(edit.font)?.name ?? '' };
        const letter = (c, bold, name) => (library.get(name) ?? library.get(bold ? 'Arial Bold' : 'Arial'))?.widths.get(c) ?? plainWidth(c) * (bold ? 1.08 : 1);
        const scale = fitEdit(edit, edit.text, to.replace(/@name/g, 'Nomedeheroi'.repeat(3).slice(0, HERO)), own, letter); // o nome mais longo possível
        const sized = scale < 1 && edit.html ? to.replace(/(<font\b[^>]*\bsize=")(\d+)"/gi, (_m, head, size) => `${head}${Math.max(6, Math.floor(size * scale))}"`) : to;
        next = Buffer.concat([body.subarray(0, edit.start), Buffer.from(sized, 'utf8'), body.subarray(edit.end)]);
        if (scale < 1 && edit.sizeAt) next.writeUInt16LE(Math.round(own.size * scale), edit.sizeAt);
        if (body[edit.flagsAt + 1] & 1 && edit.leadAt && edit.sizeAt && !edit.html) next.writeInt16LE(Math.round(body.readInt16LE(edit.leadAt) - next.readUInt16LE(edit.sizeAt) * 0.28), edit.leadAt); // a letra do Windows tem linhas mais altas que a do jogo
        next[one.edit.flagsAt + 1] &= ~1; // com a letra do Windows, que tem acentos
      }
      const head = Buffer.alloc(6);
      head.writeUInt16LE(kind << 6 | 63, 0);
      head.writeUInt32LE(next.length, 2);
      parts.push(head, next);
      changed++;
    }
    if (!changed) return null;
    const out = Buffer.concat(parts);
    const top = Buffer.from([0x43, 0x57, 0x53, version, 0, 0, 0, 0]);
    top.writeUInt32LE(out.length + 8, 4);
    return Buffer.concat([top, zlib.deflateSync(out, { level: 1 })]);
  };
  // Botões e títulos do arquivo; só é calculado se houver algo a trocar, e uma falha aqui não impede a tradução.
  let spot;
  const spots = () => {
    if (spot) return spot;
    try { spot = places(content, first, new Set(drawnTexts().map(({ id }) => id))); } catch { spot = new Map(); }
    return spot;
  };
  /** Onde cada fala desenhada está: [{ id, text }]. */
  const drawnTexts = () => [...walk(content, first)].flatMap(({ type, body, start }) => (type === TEXT || type === TEXT2) && found.get(start)?.old ? [{ id: body.readUInt16LE(0), text: found.get(start).old.text, lines: found.get(start).old.lines }] : []);
  /** Falas com o nome do jogador: [{ id, text }]. */
  const namedTexts = () => [...walk(content, first)].flatMap(({ type, body, start }) => type === EDIT && found.get(start)?.edit?.text.includes('@name') ? [{ id: body.readUInt16LE(0), text: found.get(start).edit.text, lines: 1 }] : []);
  return { texts: [...texts], replace, plain, drawnTexts, namedTexts };
}

module.exports = { commaFont, letterBox, looseLabels, readCode, writeCode, openSwf, fullFonts };
