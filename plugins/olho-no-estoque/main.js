// O idioma do launcher, 'pt' ou 'en'. Até o Doomgate 1.0.17, só português.
let language = await aqw.language?.() ?? 'pt';
aqw.on('language', (next) => { language = next; });
const say = (pt, en) => (language === 'en' ? en : pt);
let settings = await aqw.settings();
let turn = 0;
const number = (value) => value.toLocaleString(say('pt-BR', 'en-US'));

async function draw() {
  const mine = ++turn;
  const items = await aqw.items.count(settings.itens);
  if (mine !== turn) return true; // já veio uma mudança mais nova
  // O jogo só diz o máximo de um item quando ele aparece: no inventário, em um drop, em uma quest ou em uma loja. Antes disso, vale o da wiki.
  const rows = items.map(({ name, qty, max }) => ({ text: name, value: `${number(qty)}/${max ? number(max) : '?'}`, full: Boolean(max) && qty >= max, empty: !qty }));
  return aqw.panel.show({ title: say('Itens', 'Items'), rows: rows.length ? rows : [{ text: say('Marque no inventário', 'Pick in your inventory') }] });
}

aqw.on('items', draw);
aqw.on('language', draw); // depois do de cima, que troca o idioma
aqw.on('settings', (next) => { settings = next; draw(); });
aqw.on('button', async () => {
  if (!settings.itens.length) return aqw.notify(say('Sua lista está vazia. Marque um item primeiro.', 'Your list is empty. Pick an item first.'));
  aqw.notify(say('Procurando seus itens na wiki…', 'Looking up your items on the wiki…'));
  try {
    const { missing, failed } = await aqw.items.update(settings.itens);
    const names = missing.slice(0, 3).join(', ') + (missing.length > 3 ? '…' : '');
    aqw.notify(failed ? say(`A wiki não respondeu para ${failed} dos ${settings.itens.length} itens. Tente de novo daqui a pouco.`, `The wiki did not answer for ${failed} of ${settings.itens.length} items. Try again in a while.`)
      : missing.length ? say(`Pronto. A wiki não diz o máximo de: ${names}.`, `Done. The wiki does not give the maximum of: ${names}.`)
        : say('Pronto. Sua lista está em dia.', 'Done. Your list is up to date.'));
  } catch (error) {
    aqw.notify(`${say('Não deu para consultar a wiki', 'Could not check the wiki')}: ${error.message}`);
  }
});
aqw.on('key', () => aqw.panel.toggle());
if (!await draw()) aqw.notify(say('O menu só aparece no Windows, com o jogo dentro da janela do Doomgate.', 'The menu only shows on Windows, with the game inside the Doomgate window.'));
