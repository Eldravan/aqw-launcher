'use strict';
// Janela de plugins, com abas. Na primeira, a lista à esquerda e as opções do escolhido à direita.

/** Botão que mostra a tecla escolhida; clique nele e aperte outra para trocar. */
function keyField(def, save) {
  const button = el('button', { className: 'red', textContent: def.value || 'Nenhuma' });
  const message = el('small', { textContent: def.help });
  button.setAttribute('aria-label', `${def.label}: ${button.textContent}`);
  let waiting = false;
  const stop = (value) => {
    waiting = false;
    launcher.capturingKey(false);
    if (value != null) save(value);
    button.textContent = def.value || 'Nenhuma';
    button.setAttribute('aria-label', `${def.label}: ${button.textContent}`);
    message.textContent = def.help;
  };
  button.onclick = () => {
    if (waiting) return;
    waiting = true;
    launcher.capturingKey(true);
    button.textContent = 'Aperte a tecla…';
    message.textContent = 'F1 a F10, ou Ctrl/Alt com letra ou número. Esc cancela, Delete tira a tecla.';
  };
  button.onblur = () => { if (waiting) stop(); };
  button.onkeydown = (event) => {
    if (!waiting) return;
    event.preventDefault();
    if (event.key === 'Escape') return stop();
    if (event.key === 'Delete' || event.key === 'Backspace') return stop('');
    if (/^F([1-9]|10)$/.test(event.key)) return stop(event.key);
    const letter = event.code.match(/^(?:Key|Digit)([A-Z0-9])$/)?.[1];
    if (letter && !event.shiftKey && event.ctrlKey !== event.altKey) stop(`${event.ctrlKey ? 'Ctrl' : 'Alt'}+${letter}`);
  };
  return el('div', { className: 'setting row' }, el('span', {}, def.label, message), button);
}

const recentViews = new Set(); // listas de drops recentes na tela
let recentDrops = [];
const listViews = new Map(); // "plugin opção" -> atualiza a lista na tela
const noticeViews = new Set(); // botões que mostram o aviso do plugin

/** Drops recentes: um clique põe o item na lista, outro tira. */
function recentField(input) {
  const box = el('div', { className: 'recent' });
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const draw = () => {
    const lines = input.value.split('\n').filter((line) => line.trim());
    box.hidden = !recentDrops.length;
    box.replaceChildren(el('small', { textContent: 'Drops recentes: clique para aceitar sempre' }), ...recentDrops.map((name) => {
      const listed = lines.some((line) => same(line, name));
      const button = el('button', {}, el('span', { textContent: name }), el('span', { className: 'mark', textContent: listed ? '✓' : '+' }));
      button.setAttribute('aria-pressed', listed);
      button.onclick = () => {
        input.value = (listed ? lines.filter((line) => !same(line, name)) : [...lines, name]).join('\n');
        input.dispatchEvent(new Event('input'));
      };
      return button;
    }));
  };
  input.addEventListener('input', draw);
  recentViews.add(draw);
  draw();
  return box;
}

/** Procura entre os itens do jogador: um clique põe na lista, outro tira. */
function itemField(input) {
  const box = el('div', { className: 'recent' });
  const search = el('input', { type: 'search', placeholder: 'Procurar nos seus itens' });
  search.setAttribute('aria-label', search.placeholder);
  const results = el('div', { className: 'recent' });
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  let names = [];
  const draw = () => {
    const lines = input.value.split('\n').filter((line) => line.trim());
    const wanted = search.value.trim().toLowerCase();
    const found = wanted ? names.filter((name) => name.toLowerCase().includes(wanted)) : [];
    const text = !names.length ? 'Entre no jogo para escolher entre os seus itens.' : !wanted ? 'Os do banco aparecem depois que você o abre no jogo.'
      : !found.length ? 'Nenhum item seu com esse nome. Se ainda não tem, escreva o nome na lista.' : found.length > 8 ? `Mostrando 8 de ${found.length}. Escreva mais do nome.` : 'Clique para marcar.';
    results.replaceChildren(el('small', { textContent: text }), ...found.slice(0, 8).map((name) => {
      const listed = lines.some((line) => same(line, name));
      const button = el('button', {}, el('span', { textContent: name }), el('span', { className: 'mark', textContent: listed ? '✓' : '+' }));
      button.setAttribute('aria-pressed', listed);
      button.onclick = () => {
        input.value = (listed ? lines.filter((line) => !same(line, name)) : [...lines, name]).join('\n');
        input.dispatchEvent(new Event('input'));
      };
      return button;
    }));
  };
  const load = () => launcher.itemNames().then((list) => { names = list; draw(); });
  search.onfocus = load;
  search.oninput = draw;
  input.addEventListener('input', draw);
  box.append(search, results);
  draw();
  load();
  return box;
}

