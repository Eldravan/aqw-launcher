'use strict';
// Diário das quests para testar plugins (opção --quest-log): uma linha JSON por
// acontecimento. Só entram mensagens de quests e itens; nunca login. O chat da
// sala só entra com --chat-log, para conferir as letras; sussurros nunca.
const fs = require('node:fs');

const COMMANDS = new Set(['acceptQuest', 'tryQuestComplete', 'getQuests', 'getQuests2', 'ccqr', 'turnIn', 'addItems', 'forceAddItem', 'dropItem', 'getDrop', 'updateQuest']);

function createQuestLog(file, { bridge, state, plugins, chat = false }) {
  const write = (from, what, data) => {
    const time = new Date().toLocaleTimeString('pt-BR');
    fs.appendFile(file, `${JSON.stringify({ time, from, what, data })}\n`, () => {});
  };
  fs.writeFileSync(file, '');
  bridge.on('message', (from, { cmd, data, args }) => {
    const room = (cmd === 'chatm' && args?.[1]?.startsWith('zone~')) || (from === 'jogo' && cmd === 'message' && args?.[1] === 'zone');
    if (chat && room) {
      const text = cmd === 'chatm' ? args[1].slice(5) : args[0];
      write(from, 'chat', { text, codes: [...text].map((c) => c.codePointAt(0).toString(16)).join(' '), by: cmd === 'chatm' ? args[2] : 'eu' });
      return;
    }
    if (cmd === 'loadInventoryBig' && data) { // o tipo de cada item, para conferir quais são de saquinho
      write(from, cmd, Object.values(data.items ?? {}).map((i) => ({ name: i.sName, qty: i.iQty, max: i.iStk, type: i.sType, icon: i.sIcon, slot: i.sES, ac: i.bCoins })));
      return;
    }
    if (!COMMANDS.has(cmd)) return;
    if (data?.quests) {
      // Os dados completos são enormes: guarda só o que decide a entrega.
      data = Object.values(data.quests).map((q) => ({
        id: q.QuestID, name: q.sName, turnin: q.turnin, bOnce: q.bOnce, bUpg: q.bUpg, sField: q.sField,
        iSlot: q.iSlot, iValue: q.iValue, iTime: q.iTime, escolha: Object.keys(q.oRewards?.itemsC ?? {}).length,
      }));
    }
    write(from, cmd, data ?? args);
  });
  state.on('event', (name, data) => { if (name.startsWith('quest:') || name === 'map') write('estado', name, data); });
  plugins.on('notify', ({ plugin, text }) => write('plugin', plugin, text));
}

module.exports = { createQuestLog };
