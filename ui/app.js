'use strict';

function render({ engine, running, embedded, trouble }) {
  $('play').textContent = engine ? (trouble ? 'Tentar de novo' : 'Jogar') : 'Escolher o launcher da Artix';
  $('play').hidden = running;
  $('play').onclick = () => (engine ? launcher.play() : launcher.chooseEngine());
  $('other').hidden = !trouble || !engine;
  $('hint').textContent = trouble || (running ? (embedded ? 'Abrindo o jogo…' : 'O jogo está aberto em outra janela.')
    : engine ? '' : 'Só na primeira vez: mostre onde está o Artix Games Launcher.');
}

$('other').onclick = () => launcher.chooseEngine();
badge($('badge'));
launcher.on('state', render);
launcher.state().then(render);
