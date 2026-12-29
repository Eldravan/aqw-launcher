'use strict';
// Prepara a imagem de uma moldura do jogador: tira o fundo rosa, recorta, encaixa os aros e protege o que o jogo escreve.
const PLATE = { width: 1075, height: 520 }; // 5 pontos por medida do palco (215x104)
const MOVING = { width: 645, height: 312 }; // a animada: 3 pontos por medida, para pesar pouco
const MAX_FRAMES = 60;

/** O que nenhuma moldura pode cobrir, nas medidas do palco. src/embed.js também olha estes pontos. */
function clearPlate(pen, unit) {
  pen.save();
  pen.globalCompositeOperation = 'destination-out';
  pen.beginPath();
  for (const [x, y] of [[90, 25.4], [164, 25.4], [187, 30.7], [197.8, 36], [197.8, 79.8], [90, 79.8]]) pen.lineTo(x * unit, y * unit); // nome, classe e barras
  pen.closePath();
  pen.moveTo(71.2 * unit, 48.4 * unit);
  pen.arc(49.2 * unit, 48.4 * unit, 22 * unit, 0, 7); // rosto
  pen.rect(8 * unit, 4 * unit, 6 * unit, 8.5 * unit); // onde o Travel Menu minimizado aparece
  pen.rect(158 * unit, 86 * unit, 34 * unit, 18 * unit); // onde as janelas do jogo aparecem
  pen.fill();
  pen.restore();
}

// Os cinco círculos do jogo em volta do retrato: x, y e raio, os mesmos do recorte .plate em style.css.
const HOLES = [[25.6, 23.9, 10.1], [76.9, 25.4, 9.7], [12.7, 52, 11.5], [25.7, 77, 11.2], [77, 76, 9.5]];
// Até onde, para fora do círculo, o desenho acompanha o ajuste: nunca até o círculo vizinho.
const REACH = HOLES.map(([x, y, r]) => Math.min(8.5, ...HOLES.filter((one) => one[0] !== x).map(([a, b, c]) => Math.hypot(a - x, b - y) - r - c)));

// O lado de dentro do painel no molde: de onde até onde vai a parte vazia, na horizontal e na vertical.
const PANEL = [[88.2, 200.4], [24, 80.7]];

/** Às vezes a IA desenha tudo mais para cima ou menor. Mede o painel e devolve a parte da imagem que vale. */
function placePanel({ data, width, height }, from) {
  const unit = width / 215;
  const solid = (x, y) => { const [px, py] = [Math.round(x * unit), Math.round(y * unit)]; return px < 0 || py < 0 || px >= width || py >= height || data[(py * width + px) * 4 + 3] > 160; };
  const edge = (x, y, dx, dy) => { let far = 0; while (!solid(x + dx * far, y + dy * far)) far += 0.2; return dx * far + dy * far + (dx ? x : y); };
  const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1];
  const rows = [38, 42, 46, 50, 54, 58, 62];
  const columns = [105, 115, 125, 135, 145, 155, 165, 175];
  const found = [
    [middle(rows.map((y) => edge(140, y, -1, 0))), middle(rows.map((y) => edge(140, y, 1, 0)))],
    [middle(columns.map((x) => edge(x, 52, 0, -1))), middle(columns.map((x) => edge(x, 52, 0, 1)))],
  ];
  const next = [...from];
  found.forEach(([start, end], axis) => {
    const [a, b] = PANEL[axis];
    const size = (end - start) / (b - a);
    if (Math.max(Math.abs(start - a), Math.abs(end - b)) < 4 || Math.abs(size - 1) > 0.15 || Math.abs(start - a) > 25) return; // já está no lugar, ou não é um painel
    const stage = axis ? 104 : 215;
    next[axis] += (start - a * size) * from[axis + 2] / stage;
    next[axis + 2] *= size;
  });
  return next;
}

/** O círculo que passa mais perto dos pontos, ou null. */
function fitCircle(points) {
  const m = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  for (const [x, y] of points) [x, y, 1].forEach((a, i) => [x, y, 1, x * x + y * y].forEach((b, j) => { m[i][j] += a * b; }));
  for (let i = 0; i < 3; i++) {
    const by = m[i][i];
    if (Math.abs(by) < 1e-9) return null;
    for (let j = i; j < 4; j++) m[i][j] /= by;
    for (let k = 0; k < 3; k++) if (k !== i) { const times = m[k][i]; for (let j = i; j < 4; j++) m[k][j] -= times * m[i][j]; }
  }
  const [x, y] = [m[0][3] / 2, m[1][3] / 2];
  return { x, y, r: Math.sqrt(m[2][3] + x * x + y * y) };
}

