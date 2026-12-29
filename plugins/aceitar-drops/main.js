// O idioma do launcher, 'pt' ou 'en'. Até o Doomgate 1.0.17, só português.
let language = await aqw.language?.() ?? 'pt';
aqw.on('language', (next) => { language = next; });
const say = (pt, en) => (language === 'en' ? en : pt);
const normalize = (text) => String(text).trim().toLowerCase();
let settings;
let wanted;
const load = (next) => { settings = next; wanted = new Set(next.itens.map(normalize)); };
load(await aqw.settings());
const ANSWER = 10000; // ms; sem resposta até lá, a conexão caiu ou a conta mudou
const asked = new Map(); // drops pedidos, à espera da resposta do jogo -> até quando esperar
const refused = new Set(); // o jogo recusou: não insiste
const told = new Set(); // itens no limite já avisados

function sayFull(drop) {
  if (!told.has(drop.id)) aqw.notify(`${drop.name}: ${say('você já tem o máximo, então não vou pegar.', 'you already have the maximum, so it will be skipped.')}`);
  told.add(drop.id);
}

/** Item no limite ou já recusado? Pedir de novo não adianta. A tecla tenta de novo o recusado. */
function useless(drop, byKey) {
  if (drop.full) {
    sayFull(drop);
    return true;
  }
  told.delete(drop.id);
  if (drop.refused === false) refused.delete(drop.id); // algo mudou no inventário ou no banco
  return (drop.refused || refused.has(drop.id)) && !byKey; // o launcher lembra mesmo se o plugin for religado
}

async function accept(drop, byKey = false) {
  if (asked.get(drop.id) > Date.now() || !wanted.has(normalize(drop.name)) || useless(drop, byKey)) return;
  asked.set(drop.id, Infinity); // ainda na fila do launcher
  try {
    await aqw.drops.accept(drop.id);
    if (asked.has(drop.id)) asked.set(drop.id, Date.now() + ANSWER);
  } catch (error) { asked.delete(drop.id); console.log(error.message); }
}
const acceptAll = async (byKey) => { for (const drop of await aqw.drops.list()) await accept(drop, byKey); };

aqw.on('drop', (drop) => { if (settings.automatico) accept(drop); });
// Abriu espaço para um drop que já estava esperando (launcher 1.0.6 em diante).
aqw.on('drop:free', (drop) => { if (settings.automatico) accept(drop); });
aqw.on('settings', async (next) => {
  load(next);
  if (settings.automatico) await acceptAll();
});
aqw.on('key', async () => {
  const waiting = (await aqw.drops.list()).filter((drop) => wanted.has(normalize(drop.name)));
  if (!waiting.length) aqw.notify(say('Nenhum drop da lista esperando.', 'No drop from the list is waiting.'));
  await acceptAll(true);
});
aqw.on('drop:result', (drop) => {
  asked.delete(drop.id);
  const again = refused.has(drop.id);
  if (drop.ok) refused.delete(drop.id); else refused.add(drop.id);
  if (!wanted.has(normalize(drop.name))) return;
  if (drop.full) { sayFull(drop); return; }
  if (again && !drop.ok) return;
  aqw.notify(`${drop.name}: ${drop.ok ? say('aceito.', 'accepted.')
    : say('não coube, ou já está no limite no banco. Não vou insistir; a tecla tenta de novo.', 'no room for it, or it is already at the limit in the bank. It will not be retried; the key tries again.')}`);
});
if (settings.automatico) await acceptAll();
