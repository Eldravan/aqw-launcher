const normalize = (text) => String(text).trim().toLowerCase();
let settings;
let wanted;
const load = (next) => { settings = next; wanted = new Set(next.itens.map(normalize)); };
load(await aqw.settings());
const asked = new Set(); // drops pedidos, à espera da resposta do jogo

async function accept(drop) {
  if (asked.has(drop.id) || !wanted.has(normalize(drop.name))) return;
  asked.add(drop.id);
  try { await aqw.drops.accept(drop.id); } catch (error) { asked.delete(drop.id); console.log(error.message); }
}
const acceptAll = async () => { for (const drop of await aqw.drops.list()) await accept(drop); };

aqw.on('drop', (drop) => { if (settings.automatico) accept(drop); });
aqw.on('settings', async (next) => {
  load(next);
  if (settings.automatico) await acceptAll();
});
aqw.on('key', async () => {
  const waiting = (await aqw.drops.list()).filter((drop) => wanted.has(normalize(drop.name)));
  if (!waiting.length) aqw.notify('Nenhum drop da lista esperando.');
  await acceptAll();
});
aqw.on('drop:result', (drop) => {
  asked.delete(drop.id);
  if (wanted.has(normalize(drop.name))) aqw.notify(drop.ok ? `${drop.name}: aceito.` : `${drop.name}: não coube no inventário.`);
});
if (settings.automatico) await acceptAll();
