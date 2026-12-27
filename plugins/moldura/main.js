// Medidas do palco do jogo, no canto de 215x104 que a moldura ocupa.
const EFFECTS = {
  alpha: [{ type: 'shine', size: 14, color: '#dfe9ff' }],
  founder: [{ type: 'shine', size: 14, color: '#fff6d0' }],
  'epic-founder': [{ type: 'shine', size: 14, color: '#fff6d0' }],
  legendary: [
    { type: 'shine', size: 14, color: '#fff6d0' },
    { type: 'pulse', x: 69, y: 12.3, size: 6, color: '#5fe9ff' }, // o olho do dragão
    { type: 'embers', x: 86, y: 18, size: 22, color: '#ff8a1e' }, // saem da boca
  ],
};

// Cada moldura tem duas opções com a mesma imagem: "legendary" (estática) e "legendary-animada".
const show = async ({ moldura }) => {
  const name = moldura.replace(/-animada$/, '');
  const mine = name.startsWith('minha:'); // uma que o jogador adicionou
  const shown = await aqw.nameplate.show(mine ? name : `${name}.png`, name === moldura ? [] : EFFECTS[mine ? 'founder' : name]);
  if (!shown) aqw.notify('A moldura só aparece no Windows, com o jogo dentro da janela do Doomgate.');
};

aqw.on('settings', show);
await show(await aqw.settings());
