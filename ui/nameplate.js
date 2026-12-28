'use strict';
// Só o desenho: src/embed.js decide quando e que pedaço aparece, e o mouse passa direto para o jogo.
const OPEN = 70; // ms para um pedaço sumir
const CLOSE = 130; // ms para voltar

const box = plateView('');
const canvas = el('canvas');
const pen = canvas.getContext('2d');
let picture = null; // a imagem à vista, já carregada
let film = null; // { frames: [{ picture, until }], length } de uma moldura animada do jogador
let wanted = ''; // a última pedida
box.querySelector('img').replaceWith(canvas);
document.body.append(box);

let holes = []; // { x, y, w, h, r, open, on }, nas medidas do palco; open vai de 0 a 1
let last = 0;
let running = false;

// ---- Efeitos ----
const FRAME = 42; // ms entre quadros da animação: uns 24 por segundo
let effects = []; // { type, x, y, size, color }
let moving = false; // main.js desliga quando a moldura não está à vista
let timer = 0;
const still = document.createElement('canvas'); // a moldura já no tamanho certo, para não encolher a cada quadro
const faint = (color, alpha) => color + Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16).padStart(2, '0');
const pale = (color) => '#' + [1, 3, 5].map((at) => { const n = parseInt(color.slice(at, at + 2), 16); return Math.round(n + (255 - n) * 0.75).toString(16).padStart(2, '0'); }).join('');
const deep = (color) => '#' + [1, 3, 5].map((at) => Math.round(parseInt(color.slice(at, at + 2), 16) * 0.55 + (at === 5 ? 60 : 0)).toString(16).padStart(2, '0')).join(''); // a borda escura da chama
const chance = (seed) => { const n = Math.sin(seed * 127.1) * 43758.5453; return n - Math.floor(n); };

