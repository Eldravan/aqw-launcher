'use strict';
const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const opened = new Set(); // listas abertas, para continuarem assim quando o menu é redesenhado

function settingField(plugin, def) {
  const save = (value) => launcher.setSetting(plugin.id, def.key, value);
  const help = def.help ? [el('small', { textContent: def.help })] : [];
  if (def.type === 'boolean') {
    const box = el('input', { type: 'checkbox', checked: def.value, onchange: () => save(box.checked) });
    return el('label', { className: 'setting check' }, box, el('span', {}, def.label, ...help));
  }
  const list = def.type === 'list';
  const input = el(list ? 'textarea' : 'input', { value: list ? def.value.join('\n') : def.value });
  if (list) input.rows = 5; else input.type = 'text';
  let timer;
  input.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(() => save(list ? input.value.split('\n') : input.value), 300);
  };
  if (!list) return el('label', { className: 'setting' }, def.label, ...help, input);

  // A lista fica atrás de um botão para não ocupar o menu.
  const key = `${plugin.id}/${def.key}`;
  const count = el('span', { className: 'count' });
  const showCount = () => {
    const total = input.value.split('\n').filter((line) => line.trim()).length;
    count.textContent = total || '';
  };
  input.addEventListener('input', showCount);
  input.setAttribute('aria-label', def.label);
  const box = el('div', {}, ...help, input);
  const button = el('button', { className: 'expand' }, el('span', { textContent: def.label }), count);
  const show = (open) => {
    box.hidden = !open;
    button.setAttribute('aria-expanded', open);
    if (open) opened.add(key); else opened.delete(key);
  };
  button.onclick = () => { show(box.hidden); if (!box.hidden) input.focus(); };
  showCount();
  show(opened.has(key));
  return el('div', { className: 'setting' }, button, box);
}

function card(plugin) {
  if (plugin.error) {
    return el('article', {}, el('div', { className: 'top' }, plugin.name), el('p', { className: 'error', textContent: plugin.error }));
  }
  const toggle = el('input', { type: 'checkbox', checked: plugin.enabled, onchange: () => launcher.setEnabled(plugin.id, toggle.checked) });
  const access = plugin.permissions;
  const node = el('article', {}, el('label', { className: 'top' }, plugin.name, toggle), el('p', { textContent: plugin.description }));
  // Só ao passar o mouse, para não encher o menu.
  if (access.length) node.firstChild.title = `Pode: ${access.join(', ')}`;
  if (plugin.author) node.append(el('p', { textContent: `Por ${plugin.author}${plugin.version ? `, versão ${plugin.version}` : ''}` }));
  if (plugin.enabled) node.append(...plugin.settings.map((def) => settingField(plugin, def)));
  return node;
}

let shown = '';
function render(state) {
  const { engine, running, online, plugins } = state;
  $('status').dataset.online = online;
  $('status').textContent = online ? 'Conectado ao jogo' : running ? 'Jogo aberto' : 'Jogo fechado';
  $('play').textContent = engine ? 'Jogar' : 'Escolher o launcher da Artix';
  $('play').hidden = running;
  $('play').onclick = () => (engine ? launcher.play() : launcher.chooseEngine());
  $('hint').textContent = running ? (state.embedded ? 'Abrindo o jogo…' : 'O jogo está aberto em outra janela.')
    : engine ? '' : 'Só na primeira vez: mostre onde está o Artix Games Launcher.';
  $('engine').disabled = running;
  $('engine').title = running ? 'Feche o jogo para trocar' : engine ?? '';
  // Só redesenha a lista se ela mudou, para não atrapalhar quem está digitando.
  const next = JSON.stringify(plugins);
  if (next === shown) return;
  shown = next;
  $('list').replaceChildren(...(plugins.length ? plugins.map(card)
    : [el('article', {}, el('p', { textContent: 'Nenhum plugin instalado. Abra a pasta, coloque a pasta do plugin lá dentro e clique em "Procurar plugins".' }))]));
}

function log({ plugin, text }) {
  $('activity').hidden = false;
  const time = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  $('log').prepend(el('li', { textContent: `${time} ${plugin}: ${text}` }));
  while ($('log').children.length > 50) $('log').lastChild.remove();
}

function showPanel(open) {
  $('panel').hidden = !open;
  $('toggle').setAttribute('aria-expanded', open);
  $('toggle').title = open ? 'Recolher o menu' : 'Abrir o menu';
  $('toggle').setAttribute('aria-label', $('toggle').title);
}
$('toggle').onclick = async () => showPanel(await launcher.togglePanel($('panel').hidden));
// O jogo ocupa a área à direita do menu.
new ResizeObserver(() => launcher.setLeft($('stage').getBoundingClientRect().left)).observe($('stage'));
$('engine').onclick = () => launcher.chooseEngine();
$('folder').onclick = () => launcher.openFolder();
$('rescan').onclick = () => launcher.rescan();
launcher.on('state', render);
launcher.on('notify', log);
launcher.state().then((state) => { showPanel(state.panelOpen); render(state); });
