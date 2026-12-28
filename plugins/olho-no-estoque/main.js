let settings = await aqw.settings();
let turn = 0;
const number = (value) => value.toLocaleString('pt-BR');

async function draw() {
  const mine = ++turn;
  const items = await aqw.items.count(settings.itens);
  if (mine !== turn) return true; // já veio uma mudança mais nova
  // O jogo só diz o máximo de um item quando ele aparece: no inventário, em um drop, em uma quest ou em uma loja. Antes disso, vale o da wiki.
  const rows = items.map(({ name, qty, max }) => ({ text: name, value: `${number(qty)}/${max ? number(max) : '?'}`, full: Boolean(max) && qty >= max, empty: !qty }));
  return aqw.panel.show({ title: 'Itens', rows: rows.length ? rows : [{ text: 'Marque no inventário' }] });
}

aqw.on('items', draw);
aqw.on('settings', (next) => { settings = next; draw(); });
aqw.on('button', async () => {
  if (!settings.itens.length) return aqw.notify('Sua lista está vazia. Marque um item primeiro.');
  aqw.notify('Procurando seus itens na wiki…');
  try {
    const { missing, failed } = await aqw.items.update(settings.itens);
    const names = missing.slice(0, 3).join(', ') + (missing.length > 3 ? '…' : '');
    aqw.notify(failed ? `A wiki não respondeu para ${failed} dos ${settings.itens.length} itens. Tente de novo daqui a pouco.`
      : missing.length ? `Pronto. A wiki não diz o máximo de: ${names}.` : 'Pronto. Sua lista está em dia.');
  } catch (error) {
    aqw.notify(`Não deu para consultar a wiki: ${error.message}`);
  }
});
aqw.on('key', () => aqw.panel.toggle());
if (!await draw()) aqw.notify('O menu só aparece no Windows, com o jogo dentro da janela do Doomgate.');
