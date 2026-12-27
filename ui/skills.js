'use strict';
// O Windows só entrega aqui o soltar do mouse (veja button.js). embed.js costuma ver o apertar antes e já repassou o
// clique; este aviso cobre os toques rápidos demais.
addEventListener('mouseup', (event) => { if (event.button === 0) launcher.tapSkill(); });