const paint = {
  // Um ponto que acende e apaga, como o olho do dragão.
  pulse({ x, y, size, color }, unit, time) {
    const force = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time / 520)) ** 2;
    const light = pen.createRadialGradient(x * unit, y * unit, 0, x * unit, y * unit, size * unit);
    light.addColorStop(0, faint(color, 0.95 * force));
    light.addColorStop(0.3, faint(color, 0.5 * force));
    light.addColorStop(1, faint(color, 0));
    pen.globalCompositeOperation = 'source-atop'; // só em cima do desenho
    pen.fillStyle = light;
    pen.fillRect((x - size) * unit, (y - size) * unit, 2 * size * unit, 2 * size * unit);
  },
  // Um reflexo que corre pela moldura de tempos em tempos.
  shine({ size, color }, unit, time) {
    const at = (time % 6500) / 1300;
    if (at > 1) return;
    const x = (-40 + at * 300) * unit;
    const light = pen.createLinearGradient(x, 0, x + size * 2 * unit, size * 0.8 * unit);
    light.addColorStop(0, faint(color, 0));
    light.addColorStop(0.5, faint(color, 0.6));
    light.addColorStop(1, faint(color, 0));
    pen.globalCompositeOperation = 'source-atop';
    pen.fillStyle = light;
    pen.fillRect(0, 0, canvas.width, canvas.height);
  },
  // Brasas que sobem. Só acima da placa: nunca passam na frente do nome, das barras ou do rosto.
  embers({ x, y, size, color }, unit, time) {
    pen.save();
    pen.beginPath();
    pen.rect(0, 0, canvas.width, 20 * unit);
    pen.clip();
    pen.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 11; i++) {
      const life = 1500 + 900 * chance(i + 1);
      const turn = Math.floor(time / life + chance(i + 20));
      const age = time / life + chance(i + 20) - turn;
      const seed = i * 31 + turn;
      const px = (x + (chance(seed) - 0.3) * 5 + age * size * (0.3 + chance(seed + 7)) + Math.sin(age * 7 + i) * 0.8) * unit;
      const py = (y - age * size * (0.45 + 0.4 * chance(seed + 3))) * unit;
      const radius = (0.7 + 0.7 * chance(seed + 5)) * (1 - age * 0.5) * unit;
      const alpha = Math.min(1, age * 6, 1.7 * (1 - age));
      const light = pen.createRadialGradient(px, py, 0, px, py, radius * 2.4);
      light.addColorStop(0, faint(pale(color), alpha)); // o miolo é a mesma cor, quase branca
      light.addColorStop(0.35, faint(color, alpha));
      light.addColorStop(1, faint(color, 0));
      pen.fillStyle = light;
      pen.fillRect(px - radius * 2.4, py - radius * 2.4, radius * 4.8, radius * 4.8);
    }
    pen.restore();
  },
  // As partes do desenho que já têm esta cor, como runas e joias, acendem uma depois da outra, em volta do retrato.
  glow({ color }, unit, time) {
    if (light.from !== picture || light.color !== color || light.width !== canvas.width || light.height !== canvas.height) makeLight(color, unit);
    const turn = turning.getContext('2d');
    turn.globalCompositeOperation = 'copy';
    turn.drawImage(light, 0, 0);
    const around = turn.createConicGradient(time / 520, 49.2 * unit, 48.4 * unit);
    for (let i = 0; i <= 24; i++) around.addColorStop(i / 24, faint('#000000', 0.05 + 0.95 * (0.5 + 0.5 * Math.cos(i / 12 * Math.PI)) ** 3));
    turn.globalCompositeOperation = 'destination-in';
    turn.fillStyle = around;
    turn.fillRect(0, 0, turning.width, turning.height);
    pen.globalCompositeOperation = 'lighter';
    pen.drawImage(turning, 0, 0);
  },
  // Uma chama pequena que nasce em um ponto, como o olho de uma caveira, e sobe afinando. lean: para que lado ela pende.
  flame({ x, y, size, color, lean }, unit, time) {
    pen.save();
    pen.beginPath();
    pen.rect(0, 0, canvas.width, 25.2 * unit); // nunca passa na frente do nome
    pen.clip();
    pen.globalCompositeOperation = 'source-over';
    const dot = (px, py, radius, shade, alpha) => {
      const light = pen.createRadialGradient(px * unit, py * unit, 0, px * unit, py * unit, radius * unit);
      light.addColorStop(0, faint(shade, alpha));
      light.addColorStop(0.45, faint(shade, alpha * 0.55));
      light.addColorStop(1, faint(shade, 0));
      pen.fillStyle = light;
      pen.fillRect((px - radius) * unit, (py - radius) * unit, 2 * radius * unit, 2 * radius * unit);
    };
    const own = x + y; // cada chama no seu ritmo
    const alive = 0.85 + 0.15 * Math.sin(time / 173 + own);
    for (const [shade, wide, tall, alpha, count, seed] of [[deep(color), 0.22, 1, 0.65, 14, 1], [color, 0.16, 0.78, 0.85, 14, 40], [pale(color), 0.095, 0.4, 0.95, 10, 80]]) {
      for (let i = 0; i < count; i++) {
        const one = seed + own * 7 + i;
        const age = (time / 810 + (i + chance(one) * 0.7) / count) % 1;
        const side = lean * age * 1.8 + Math.sin(age * 5 - time / 260 + own) * 0.9 * age + (chance(one + 5) - 0.5) * 0.6;
        dot(x + side, y - age * size * tall * (0.75 + 0.5 * chance(one + 3)), wide * size * (1 - age * 0.8) * alive, shade, alpha * Math.min(1, age * 8 + 0.3) * (1 - age) ** 0.8);
      }
    }
    for (let i = 0; i < 3; i++) {
      const all = time / 1620 + (i + chance(own + i)) / 3;
      const age = all % 1;
      const one = own * 13 + i * 5 + Math.floor(all);
      dot(x + lean * age * 2.8 + Math.sin(age * 6 + one), y - size * (0.24 + age * 1.07), 0.72 * (1 - age * 0.4), color, Math.min(1, age * 5, 1.6 * (1 - age)));
    }
    pen.restore();
  },
};

// Para o efeito "glow": só o que tem a cor pedida, com um halo em volta. Fica pronto até a moldura ou o tamanho mudar.
const light = document.createElement('canvas');
const turning = document.createElement('canvas');
function makeLight(color, unit) {
  const size = { width: canvas.width, height: canvas.height };
  Object.assign(light, size, { from: picture, color });
  Object.assign(turning, size);
  const wanted = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  const grey = (wanted[0] + wanted[1] + wanted[2]) / 3;
  const long = Math.hypot(...wanted.map((n) => n - grey)) || 1;
  const parts = Object.assign(document.createElement('canvas'), size);
  const first = parts.getContext('2d');
  const image = still.getContext('2d').getImageData(0, 0, size.width, size.height);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const own = (data[i] + data[i + 1] + data[i + 2]) / 3;
    const near = wanted.reduce((sum, n, c) => sum + (data[i + c] - own) * (n - grey), 0) / long; // quanto o ponto puxa para a cor
    data[i + 3] = data[i + 3] > 120 ? 255 * Math.max(0, Math.min(1, (near - 65) / 45)) : 0;
    for (let c = 0; c < 3; c++) data[i + c] = wanted[c];
  }
  first.putImageData(image, 0, 0);
  const halo = light.getContext('2d');
  halo.drawImage(still, 0, 0);
  halo.globalCompositeOperation = 'source-in'; // o halo só em cima do desenho
  halo.filter = `blur(${1.8 * unit}px)`;
  halo.drawImage(parts, 0, 0);
  halo.filter = 'none';
  halo.globalCompositeOperation = 'lighter';
  halo.drawImage(light, 0, 0);
  halo.globalAlpha = 0.7;
  halo.drawImage(parts, 0, 0);
}

