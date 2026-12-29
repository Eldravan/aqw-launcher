'use strict';
// Botão na prévia do item, no inventário do jogo. Só o soltar do mouse chega aqui (veja button.js).
$('mark').onmouseup = (event) => { if (event.button === 0) launcher.toggleItem(); };
launcher.on('size', (scale) => document.body.style.setProperty('--s', scale));
launcher.on('mark', (on) => {
  $('mark').classList.toggle('on', on);
  $('mark').title = on ? t('Parar de acompanhar') : t('Acompanhar');
  $('mark').setAttribute('aria-label', $('mark').title);
  $('mark').setAttribute('aria-pressed', on);
});