/** As IAs desenham os aros um pouco fora do molde. Acha cada um na imagem: [{ hole, x, y, r }], nas medidas do palco. */
function findRings({ data, width, height }) {
  const unit = width / 215;
  const empty = (x, y) => { const [px, py] = [Math.round(x * unit), Math.round(y * unit)]; return px >= 0 && py >= 0 && px < width && py < height && data[(py * width + px) * 4 + 3] < 90; };
  return HOLES.flatMap((hole, index) => {
    const [cx, cy, radius] = hole;
    let points = [];
    for (let i = 0; i < 90; i++) {
      const [dx, dy] = [Math.cos(i * Math.PI / 45), Math.sin(i * Math.PI / 45)];
      for (let far = 0; far < radius * 1.7; far += 0.15) if (!empty(cx + dx * far, cy + dy * far)) { points.push([cx + dx * far, cy + dy * far]); break; }
    }
    // Um dente ou uma ponta entra no círculo: tira o que ficou para dentro e mede de novo.
    let ring = null;
    for (let turn = 0; turn < 6 && points.length >= 45; turn++) {
      ring = fitCircle(points);
      if (!ring) return [];
      const off = ([x, y]) => Math.hypot(x - ring.x, y - ring.y) - ring.r;
      const kept = points.filter((point) => off(point) > -0.6 && off(point) < 1.2);
      if (kept.length === points.length) break;
      points = kept;
      ring = null;
    }
    const good = ring && Math.hypot(ring.x - cx, ring.y - cy) < 4 && ring.r > radius * 0.65 && ring.r < radius * 1.35;
    return good ? [{ hole, reach: REACH[index], ...ring }] : [];
  });
}

/** Puxa cada aro para o lugar certo do jogo; o desenho em volta acompanha e o resto não se mexe. */
function alignRings(image, rings) {
  const { data, width, height } = image;
  const unit = width / 215;
  const out = new Uint8ClampedArray(data);
  const at = new Float32Array(4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [sx, sy] = [x / unit, y / unit];
    let [dx, dy, total] = [0, 0, 0];
    for (const { hole: [cx, cy, radius], reach, x: rx, y: ry, r } of rings) {
      const far = Math.hypot(sx - cx, sy - cy) - radius;
      if (far >= reach) continue;
      const t = Math.max(0, far) / reach;
      const pull = 1 - t * t * (3 - 2 * t);
      dx += pull * (rx + (sx - cx) * r / radius - sx);
      dy += pull * (ry + (sy - cy) * r / radius - sy);
      total += pull;
    }
    if (!total) continue;
    const [fx, fy] = [(sx + dx / Math.max(1, total)) * unit, (sy + dy / Math.max(1, total)) * unit];
    const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
    at.fill(0);
    for (let k = 0; k < 4; k++) {
      const [px, py] = [x0 + (k & 1), y0 + (k >> 1)];
      if (px < 0 || py < 0 || px >= width || py >= height) continue;
      const from = (py * width + px) * 4;
      const alpha = data[from + 3] * (k & 1 ? fx - x0 : 1 - fx + x0) * (k >> 1 ? fy - y0 : 1 - fy + y0);
      for (let c = 0; c < 3; c++) at[c] += data[from + c] * alpha;
      at[3] += alpha;
    }
    const to = (y * width + x) * 4;
    for (let c = 0; c < 3; c++) out[to + c] = at[3] ? at[c] / at[3] : 0;
    out[to + 3] = at[3];
  }
  return new ImageData(out, width, height);
}

/** Tira o rosa do fundo. O rosa misturado na borda do desenho sai junto. */
function dropPink({ data }) {
  for (let i = 0; i < data.length; i += 4) {
    const much = Math.min(data[i], data[i + 2]) - data[i + 1]; // quanto há de rosa neste ponto
    if (much <= 60) continue;
    const alpha = Math.max(0, 1 - (much - 60) / 150);
    if (alpha < 0.12) { data[i + 3] = 0; continue; }
    for (const [at, back] of [[0, 255], [1, 0], [2, 255]]) data[i + at] = (data[i + at] - (1 - alpha) * back) / alpha;
    data[i + 3] = alpha * 255;
  }
}

