'use strict';
// Novidades: abre sozinha uma vez em cada versão, na tela de login, e depois pelo botão de lá.
// Versão nova: mude CURRENT, passe o que for antigo para `before` e troque o destaque. Um teste confere CURRENT.
const CURRENT = '1.0.25';

const now = () => [
  ['screen', t('Textos no lugar certo'), t('Com a tradução ligada, o texto fica no centro do botão e não entra mais embaixo da moeda.')],
  ['book', t('Guia de comandos do Twilly'), t('Com a tradução ligada, os comandos e os emotes aparecem em colunas alinhadas.')],
];
const before = () => [
  ['news', t('Janela de novidades'), t('Abre sozinha uma vez depois de cada atualização. Para ver de novo, use o botão Novidades, na tela de login.'), '1.0.24'],
  ['update', t('Checar atualizações na entrada'), t('O botão fica na tela de login. Se houver versão nova, ele mesmo atualiza.'), '1.0.24'],
  ['screen', t('Menus em monitores menores'), t('A janela de plugins e os guias encolhem para caber na área do jogo.'), '1.0.22'],
  ['speed', t('O jogo roda mais liso'), t('O launcher olha a tela só quando precisa, e o jogo trava menos.'), '1.0.21'],
  ['plate', t('Placa do personagem livre'), t('O botão flutuante e o Olho no Estoque não ficam mais em cima dela.'), '1.0.20'],
  ['book', t('Dois guias novos'), t('Encantamentos e poções, abertos por cima do jogo. Baixe na aba Hub.'), '1.0.19'],
];
const SPEECH = ['Welcome, hero. Come closer…', 'Boas-vindas, herói. Chegue mais perto…'];

let tab = 0;
let translated = false;
let timer = 0;

const card = ([image, title, text, version]) => el('section', { className: 'card' }, el('img', { src: `art/news-${image}.svg`, alt: '' }),
  el('div', {}, el('h2', { textContent: title }), version ? el('p', { className: 'tag', textContent: t('Versão {version}', { version }) }) : '', el('p', { textContent: text })));

function hero() {
  const words = el('b');
  const language = el('small');
  const balloon = el('button', { className: 'balloon', title: t('Clique para traduzir') }, language, words);
  const say = () => {
    words.textContent = SPEECH[Number(translated)];
    language.textContent = translated ? 'Português' : 'English';
  };
  const turn = () => { clearTimeout(timer); translated = !translated; balloon.classList.remove('turn'); void balloon.offsetWidth; balloon.classList.add('turn'); say(); };
  balloon.onclick = turn;
  say();
  clearTimeout(timer);
  if (!translated) timer = setTimeout(turn, 2200);
  return el('section', { className: 'hero' }, el('div', { className: 'body' }), ...Array.from({ length: 12 }, () => el('i')), balloon,
    el('div', { className: 'pitch' }, el('span', { className: 'beta', textContent: t('BETA, em teste') }), el('h2', { textContent: t('O AQW em português') }),
      el('p', { textContent: t('A tradução chegou a Battleon: falas, botões e quests da cidade, além do tutorial com as 6 cutscenes. Ainda é um teste.') }),
      el('button', { className: 'red', textContent: t('Ver no Hub'), onclick: () => launcher.openHub() })));
}

const steps = () => el('ol', { className: 'steps' }, ...[t('Baixe a tradução na aba Hub.'), t('Ligue na aba Plugins.'), t('Feche e abra o Doomgate, e entre em /join battleon.')].map((text) => el('li', { textContent: text })));
const risk = () => el('p', { className: 'risk' }, el('b', { textContent: t('Risco de ban.') }), ' ', t('A tradução modifica o que chega ao jogo. Ela vem desligada; use uma conta que você aceite perder.'));

function draw() {
  $('tabs').replaceChildren(...[t('Nesta versão'), t('Versões anteriores')].map((text, index) => {
    const button = el('button', { textContent: text, onclick: () => { tab = index; draw(); $('stories').scrollTop = 0; } });
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', index === tab);
    return button;
  }));
  clearTimeout(timer);
  $('stories').replaceChildren(...(tab ? before().map(card) : [hero(), steps(), risk(), ...now().map(card)]));
}

launcher.on('language', draw);
$('close').onclick = () => launcher.closeNews();
document.onkeydown = (event) => { if (event.key === 'Escape') launcher.closeNews(); };
draw();
