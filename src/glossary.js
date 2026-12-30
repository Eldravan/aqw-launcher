'use strict';
// O que src/swf-text.js precisa saber das falas para encaixá-las no lugar das originais.
const HERO = 30; // o nome do herói conta sempre no tamanho máximo que o login do jogo aceita
// Cumprimento que o jogo cola antes do nome do jogador, como em "Hello, " + nome.
const greetings = {"hello":"Olá","hi":"Oi","hey":"Ei","greetings":"Saudações","welcome":"Boas-vindas","hail":"Saudações","well met":"Que bom ver você","good day":"Bom dia","congratulations":"Parabéns","thank you":"Agradeço","thanks":"Valeu"};
// Nomes de quem fala que mudam de tamanho: ficam alinhados à esquerda.
const speakers = {"squire ash":"Escudeiro Ash","cleric joy":"Clériga Joy","cleric dawn":"Clériga Dawn"};
// Botões de duas linhas feitos de dois textos: 'de cima|de baixo' -> as duas linhas em português.
const stacks = {"enhancement|shop":["Loja de","Encantamentos"]};
module.exports = { HERO, greetings, speakers, stacks };
