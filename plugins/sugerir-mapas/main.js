import maps from './mapas.js';
import pages from './paginas.js';

// O idioma do launcher, 'pt' ou 'en'. Até o Doomgate 1.0.17, só português.
let language = await aqw.language?.() ?? 'pt';
aqw.on('language', (next) => { language = next; });
const say = (pt, en) => (language === 'en' ? en : pt);
let settings = await aqw.settings();
const suggest = async () => {
  const list = [
    ...settings.extras.map((name) => ({ name, title: say('Seu mapa', 'Your map') })),
    ...maps.map(([name, title]) => ({ name, title })),
    ...await aqw.maps.found(),
  ].map((map) => ({ ...map, title: say(map.title, map.title.replace('· sazonal', '· seasonal')) }));
  const room = settings.sala.trim();
  if (!settings.privada) return aqw.maps.suggest(list);
  if (!/^[0-9]{1,6}$/.test(room)) {
    aqw.notify(say('O número da sala precisa ter de 1 a 6 números. Por enquanto, o Tab leva à sala normal.', 'The room number must have 1 to 6 digits. For now, Tab goes to a normal room.'));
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
aqw.on('language', suggest); // depois do de cima, que troca o idioma
aqw.on('button', async () => {
  aqw.notify(say('Procurando mapas novos na wiki…', 'Looking for new maps on the wiki…'));
  try {
    const found = await aqw.maps.update(pages);
    await suggest();
    const names = found.slice(0, 5).map((map) => map.name).join(', ');
    aqw.notify(found.length ? `${say('Mapas novos', 'New maps')}: ${found.length} (${names}${found.length > 5 ? '…' : ''}).` : say('Nenhum mapa novo. Sua lista está em dia.', 'No new maps. Your list is up to date.'));
  } catch (error) {
    aqw.notify(`${say('Não deu para consultar a wiki', 'Could not check the wiki')}: ${error.message}`);
  }
});