const lastNotice = (plugin) => activity.find((a) => a.plugin === plugin.name);

/** Botão do plugin; a resposta dele, um aviso, aparece embaixo. */
function buttonField(plugin, def) {
  const button = el('button', { className: 'red', textContent: def.label, disabled: !plugin.enabled });
  const message = el('small', { textContent: plugin.enabled ? def.help : 'Ligue o plugin para usar.' });
  let before = null; // último aviso antes do clique
  button.onclick = () => {
    before = lastNotice(plugin)?.time ?? 0;
    launcher.setSetting(plugin.id, def.key, null);
  };
  noticeViews.add(() => {
    const notice = lastNotice(plugin);
    if (before !== null && notice && notice.time !== before) message.textContent = notice.text;
  });
  return el('div', { className: 'setting row' }, el('span', {}, message), button);
}

/** Alternativas para escolher uma, com a imagem de cada uma, se houver. */
function choiceField(plugin, def, save, help) {
  const buttons = def.options.map(({ value, label, image }) => {
    const button = el('button', { type: 'button' }, ...(image ? [plateView(image)] : []), el('span', { className: 'name', textContent: label }));
    button.setAttribute('aria-pressed', value === def.value);
    button.onclick = () => {
      for (const other of buttons) other.setAttribute('aria-pressed', other === button);
      save(value);
    };
    return button;
  });
  const grid = (label, own) => {
    const box = el('div', { className: 'pictures choices' }, ...buttons.filter((_, at) => Boolean(def.options[at].own) === own));
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', label);
    return box;
  };
  return el('div', { className: 'setting' }, def.label, ...help, ...(def.own ? [ownField(plugin, def, buttons), grid('Suas molduras', true)] : []), grid(def.label, false));
}

let ownNotice = ''; // o resultado da última imagem adicionada; adicionar redesenha a tela

/** Adicionar e remover molduras do próprio jogador, e o guia para criar uma. */
function ownField(plugin, def, buttons) {
  const message = el('small', { textContent: ownNotice || 'Quer usar a sua? Adicione a imagem parada, a animada ou as duas. O guia ensina a criar, sozinho ou com uma IA.' });
  message.setAttribute('role', 'status');
  ownNotice = '';
  const input = el('input', { type: 'file', hidden: true });
  let moving = false;
  const pick = (animated) => { moving = animated; input.accept = animated ? '.png,.apng,.webp,.gif' : 'image/png,image/webp,image/jpeg'; input.click(); };
  const add = el('button', { className: 'red', textContent: 'Adicionar', onclick: () => pick(false) });
  const addMoving = el('button', { className: 'red', textContent: 'Adicionar animada', onclick: () => pick(true) });
  const remove = el('button', { className: 'red', textContent: 'Remover' });
  const mine = () => def.options.find((o) => o.own && o.value === def.value);
  const reset = () => { remove.textContent = 'Remover'; remove.hidden = !mine(); };
  for (const button of buttons) button.addEventListener('click', reset);
  reset();
  remove.onclick = () => {
    if (remove.textContent === 'Remover') { remove.textContent = 'Remover mesmo?'; return; }
    ownNotice = 'Removida. Ela foi para a Lixeira.';
    launcher.removePlate(plugin.id, def.value).catch(() => { ownNotice = ''; message.textContent = 'Não deu para remover. Tente de novo.'; reset(); });
  };
  input.onchange = async () => {
    const [file] = input.files;
    input.value = '';
    if (!file) return;
    add.disabled = addMoving.disabled = true;
    message.textContent = moving ? 'Preparando a animação… Pode levar alguns segundos.' : 'Preparando a imagem…';
    try {
      const { data, cut } = await preparePlate(file, moving);
      ownNotice = cut ? 'Pronto. Cortei as partes que cobriam o nome, as barras ou o rosto.' : 'Pronto.';
      await launcher.addPlate(plugin.id, file.name, data);
    } catch (error) {
      ownNotice = '';
      message.textContent = error.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, '');
      add.disabled = addMoving.disabled = false;
    }
  };
  return el('div', { className: 'own' }, message, el('div', {}, add, addMoving, remove, el('button', { className: 'red', textContent: 'Guia', onclick: () => launcher.plateGuide() }), input));
}

