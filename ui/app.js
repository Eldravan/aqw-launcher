'use strict';

function render({ engine, running, embedded }) {
  $('play').textContent = engine ? 'Jogar' : 'Escolher o launcher da Artix';
  $('play').hidden = running;
  $('play').onclick = () => (engine ? launcher.play() : launcher.chooseEngine());
  $('hint').textContent = running ? (embedded ? 'Abrindo o jogo…' : 'O jogo está aberto em outra janela.')
    : engine ? '' : 'Só na primeira vez: mostre onde está o Artix Games Launcher.';
}

badge($('badge'));
launcher.on('state', render);
launcher.state().then(render);
