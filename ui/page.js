'use strict';
// Janela de um plugin (aqw.window): abas com cartões, só de texto e imagens da pasta dele.
let page = null;
let tab = 0;

const ready = new Map(); // endereço -> a imagem já pintada. Pintar um SVG demora, e na abertura isso travava o fade
const painted = (src, className, keep) => {
  const from = ready.get(src);
  if (!from) return el('img', { className, src, alt: '' });
  const node = el('canvas', { className, width: from.width, height: from.height });
  node.getContext('2d').drawImage(from, 0, 0);
  if (keep) node.style.aspectRatio = `${from.width} / ${from.height}`;
  return node;
};
// O texto de uma linha, com o ícone de cada palavra pedida logo antes dela.
const rich = (text, icons = []) => {
  const parts = [text];
  for (const [word, src] of icons) {
    const at = parts.findIndex((part) => typeof part === 'string' && part.includes(word));
    if (at < 0) continue;
    const start = parts[at].indexOf(word);
    parts.splice(at, 1, parts[at].slice(0, start), el('span', { className: 'named' }, painted(src, ''), word), parts[at].slice(start + word.length));
  }
  return parts;
};
const card = ({ title, tag, image, lines, picture }) => el('section', { className: 'card' },
  image ? painted(image, '') : el('span'),
  el('div', {}, el('h2', { textContent: title }), el('p', { className: 'tag', textContent: tag })),
  el('dl', {}, ...lines.flatMap(([label, text, icons]) => [el('dt', { textContent: label }), el('dd', {}, ...rich(text, icons))])),
  picture ? painted(picture, 'picture', true) : '');

function draw() {
  $('heading').textContent = page.title;
  $('tabs').replaceChildren(...page.tabs.map(({ title }, index) => {
    const button = el('button', { textContent: title, onclick: () => { tab = index; draw(); $('cards').scrollTop = 0; } });
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', index === tab);
    return button;
  }));
  const { note = '', cards = [] } = page.tabs[tab] ?? {};
  $('note').textContent = note;
  $('note').hidden = !note;
  $('cards').replaceChildren(...cards.map(card));
}

launcher.on('page', (next) => {
  const same = JSON.stringify(next) === JSON.stringify(page); // aberto de novo: já está desenhado
  if (next.id !== page?.id || tab >= next.tabs.length) tab = 0;
  page = next;
  if (!same) draw();
  Promise.allSettled([...document.querySelectorAll('#cards img')].map((img) => img.decode())).then(() => launcher.pageDrawn(next.id));
});
// Uma de cada vez, para não pesar no jogo. { src, wide, tall }: a medida na tela, em pixels da página; a que faltar sai da proporção.
launcher.on('warm', async (list) => {
  for (const { src, wide, tall } of list) {
    if (ready.has(src)) continue;
    const img = new Image();
    img.src = src;
    try {
      await img.decode();
      const scale = Math.max(2, devicePixelRatio) * (wide ? wide / img.naturalWidth : tall / img.naturalHeight);
      const canvas = el('canvas', { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) });
      canvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, canvas.width, canvas.height);
      ready.set(src, canvas);
    } catch { /* fica a imagem comum */ }
  }
});
$('close').onclick = () => launcher.closePage();
document.onkeydown = (event) => { if (event.key === 'Escape') launcher.closePage(); };
