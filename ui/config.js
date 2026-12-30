'use strict';
// Botões da tela de login, só com o símbolo. Sobre o jogo, só o soltar do mouse chega (veja button.js).
// O nome do botão, ou a resposta da busca, aparece logo acima, e a janela só abre lugar para ele nessa hora.
let press = null; // o que o botão de atualizar faz agora
let step = 'idle';
let answer = ''; // a resposta da busca, que fica um tempo na tela
let over = null; // o botão com o mouse em cima
let timer = 0;

function tip() {
  const text = answer || over?.ariaLabel || '';
  if (text) $('entry-tip').textContent = text;
  $('entry-tip').classList.toggle('seen', Boolean(text));
  launcher.entryTip(Boolean(text));
}
function render({ update }) {
  const [label, action] = quickUpdate(update);
  press = action;
  if (update.step === step && answer === label) return;
  step = update.step;
  $('update').className = `red ${step}`;
  answer = step === 'idle' ? '' : label;
  clearTimeout(timer);
  if (step === 'current' || step === 'error') timer = setTimeout(() => { answer = ''; tip(); }, 4000);
  tip();
}
const tap = (id, action) => {
  $(id).onmouseup = (event) => { if (event.button === 0) action(); };
  $(id).onmouseenter = () => { over = $(id); tip(); };
  $(id).onmouseleave = () => { over = null; tip(); };
};
tap('news', () => launcher.openNews());
tap('update', () => press?.());
tap('config', () => launcher.togglePlugins());
launcher.on('size', (scale) => document.body.style.setProperty('--s', scale));
launcher.on('state', render);
launcher.state().then(render);
