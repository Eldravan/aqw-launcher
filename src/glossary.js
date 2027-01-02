'use strict';
// O que src/swf-text.js precisa saber das falas para encaixá-las no lugar das originais.
const HERO = 30; // o nome do herói conta sempre no tamanho máximo que o login do jogo aceita
// Cumprimento que o jogo cola antes do nome do jogador, como em "Hello, " + nome.
const greetings = {"hello":"Olá","hi":"Oi","hey":"Ei","greetings":"Saudações","welcome":"Boas-vindas","hail":"Saudações","well met":"Que bom ver você","good day":"Bom dia","congratulations":"Parabéns","thank you":"Agradeço","thanks":"Valeu"};
// Nomes de quem fala que mudam de tamanho: ficam alinhados à esquerda.
const speakers = {"squire ash":"Escudeiro Ash","cleric joy":"Clériga Joy","cleric dawn":"Clériga Dawn"};
// Botões de duas linhas feitos de dois textos: 'de cima|de baixo' -> as duas linhas em português.
const stacks = {"enhancement|shop":["Enhancement","Shop"]};
// Telas em colunas: lugar, distância e negrito de cada coluna, em vigésimos de pixel.
const tables = {
  "Game Commands and Player Emotes Guide": {
    "x": 0,
    "head": 335
  },
  "Commands /join roomname /report /w player /r player /goto player /ignore player /unignore player /rest": {
    "x": 0,
    "head": 340,
    "first": 685,
    "step": 320,
    "bold": true
  },
  "Action Join new room Report for harassment Whisper to player Reply to player Go to other player Ignore other player Unignore other player Heal after battle": {
    "x": 420,
    "head": 340,
    "first": 685,
    "step": 320
  },
  "Emotes /backflip /bow /cry /dance /dance2 /feign /jump /wave": {
    "x": 900,
    "head": 326,
    "first": 671,
    "step": 320,
    "bold": true
  },
  "/laugh /point /punt /sleep /unsheath /swordplay /salute /airguitar": {
    "x": 1100,
    "first": 691,
    "step": 320,
    "bold": true
  }
};
module.exports = { HERO, greetings, speakers, stacks, tables };
