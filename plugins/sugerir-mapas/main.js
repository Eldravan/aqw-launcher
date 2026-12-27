import maps from './mapas.js';
import pages from './paginas.js';

let settings = await aqw.settings();
const suggest = async () => {
  const list = [
    ...settings.extras.map((name) => ({ name, title: 'Seu mapa' })),
    ...maps.map(([name, title]) => ({ name, title })),
    ...await aqw.maps.found(),
  ];
  const room = settings.sala.trim();
  if (!settings.privada) return aqw.maps.suggest(list);
  if (!/^[0-9]{1,6}$/.test(room)) {
    aqw.notify('O número da sala precisa ter de 1 a 6 números. Por enquanto, o Tab leva à sala normal.');
    return aqw.maps.suggest(list);
  }
  // Um mapa seu que já tem sala ("yulgar-5") fica como está.
  const count = await aqw.maps.suggest(list.map((map) => (map.name.includes('-') ? map : { ...map, name: `${map.name}-${room}` })));
  if (count !== true) return count;
  // Até a 1.0.2, o launcher recusa nomes com traço e responde só true.
  aqw.notify('A sala privada precisa do Doomgate 1.0.3 ou mais novo. Atualize na aba Launcher.');
  return aqw.maps.suggest(list);
};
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
