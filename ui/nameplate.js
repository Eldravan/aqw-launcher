'use strict';
// Só o desenho: src/embed.js decide quando e que pedaço aparece, e o mouse passa direto para o jogo.
const OPEN = 70; // ms para um pedaço sumir
const CLOSE = 130; // ms para voltar

const box = plateView('');
const canvas = el('canvas');
const pen = canvas.getContext('2d');
let picture = null; // a imagem à vista, já carregada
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
};

function animate() {
  clearTimeout(timer);
  timer = 0;
  if (!moving || !effects.length) return;
  timer = setTimeout(animate, FRAME);
  if (!running) draw(); // com um pedaço sumindo ou voltando, step() já desenha
}

function draw() {
  const { width, height } = canvas.getBoundingClientRect();
  const [w, h] = [Math.round(width * devicePixelRatio), Math.round(height * devicePixelRatio)];
  if (!w || !picture) return;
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
  const next = new Image();
  next.onload = () => { if (wanted === image) { picture = next; use(); } };
  next.src = image;
});
launcher.on('motion', (value) => { moving = value; animate(); });
launcher.on('bag', (visible) => box.firstChild.classList.toggle('bag', visible));