function animate() {
  clearTimeout(timer);
  timer = 0;
  if (!moving || !(film || effects.length)) return;
  timer = setTimeout(animate, FRAME);
  if (!running) draw(); // com um pedaço sumindo ou voltando, step() já desenha
}

/** Abre a imagem: { picture, film }. Podem ter vários quadros as do jogador e as do plugin com nome terminado em "-animada.png". */
async function open(image) {
  if (image.startsWith('own-image/') || /-animada\.png(\?|$)/.test(image)) {
    const decoder = new ImageDecoder({ data: await (await fetch(image)).arrayBuffer(), type: 'image/png' });
    await decoder.tracks.ready;
    await decoder.completed;
    const count = decoder.tracks.selectedTrack.frameCount;
    const frames = [];
    let until = 0;
    for (let frameIndex = 0; frameIndex < count; frameIndex++) {
      const one = (await decoder.decode({ frameIndex })).image;
      until += (one.duration ?? 100000) / 1000;
      frames.push({ picture: await createImageBitmap(one), until });
      one.close();
    }
    decoder.close();
    return { picture: frames[0].picture, film: count > 1 ? { frames, length: until } : null };
  }
  const next = new Image();
  next.src = image;
  await next.decode();
  return { picture: next, film: null };
}

function draw() {
  const { width, height } = canvas.getBoundingClientRect();
  const [w, h] = [Math.round(width * devicePixelRatio), Math.round(height * devicePixelRatio)];
  if (!w || !picture) return;
  if (film) { const now = performance.now() % film.length; picture = film.frames.find((one) => now < one.until).picture; }
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } else { pen.globalAlpha = 1; pen.clearRect(0, 0, w, h); }
  if (still.width !== w || still.height !== h || still.from !== picture) {
    Object.assign(still, { width: w, height: h, from: picture });
    const once = still.getContext('2d');
    once.imageSmoothingQuality = 'high';
    once.drawImage(picture, 0, 0, w, h);
  }
  pen.globalCompositeOperation = 'source-over';
  pen.globalAlpha = 1;
  pen.drawImage(still, 0, 0);
  const unit = w / 215;
  for (const effect of effects) paint[effect.type](effect, unit, performance.now());
  pen.globalCompositeOperation = 'destination-out';
  pen.fillStyle = '#000';
  for (const hole of holes) {
    pen.globalAlpha = hole.open * hole.open * (3 - 2 * hole.open);
    pen.beginPath();
    pen.roundRect(hole.x * unit, hole.y * unit, hole.w * unit, hole.h * unit, hole.r * unit);
    pen.fill();
  }
}

function step(now) {
  const passed = Math.max(0, Math.min(34, now - last)); // o primeiro quadro pode vir com a hora de antes
  last = now;
  for (const hole of holes) hole.open = hole.on ? Math.min(1, hole.open + passed / OPEN) : hole.open - passed / CLOSE;
  holes = holes.filter((hole) => hole.on || hole.open > 0);
  draw();
  running = holes.some((hole) => !hole.on || hole.open < 1);
  if (running) requestAnimationFrame(step);
}

launcher.on('cut', (text) => {
  const wanted = text ? text.split('/').map((one) => one.split(' ').map(Number)) : [];
  for (const hole of holes) hole.on = false;
  for (const [x, y, w, h, r] of wanted) {
    // A medida pode variar um pouco: é o mesmo pedaço, só acerta o lugar.
    const same = holes.find((hole) => !hole.on && hole.w === w && hole.h === h && Math.abs(hole.x - x) < 6 && Math.abs(hole.y - y) < 6);
    if (same) Object.assign(same, { x, y, on: true });
    else holes.push({ x, y, w, h, r, open: 0, on: true });
  }
  if (running) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(step);
});
launcher.on('size', (scale) => { document.body.style.setProperty('--s', scale); draw(); });
new ResizeObserver(draw).observe(canvas);
launcher.on('nameplate', ({ image, effects: list }) => {
  const use = () => { effects = list; draw(); animate(); };
  if (image === wanted && picture) { use(); return; }
  wanted = image;
  // Carrega à parte: até a nova chegar, fica a anterior. Trocar o endereço da que está à vista guardava uma cópia vazia.
  open(image).then((next) => {
    const old = film;
    if (wanted === image) { ({ picture, film } = next); use(); }
    for (const one of (wanted === image ? old : next.film)?.frames ?? []) one.picture.close();
  }).catch(() => { if (wanted === image) wanted = ''; });
});
launcher.on('motion', (value) => { moving = value; animate(); });
launcher.on('bag', (visible) => box.firstChild.classList.toggle('bag', visible));