function settingField(plugin, def) {
  if (def.type === 'button') return buttonField(plugin, def);
  const save = (value) => { def.value = value; launcher.setSetting(plugin.id, def.key, value); };
  const help = def.help ? [el('small', { textContent: def.help })] : [];
  if (def.type === 'boolean') {
    const box = el('input', { type: 'checkbox', checked: def.value, onchange: () => save(box.checked) });
    return el('label', { className: 'setting row' }, el('span', {}, def.label, ...help), box);
  }
  if (def.type === 'key') return keyField(def, save);
  if (def.type === 'delay') {
    const input = el('input', { type: 'number', min: def.min, max: def.max, step: 'any', value: def.value });
    // Só salva ao terminar, para não aplicar um número pela metade.
    input.onchange = () => {
      const ms = input.value === '' ? def.default : Math.round(Math.min(def.max, Math.max(def.min, Number(input.value))));
      input.value = ms;
      save(ms);
    };
    return el('label', { className: 'setting row' }, el('span', {}, def.label, ...help), input);
  }
  if (def.type === 'choice') return choiceField(plugin, def, save, help);
  const list = def.type === 'list';
  const input = el(list ? 'textarea' : 'input', { value: list ? def.value.join('\n') : def.value });
  if (list) input.rows = 8; else input.type = 'text';
  let timer;
  input.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(() => save(list ? input.value.split('\n') : input.value), 300);
  };
  if (!list) return el('label', { className: 'setting' }, def.label, ...help, input);
  listViews.set(`${plugin.id} ${def.key}`, (value) => {
    if (document.activeElement === input || value.join('\n') === def.value.join('\n')) return;
    def.value = value;
    input.value = value.join('\n');
    for (const draw of recentViews) draw();
  });

  return el('div', { className: 'setting' }, el('label', {}, def.label, ...help, input), ...(def.suggest === 'drops' ? [recentField(input)] : def.suggest === 'items' ? [itemField(input)] : []));
}

let plugins = [];
let tab = 'plugins';
let version = '';
let update = { step: 'idle' }; // busca de versão nova
let pluginUpdate = { step: 'idle' };
let hub = { step: 'idle', items: [] }; // plugins publicados
let selected = null; // o plugin aberto à direita
let engine = {}; // launcher da Artix: caminho e se está aberto
let activity = [];
let shown = '';

function drawList() {
  const focused = document.activeElement.dataset?.focus; // redesenhar não pode tirar o foco de quem usa o teclado
  const wanted = $('search').value.trim().toLowerCase();
  $('search').hidden = plugins.length <= 6;
  $('list').replaceChildren(...plugins.filter((p) => $('search').hidden || p.name.toLowerCase().includes(wanted)).map((plugin) => {
    const icon = el('img', { src: plugin.icon ?? 'art/plugin.svg', alt: '' });
    const name = el('button', { onclick: () => open(plugin.id) }, icon, el('span', { textContent: plugin.name }));
    const current = plugin.id === selected ? 'current' : '';
    name.setAttribute('aria-current', Boolean(current));
    name.dataset.focus = `abrir ${plugin.id}`;
    if (plugin.error) return el('li', { className: `error ${current}` }, name);
    const toggle = el('input', { type: 'checkbox', checked: plugin.enabled, onchange: () => launcher.setEnabled(plugin.id, toggle.checked) });
    toggle.setAttribute('aria-label', `Ligar ${plugin.name}`);
    toggle.dataset.focus = `ligar ${plugin.id}`;
    return el('li', { className: current }, name, toggle);
  }));
  if (focused) document.querySelector(`[data-focus="${CSS.escape(focused)}"]`)?.focus();
}

function open(id) {
  selected = id;
  drawList();
  drawDetail();
}

function openTab(name) {
  tab = name;
  for (const button of $('tabs').children) button.setAttribute('aria-selected', button.dataset.tab === tab);
  $('side').hidden = tab !== 'plugins';
  $('detail').scrollTop = 0;
  drawDetail();
  if (tab === 'hub') launcher.loadHub();
}

