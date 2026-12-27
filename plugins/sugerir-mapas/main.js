import maps from './mapas.js';
import pages from './paginas.js';

let settings = await aqw.settings();
const suggest = async () => aqw.maps.suggest([
  ...settings.extras.map((name) => ({ name, title: 'Seu mapa' })),
  ...maps.map(([name, title]) => ({ name, title })),
  ...await aqw.maps.found(),
]);
await suggest();

aqw.on('settings', (next) => { settings = next; suggest(); });
aqw.on('button', async () => {
  aqw.notify('Procurando mapas novos na wiki…');
  try {
    const found = await aqw.maps.update(pages);
    await suggest();
    const names = found.slice(0, 5).map((map) => map.name).join(', ');
    aqw.notify(found.length ? `Mapas novos: ${found.length} (${names}${found.length > 5 ? '…' : ''}).` : 'Nenhum mapa novo. Sua lista está em dia.');
  } catch (error) {
    aqw.notify(`Não deu para consultar a wiki: ${error.message}`);
  }
});
