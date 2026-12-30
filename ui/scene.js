'use strict';
// O fundo do login do Doomgate se mexendo: uma cópia do corpo, em cima do que está na foto, respira, e as brasas sobem.
// Fica em uma janela por cima do jogo, e não dentro dele: lá, qualquer movimento faz o motor redesenhar o login inteiro.
const between = (from, to) => from + Math.random() * (to - from);

for (let index = 0; index < 34; index++) {
  const right = index % 3 === 2; // a maioria perto do corpo, onde a foto já tem luz
  const ember = el('i');
  for (const [name, value] of Object.entries({ x: right ? between(725, 950) : between(5, 290), y: between(220, 600), d: 4 + Math.random() ** 2 * 11, dx: between(-12, 46), dy: -between(110, 270), light: between(0.55, 1) })) ember.style.setProperty(`--${name}`, value.toFixed(2));
  const time = between(6, 13);
  ember.style.animationDuration = `${time}s`;
  ember.style.animationDelay = `${-Math.random() * time}s`;
  $('scene').append(ember);
}
launcher.on('size', (scale) => document.body.style.setProperty('--s', scale));
launcher.on('motion', (on) => $('scene').classList.toggle('still', !on));