/** Um plugin do hub: baixar, ou abrir as opções se o jogador já tem. */
function hubItem(item) {
  const mine = plugins.find((p) => p.id === item.id);
  const { name, description, version: number, icon, permissions = [] } = mine ?? item;
  const about = [mine && 'Você já tem', number && `versão ${number}`, permissions.length && `pode: ${permissions.join(', ')}`].filter(Boolean).join(' · ');
  const problem = mine ? mine.error : item.problem ?? item.error;
  const button = el('button', { className: 'red', textContent: mine ? 'Abrir' : item.working ? 'Baixando…' : 'Baixar', disabled: !mine && Boolean(item.error || item.working) || hub.step === 'working' });
  button.setAttribute('aria-label', `${button.textContent} ${name}`);
  button.dataset.focus = `hub ${item.id}`;
  button.onclick = () => {
    if (!mine) { launcher.installPlugin(item.id); return; }
    selected = item.id;
    drawList();
    openTab('plugins');
  };
  return el('div', { className: 'setting row hub' }, el('img', { src: icon ?? 'art/plugin.svg', alt: '' }),
    el('span', {}, el('b', { textContent: name }), description ? el('small', { textContent: description }) : '', about ? el('small', { textContent: about }) : '',
      problem ? el('small', { className: 'error', textContent: problem }) : ''), button);
}

function drawHub() {
  const focused = $('detail').contains(document.activeElement) ? document.activeElement.dataset.focus : null;
  const at = $('detail').scrollTop;
  const name = (item) => (plugins.find((p) => p.id === item.id) ?? item).name ?? item.id;
  const has = (item) => plugins.some((p) => p.id === item.id);
  const items = [...hub.items].sort((a, b) => has(a) - has(b) || name(a).localeCompare(name(b), 'pt-BR')); // primeiro, os que faltam
  const text = {
    idle: 'Procurando…', working: 'Procurando…', error: hub.text,
    done: items.every(has) ? 'Você já tem todos os plugins do hub.' : 'Escolha um e clique em Baixar. Ele vem desligado; ligue na aba Plugins.',
  }[hub.step];
  const message = el('small', { textContent: text });
  message.setAttribute('role', 'status');
  const again = el('button', { className: 'red', textContent: hub.step === 'error' ? 'Tentar de novo' : 'Procurar', disabled: hub.step === 'working', onclick: () => launcher.loadHub(true) });
  again.dataset.focus = 'hub procurar';
  $('detail').replaceChildren(el('div', { className: 'setting row' }, el('span', {}, 'Plugins do Doomgate, no GitHub', message), again), ...items.map(hubItem));
  $('detail').scrollTop = at;
  if (focused) $('detail').querySelector(`[data-focus="${CSS.escape(focused)}"]`)?.focus();
}

function drawActivity() {
  const today = new Date().toDateString();
  const clock = (time) => {
    const date = new Date(time);
    const day = date.toDateString() === today ? {} : { day: '2-digit', month: '2-digit' };
    return date.toLocaleString('pt-BR', { ...day, hour: '2-digit', minute: '2-digit' });
  };
  const log = el('ol', { id: 'log' }, ...activity.map(({ time, plugin, text }) => el('li', {}, el('time', { textContent: clock(time) }), `${plugin}: ${text}`)));
  $('detail').replaceChildren(activity.length ? log : el('p', { textContent: 'Nada por enquanto. Os avisos dos plugins aparecem aqui.' }));
}

function updateField() {
  const [text, label, action] = {
    idle: ['Procura uma versão nova no GitHub.', 'Verificar', launcher.checkUpdate],
    checking: ['Procurando…', 'Verificar'],
    current: ['Você já tem a versão mais recente.', 'Verificar', launcher.checkUpdate],
    found: update.install
      ? [`Versão ${update.version} disponível. ${update.light ? 'É rápida: o' : 'O'} jogo fecha, e o launcher abre de novo sozinho, já com os plugins novos.`, 'Atualizar', launcher.installUpdate]
      : [`Versão ${update.version} disponível. Aqui não dá para instalar sozinho: baixe na página do GitHub.`, 'Abrir página', launcher.openRelease],
    downloading: [`Baixando a versão ${update.version}: ${update.percent}%`, 'Atualizar'],
    installing: ['Atualizando. O launcher já abre de novo.', 'Atualizar'],
    error: [`Não deu para atualizar: ${update.text}.`, 'Tentar de novo', launcher.checkUpdate],
  }[update.step];
  const message = el('small', { textContent: text });
  message.setAttribute('role', 'status');
  return el('div', { className: 'setting row' }, el('span', {}, 'Atualizar o launcher', message),
    el('button', { className: 'red', textContent: label, disabled: !action, onclick: () => action() }));
}

