'use strict';

function render({ engine, running, embedded, trouble, update }) {
  const [label, action] = quickUpdate(update);
  $('update').textContent = label;
  $('update').disabled = !action;
  $('update').onclick = () => action();
  $('play').textContent = engine ? (trouble ? t('Tentar de novo') : t('Jogar')) : t('Escolher o launcher da Artix');
  $('play').hidden = running;
  $('play').onclick = () => (engine ? launcher.play() : launcher.chooseEngine());
  $('other').hidden = !trouble || !engine;
  $('hint').textContent = trouble || (running ? (embedded ? t('Abrindo o jogo…') : t('O jogo está aberto em outra janela.'))
    : engine ? '' : t('Só na primeira vez: mostre onde está o Artix Games Launcher.'));
}

$('other').onclick = () => launcher.chooseEngine();
badge($('badge'));
flags($('flags'));
launcher.on('state', render);
launcher.state().then(render);
