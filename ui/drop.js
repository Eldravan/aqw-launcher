'use strict';
// Só o desenho: o clique passa para o jogo, e src/embed.js percebe que foi no ícone.
launcher.on('size', (scale) => document.body.style.setProperty('--s', scale));
launcher.on('hover', (over) => $('always').classList.toggle('over', over));