function pluginsField() {
  const { step, text } = pluginUpdate;
  const working = step === 'working';
  const message = el('small', { textContent: working ? 'Procurando e baixando…' : text ?? 'Troca os que você já tem pelos mais novos do hub. Suas opções continuam.' });
  message.setAttribute('role', 'status');
  return el('div', { className: 'setting row' }, el('span', {}, 'Atualizar os plugins', message),
    el('button', { className: 'red', textContent: step === 'error' ? 'Tentar de novo' : 'Atualizar', disabled: working, onclick: () => launcher.updatePlugins() }));
}

let login = { images: [], current: '' }; // imagens da pasta e a escolhida
let loginView = null; // fica pronta entre um desenho e outro, para as miniaturas não piscarem

/** Converte para JPEG no formato da tela do jogo (960x550), cortando as sobras e sem ampliar. */
async function loginJpeg(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const { naturalWidth: w, naturalHeight: h } = image;
  const width = Math.min(w, h * 960 / 550);
  const height = width * 550 / 960;
  const canvas = el('canvas', { width: Math.max(1, Math.round(Math.min(3840, width))) });
  canvas.height = Math.max(1, Math.round(canvas.width * 550 / 960));
  const pen = canvas.getContext('2d');
  pen.fillRect(0, 0, canvas.width, canvas.height); // fundo preto para as transparentes
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, (w - width) / 2, (h - height) / 2, width, height, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', 1); });
  return new Uint8Array(await blob.arrayBuffer());
}

function loginField() {
  const message = el('small', { textContent: engine.online
    ? 'Coloque suas imagens na pasta e escolha uma. Como você está jogando, a troca aparece quando o jogo abrir de novo.'
    : 'Coloque suas imagens na pasta e escolha uma. As deitadas e grandes ficam melhores.' });
  message.setAttribute('role', 'status');
  const choice = (name, label, src, convert) => {
    const picture = src ? el('img', { src, alt: '', loading: 'lazy', decoding: 'async' }) : el('span', { className: 'none', textContent: 'AQW' });
    const button = el('button', { title: label }, picture, el('span', { className: 'name', textContent: label }));
    button.setAttribute('aria-pressed', name === login.current);
    button.dataset.focus = `login ${name}`;
    button.onclick = async () => {
      if (grid.dataset.busy) return; // uma troca por vez
      grid.dataset.busy = 'true';
      message.textContent = 'Trocando a imagem…';
      let jpeg = null;
      try { if (convert) jpeg = await loginJpeg(src); } catch { message.textContent = `Não deu para abrir ${name}. Tente outra imagem.`; delete grid.dataset.busy; return; }
      try {
        await launcher.chooseLogin(name, jpeg);
        message.textContent = engine.online ? 'Pronto. A imagem aparece quando o jogo abrir de novo.' : engine.running ? 'Pronto. A imagem aparece quando você fechar esta janela.' : 'Pronto.';
      } catch { message.textContent = 'Não deu para trocar a imagem. Tente de novo.'; }
      delete grid.dataset.busy;
    };
    return button;
  };
  const grid = el('div', { className: 'pictures' });
  const draw = () => {
    const focused = grid.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
    grid.replaceChildren(choice('', 'Doomgate', 'art/login.jpg'), choice(':jogo', 'Original do jogo'),
      ...login.images.map(({ name, changed }) => choice(name, name.replace(/\.[^.]+$/, ''), `login-image/${encodeURIComponent(name)}?${changed}`, true)));
    if (focused) grid.querySelector(`[data-focus="${CSS.escape(focused)}"]`)?.focus();
  };
  draw();
  const node = el('div', { className: 'setting' }, el('div', { className: 'head' }, el('span', {}, 'Imagem da tela de login', message),
    el('button', { className: 'red', textContent: 'Abrir pasta', onclick: () => launcher.openLoginFolder() })), grid);
  return { node, draw };
}

