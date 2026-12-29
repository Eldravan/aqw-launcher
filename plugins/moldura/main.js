// Medidas do palco do jogo, no canto de 215x104 que a moldura ocupa.
const DRAGON = [
  { type: 'shine', size: 14, color: '#fff6d0' },
  { type: 'pulse', x: 69, y: 12.3, size: 6, color: '#5fe9ff' }, // o olho do dragão
  { type: 'embers', x: 86, y: 18, size: 22, color: '#ff8a1e' }, // saem da boca
];
const EFFECTS = {
  alpha: [{ type: 'shine', size: 14, color: '#dfe9ff' }],
  founder: [{ type: 'shine', size: 14, color: '#fff6d0' }],
  'epic-founder': [{ type: 'shine', size: 14, color: '#fff6d0' }],
  legendary: DRAGON,
  jade: DRAGON,
  'jade-dourada': DRAGON,
  legion: [
    { type: 'shine', size: 14, color: '#bfeaff' },
    { type: 'glow', color: '#5ae1ff' }, // as runas
    { type: 'pulse', x: 68.4, y: 11, size: 7, color: '#5fe9ff' },
    { type: 'embers', x: 86, y: 18, size: 22, color: '#1fa2ff' },
  ],
  'legion-caveiras': [
    { type: 'shine', size: 14, color: '#bfeaff' },
    { type: 'glow', color: '#5ae1ff' },
    // fogo nos olhos das duas caveiras
    ...[[45, 15.2, -1], [50.2, 15.2, 1], [200.2, 23.2, -1], [205.4, 23.2, 1]].map(([x, y, lean]) => ({ type: 'flame', x, y, size: 11.6, color: '#27b4ff', lean })),
  ],
};

// Estas têm os quadros prontos em "<nome>-animada.png", sem efeito daqui. Até o Doomgate 1.0.14, só o primeiro quadro aparece.
const FILMS = ['legion-doomknight'];

// Cada moldura do plugin tem duas opções com a mesma imagem: "legendary" (estática) e "legendary-animada".
// As do jogador são só o que ele adicionou: a animada já vem com os quadros prontos, sem efeito daqui.
const show = async ({ moldura }) => {
  const name = moldura.replace(/-animada$/, '');
  const shown = moldura.startsWith('minha:')
    ? await aqw.nameplate.show(moldura, []).catch(() => aqw.nameplate.show(name, [])) // até o Doomgate 1.0.13 não havia arquivo animado
    : await aqw.nameplate.show(`${FILMS.includes(name) ? moldura : name}.png`, name === moldura ? [] : EFFECTS[name]);
  if (shown) return;
  const english = await aqw.language?.() === 'en'; // até o Doomgate 1.0.17, só português
  aqw.notify(english ? 'The frame only shows on Windows, with the game inside the Doomgate window.' : 'A moldura só aparece no Windows, com o jogo dentro da janela do Doomgate.');
};

aqw.on('settings', show);
await show(await aqw.settings());
