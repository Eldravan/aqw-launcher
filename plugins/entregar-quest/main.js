const normalize = (text) => String(text).trim().toLowerCase();
let settings = await aqw.settings();
aqw.on('settings', (next) => { settings = next; });
const ignored = (quest) => settings.ignorar.map(normalize).some((v) => v === String(quest.id) || v === normalize(quest.name));
const sent = new Map(); // quest -> quantas vezes foi completada no último envio

async function turnIn(quest) {
  if (sent.has(quest.id) || ignored(quest)) return;
  if (quest.needsRewardChoice) {
    aqw.notify(`${quest.name}: pronta. Escolha a recompensa para completar.`);
    return;
  }
  sent.set(quest.id, quest);
  try { await aqw.quests.complete(quest.id); } catch (error) { sent.delete(quest.id); console.log(error.message); }
}

function refusal(quest, message) {
  if (message) return message;
  if (quest?.limit) return 'essa quest tem limite por dia, semana ou mês, e talvez já tenha sido feita';
  if (quest?.once) return 'essa quest só pode ser feita uma vez';
  if (quest?.member) return 'essa quest é só para members';
  return 'o jogo não aceitou';
}

aqw.on('quest:ready', async (quest) => {
  if (!settings.automatico) {
    if (!ignored(quest)) aqw.notify(`${quest.name}: pronta${settings.tecla ? `. Aperte ${settings.tecla} para completar` : ''}.`);
    return;
  }
  // Dá tempo de o servidor registrar o último item.
  await new Promise((resolve) => setTimeout(resolve, settings.espera));
  await turnIn(quest);
});
aqw.on('key', async () => {
  const ready = (await aqw.quests.list()).filter((quest) => quest.ready && !ignored(quest));
  if (!ready.length) aqw.notify('Nenhuma quest pronta para completar.');
  for (const quest of ready) await turnIn(quest);
});
aqw.on('quest:result', ({ id, name, ok, message }) => {
  const quest = sent.get(id);
  sent.delete(id);
  if (!ok) aqw.notify(`${name}: não foi completada, ${refusal(quest, message)}.`);
  else if (quest) aqw.notify(`${name}: completada${quest.times > 1 ? ` ${quest.times} vezes` : ''}.`);
});
// Se o plugin foi ligado no meio do jogo, completa o que já estava pronto.
if (settings.automatico) for (const quest of await aqw.quests.list()) if (quest.ready) await turnIn(quest);
