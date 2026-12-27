'use strict';
// Botão da tela de login. Sobre o jogo, só o soltar do mouse chega (veja button.js).
$('config').onmouseup = (event) => { if (event.button === 0) launcher.togglePlugins(); };
launcher.on('size', (scale) => document.body.style.setProperty('--s', scale));
