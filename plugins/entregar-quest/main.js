const ANSWER = 10000; // quanto esperar a resposta do servidor, em ms
const RETRY = 5000; // quanto esperar antes de tentar de novo
const normalize = (text) => String(text).trim().toLowerCase();
let settings = await aqw.settings();
const ignored = (quest) => settings.ignorar.map(normalize).some((v) => v === String(quest.id) || v === normalize(quest.name));
const sent = new Map(); // quest -> como ela estava no pedido que espera resposta
const tries = new Map(); // quest -> pedidos feitos desde que ficou pronta
const timers = new Map();
const failed = new Set(); // quests com o problema já anotado, para não repetir

const after = (id, ms, work) => { clearTimeout(timers.get(id)); timers.set(id, setTimeout(work, ms)); };
const forget = (id) => { clearTimeout(timers.get(id)); timers.delete(id); sent.delete(id); };

async function again(id) {
  if (!settings.automatico) return;
  try {
    const quest = (await aqw.quests.list()).find((q) => q.id === id);
    if (quest?.ready) await turnIn(quest);
  } catch (error) { console.log(error.message); }
}

async function turnIn(quest) {
  const { id } = quest;
  if (sent.has(id) || ignored(quest)) return;
  if (quest.needsRewardChoice) {
    aqw.notify(`${quest.name}: pronta. Escolha a recompensa para completar.`);
    return;
  }
  sent.set(id, quest);
  tries.set(id, (tries.get(id) ?? 0) + 1);
  try { await aqw.quests.complete(id); } catch (error) {
    // Nada foi enviado: sem conexão, por exemplo. Confere de novo daqui a pouco.
    tries.set(id, tries.get(id) - 1);
    if (!failed.has(id)) console.log(`${quest.name}: ${error.message}`);
    failed.add(id);
    forget(id);
    after(id, RETRY, () => again(id));
    return;
  }
  failed.delete(id);
  if (sent.get(id) !== quest) return; // a resposta já veio
  after(id, ANSWER, () => {
    forget(id);
    if (settings.automatico && tries.get(id) < 3) again(id);
    else aqw.notify(`${quest.name}: o servidor não respondeu.${settings.tecla ? ` Aperte ${settings.tecla} para tentar de novo.` : ''}`);
  });
}

async function turnInReady() {
  for (const quest of await aqw.quests.list()) if (quest.ready) await turnIn(quest);
}

function refusal(quest, message) {
  if (message) return message;
  if (quest?.limit) return 'essa quest tem limite por dia, semana ou mês, e talvez já tenha sido feita';
  if (quest?.once) return 'essa quest só pode ser feita uma vez';
  if (quest?.member) return 'essa quest é só para members';
  return 'o jogo não aceitou';
}

aqw.on('settings', (next) => {
  const before = settings;
  settings = next;
  // Completa o que já estava pronto e agora pode.
  if (next.automatico && (!before.automatico || String(before.ignorar) !== String(next.ignorar))) turnInReady();
});
aqw.on('quest:ready', async (quest) => {
  tries.delete(quest.id);
  if (!settings.automatico) {
    if (!ignored(quest)) aqw.notify(`${quest.name}: pronta${settings.tecla ? `. Aperte ${settings.tecla} para completar` : ''}.`);
    return;
  }
  // Dá tempo de o servidor registrar o último item.
  await new Promise((resolve) => setTimeout(resolve, settings.espera));
  if (settings.automatico) await turnIn(quest);
});
aqw.on('key', async () => {
  const ready = (await aqw.quests.list()).filter((quest) => quest.ready && !ignored(quest));
  if (!ready.length) aqw.notify('Nenhuma quest pronta para completar.');
  for (const quest of ready) { tries.delete(quest.id); await turnIn(quest); }
});
aqw.on('quest:result', ({ id, name, ok, message }) => {
  const quest = sent.get(id);
  forget(id);
  if (ok) {
    tries.delete(id);
    if (quest) aqw.notify(`${name}: completada${quest.times > 1 ? ` ${quest.times} vezes` : ''}.`);
    return;
  }
  // Uma recusa sem motivo pode ser passageira: tenta só mais uma vez.
  const unclear = !message && !quest?.limit && !quest?.once && !quest?.member;
  if (quest && unclear && settings.automatico && tries.get(id) < 2) after(id, RETRY, () => again(id));
  else aqw.notify(`${name}: não foi completada, ${refusal(quest, message)}.`);
});
// Se o plugin foi ligado no meio do jogo, completa o que já estava pronto.
if (settings.automatico) await turnInReady();
