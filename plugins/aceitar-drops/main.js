const normalize = (text) => String(text).trim().toLowerCase();
let wanted;
const load = (settings) => { wanted = new Set(settings.itens.map(normalize)); };
load(await aqw.settings());

async function accept(drop) {
  if (!wanted.has(normalize(drop.name))) return;
  try { await aqw.drops.accept(drop.id); } catch (error) { console.log(error.message); }
}

aqw.on('drop', accept);
aqw.on('settings', async (settings) => {
  load(settings);
  for (const drop of await aqw.drops.list()) await accept(drop);
});
aqw.on('drop:result', (drop) => {
  if (wanted.has(normalize(drop.name))) aqw.notify(drop.ok ? `${drop.name}: aceito.` : `${drop.name}: não coube no inventário.`);
});
for (const drop of await aqw.drops.list()) await accept(drop);