function drawLauncher() {
  loginView ??= loginField();
  const change = el('button', { className: 'red', textContent: engine.path ? 'Trocar' : 'Escolher', onclick: () => launcher.chooseEngine() });
  const about = 'O programa oficial da Artix, que abre o jogo. Só troque se ele mudou de pasta ou de versão.'
    + (engine.running ? ' Ao trocar, o jogo fecha e abre de novo.' : '');
  $('detail').replaceChildren(el('div', { className: 'setting row' }, el('span', {}, 'Launcher da Artix', el('small', { textContent: about }), el('small', { textContent: engine.path ?? 'Nenhum escolhido.' })), change),
  loginView.node,
  updateField(),
  pluginsField(),
  el('div', { className: 'setting' }, `Doomgate ${version}`, el('small', {
    textContent: 'Launcher não oficial de AdventureQuest Worlds com suporte a plugins. Ele abre o jogo pelo programa da Artix, e cada recurso extra é um plugin que você liga, configura ou cria.',
  })));
}

function drawDetail() {
  recentViews.clear();
  noticeViews.clear();
  listViews.clear();
  if (tab === 'activity') { drawActivity(); return; }
  if (tab === 'launcher') { drawLauncher(); return; }
  if (tab === 'hub') { drawHub(); return; }
  const plugin = plugins.find((p) => p.id === selected);
  if (!plugin) {
    $('detail').replaceChildren(el('p', { textContent: 'Nenhum plugin instalado. Baixe na aba Hub, ou coloque a pasta do plugin na pasta de plugins e clique nas duas setinhas ao lado.' }));
    return;
  }
  const parts = [el('h2', { textContent: plugin.name })];
  if (plugin.error) parts.push(el('p', { className: 'error', textContent: plugin.error }));
  else {
    const about = [plugin.enabled ? 'Ligado' : 'Desligado', plugin.version && `versão ${plugin.version}`, plugin.author && `por ${plugin.author}`,
      plugin.permissions.length && `pode: ${plugin.permissions.join(', ')}`].filter(Boolean).join(' · ');
    parts.push(el('p', { textContent: plugin.description }), el('p', { className: 'about', textContent: about }), ...plugin.settings.map((def) => settingField(plugin, def)));
  }
  $('detail').replaceChildren(...parts);
}

function render(state) {
  const { running, online } = state;
  version = state.version;
  $('status').dataset.online = online;
  $('status').textContent = online ? 'Conectado ao jogo' : running ? 'Jogo aberto' : 'Jogo fechado';
  if (engine.path !== state.engine || engine.running !== running || engine.online !== online) {
    if (engine.online !== online) loginView = null; // o aviso muda
    engine = { path: state.engine, running, online };
    if (tab === 'launcher') drawLauncher();
  }
  if (JSON.stringify(login) !== JSON.stringify(state.login)) {
    login = state.login;
    loginView?.draw();
  }
  if (JSON.stringify(update) !== JSON.stringify(state.update)) {
    update = state.update;
    if (tab === 'launcher') drawLauncher();
  }
  if (JSON.stringify(pluginUpdate) !== JSON.stringify(state.pluginUpdate)) {
    pluginUpdate = state.pluginUpdate;
    if (tab === 'launcher') drawLauncher();
  }
  if (JSON.stringify(hub) !== JSON.stringify(state.hub)) {
    hub = state.hub;
    if (tab === 'hub') drawHub();
  }
  const news = state.activity[0]?.time !== activity[0]?.time || state.activity.length !== activity.length;
  activity = state.activity;
  if (news && tab === 'activity') drawActivity();
  if (news) for (const draw of noticeViews) draw();
  if (recentDrops.join('\n') !== state.recentDrops.join('\n')) {
    recentDrops = state.recentDrops;
    for (const draw of recentViews) draw();
  }
  // Só redesenha se os plugins mudaram, para não atrapalhar quem está digitando.
  const next = JSON.stringify(state.plugins, (key, value) => (key === 'value' ? undefined : value));
  if (next === shown) {
    for (const plugin of state.plugins) for (const def of plugin.settings) listViews.get(`${plugin.id} ${def.key}`)?.(def.value);
    return;
  }
  shown = next;
  plugins = state.plugins.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  if (!plugins.some((p) => p.id === selected)) selected = plugins[0]?.id ?? null;
  drawList();
  if (tab === 'plugins' || tab === 'hub') drawDetail();
}

$('search').oninput = drawList;
for (const button of $('tabs').children) button.onclick = () => openTab(button.dataset.tab);
$('close').onclick = () => launcher.closePlugins();
openTab(tab);
$('folder').onclick = () => launcher.openFolder();
$('rescan').onclick = () => launcher.rescan();
launcher.on('state', render);
launcher.state().then(render);