/** Os quadros da imagem, um de cada vez: { picture, time }, com o tempo em ms. Uma imagem parada tem um só. */
async function* readFrames(file) {
  const type = { png: 'image/png', apng: 'image/png', webp: 'image/webp', gif: 'image/gif' }[file.name.split('.').at(-1).toLowerCase()];
  let decoder = null;
  let count = 1;
  if (type) {
    decoder = new ImageDecoder({ data: await file.arrayBuffer(), type });
    await decoder.tracks.ready;
    await decoder.completed;
    count = decoder.tracks.selectedTrack?.frameCount ?? 1;
  }
  if (count === 1) { decoder?.close(); yield { picture: await createImageBitmap(file), time: 0, count }; return; }
  if (count > 900) throw Object.assign(new Error(t('A animação é longa demais. Use até 4 segundos.')), { long: true });
  const jump = Math.ceil(count / MAX_FRAMES); // quadros demais pesam: usa um a cada tantos, no mesmo ritmo
  let waiting = null;
  for (let i = 0; i < count; i++) {
    const { image } = await decoder.decode({ frameIndex: i });
    const ms = (image.duration ?? 0) / 1000;
    const time = ms < 20 ? 100 : ms; // como os navegadores fazem com tempos quase zero
    if (i % jump) { waiting.time += time; image.close(); continue; }
    if (waiting) yield waiting;
    waiting = { picture: await createImageBitmap(image), time, count };
    image.close();
  }
  yield waiting;
  decoder.close();
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });

/** Junta os quadros { png, x, y, w, h, time } em um PNG animado. O primeiro precisa ter o tamanho inteiro. */
function joinFrames(frames) {
  const parts = [];
  const chunk = (name, ...bodies) => {
    const size = bodies.reduce((sum, body) => sum + body.length, 0);
    const all = new Uint8Array(size + 12);
    const view = new DataView(all.buffer);
    view.setUint32(0, size);
    all.set([...name].map((letter) => letter.charCodeAt(0)), 4);
    let at = 8;
    for (const body of bodies) { all.set(body, at); at += body.length; }
    let crc = 0xffffffff;
    for (let i = 4; i < at; i++) crc = CRC[(crc ^ all[i]) & 255] ^ (crc >>> 8);
    view.setUint32(at, ~crc >>> 0);
    parts.push(all);
  };
  const numbers = (...list) => { const all = new Uint8Array(list.length * 4); list.forEach((n, i) => new DataView(all.buffer).setUint32(i * 4, n)); return all; };
  const pieces = (png, wanted) => {
    const view = new DataView(png.buffer, png.byteOffset, png.length);
    const found = [];
    for (let at = 8; at < png.length; at += view.getUint32(at) + 12) {
      if (String.fromCharCode(...png.subarray(at + 4, at + 8)) === wanted) found.push(png.subarray(at + 8, at + 8 + view.getUint32(at)));
    }
    return found;
  };
  parts.push(frames[0].png.slice(0, 8));
  chunk('IHDR', pieces(frames[0].png, 'IHDR')[0]);
  chunk('acTL', numbers(frames.length, 0));
  let order = 0;
  for (const { png, x, y, w, h, time } of frames) {
    const ms = Math.round(time);
    chunk('fcTL', numbers(order++, w, h, x, y), new Uint8Array([ms >> 8, ms, 1000 >> 8, 1000 & 255, 0, 0])); // troca o pedaço, sem misturar
    if (order === 1) chunk('IDAT', ...pieces(png, 'IDAT'));
    else chunk('fdAT', numbers(order++), ...pieces(png, 'IDAT'));
  }
  chunk('IEND');
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) { all.set(part, at); at += part.length; }
  return all;
}

/** Só o pedaço que mudou desde o quadro anterior, ou null se nada mudou. */
function changedArea(now, before, width) {
  let [left, top, right, bottom] = [width, Infinity, -1, -1];
  const [a, b] = [new Uint32Array(now.buffer), new Uint32Array(before.buffer)];
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    const [x, y] = [i % width, Math.floor(i / width)];
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = y;
  }
  return right < 0 ? null : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

