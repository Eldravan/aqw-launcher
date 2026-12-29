// Ligado, esconde; desligado, o launcher devolve a descrição sozinho.
if (!await aqw.skills.hideTips()) {
  const english = await aqw.language?.() === 'en'; // até o Doomgate 1.0.17, só português
  aqw.notify(english ? 'It only works on Windows, with the game inside the Doomgate window.' : 'Só funciona no Windows, com o jogo dentro da janela do Doomgate.');
}
