'use strict';
// Menu de um plugin sobre o jogo. O apertar do mouse não chega aqui (veja button.js): o arrasto começa quando o mouse,
// já em cima da barra e solto, se mexe com o botão apertado. main.js leva a janela junto do mouse.
let free = false; // o mouse esteve na barra sem botão apertado
let dragging = false;
const drop = async () => { const was = dragging; dragging = false; return was && launcher.dropPanel(); };
for (const part of [$('fold'), $('icon')]) { // a barra, ou o ícone quando está recolhido
  part.onmouseleave = () => { if (!dragging) free = false; };
  part.onmousemove = (event) => {
    if (!(event.buttons & 1)) { free = true; drop(); return; }
    if (free && !dragging) { dragging = true; launcher.dragPanel(); }
  };
  part.onmouseup = async (event) => {
    if (event.button !== 0 || await drop()) return;
    if ($('pin').contains(event.target)) launcher.pinPanel(); else launcher.togglePanel();
  };
}
launcher.on('size', (scale) => document.body.style.setProperty('--s', scale));
launcher.on('panel', ({ title, rows, open, pinned, icon, height, right }) => {
  $('title').textContent = title;
  $('panel').classList.toggle('open', open);
  $('panel').style.setProperty('--h', height);
  $('panel').classList.toggle('right', right);
  const src = icon ?? 'art/plugin.svg';
  if ($('icon').getAttribute('src') !== src) $('icon').src = src; // sem piscar
  $('icon').title = pinned ? t('Mostrar {title}', { title }) : t('Mostrar {title}. Arraste para mudar de lugar', { title });
  $('panel').classList.toggle('pinned', pinned);
  $('pin').title = pinned ? t('Soltar') : t('Fixar no lugar');
  $('fold').title = pinned ? t('Recolher') : t('Recolher. Arraste para mudar de lugar');
  $('fold').setAttribute('aria-expanded', open);
  const at = $('rows').scrollTop;
  $('rows').replaceChildren(...rows.map(({ text, value, full, empty }) => el('li', { className: full ? 'full' : empty ? 'empty' : '', title: text }, el('span', { textContent: text }), el('b', { textContent: value }))));
  $('rows').scrollTop = at;
});