/** Devolve { data, cut, frames }: o PNG pronto, se algo foi cortado e quantos quadros tem. O erro já vem em palavras simples. */
async function preparePlate(file, animated = false) {
  const size = animated ? MOVING : PLATE;
  const make = (width, height) => Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true });
  const save = async (canvas) => new Uint8Array(await (await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))).arrayBuffer());
  const pen = make(size.width, size.height);
  pen.imageSmoothingQuality = 'high';
  const solid = () => { let n = 0; const all = pen.getImageData(0, 0, size.width, size.height).data; for (let i = 3; i < all.length; i += 4) if (all[i] > 60) n++; return n * (PLATE.width / size.width) ** 2; };
  const frames = [];
  let setup = null; // medido no primeiro quadro e igual em todos, para a moldura não tremer
  let last = null;
  const reader = readFrames(file);
  for (;;) {
    let step;
    try { step = await reader.next(); } catch (error) {
      if (error.long) throw error;
      throw new Error(animated ? t('Não deu para abrir a animação. Use APNG, WebP ou GIF.') : t('Não deu para abrir a imagem. Use um PNG.'));
    }
    if (step.done) break;
    const { picture, time, count } = step.value;
    const { width: w, height: h } = picture;
    if (!setup) {
      if (animated && count === 1) throw new Error(t('Esta imagem está parada. Para ela, use o botão Adicionar.'));
      const near = (ratio) => Math.abs(w / h / ratio - 1) < 0.02;
      // O molde do guia tem 1536x1024, e a placa ocupa a faixa do meio. Uma imagem de 1075x520 já é só a placa.
      const from = near(3 / 2) ? [15.5, 148, 1505, 728].map((n) => n * w / 1536) : near(215 / 104) ? [0, 0, w, h] : null;
      if (!from) throw new Error(t('A imagem tem {w}x{h}. Use 1536x1024, como o molde, ou 1075x520.', { w, h }));
      if (w < (animated ? 600 : 700)) throw new Error(t('A imagem é pequena demais ({w}x{h}). Use 1536x1024 ou 1075x520.', { w, h }));
      setup = { from, whole: make(w, h) };
    }
    const { whole } = setup;
    whole.clearRect(0, 0, w, h);
    whole.drawImage(picture, 0, 0);
    picture.close();
    const image = whole.getImageData(0, 0, w, h);
    if (setup.pink === undefined) {
      const corners = [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]].map(([x, y]) => image.data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4));
      setup.pink = corners.filter(([r, g, b, a]) => a > 250 && r > 200 && b > 200 && g < 90).length >= 3;
      if (!setup.pink && corners.filter(([, , , a]) => a < 20).length < 3) throw new Error(t('O fundo precisa ser transparente ou rosa liso (#FF00FF), como no molde.'));
    }
    if (setup.pink) { dropPink(image); whole.putImageData(image, 0, 0); }

    const crop = () => { pen.clearRect(0, 0, size.width, size.height); pen.drawImage(whole.canvas, ...setup.from, 0, 0, size.width, size.height); return pen.getImageData(0, 0, size.width, size.height); };
    if (!setup.rings) setup.from = placePanel(crop(), setup.from);
    const drawn = crop();
    setup.rings ??= findRings(drawn);
    if (setup.rings.length) pen.putImageData(alignRings(drawn, setup.rings), 0, 0);
    const before = setup.cut === undefined ? solid() : 0;
    clearPlate(pen, size.width / 215);
    if (setup.cut === undefined) {
      const after = solid();
      if (after < 2000) throw new Error(t('Não sobrou nada da moldura. Desenhe em volta da placa, como no molde.'));
      setup.cut = before - after > 1500;
    }
    if (!animated) return { data: await save(pen.canvas), cut: setup.cut, frames: 1 };

    const { data } = pen.getImageData(0, 0, size.width, size.height);
    const area = last ? changedArea(data, last, size.width) : { x: 0, y: 0, w: size.width, h: size.height };
    last = data;
    if (!area) { frames.at(-1).time += time; continue; }
    const part = make(area.w, area.h);
    part.drawImage(pen.canvas, -area.x, -area.y);
    frames.push({ png: await save(part.canvas), ...area, time });
  }
  if (frames.length < 2) throw new Error(t('Os quadros da animação são todos iguais.'));
  const data = joinFrames(frames);
  if (data.length > 16 * 1024 * 1024) throw new Error(t('A animação ficou pesada demais. Use menos quadros.'));
  return { data, cut: setup.cut, frames: frames.length };
}
