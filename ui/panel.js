'use strict';
// Menu de um plugin sobre o jogo. O apertar do mouse não chega aqui (veja button.js): o arrasto começa quando o mouse,
// já em cima da barra e solto, se mexe com o botão apertado. main.js leva a janela junto do mouse.
let free = false; // o mouse esteve na barra sem botão apertado
let dragging = false;
let id = null; // o plugin deste menu
const drop = async () => { const was = dragging; dragging = false; return was && launcher.dropPanel(); };
for (const part of [$('fold'), $('icon')]) { // a barra, ou o ícone quando está recolhido
  part.onmouseleave = () => { if (!dragging) free = false; };
  part.onmousemove = (event) => {
    if (!(event.buttons & 1)) { free = true; drop(); return; }
    if (free && !dragging) { dragging = true; launcher.dragPanel(id); }
  };
  part.onmouseup = async (event) => {
    if (event.button !== 0 || await drop()) return;
    if ($('pin').contains(event.target)) launcher.pinPanel(id); else launcher.togglePanel(id);
  };
}
// Aberto, o botão vira a setinha de voltar.
$('icon').addEventListener('mouseenter', () => { if ($('panel').matches('.tray.open')) { $('icon').dataset.name = t('Voltar'); hint($('icon')); } });
$('icon').addEventListener('mouseleave', () => { if ($('panel').matches('.tray')) hint(null); });
let dock = ''; // os ícones que estão na barrinha: sem mudar, só a luz deles muda, com a transição
/** O nome do ícone em que o mouse está, ao lado da barrinha. main.js abre lugar para ele na janela. */
function hint(node) {
  $('hint').classList.toggle('seen', Boolean(node));
  if (!node) { launcher.trayHint(null); return; }
  $('hint').textContent = node.dataset.name;
  const { top, height } = node.getBoundingClientRect();
  $('hint').style.top = `${top + (height - $('hint').offsetHeight) / 2}px`;
  const { x, y, width, height: tall } = $('hint').getBoundingClientRect();
  launcher.trayHint({ x: x - 8, y: y - 2, width: width + 16, height: tall + 4 });
}
// Arrastar um ícone muda a ordem. Como no arrasto dos menus, começa quando o mouse, já em cima e solto, se mexe com o botão apertado.
let ready = null; // o ícone em que o mouse esteve sem botão apertado
let moving = null; // o que está sendo arrastado
let sorted = false; // já trocou de lugar
function endSort() {
  if (!moving) return false;
  const done = sorted;
  moving.classList.remove('moving');
  moving = ready = null;
  sorted = false;
  if (done) {
    const ids = [...$('rows').children].map((node) => node.dataset.id);
    dock = JSON.stringify(ids.map((one) => JSON.parse(dock).find(([known]) => known === one))); // já está na tela: não desenha de novo
    launcher.sortTray(ids.filter(Boolean));
  }
  return done;
}
function sortOver(node, event) {
  if (!(event.buttons & 1)) { endSort(); ready = node; return; }
  if (!moving) {
    if (ready !== node) return;
    moving = node;
    node.classList.add('moving');
    hint(null);
  }
  if (node === moving || !node.dataset.id) return; // a engrenagem fica no fim
  const nodes = [...$('rows').children];
  const before = nodes.map((one) => one.offsetTop);
  if (nodes.indexOf(moving) < nodes.indexOf(node)) node.after(moving); else node.before(moving);
  sorted = true;
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  for (const [index, one] of nodes.entries()) if (one.offsetTop !== before[index]) one.animate([{ transform: `translateY(${before[index] - one.offsetTop}px)` }, { transform: 'none' }], { duration: 150, easing: 'ease-out' });
}
$('rows').addEventListener('mouseleave', () => { ready = null; endSort(); });
/** O botão flutuante aberto: uma barrinha com os plugins ligados. Uns abrem e fecham; outros têm uma luz, ligada ou desligada. */
function drawTray(apps) {
  const list = [...apps, { id: '', icon: 'art/gear.svg', name: t('Configurar'), opens: true, on: false }];
  const key = JSON.stringify(list.map((app) => [app.id, app.icon, app.opens]));
  if (key !== dock) {
    dock = key;
    launcher.trayHint(null);
    $('hint').classList.remove('seen');
    $('rows').replaceChildren(...list.map((app, index) => {
      const node = el('li', { className: `app ${app.id ? (app.opens ? 'opens' : 'auto') : 'gear'}` }, el('img', { src: app.icon ?? 'art/plugin.svg', alt: '', draggable: false }), el('i'));
      node.style.setProperty('--i', index);
      node.dataset.id = app.id;
      node.onmouseenter = () => { if (!moving) hint(node); };
      node.onmousemove = (event) => { if (app.id || moving) sortOver(node, event); };
      node.onmouseleave = () => hint(null);
      node.onmouseup = (event) => {
        if (event.button !== 0 || endSort()) return;
        if (app.id) launcher.tapTray(app.id); else { hint(null); launcher.togglePanel(id); launcher.togglePlugins(); }
      };
      return node;
    }));
  }
  for (const app of list) {
    const node = [...$('rows').children].find((one) => one.dataset.id === app.id);
    node.classList.toggle('on', app.on);
    node.dataset.name = app.opens ? app.name : app.on ? t('{name}: ligado', { name: app.name }) : t('{name}: desligado', { name: app.name });
    node.setAttribute('aria-label', node.dataset.name);
    if (node.matches(':hover') && $('hint').classList.contains('seen')) hint(node);
  }
}
launcher.on('size', (scale) => document.body.style.setProperty('--s', scale));
launcher.on('panel', ({ title, rows, open, pinned, icon, height, right, button, tray, ...look }) => {
  id = look.id;
  $('title').textContent = title;
  $('panel').classList.toggle('open', open);
  $('panel').style.setProperty('--h', height);
  $('panel').classList.toggle('right', right);
  $('panel').classList.toggle('tray', Boolean(tray));
  $('panel').classList.toggle('up', Boolean(tray && look.up));
  if (tray) { $('panel').style.setProperty('--by', look.by); drawTray(tray); } // --by: a altura do botão, de onde a barrinha cresce
  if (tray && !open) $('hint').classList.remove('seen');
  const src = icon ?? (tray ? (open ? 'art/apps-open.svg' : 'art/apps.svg') : 'art/plugin.svg');
  if ($('icon').getAttribute('src') !== src) $('icon').src = src; // sem piscar
  $('icon').title = tray ? '' : button ? title : pinned ? t('Mostrar {title}', { title }) : t('Mostrar {title}. Arraste para mudar de lugar', { title });
  $('panel').classList.toggle('pinned', pinned);
  $('pin').title = pinned ? t('Soltar') : t('Fixar no lugar');
  $('fold').title = pinned ? t('Recolher') : t('Recolher. Arraste para mudar de lugar');
  $('fold').setAttribute('aria-expanded', open);
  if (tray) return;
  const at = $('rows').scrollTop;
  $('rows').replaceChildren(...rows.map(({ text, value, full, empty }) => el('li', { className: full ? 'full' : empty ? 'empty' : '', title: text }, el('span', { textContent: text }), el('b', { textContent: value }))));
  $('rows').scrollTop = at;
});
