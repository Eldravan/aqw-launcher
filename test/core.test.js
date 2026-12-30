'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const zlib = require('node:zlib');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter, once } = require('node:events');
const { Framer, frame, parseServer, parseClient } = require('../src/protocol');
const { ResumeLedger } = require('../src/resume');
const { GameState } = require('../src/game-state');
const { Bridge } = require('../src/bridge');
const { Mirror } = require('../src/mirror');
const { PluginManager, readManifest } = require('../src/plugins');
const { Suggester } = require('../src/suggest');
const { WikiMaps } = require('../src/wiki-maps');
const { PLATE, offPlate, plateSide, trayPlace } = require('../src/place');

const zip = (files) => { // o mínimo do formato, com e sem compactação
  const [parts, index] = [[], []];
  let at = 0;
  Object.entries(files).forEach(([name, text], i) => {
    const data = Buffer.from(text);
    const packed = i % 2 ? data : zlib.deflateRawSync(data);
    const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50); head.writeUInt16LE(name.length, 26);
    const row = Buffer.alloc(46); row.writeUInt32LE(0x02014b50); row.writeUInt16LE(i % 2 ? 0 : 8, 10); row.writeUInt32LE(packed.length, 20);
    row.writeUInt32LE(data.length, 24); row.writeUInt16LE(name.length, 28); row.writeUInt32LE(at, 42);
    parts.push(head, Buffer.from(name), packed); index.push(row, Buffer.from(name)); at += 30 + name.length + packed.length;
  });
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, ...index, end]);
};
const json = (o) => JSON.stringify({ t: 'xt', b: { r: -1, o } });

test('protocolo: mensagens partidas, compactadas e com acento', () => {
  const f = new Framer();
  const bytes = frame('%xt%chatm%-1%zone~ação%Heroi%');
  assert.deepEqual(f.push(bytes.subarray(0, 21)), []);
  const [raw] = f.push(bytes.subarray(21));
  assert.deepEqual(parseServer(raw.toString()), { cmd: 'chatm', args: ['-1', 'zone~ação', 'Heroi'] });
  const packed = `Z${zlib.deflateSync(json({ cmd: 'ccqr', QuestID: 5 })).toString('base64')}`;
  assert.equal(parseServer(packed).data.QuestID, 5);
  assert.deepEqual(parseClient('%xt%zm%acceptQuest%12%345%'), { cmd: 'acceptQuest', room: 12, args: ['345'] });
});

test('retomada: o jogo só vê a contagem das próprias mensagens', () => {
  const l = new ResumeLedger();
  l.fromServer('~habcdefabcdefabcdef,60000');
  l.record(true); l.record(false); l.record(true); l.record(false); l.record(true);
  assert.equal(l.fromServer('~a2'), '~a1');
  assert.equal(l.fromClient('~rtok,9,3,1'), '~rtok,9,5,1');
  assert.equal(l.fromServer('~R4'), '~R2');
  l.record(true); // o jogo reenvia a terceira
  assert.equal(l.fromServer('~a5'), '~a3');
});

function questState(quest = {}) {
  const s = new GameState();
  const events = [];
  s.on('event', (name, data) => events.push([name, data]));
  const get = (name) => events.filter(([n]) => n === name).map(([, d]) => d);
  s.onServer({ cmd: 'moveToArea', data: { areaId: 7, areaName: 'battleon-1' } });
  s.onServer({ cmd: 'loadInventoryBig', data: { items: [{ ItemID: 10, CharItemID: 99, iQty: 1, sName: 'Bone', bEquip: 0 }] } });
  s.onServer({ cmd: 'getQuests', data: { quests: { 5: { QuestID: '5', sName: 'Ossos', turnin: [{ ItemID: '10', iQty: '3' }], oRewards: {}, ...quest } } } });
  return { s, get };
}

test('quest: avisa uma vez quando fica pronta e outra depois de reaceitar', () => {
  const { s, get } = questState();
  s.onServer({ cmd: 'addItems', data: { items: { 10: { iQty: 5, bTemp: 0 } } } });
  assert.equal(get('quest:ready').length, 0, 'não aceita ainda');
  s.onClient({ cmd: 'acceptQuest', args: ['5'] });
  assert.equal(get('quest:ready').length, 1);
  s.onServer({ cmd: 'addItems', data: { items: { 10: { iQty: 1, iQtyNow: 7 } } } });
  assert.equal(get('quest:ready').length, 1);
  s.onServer({ cmd: 'turnIn', data: { sItems: '10:3' } });
  s.onServer({ cmd: 'ccqr', data: { QuestID: 5, bSuccess: 1 } });
  assert.equal(s.items.get(10).qty, 4);
  s.onClient({ cmd: 'acceptQuest', args: ['5'] });
  assert.equal(get('quest:ready').length, 2);
});

test('quest: conta quantas vezes dá para entregar, menos nas diárias e únicas', () => {
  const have = { cmd: 'addItems', data: { items: { 10: { iQtyNow: 10 } } } };
  const accept = (quest) => {
    const { s, get } = questState(quest);
    s.onServer(have);
    s.onClient({ cmd: 'acceptQuest', args: ['5'] });
    return get('quest:ready')[0];
  };
  assert.equal(accept({}).times, 3);
  const daily = accept({ sField: 'id0', iIndex: 3 });
  assert.deepEqual([daily.times, daily.limit], [1, 'daily']);
  assert.equal(accept({ sField: 'im0' }).limit, 'monthly');
  const once = accept({ bOnce: '1', bUpg: '1' });
  assert.deepEqual([once.times, once.once, once.member], [1, true, true]);
});

test('quest: entrega recusada não vira repetição', () => {
  const { s, get } = questState();
  s.onClient({ cmd: 'acceptQuest', args: ['5'] });
  s.onServer({ cmd: 'addItems', data: { items: { 10: { iQty: 2 } } } });
  s.onServer({ cmd: 'ccqr', data: { QuestID: 5, bSuccess: 0 } });
  s.onServer({ cmd: 'addItems', data: { items: { 10: { iQty: 1 } } } });
  assert.equal(get('quest:ready').length, 1);
});

test('quest: item equipado, no banco ou vendido não conta', () => {
  const { s } = questState({ turnin: [{ ItemID: 10, iQty: 1 }] });
  s.onClient({ cmd: 'acceptQuest', args: ['5'] });
  assert.equal(s.isReady(5), true);
  s.userId = 1;
  s.onServer({ cmd: 'equipItem', data: { uid: 2, ItemID: 10 } });
  assert.equal(s.isReady(5), true, 'outro jogador');
  s.onServer({ cmd: 'equipItem', data: { uid: 1, ItemID: 10 } });
  assert.equal(s.isReady(5), false);
  s.onServer({ cmd: 'unequipItem', data: { uid: 1, ItemID: 10 } });
  s.onServer({ cmd: 'bankFromInv', data: { ItemID: 10, bSuccess: 1 } });
  assert.equal(s.isReady(5), false);
  s.onServer({ cmd: 'bankToInv', data: { ItemID: 10 } });
  assert.equal(s.isReady(5), true);
  s.onServer({ cmd: 'sellItem', data: { CharItemID: 99, iQty: 1 } });
  assert.equal(s.isReady(5), false);
});

test('ponte: repassa mensagens, aceita drop e entrega quest', async (t) => {
  const got = [];
  let peer;
  const server = net.createServer((sock) => {
    peer = sock;
    const f = new Framer();
    sock.on('data', (d) => { for (const m of f.push(d)) { got.push(m.toString()); server.emit('msg'); } });
    sock.on('error', () => {});
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const bridge = new Bridge(new GameState(), { allowHost: (h) => h === '127.0.0.1' });
  t.after(() => { bridge.close(); peer?.destroy(); server.close(); });
  assert.equal(await bridge.portFor('exemplo.com', 5588), null);
  const port = await bridge.portFor('127.0.0.1', server.address().port);
  assert.equal(await bridge.portFor('127.0.0.1', server.address().port), port);

  const game = net.connect(port, '127.0.0.1');
  await once(game, 'connect');
  const seen = [];
  const inbox = new Framer();
  game.on('data', (d) => { for (const m of inbox.push(d)) { seen.push(m.toString()); game.emit('frame'); } });
  game.write(frame("<msg t='sys'/>"));
  await once(server, 'msg');
  const push = async (o) => { const wait = once(game, 'frame'); peer.write(frame(json(o))); await wait; };
  await push({ cmd: 'moveToArea', areaId: 7, areaName: 'x' });
  await push({ cmd: 'dropItem', items: { 10: { ItemID: 10, sName: 'Bone', iQty: 1 } } });
  await assert.rejects(bridge.acceptDrop(11));
  let arrived = once(server, 'msg');
  await bridge.acceptDrop(10);
  await arrived;
  assert.equal(got.at(-1), '%xt%zm%getDrop%7%10%');
  await push({ cmd: 'getDrop', ItemID: 10, bSuccess: 1, iQty: 1, CharItemID: 4 });

  // O jogador clicou no drop: o plugin não pede o mesmo item junto, só depois da resposta.
  await push({ cmd: 'dropItem', items: { 12: { ItemID: 12, sName: 'Axe', iQty: 1 } } });
  arrived = once(server, 'msg');
  game.write(frame('%xt%zm%getDrop%7%12%'));
  await arrived;
  await assert.rejects(bridge.acceptDrop(12), /já pediu/);
  assert.equal(got.filter((m) => m === '%xt%zm%getDrop%7%12%').length, 1);
  await push({ cmd: 'getDrop', ItemID: 12, bSuccess: 0 });
  arrived = once(server, 'msg');
  await bridge.acceptDrop(12);
  await arrived;
  assert.equal(got.at(-1), '%xt%zm%getDrop%7%12%');

  await push({ cmd: 'getQuests', quests: { 5: { QuestID: 5, sName: 'Q', turnin: [{ ItemID: 10, iQty: 1 }] } } });
  await assert.rejects(bridge.completeQuest(5));
  arrived = once(server, 'msg');
  game.write(frame('%xt%zm%acceptQuest%7%5%'));
  await arrived;
  arrived = once(server, 'msg');
  await bridge.completeQuest(5);
  await arrived;
  assert.equal(got.at(-1), '%xt%zm%tryQuestComplete%7%5%-1%false%1%wvz%');
  assert.equal(seen.length, 6); // tudo o que o servidor mandou, sem tirar nem pôr
});

test('ponte: completa a mesma quest de uma vez e espera 1 segundo entre pedidos diferentes', async () => {
  const state = new GameState();
  const bridge = new Bridge(state);
  const sent = [];
  bridge.current = { tcp: { readyState: 'open', write: (data) => sent.push({ at: Date.now(), text: data.toString() }) } };
  state.onServer({ cmd: 'moveToArea', data: { areaId: 7 } });
  state.onServer({ cmd: 'dropItem', data: { items: { 1: { ItemID: 1, sName: 'A' } } } });
  state.onServer({ cmd: 'getQuests', data: { quests: {
    5: { QuestID: 5, turnin: [{ ItemID: 8, iQty: 2 }] }, 6: { QuestID: 6, turnin: [{ ItemID: 9, iQty: 1 }] },
  } } });
  state.onServer({ cmd: 'addItems', data: { items: { 8: { ItemID: 8, iQty: 10 }, 9: { ItemID: 9, iQty: 1 } } } });
  for (const id of ['5', '6']) state.onClient({ cmd: 'acceptQuest', args: [id] });
  await Promise.all([bridge.acceptDrop(1), bridge.completeQuest(5), bridge.completeQuest(6)]);
  assert.deepEqual(sent.map((m) => m.text.replace('\0', '')), [
    '%xt%zm%getDrop%7%1%', '%xt%zm%tryQuestComplete%7%5%-1%false%5%wvz%', '%xt%zm%tryQuestComplete%7%6%-1%false%1%wvz%',
  ]);
  for (const i of [1, 2]) assert.ok(sent[i].at - sent[i - 1].at >= 980, `intervalo de ${sent[i].at - sent[i - 1].at} ms`);
});

test('ponte: respeita a espera escolhida e o mínimo do jogo', async (t) => {
  t.mock.method(Math, 'random', () => 0); // só o atraso mínimo, de 100 ms
  const state = new GameState();
  const bridge = new Bridge(state);
  const sent = [];
  bridge.current = { tcp: { readyState: 'open', write: () => sent.push(Date.now()) } };
  state.onServer({ cmd: 'moveToArea', data: { areaId: 7 } });
  state.onServer({ cmd: 'dropItem', data: { items: { 1: { ItemID: 1, sName: 'A' }, 2: { ItemID: 2, sName: 'B' }, 3: { ItemID: 3, sName: 'C' } } } });
  await Promise.all([bridge.acceptDrop(1, 600), bridge.acceptDrop(2, 600), bridge.acceptDrop(3, 0)]);
  const gaps = [sent[1] - sent[0], sent[2] - sent[1]];
  assert.ok(gaps[0] >= 680 && gaps[0] < 1000, `intervalo de ${gaps[0]} ms`);
  assert.ok(gaps[1] >= 480 && gaps[1] < 700, `intervalo de ${gaps[1]} ms`);
});

test('ponte: soma um atraso sorteado de 100 a 1000 ms a cada pedido', async (t) => {
  const state = new GameState();
  const bridge = new Bridge(state);
  bridge.current = { tcp: { readyState: 'open', write: () => {} } };
  state.onServer({ cmd: 'moveToArea', data: { areaId: 7 } });
  state.onServer({ cmd: 'dropItem', data: { items: { 1: { ItemID: 1, sName: 'A' }, 2: { ItemID: 2, sName: 'B' }, 3: { ItemID: 3, sName: 'C' } } } });
  const draws = [0, 0.5, 0.9999];
  t.mock.method(Math, 'random', () => draws.shift());
  let clock = 10000;
  t.mock.method(Date, 'now', () => clock);
  const waits = [];
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => { waits.push(ms); clock += ms; queueMicrotask(fn); });
  for (const id of [1, 2, 3]) await bridge.acceptDrop(id, 600);
  assert.deepEqual(waits, [100, 600 + 325, 600 + 1000]);
});

test('espelho: aponta os servidores para a ponte e recusa sites', async (t) => {
  const asked = [];
  const bridge = { portFor: async (host, port) => (host.endsWith('.aq.com') ? port + 1 : null) };
  const fetch = async (url, init) => {
    asked.push([url, init.method, init.body?.toString()]);
    return new Response(JSON.stringify({ login: { bSuccess: 1 }, servers: [{ sName: 'A', sIP: 'sock7.aq.com', iPort: 5588 }, { sIP: 'x.com', iPort: 1 }] }));
  };
  const mirror = new Mirror({ bridge, fetch });
  const port = await mirror.listen();
  t.after(() => mirror.close());
  const url = `http://127.0.0.1:${port}/game/api/login/now?ran=1`;
  const data = await (await globalThis.fetch(url, { method: 'POST', body: 'a=1' })).json();
  assert.deepEqual(data.servers, [{ sName: 'A', sIP: '127.0.0.1', iPort: 5589 }, { sIP: 'x.com', iPort: 1 }]);
  assert.deepEqual(asked, [['https://game.aq.com/game/api/login/now?ran=1', 'POST', 'a=1']]);
  assert.equal((await globalThis.fetch(url, { headers: { origin: 'https://mal.com' } })).status, 403);
  assert.equal(asked.length, 1);
});

test('espelho: repassa a identificação que o jogo manda ao abrir o banco', async (t) => {
  let sent;
  const reply = '[ {"ItemID": "77"} ]\n';
  const mirror = new Mirror({ fetch: async (_url, init) => { sent = init.headers; return new Response(reply); } });
  const port = await mirror.listen();
  t.after(() => mirror.close());
  const got = await globalThis.fetch(`http://127.0.0.1:${port}/game/api/char/bank`, { method: 'POST', body: 'a=1', headers: { ccid: '7', token: 'abc', cookie: 'x=1' } });
  assert.equal(await got.text(), reply, 'a resposta segue igual');
  assert.equal(sent.ccid, '7');
  assert.equal(sent.token, 'abc');
  assert.equal(sent.referer, 'https://game.aq.com/game/');
  for (const name of ['host', 'cookie', 'connection', 'content-length', 'origin']) assert.equal(sent[name], undefined);
});

test('espelho: anota o banco sem pedir nada a mais, e o item retirado conta para a quest', async (t) => {
  const { s } = questState({ turnin: [{ ItemID: 77, iQty: 2 }] });
  s.onClient({ cmd: 'acceptQuest', args: ['5'] });
  const list = '[ {"ItemID": "77", "CharItemID": "9", "sName": "Osso", "iQty": "2"} ]';
  const open = async (reply, listening) => {
    const sent = [];
    const mirror = new Mirror({ fetch: async (url, init) => { sent.push([url, init.method, String(init.body), init.headers]); return new Response(reply); } });
    if (listening) mirror.on('bank', (items) => s.onServer({ cmd: 'loadBank', data: { items } }));
    const port = await mirror.listen();
    t.after(() => mirror.close());
    const got = await globalThis.fetch(`http://127.0.0.1:${port}/game/api/char/bank?v=1`, { method: 'POST', body: 'a=1', headers: { ccid: '7', token: 'abc' } });
    assert.equal(await got.text(), reply, 'a resposta segue igual');
    return sent;
  };
  for (const reply of ['erro', '[null]', '{}', 'null']) await open(reply, true);
  assert.equal(s.isReady(5), false);
  const reading = await open(list, true);
  assert.equal(reading.length, 1);
  assert.deepEqual(reading, await open(list, false), 'o pedido é o mesmo, lendo ou não');
  assert.equal(s.isReady(5), false);
  s.onServer({ cmd: 'bankToInv', data: { ItemID: 77 } });
  assert.equal(s.isReady(5), true);
});

test('espelho: abre o jogo pelo Loader4, como o launcher oficial', () => {
  const mirror = new Mirror({});
  mirror.port = 1234;
  assert.equal(mirror.gameUrl, 'http://127.0.0.1:1234/game/gamefiles/Loader4.swf');
});

// Roda o main.js real de um plugin com o launcher de verdade e um jogo simulado.
async function runPlugin(t, id, saved, game) {
  const store = { [id]: { enabled: true, settings: saved } };
  const config = { get: (key) => store[key] ?? {}, set: (key, value) => { store[key] = value; } };
  const listeners = {};
  const notes = [];
  const manager = new PluginManager({
    dir: path.join(__dirname, '..', 'plugins'), config, bridge: {}, state: new EventEmitter(),
    createHost: () => ({ send: (name, data) => listeners[name]?.(data), close() {} }),
  });
  t.after(() => manager.stopAll());
  manager.scan();
  const aqw = { on: (name, fn) => { listeners[name] = fn; }, settings: async () => manager.settings(id), notify: (text) => notes.push(text), ...game };
  const AsyncFunction = (async () => {}).constructor;
  // As listas importadas ficam vazias: cada teste passa os seus dados.
  const code = fs.readFileSync(path.join(__dirname, '..', 'plugins', id, 'main.js'), 'utf8').replace(/^import (\w+) from .*$/gm, 'const $1 = [];');
  await new AsyncFunction('aqw', code)(aqw);
  return { manager, notes, emit: (name, data) => listeners[name]?.(data) };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

test('teclas: coleta só os drops da lista, e só quando aperta', async (t) => {
  const drops = [{ id: 1, name: 'Skeleton Hand' }, { id: 2, name: 'Bonehead Face' }, { id: 3, name: 'iron hammer' }];
  const taken = [];
  const { manager, notes, emit } = await runPlugin(t, 'aceitar-drops', { automatico: false, itens: ['Skeleton Hand', 'Iron Hammer'] },
    { drops: { list: async () => drops, accept: async (id) => taken.push(id) } });
  emit('drop', drops[0]);
  await settle();
  assert.deepEqual(taken, []);
  assert.deepEqual(manager.keys(), ['F9']);
  manager.press('F8');
  await settle();
  assert.deepEqual(taken, []);
  manager.press('F9');
  manager.press('F9'); // apertar duas vezes não pede o mesmo drop de novo
  await settle();
  assert.deepEqual(taken, [1, 3]);
  drops.length = 0;
  manager.press('F9');
  await settle();
  assert.equal(notes.at(-1), 'Nenhum drop da lista esperando.');
  manager.setSetting('aceitar-drops', 'tecla', 'Ctrl+K');
  assert.deepEqual(manager.keys(), ['Ctrl+K']);
  manager.setSetting('aceitar-drops', 'tecla', 'A'); // atrapalharia o chat
  assert.deepEqual(manager.keys(), []);
});

test('espera: valida o valor e usa em cada pedido do plugin', async (t) => {
  const { manager } = await runPlugin(t, 'aceitar-drops', { automatico: false }, { drops: { list: async () => [] } });
  const used = [];
  manager.bridge.acceptDrop = async (id, gap) => used.push(gap);
  for (const value of [undefined, 2500, '700', 5, 1e9, '', 'abc']) {
    if (value !== undefined) manager.setSetting('aceitar-drops', 'espera', value);
    await manager.call('aceitar-drops', 'drops.accept', 1);
  }
  assert.deepEqual(used, [1000, 2500, 700, 400, 60000, 1000, 1000]);
});

test('espera: o automático das quests usa o valor escolhido', async (t) => {
  const done = [];
  const { emit } = await runPlugin(t, 'entregar-quest', { espera: 400 }, { quests: { list: async () => [], complete: async (id) => done.push(id) } });
  emit('quest:ready', { id: 5, name: 'Pronta', ready: true });
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.deepEqual(done, []);
  await new Promise((resolve) => setTimeout(resolve, 350));
  assert.deepEqual(done, [5]);
});

test('teclas: completa só as quests prontas, e só quando aperta', async (t) => {
  const quests = [{ id: 5, name: 'Pronta', ready: true }, { id: 6, name: 'Falta', ready: false },
    { id: 7, name: 'Escolha', ready: true, needsRewardChoice: true }, { id: 8, name: 'Fora', ready: true }];
  const done = [];
  const { manager, notes, emit } = await runPlugin(t, 'entregar-quest', { automatico: false, ignorar: ['Fora'] },
    { quests: { list: async () => quests, complete: async (id) => done.push(id) } });
  emit('quest:ready', quests[0]);
  await settle();
  assert.deepEqual(done, []);
  assert.match(notes.at(-1), /Aperte F8/);
  manager.press('F8');
  await settle();
  assert.deepEqual(done, [5]);
  assert.match(notes.at(-1), /Escolha a recompensa/);
});

test('mapas: sugere pelo começo, pelo meio e pelo título', () => {
  const s = new Suggester();
  s.setMaps([['battleontown', 'Battleon Town'], ['yulgar', "Yulgar's Inn"], ['battleon', 'Battleon'], ['oldbattle', 'Old']].map(([name, title]) => ({ name, title })));
  const names = (text) => { s.type(text); return s.items.map((m) => m.name); };
  assert.deepEqual(names('Bat'), ['battleon', 'battleontown', 'oldbattle']);
  assert.deepEqual(names('inn'), ['yulgar']);
  assert.deepEqual(names(''), []);
  assert.deepEqual(names('battleon-1'), []);
});

test('mapas: Tab completa, passa para o próximo e volta', () => {
  const s = new Suggester();
  s.setMaps([{ name: 'battleon', title: '' }, { name: 'battleontown', title: '' }]);
  s.type('Bat');
  assert.deepEqual(s.tab(1), { erase: 3, write: 'battleon' }); // troca também a maiúscula
  assert.deepEqual(s.tab(1), { erase: 0, write: 'town' });
  assert.deepEqual(s.tab(1), { erase: 4, write: '' });
  assert.deepEqual(s.tab(-1), { erase: 0, write: 'town' });
  s.type('nada');
  assert.equal(s.tab(1), null);
});

test('mapas: a sala privada entra no nome, e o launcher antigo continua sugerindo', async (t) => {
  const { cleanMaps } = require('../src/plugins');
  const names = (list) => cleanMaps(list).map((m) => m.name);
  assert.deepEqual(names(['battleon-9999', 'battleon', 'a-', 'a-b', 'a-1234567', 'a-1-2', 'a 1', '-5'].map((name) => ({ name }))), ['battleon-9999', 'battleon']);
  const start = async (saved, old) => {
    let last;
    const maps = { found: async () => [{ name: 'yulgar', title: '' }], suggest: async (list) => { last = names(list); return old ? true : last.length; } };
    const { manager, notes, emit } = await runPlugin(t, 'sugerir-mapas', { extras: ['battleon', 'castle-5'], ...saved }, { maps });
    const set = async (key, value) => { manager.setSetting('sugerir-mapas', key, value); emit('settings', manager.settings('sugerir-mapas')); await settle(); };
    return { set, notes, last: () => last };
  };
  const plugin = await start({});
  assert.deepEqual(plugin.last(), ['battleon', 'castle-5', 'yulgar']);
  await plugin.set('privada', true);
  assert.deepEqual(plugin.last(), ['battleon-9999', 'castle-5', 'yulgar-9999']);
  await plugin.set('sala', ' 42 ');
  assert.deepEqual(plugin.last(), ['battleon-42', 'castle-5', 'yulgar-42']);
  assert.deepEqual(plugin.notes, []);
  await plugin.set('sala', 'abc');
  assert.deepEqual(plugin.last(), ['battleon', 'castle-5', 'yulgar']);
  assert.match(plugin.notes.at(-1), /1 a 6 números/);
  const old = await start({ privada: true }, true);
  assert.deepEqual(old.last(), ['battleon', 'castle-5', 'yulgar']);
  assert.match(old.notes.at(-1), /1\.0\.3/);
  const s = new Suggester();
  s.setMaps([{ name: 'battleon-9999', title: '' }]);
  s.type('99');
  assert.deepEqual(s.items, []);
  s.type('bat');
  assert.deepEqual(s.tab(1), { erase: 0, write: 'tleon-9999' });
});

test('mapas: atualizar abre só as páginas novas da wiki e guarda o que achou', async (t) => {
  const file = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'aqw-')), 'mapas.json');
  t.after(() => fs.rmSync(path.dirname(file), { recursive: true }));
  const page = (tags, text) => `<div id="page-content">${text}</div><div class="page-tags"><span><a>${tags.join('</a><a>')}</a></span></div>`;
  const site = {
    '/system:page-tags/tag/location': '<a href="/fora">x</a><div id="tagged-pages-list"><a href="/yulgar">Yulgar</a><a href="/nova">Terra Nova (Location)</a><a href="/velha">Velha</a></div>',
    '/nova': page(['location', 'seasonal'], '<b>Map Name:</b> TerraNova<br>/join terranova'),
    '/velha': page(['rare'], 'Map Name: velha'),
  };
  const asked = [];
  const fetch = async (url) => { const key = url.replace('https://aqwwiki.wikidot.com', ''); asked.push(key); return { ok: key in site, status: 404, text: async () => site[key] }; };
  const map = { name: 'terranova', title: 'Terra Nova · sazonal' };
  assert.deepEqual(await new WikiMaps(file, fetch).update(['/yulgar']), [map]);
  assert.deepEqual(asked.sort(), ['/nova', '/system:page-tags/tag/location', '/velha']);
  const again = new WikiMaps(file, fetch);
  assert.deepEqual(again.found(), [map]);
  assert.deepEqual(await again.update(['/yulgar']), []);
  site['/velha'] = page(['location'], 'Map Name: velha'); // o raro voltou ao jogo
  asked.length = 0;
  assert.deepEqual(await again.update(['/yulgar']), [{ name: 'velha', title: 'Velha' }]);
  assert.ok(!asked.includes('/nova'));
  assert.equal(again.found().length, 2);
});

test('drops: "sempre aceitar" entra só na lista de plugins ligados, sem repetir', (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  fs.cpSync(path.join(__dirname, '..', 'plugins', 'aceitar-drops'), path.join(dir, 'aceitar-drops'), { recursive: true });
  const saved = new Map();
  const config = { get: (id) => saved.get(id) ?? {}, set: (id, value) => saved.set(id, value) };
  const sent = [];
  const plugins = new PluginManager({ dir, config, state: new GameState(), createHost: () => ({ send: (name, data) => sent.push([name, data]), close() {} }) });
  plugins.scan();
  plugins.addDrop('Iron Hammer');
  assert.equal(plugins.takesDrops, false);
  assert.deepEqual(plugins.settings('aceitar-drops').itens, []);
  plugins.setEnabled('aceitar-drops', true);
  assert.equal(plugins.takesDrops, true);
  plugins.addDrop('Iron Hammer');
  plugins.addDrop('iron hammer');
  assert.deepEqual(plugins.settings('aceitar-drops').itens, ['Iron Hammer']);
  assert.deepEqual(sent.map(([name, data]) => [name, data.itens]), [['settings', ['Iron Hammer']]]);
});

test('o código da janela cabe nas duas variáveis de ambiente', () => {
  const { COMMAND, HALF } = require('../src/embed.js');
  assert.ok(HALF < 32767 && COMMAND.length - HALF < 32000, `${COMMAND.length} letras; o Windows aceita 32767 em cada variável`);
  assert.match(COMMAND, /^'@$/m);
});

test('moldura: mostra a escolhida, só com imagens da pasta do plugin, e some ao desligar', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  fs.cpSync(path.join(__dirname, '..', 'plugins', 'moldura'), path.join(dir, 'moldura'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'fora.svg'), '<svg/>');
  const saved = new Map();
  const config = { get: (id) => saved.get(id) ?? {}, set: (id, value) => saved.set(id, value) };
  const plugins = new PluginManager({ dir, config, state: new GameState(), createHost: () => ({ send() {}, close() {} }) });
  plugins.scan();
  plugins.setEnabled('moldura', true);
  const [def] = plugins.list()[0].settings;
  assert.deepEqual(def.options.map((o) => o.value), ['alpha', 'founder', 'epic-founder', 'legendary', 'jade', 'jade-dourada', 'legion', 'legion-caveiras', 'legion-doomknight'].flatMap((name) => [name, `${name}-animada`]));
  for (const { value, image } of def.options) assert.match(image, new RegExp(`^plugin-image/moldura/${value.replace('-animada', '')}\\.png\\?\\d+$`));
  assert.equal(def.value, 'founder');
  plugins.setSetting('moldura', 'moldura', 'inventada');
  assert.equal(plugins.settings('moldura').moldura, 'alpha', 'valor desconhecido vira o primeiro');

  // Roda o main.js de verdade: mostra ao ligar e troca ao mudar a opção.
  const events = {}; const notes = [];
  const aqw = {
    settings: () => plugins.call('moldura', 'settings'), on: (name, fn) => { events[name] = fn; }, notify: (text) => notes.push(text),
    nameplate: { show: (image, effects) => plugins.call('moldura', 'nameplate.show', { image, effects }) },
  };
  const AsyncFunction = (async () => {}).constructor;
  await new AsyncFunction('aqw', fs.readFileSync(path.join(dir, 'moldura', 'main.js'), 'utf8'))(aqw);
  assert.match(plugins.nameplate.image, /moldura\/alpha\.png/);
  assert.equal(notes.length, 1, 'avisa se o computador não mostra');
  plugins.nameplates = true;
  await events.settings({ moldura: 'legendary-animada' });
  assert.match(plugins.nameplate.image, /moldura\/legendary\.png/);
  assert.deepEqual(plugins.nameplate.effects.map((one) => one.type), ['shine', 'pulse', 'embers']);
  await events.settings({ moldura: 'legendary' });
  assert.deepEqual(plugins.nameplate.effects, [], 'a versão estática não tem efeitos');
  await plugins.call('moldura', 'nameplate.show', { image: 'alpha.png', effects: [{ type: 'script' }, null, { type: 'pulse', x: 9999, y: 'a', size: -5, color: 'url(x)' }] });
  assert.deepEqual(plugins.nameplate.effects, [{ type: 'pulse', x: 215, y: 0, size: 1, color: '#ffffff' }], 'só efeitos conhecidos e valores no limite');
  for (const { value } of def.options.filter((o) => o.value.endsWith('-animada'))) {
    await events.settings({ moldura: value });
    if (value === 'legion-doomknight-animada') { // os quadros vêm prontos
      assert.match(plugins.nameplate.image, /moldura\/legion-doomknight-animada\.png/);
      assert.deepEqual(plugins.nameplate.effects, []);
    } else assert.ok(plugins.nameplate.effects.some((one) => one.type === 'shine'), `${value} tem efeito`);
  }
  await events.settings({ moldura: 'legion-doomknight' });
  assert.match(plugins.nameplate.image, /moldura\/legion-doomknight\.png/);
  await events.settings({ moldura: 'legion-caveiras-animada' });
  assert.deepEqual(plugins.nameplate.effects.filter((one) => one.type === 'flame').map((one) => one.lean), [-1, 1, -1, 1], 'fogo nos quatro olhos');
  assert.equal(notes.length, 1);

  for (const name of ['../fora.svg', 'nada.png', 'main.js']) {
    await assert.rejects(plugins.call('moldura', 'nameplate.show', { image: name }), /não encontrada/);
    assert.equal(plugins.imageFile('moldura', name), null);
  }
  plugins.setEnabled('moldura', false);
  assert.equal(plugins.nameplate, null);
});

test('descrição das skills: esconde só com a permissão e volta ao desligar', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  for (const id of ['esconder-descricao', 'moldura']) fs.cpSync(path.join(__dirname, '..', 'plugins', id), path.join(dir, id), { recursive: true });
  const saved = new Map(); const config = { get: (id) => saved.get(id) ?? {}, set: (id, value) => saved.set(id, value) };
  const plugins = new PluginManager({ dir, config, state: new GameState(), createHost: () => ({ send() {}, close() {} }) });
  plugins.scan();
  plugins.setEnabled('esconder-descricao', true);
  plugins.setEnabled('moldura', true);
  let changes = 0; const notes = [];
  plugins.on('skills', () => { changes++; });
  const aqw = { notify: (text) => notes.push(text), skills: { hideTips: (hide = true) => plugins.call('esconder-descricao', 'skills.hideTips', hide) } };
  const main = new ((async () => {}).constructor)('aqw', fs.readFileSync(path.join(dir, 'esconder-descricao', 'main.js'), 'utf8'));
  await main(aqw);
  assert.equal(notes.length, 1, 'avisa se o computador não consegue');
  plugins.skillTips = true;
  await main(aqw);
  assert.equal(notes.length, 1);
  assert.deepEqual([...plugins.tipless], ['esconder-descricao']);
  await assert.rejects(plugins.call('moldura', 'skills.hideTips', true), /permissão/);
  plugins.setEnabled('esconder-descricao', false);
  assert.equal(plugins.tipless.size, 0);
  assert.equal(changes, 3);
});

test('plugins que acompanham o launcher têm README e ícone', () => {
  const root = path.join(__dirname, '..', 'plugins');
  const hub = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const hubEnglish = fs.readFileSync(path.join(root, 'README.en.md'), 'utf8');
  const lines = (text) => text.trim().split(/\r?\n/).slice(0, 3);
  const frame = lines(fs.readFileSync(path.join(__dirname, '..', 'AGENTS.md'), 'utf8').split('### Ícone do plugin')[1].match(/```svg\r?\n(<svg[\s\S]*?<\/svg>)/)[1]);
  for (const { name: id } of fs.readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
    assert.ok(hub.includes(`/releases/latest/download/${id}.zip`), `${id}: falta no hub (plugins/README.md)`);
    assert.ok(readManifest(path.join(root, id)).icon, `${id}: falta o ícone`);
    const icon = path.join(root, id, 'icon.svg');
    assert.ok(fs.existsSync(icon) && lines(fs.readFileSync(icon, 'utf8')).join() === frame.join(), `${id}: o ícone precisa ser um icon.svg feito sobre a base do AGENTS.md`);
    assert.ok(fs.existsSync(path.join(root, id, 'README.md')), `${id}: falta o README.md`);
    if (fs.existsSync(path.join(root, id, 'README.en.md'))) assert.ok(hubEnglish.includes(`/releases/latest/download/${id}.zip`), `${id}: falta no hub em inglês (plugins/README.en.md)`);
  }
});

test('o botão de download do README baixa o instalador desta versão', () => {
  const { version } = require('../package.json');
  for (const page of ['README.md', 'README.en.md']) assert.deepEqual(fs.readFileSync(path.join(__dirname, '..', page), 'utf8').match(/https:[^\s")]+instalador\.exe/g), Array(2).fill(`https://github.com/Eldravan/aqw-launcher/releases/download/v${version}/AQW-Launcher-${version}-instalador.exe`));
});

test('o exemplo do guia no README funciona', async (t) => {
  const guide = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8').split('### Exemplo')[1];
  const block = (lang) => guide.match(new RegExp('```' + lang + '\\r?\\n([\\s\\S]*?)```'))[1];
  const dir = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'aqw-')), 'contar-drops');
  t.after(() => fs.rmSync(path.dirname(dir), { recursive: true }));
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'plugin.json'), block('json'));
  fs.writeFileSync(path.join(dir, 'main.js'), block('js'));
  const plugin = readManifest(dir);
  assert.deepEqual(plugin.permissions, ['drops']);
  const events = {}; const notes = [];
  const aqw = { settings: async () => ({ repetidos: false }), on: (name, fn) => { events[name] = fn; }, notify: (text) => notes.push(text) };
  const AsyncFunction = (async () => {}).constructor;
  await new AsyncFunction('aqw', block('js'))(aqw);
  events.drop({ id: 1, name: 'Bone', qty: 1 });
  events.drop({ id: 1, name: 'Bone', qty: 2 });
  assert.deepEqual(notes, ['Bone: 1', 'Bone: 3']);
});

test('atualização dos plugins: troca só os mais novos do hub, e nada se algo não confere', async (t) => {
  const { PluginUpdater, unzip } = require('../src/plugin-updater');
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(root, { recursive: true }));
  const plugin = (version, more = {}) => ({ 'plugin.json': JSON.stringify({ name: 'Um', version, main: 'main.js', ...more }), 'main.js': `// ${version}` });
  for (const name of ['../fora.js', '/raiz.js', 'a/../../b.js', 'C:x.js', 'a\\\\b.js']) assert.throws(() => unzip(zip({ [name]: 'x' })), /problema/);
  assert.throws(() => unzip(Buffer.alloc(50)), /problema/);

  const dir = path.join(root, 'plugins');
  const put = (id, files) => { fs.mkdirSync(path.join(dir, id), { recursive: true }); for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, id, name), text); };
  const read = (id, name = 'main.js') => fs.readFileSync(path.join(dir, id, name), 'utf8');
  const saved = { um: { enabled: true, settings: { cor: 'azul' } } };
  const manager = new PluginManager({ dir, config: { get: (id) => saved[id] ?? {}, set() {} }, bridge: {}, state: new EventEmitter(), createHost: () => ({ send() {}, close() {} }) });
  t.after(() => manager.stopAll());
  const run = async (assets, { status = 200, change = {} } = {}) => {
    manager.scan();
    const zips = Object.fromEntries(Object.entries(assets).map(([id, files]) => [`${id}.zip`, zip(files)]));
    const base = 'https://github.com/Eldravan/aqw-launcher/releases/download/v9.0.0/';
    const list = Object.entries(zips).map(([name, data]) => ({ name, size: data.length, browser_download_url: base + name, digest: `sha256:${require('node:crypto').createHash('sha256').update(data).digest('hex')}`, ...change }));
    const updater = new PluginUpdater({ plugins: manager, temp: path.join(root, 'temp'), backup: path.join(root, 'antigos'),
      fetch: async (url) => (url.startsWith('https://api.') ? new Response(JSON.stringify({ tag_name: 'v9.0.0', assets: list }), { status }) : new Response(zips[url.slice(base.length)])) });
    await updater.run();
    assert.equal(fs.existsSync(path.join(root, 'temp')), false);
    return updater.state;
  };
  put('um', { ...plugin('1.0.0'), 'velho.js': 'x' });
  put('meu', plugin('1.0.0'));
  const settings = { cor: { type: 'text' } };
  const hub = { um: plugin('1.1.0', { permissions: ['chat'], settings }), novo: plugin('1.0.0') };

  for (const change of [{ digest: `sha256:${'0'.repeat(64)}` }, { digest: null }, { size: 5 }, { browser_download_url: 'https://exemplo.com/um.zip' }]) {
    assert.equal((await run(hub, { change })).step, 'error');
    assert.equal(read('um'), '// 1.0.0');
  }
  assert.match((await run({ um: { 'plugin.json': '{}' } })).text, /Não deu para atualizar Um/); // não abriria
  assert.match((await run(hub, { status: 403 })).text, /tente de novo mais tarde/);
  assert.equal(read('um'), '// 1.0.0');

  const done = await run(hub);
  assert.deepEqual([done.step, done.changed, done.text], ['done', true, 'Atualizado: Um 1.1.0 (agora também pode: Ler o chat).']);
  assert.equal(read('um'), '// 1.1.0');
  assert.equal(fs.existsSync(path.join(dir, 'um', 'velho.js')), false);
  assert.equal(fs.readFileSync(path.join(root, 'antigos', 'um', 'main.js'), 'utf8'), '// 1.0.0');
  assert.equal(read('meu'), '// 1.0.0'); // não está no hub
  assert.equal(fs.existsSync(path.join(dir, 'novo')), false); // não instala o que o jogador não tem
  assert.equal(manager.plugins.get('um').version, '1.1.0');
  assert.equal(manager.isEnabled('um'), true);
  assert.equal(manager.settings('um').cor, 'azul');
  assert.equal((await run(hub)).text, 'Seus plugins já estão em dia.');
  assert.equal((await run({ um: plugin('1.0.5') })).changed, false); // nunca volta para uma versão antiga
  assert.match((await run({})).text, /Nenhum/);
});

test('hub: mostra os publicados e instala só o escolhido, desligado e sem reiniciar os outros', async (t) => {
  const { PluginHub } = require('../src/plugin-hub');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(root, { recursive: true }));
  const dir = path.join(root, 'plugins');
  const plugin = (name, more = {}) => ({ 'plugin.json': JSON.stringify({ name, version: '1.0.0', description: `Faz ${name}`, main: 'main.js', ...more }), 'main.js': '//', 'icon.svg': '<svg/>' });
  fs.mkdirSync(path.join(dir, 'meu'), { recursive: true });
  for (const [name, text] of Object.entries(plugin('Meu'))) fs.writeFileSync(path.join(dir, 'meu', name), text);
  const saved = { meu: { enabled: true }, novo: { enabled: true, settings: { cor: 'azul' } } }; // já teve o "novo" antes
  const started = [];
  const manager = new PluginManager({ dir, config: { get: (id) => saved[id] ?? {}, set: (id, value) => { saved[id] = value; } }, bridge: {}, state: new EventEmitter(),
    createHost: ({ id }) => { started.push(id); return { send() {}, close() { started.push(`fechou ${id}`); } }; } });
  manager.scan();
  t.after(() => manager.stopAll());

  const source = { meu: plugin('Meu'), novo: plugin('Novo', { permissions: ['chat'], settings: { cor: { type: 'text' } } }), futuro: plugin('Futuro', { permissions: ['voar'] }),
    trocado: plugin('Trocado'), depois: plugin('Depois', { settings: { x: { type: 'inventado' } } }) };
  const zips = { ...Object.fromEntries(Object.entries(source).map(([id, files]) => [`${id}.zip`, zip(files)])), 'todos-os-plugins.zip': zip({ 'meu/main.js': '//' }), 'AQW-Launcher-9.0.0-windows.zip': Buffer.from('x') };
  const base = 'https://github.com/Eldravan/aqw-launcher/releases/download/v9.0.0/';
  const digest = (data) => `sha256:${require('node:crypto').createHash('sha256').update(data).digest('hex')}`;
  const asked = []; let status = 200;
  const raw = 'https://raw.githubusercontent.com/Eldravan/aqw-launcher/v9.0.0/plugins/';
  const hub = new PluginHub({ plugins: manager, temp: path.join(root, 'hub'), fetch: async (url) => {
    if (url.startsWith(base)) { asked.push(url.slice(base.length)); return new Response(zips[url.slice(base.length)]); }
    if (url.startsWith(raw)) { const [id, name] = url.slice(raw.length).split('/'); return new Response(source[id][name]); }
    asked.push('lista');
    return new Response(JSON.stringify({ tag_name: 'v9.0.0', assets: Object.entries(zips).map(([name, data]) => ({ name, size: data.length, browser_download_url: base + name, digest: digest(name === 'trocado.zip' ? Buffer.from('outro') : data) })) }), { status });
  } });

  status = 403;
  await hub.load();
  assert.equal(hub.state.step, 'error');
  assert.match(hub.state.text, /tente de novo mais tarde/);
  status = 200; asked.length = 0;
  await hub.load();
  await hub.load();
  assert.deepEqual(asked, ['lista'], 'ver a lista não baixa nenhum plugin, e abrir a aba de novo não procura outra vez');
  const item = (id) => hub.state.items.find((one) => one.id === id);
  assert.deepEqual(hub.state.items.map((one) => one.id).sort(), ['depois', 'futuro', 'meu', 'novo', 'trocado']);
  assert.deepEqual([item('novo').name, item('novo').description, item('novo').permissions, item('novo').icon], ['Novo', 'Faz Novo', ['Ler o chat'], 'hub-icon/novo']);
  assert.deepEqual([item('futuro').name, /Doomgate mais novo/.test(item('futuro').error)], ['Futuro', true]);

  for (const id of ['futuro', 'meu', 'nada', '../fora']) assert.equal(await hub.install(id), null);
  assert.deepEqual(asked, ['lista']);
  assert.deepEqual(await Promise.all([hub.install('novo'), hub.install('novo')]), ['Novo', null], 'dois cliques baixam uma vez');
  assert.deepEqual(asked, ['lista', 'novo.zip'], 'baixa só o escolhido');
  assert.deepEqual(fs.readdirSync(dir).sort(), ['meu', 'novo']);
  assert.deepEqual([manager.isEnabled('novo'), manager.settings('novo').cor], [false, 'azul']);
  assert.deepEqual(started, ['meu'], 'os outros continuam rodando');

  assert.equal(await hub.install('trocado'), null);
  assert.match(item('trocado').problem, /não confere/);
  assert.equal(await hub.install('depois'), null);
  assert.match(item('depois').problem, /Doomgate mais novo/);
  manager.plugins.delete('novo'); // a pasta existe, mas a lista ainda não sabe
  assert.equal(await hub.install('novo'), null);
  assert.match(item('novo').problem, /já existe uma pasta/);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['meu', 'novo']);
  assert.deepEqual(fs.readdirSync(path.join(root, 'hub')), []);
});

test('atualização: compara versões, confere o arquivo e só então instala', async (t) => {
  const { Updater, isNewer } = require('../src/updater');
  assert.equal(isNewer('v1.10.0', '1.9.3'), true);
  assert.equal(isNewer('1.0.0', '1.0.0'), false);
  assert.equal(isNewer('0.9.9', '1.0.0'), false);
  assert.equal(isNewer('2.0.0-beta', '1.0.0'), false);

  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(root, { recursive: true }));
  const good = Buffer.from('instalador de mentira');
  const base = 'https://github.com/Eldravan/aqw-launcher/releases/download/v1.2.0/';
  const release = (change = {}) => ({ tag_name: 'v1.2.0', assets: [{
    name: 'AQW-Launcher-1.2.0-instalador.exe', size: good.length, browser_download_url: `${base}AQW-Launcher-1.2.0-instalador.exe`,
    digest: `sha256:${require('node:crypto').createHash('sha256').update(good).digest('hex')}`, ...change }] });
  const make = ({ version = '1.0.0', canInstall = true, info = release(), body = good, status = 200 } = {}) => {
    const ran = [];
    const updater = new Updater({ version, canInstall, dir: path.join(root, 'atualizacao'), run: async (file) => { ran.push(fs.readFileSync(file)); },
      fetch: async (url) => (url.startsWith('https://api.') ? new Response(JSON.stringify(info), { status }) : new Response(body)) });
    return { updater, ran };
  };

  let { updater, ran } = make();
  const steps = [];
  updater.on('change', () => steps.push(updater.state.step));
  await updater.install(); // sem procurar antes, não faz nada
  await updater.check();
  await updater.install();
  assert.deepEqual([...new Set(steps)], ['checking', 'found', 'downloading', 'installing']);
  assert.deepEqual(ran, [good]);

  for (const body of [Buffer.from('instalador trocado!!!'), Buffer.from('curto'), Buffer.concat([good, good])]) {
    ({ updater, ran } = make({ body }));
    await updater.check();
    await updater.install();
    assert.equal(updater.state.step, 'error');
    assert.equal(ran.length, 0);
    assert.equal(fs.existsSync(path.join(root, 'atualizacao')), false);
  }

  ({ updater } = make({ version: '1.2.0' }));
  await updater.check();
  assert.equal(updater.state.step, 'current');
  ({ updater } = make({ status: 403 }));
  await updater.check();
  assert.equal(updater.state.step, 'error');
  // De outro endereço, sem conferência ou fora do instalador: só indica a página.
  for (const options of [{ info: release({ browser_download_url: 'https://exemplo.com/x.exe' }) }, { info: release({ digest: null }) }, { canInstall: false }]) {
    ({ updater, ran } = make(options));
    await updater.check();
    assert.deepEqual(updater.state, { step: 'found', version: '1.2.0', install: false, light: false });
    await updater.install();
    assert.equal(ran.length, 0);
  }
});

test('atualização leve: guarda só o código, volta ao instalado se ele falhar e usa o instalador depois', async (t) => {
  const { Updater } = require('../src/updater');
  const light = require('../src/light');
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(root, { recursive: true }));
  const dir = path.join(root, 'codigo');
  const code = Buffer.from('codigo de mentira');
  const setup = Buffer.from('instalador de mentira');
  const asset = (name, data) => ({ name, size: data.length, browser_download_url: `https://github.com/Eldravan/aqw-launcher/releases/download/v1.2.0/${name}`,
    digest: `sha256:${require('node:crypto').createHash('sha256').update(data).digest('hex')}` });
  const release = { tag_name: 'v1.2.0', assets: [asset('AQW-Launcher-1.2.0-instalador.exe', setup), asset('AQW-Launcher-1.2.0-codigo-electron-45.0.0.asar', code)] };
  const update = async ({ electron = '45.0.0', body = code } = {}) => {
    const did = [];
    const updater = new Updater({ version: '1.0.0', canInstall: true, dir: path.join(root, 'atualizacao'), light: { dir, electron },
      run: async (file) => { did.push(`instalador ${fs.readFileSync(file)}`); }, restart: async () => { did.push('reabrir'); },
      fetch: async (url) => (url.startsWith('https://api.') ? new Response(JSON.stringify(release)) : new Response(url.endsWith('.asar') ? body : setup)) });
    await updater.check();
    await updater.install();
    return [...did, updater.state.step];
  };
  const installed = { version: '1.0.0', electron: '45.0.0' };

  // Outro Electron: só o instalador serve. Arquivo trocado: nada é guardado.
  assert.deepEqual(await update({ electron: '46.0.0' }), ['instalador instalador de mentira', 'installing']);
  assert.deepEqual(await update({ body: Buffer.from('codigo de mentirx') }), ['error']);
  assert.equal(light.pick(dir, installed), null);

  assert.deepEqual(await update(), ['reabrir', 'installing']);
  const file = path.join(dir, '1.2.0.asar');
  assert.equal(light.pick(dir, { ...installed, electron: '46.0.0' }), null);
  assert.equal(light.pick(dir, installed), file);
  light.settle(dir, '1.2.0'); // abriu até o fim: a conta recomeça
  assert.equal(light.pick(dir, installed), file);
  assert.equal(light.pick(dir, installed), file);
  assert.equal(light.pick(dir, installed), null); // duas aberturas sem chegar ao fim
  assert.deepEqual(await update(), ['instalador instalador de mentira', 'installing']);

  // Arquivo estragado no disco não abre; uma instalação igual ou mais nova apaga o que foi baixado.
  light.save(dir, { version: '1.2.0', electron: '45.0.0', sha256: '0'.repeat(64) }, code);
  assert.equal(light.pick(dir, installed), null);
  assert.equal(light.pick(dir, { ...installed, version: '1.2.0' }), null);
  assert.equal(fs.existsSync(dir), false);
});

test('drops: item no limite, no banco ou recusado pelo jogo não é pedido de novo', async (t) => {
  const { GameState } = require('../src/game-state');
  const state = new GameState();
  const fall = (id, name) => { state.onServer({ cmd: 'dropItem', data: { items: { [id]: { ItemID: id, sName: name, iStk: 10, iQty: 1 } } } }); return state.drop(id); };
  const asked = [];
  const { manager, notes, emit } = await runPlugin(t, 'aceitar-drops', { itens: ['Cheio', 'Cabe', 'Fechado'] },
    { drops: { list: async () => state.dropList(), accept: async (id) => asked.push(id) } });
  state.on('event', (name, data) => emit(name, data));
  const answer = async (id, bSuccess, more) => { state.onServer({ cmd: 'getDrop', data: { ItemID: id, bSuccess, ...more } }); await settle(); };

  state.onServer({ cmd: 'loadBank', data: { items: [{ ItemID: 1, CharItemID: 11, iQty: 10, iStk: 10 }, { ItemID: 2, CharItemID: 12, iQty: 9, iStk: 10 }] } });
  assert.equal(fall(1, 'Cheio').full, true);
  fall(1, 'Cheio');
  assert.equal(fall(2, 'Cabe').full, false);
  await settle();
  assert.deepEqual(asked, [2]);
  assert.equal(notes.filter((n) => n.startsWith('Cheio')).length, 1); // avisa uma vez só
  await answer(2, 1, { bBank: 1, iQty: 1 }); // foi para o banco e completou o limite
  assert.equal(fall(2, 'Cabe').full, true);

  // Banco ainda não aberto: pede uma vez, o jogo recusa, e não insiste.
  fall(3, 'Fechado');
  await settle();
  await answer(3, 0);
  for (let i = 0; i < 5; i++) fall(3, 'Fechado');
  await settle();
  assert.deepEqual(asked, [2, 3]);
  manager.press('F9'); // a tecla tenta de novo só o recusado
  await settle();
  assert.deepEqual(asked, [2, 3, 3]);
  await answer(3, 0);
  state.onServer({ cmd: 'bankFromInv', data: { ItemID: 99, bSuccess: 1 } }); // mexeu no banco: vale tentar
  fall(3, 'Fechado');
  await settle();
  assert.deepEqual(asked, [2, 3, 3, 3]);

  // Desligar e ligar o plugin não esquece a recusa.
  await answer(3, 0);
  const again = [];
  const second = await runPlugin(t, 'aceitar-drops', { itens: ['Fechado'] },
    { drops: { list: async () => state.dropList(), accept: async (id) => again.push(id) } });
  second.emit('drop', fall(3, 'Fechado'));
  await settle();
  assert.deepEqual(again, []);

  // Tirou do banco e gastou: o item que estava no limite volta a ser aceito.
  state.onServer({ cmd: 'bankToInv', data: { ItemID: 1 } });
  state.onServer({ cmd: 'turnIn', data: { sItems: '1:4' } });
  assert.equal(fall(1, 'Cheio').full, false);
  await settle();
  assert.equal(asked.at(-1), 1);
});

test('aceitar drops: em um launcher antigo, sem os avisos de limite, também não insiste', async (t) => {
  const asked = [];
  const { emit } = await runPlugin(t, 'aceitar-drops', { itens: ['Osso'] }, { drops: { list: async () => [], accept: async (id) => asked.push(id) } });
  const bone = { id: 1, name: 'Osso', qty: 1 };
  emit('drop', bone);
  await settle();
  emit('drop:result', { id: 1, name: 'Osso', ok: false });
  emit('drop', bone);
  await settle();
  assert.deepEqual(asked, [1]);
});

test('drops: trocar de conta esquece o limite, as recusas e os pedidos sem resposta da outra', async (t) => {
  const { GameState } = require('../src/game-state');
  const state = new GameState();
  const asked = [];
  const { emit } = await runPlugin(t, 'aceitar-drops', { itens: ['Cheio', 'Recusado', 'Perdido'] },
    { drops: { list: async () => state.dropList(), accept: async (id) => asked.push(id) } });
  state.on('event', (name, data) => emit(name, data));
  const names = { 1: 'Cheio', 2: 'Recusado', 3: 'Perdido' };
  const fall = async (id) => { state.onServer({ cmd: 'dropItem', data: { items: { [id]: { ItemID: id, sName: names[id], iStk: 10, iQty: 1 } } } }); await settle(); };

  // Conta A: item 1 cheio, item 2 recusado e item 3 pedido, mas a conta saiu antes da resposta.
  state.onServer({ cmd: 'loadBank', data: { items: [{ ItemID: 1, CharItemID: 5, iQty: 10 }] } });
  await fall(1);
  await fall(2);
  state.onServer({ cmd: 'getDrop', data: { ItemID: 2, bSuccess: 0 } });
  await fall(3);
  assert.deepEqual(asked, [2, 3]);

  state.reset(); // bridge.js faz isto em toda conexão nova
  asked.length = 0;
  const now = Date.now;
  t.after(() => { Date.now = now; });
  Date.now = () => now() + 11000;
  for (const id of [1, 2, 3]) await fall(id);
  assert.deepEqual(asked, [1, 2, 3]);
});

test('drops: a recusa do jogo diz quantos há no banco, sem abrir o banco', async (t) => {
  const { GameState } = require('../src/game-state');
  const state = new GameState();
  const asked = [];
  const { manager, notes, emit } = await runPlugin(t, 'aceitar-drops', { itens: ['Capa'] },
    { drops: { list: async () => state.dropList(), accept: async (id) => asked.push(id) } });
  state.on('event', (name, data) => emit(name, data));
  const fall = async () => { state.onServer({ cmd: 'dropItem', data: { items: { 7: { ItemID: 7, sName: 'Capa', iStk: 1, iQty: 1 } } } }); await settle(); };
  await fall();
  // Resposta real do jogo para um equipamento que já está no banco.
  state.onServer({ cmd: 'getDrop', data: { cmd: 'getDrop', ItemID: 7, bSuccess: 0, showDrop: 1, bBank: 1, iQty: 0, iQtyNow: 1 } });
  assert.equal(state.drop(7).full, true);
  for (let i = 0; i < 5; i++) await fall();
  state.onServer({ cmd: 'bankFromInv', data: { ItemID: 99, bSuccess: 1 } }); // mexer em outro item não faz pedir de novo
  await fall();
  manager.press('F9');
  await settle();
  assert.deepEqual(asked, [7]);
  assert.deepEqual(notes.filter((n) => n.startsWith('Capa')), ['Capa: você já tem o máximo, então não vou pegar.']);
});

test('drops: ao abrir espaço, os que já esperavam são pedidos na hora, uma vez', async (t) => {
  const { GameState } = require('../src/game-state');
  const state = new GameState();
  const asked = [];
  const { manager, emit } = await runPlugin(t, 'aceitar-drops', { itens: ['Tecido', 'Capa'] },
    { drops: { list: async () => state.dropList(), accept: async (id) => asked.push(id) } });
  state.on('event', (name, data) => emit(name, data));
  const send = async (cmd, data) => { state.onServer({ cmd, data }); await settle(); };
  const fall = (id, sName, iStk) => send('dropItem', { items: { [id]: { ItemID: id, sName, iStk, iQty: 1 } } });

  // Cheio no banco e dois na tela; o jogador retira e exclui o item, sem cair outro.
  await send('loadBank', { items: [{ ItemID: 5, CharItemID: 50, iQty: 6 }] });
  await fall(5, 'Tecido', 6);
  await fall(5, 'Tecido', 6);
  await send('bankToInv', { ItemID: 5 });
  assert.deepEqual(asked, []);
  await send('removeItem', { CharItemID: 50, iQty: 6 });
  assert.deepEqual(asked, [5]);
  await send('getDrop', { ItemID: 5, bSuccess: 1, bBank: 0, iQty: 2, iQtyNow: 2, CharItemID: 51 });

  // Recusado por falta de espaço: vender algo faz tentar de novo, e só uma vez.
  await fall(8, 'Capa', 1);
  await send('getDrop', { ItemID: 8, bSuccess: 0, bBank: 0 });
  await send('addItems', { items: { 5: { iQty: 1, iQtyNow: 3 } } });
  assert.deepEqual(asked, [5, 8]);
  await send('sellItem', { ItemID: 5, iQty: 1 });
  await send('sellItem', { ItemID: 5, iQty: 1 });
  assert.deepEqual(asked, [5, 8, 8]);

  // Com "Aceitar sozinho" desligado, abrir espaço não pega nada.
  await send('getDrop', { ItemID: 8, bSuccess: 0, bBank: 0 });
  manager.setSetting('aceitar-drops', 'automatico', false);
  await settle();
  await send('sellItem', { ItemID: 5, iQty: 1 });
  assert.deepEqual(asked, [5, 8, 8]);
});

// ---- Auto Turn In: cenários em que a quest ficava pronta e não era completada ----
async function turnInPlugin(t, saved = {}, quest = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const q = { id: 5, name: 'Ossos', ready: true, times: 1, limit: null, once: false, member: false, needsRewardChoice: false, ...quest };
  const world = { quests: [q], asked: 0, answer: async () => {} };
  const plugin = await runPlugin(t, 'entregar-quest', { espera: 400, ...saved }, { quests: {
    list: async () => world.quests.map((x) => ({ ...x })),
    complete: async (id) => { world.asked++; await world.answer(id); },
  } });
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  const pass = async (seconds) => { for (let i = 0; i < seconds * 10; i++) { t.mock.timers.tick(100); await flush(); } };
  await flush();
  return { ...plugin, world, q, pass };
}

test('auto turn in: sem resposta do servidor, tenta de novo e para depois de três vezes', async (t) => {
  const { world, pass, emit, q } = await turnInPlugin(t);
  await pass(5);
  assert.equal(world.asked, 1, 'não insiste enquanto espera a resposta');
  await pass(12);
  assert.equal(world.asked, 2);
  await pass(120);
  assert.equal(world.asked, 3);
  emit('quest:ready', q); // reaceita e pronta de novo: vale como nova
  await pass(5);
  assert.equal(world.asked, 4);
});

test('auto turn in: se o pedido não saiu, completa quando a conexão volta', async (t) => {
  const { world, pass, emit, notes } = await turnInPlugin(t, {}, { ready: false });
  world.answer = async () => { throw new Error('O jogo não está conectado.'); };
  world.quests[0].ready = true;
  emit('quest:ready', world.quests[0]);
  await pass(20);
  world.answer = async (id) => { world.quests[0].ready = false; emit('quest:result', { id, name: 'Ossos', ok: true, message: '' }); };
  const before = world.asked;
  await pass(10);
  assert.equal(world.asked, before + 1);
  assert.match(notes.at(-1), /completada/);
  await pass(60);
  assert.equal(world.asked, before + 1, 'depois de completada, não pede mais');
});

test('auto turn in: ligar o automático ou tirar da lista completa a que já estava pronta', async (t) => {
  const { world, pass, emit } = await turnInPlugin(t, { automatico: false, ignorar: ['Ossos'] });
  await pass(5);
  emit('settings', { automatico: true, tecla: 'F8', espera: 400, ignorar: ['Ossos'] });
  await pass(5);
  assert.equal(world.asked, 0);
  emit('settings', { automatico: true, tecla: 'F8', espera: 400, ignorar: [] });
  await pass(5);
  assert.equal(world.asked, 1);
});

test('auto turn in: recusa sem motivo tenta mais uma vez; quest com limite, não', async (t) => {
  const { world, pass, emit } = await turnInPlugin(t);
  world.answer = async (id) => emit('quest:result', { id, name: 'Ossos', ok: false, message: '' });
  emit('quest:result', { id: 5, name: 'Ossos', ok: false, message: '' });
  await pass(120);
  assert.equal(world.asked, 2);
});

test('auto turn in: quest com limite recusada não é pedida de novo', async (t) => {
  const { world, pass, emit, notes } = await turnInPlugin(t, {}, { limit: 'daily' });
  emit('quest:result', { id: 5, name: 'Ossos', ok: false, message: '' });
  await pass(120);
  assert.equal(world.asked, 1);
  assert.match(notes.at(-1), /limite por dia/);
});

test('quest: trocar de arma ou armadura libera a anterior para a quest', () => {
  const { s } = questState({ turnin: [{ ItemID: 10, iQty: 1 }] });
  s.userId = 1;
  s.onServer({ cmd: 'loadInventoryBig', data: { items: [
    { ItemID: 10, CharItemID: 99, iQty: 1, bEquip: 1, sES: 'Weapon' }, { ItemID: 11, CharItemID: 98, iQty: 1, bEquip: 0, sES: 'Weapon' },
    { ItemID: 12, CharItemID: 97, iQty: 1, bEquip: 1, sES: 'he' },
  ] } });
  s.onClient({ cmd: 'acceptQuest', args: ['5'] });
  assert.equal(s.isReady(5), false);
  s.onServer({ cmd: 'equipItem', data: { uid: 1, ItemID: 11, strES: 'Weapon' } });
  assert.equal(s.isReady(5), true);
  assert.equal(s.items.get(12).equipped, true, 'outro lugar do corpo continua');
  assert.equal(s.items.get(11).equipped, true);
});

test('quest: aceite recusado pelo servidor não fica valendo', () => {
  const { s, get } = questState();
  s.onClient({ cmd: 'acceptQuest', args: ['5'] });
  s.onServer({ cmd: 'acceptQuest', data: { bSuccess: 0, QuestID: 5 } });
  s.onServer({ cmd: 'addItems', data: { items: { 10: { iQtyNow: 9 } } } });
  assert.equal(get('quest:ready').length, 0);
  s.onClient({ cmd: 'acceptQuest', args: ['5'] });
  s.onServer({ cmd: 'acceptQuest', data: { bSuccess: 1, QuestID: 5 } });
  assert.equal(get('quest:ready').length, 1);
});

test('quest: depois de sair e entrar, vale a quest que o jogo já conhecia', () => {
  const { s, get } = questState();
  s.reset(); // conexão nova; o jogo guarda os dados e não pede de novo
  s.onClient({ cmd: 'acceptQuest', args: ['5'] });
  s.onServer({ cmd: 'addItems', data: { items: { 10: { iQtyNow: 3 } } } });
  assert.equal(get('quest:ready').length, 1);
  assert.equal(get('quest:ready')[0].name, 'Ossos');
});

test('quest: tempo mínimo zero é o mesmo que não ter', () => {
  const ready = (iTime) => {
    const { s } = questState({ iTime });
    s.onClient({ cmd: 'acceptQuest', args: ['5'] });
    s.onServer({ cmd: 'addItems', data: { items: { 10: { iQtyNow: 3 } } } });
    return s.isReady(5);
  };
  assert.deepEqual([ready(null), ready(0), ready('0'), ready(30)], [true, true, true, false]);
});

test('ponte: conta também a quest que o jogador completou para respeitar o mínimo do jogo', async (t) => {
  t.mock.method(Math, 'random', () => 0);
  const state = new GameState();
  const bridge = new Bridge(state);
  const sent = [];
  bridge.current = { tcp: { readyState: 'open', write: () => sent.push(Date.now()) } };
  state.onServer({ cmd: 'moveToArea', data: { areaId: 7 } });
  state.onServer({ cmd: 'getQuests', data: { quests: { 5: { QuestID: 5, turnin: [{ ItemID: 8, iQty: 1 }] }, 6: { QuestID: 6, turnin: [{ ItemID: 9, iQty: 1 }] } } } });
  state.onServer({ cmd: 'addItems', data: { items: { 8: { iQty: 1 }, 9: { iQty: 1 } } } });
  for (const id of ['5', '6']) state.onClient({ cmd: 'acceptQuest', args: [id] });
  const start = Date.now();
  bridge.fromPlayer({ cmd: 'tryQuestComplete', args: ['6'] });
  await assert.rejects(bridge.completeQuest(6), /já pediu/);
  await bridge.completeQuest(5, 400);
  assert.ok(sent[0] - start >= 1250, `intervalo de ${sent[0] - start} ms`);
});

test('quest: arma comprada no jogo também é liberada ao trocar', () => {
  const { s } = questState({ turnin: [{ ItemID: 20, iQty: 1 }] });
  s.userId = 1;
  s.onClient({ cmd: 'acceptQuest', args: ['5'] });
  s.onClient({ cmd: 'buyItem', args: ['20'] });
  s.onServer({ cmd: 'buyItem', data: { bitSuccess: 1, CharItemID: 50, iQty: 1 } }); // vem sem dizer o lugar do corpo
  s.onServer({ cmd: 'equipItem', data: { uid: 1, ItemID: 20, strES: 'Weapon' } });
  assert.equal(s.isReady(5), false);
  s.onServer({ cmd: 'equipItem', data: { uid: 1, ItemID: 10, strES: 'Weapon' } });
  assert.equal(s.isReady(5), true);
});

test('quest: dados incompletos de uma quest não travam as outras', () => {
  const { s, get } = questState();
  s.onServer({ cmd: 'getQuests', data: { quests: { 1: null, 2: { QuestID: 2, sName: 'Quebrada', turnin: [null] }, 6: { QuestID: 6, sName: 'Boa', turnin: [{ ItemID: 10, iQty: 1 }] } } } });
  for (const id of ['2', '6']) s.onClient({ cmd: 'acceptQuest', args: [id] });
  assert.deepEqual(get('quest:ready').map((q) => q.name), ['Boa']);
});

test('ponte: conexão retomada avisa de novo as quests prontas', async (t) => {
  let peer;
  const server = net.createServer((sock) => { peer = sock; sock.on('error', () => {}); }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const state = new GameState();
  const bridge = new Bridge(state, { allowHost: () => true });
  t.after(() => { bridge.close(); peer?.destroy(); server.close(); });
  state.onServer({ cmd: 'getQuests', data: { quests: { 5: { QuestID: 5, sName: 'Q', turnin: [{ ItemID: 8, iQty: 1 }] } } } });
  state.onServer({ cmd: 'addItems', data: { items: { 8: { iQty: 1 } } } });
  const ready = [];
  state.on('event', (name, data) => { if (name === 'quest:ready') ready.push(data.id); });
  state.onClient({ cmd: 'acceptQuest', args: ['5'] });
  assert.deepEqual(ready, [5]);
  const game = net.connect(await bridge.portFor('127.0.0.1', server.address().port), '127.0.0.1');
  await Promise.all([once(server, 'connection'), once(game, 'connect')]);
  game.write(frame('~rtok,9,3,1'));
  await once(peer, 'data');
  peer.write(frame('~R4'));
  await once(game, 'data');
  await settle();
  assert.deepEqual(ready, [5, 5]);
});

test('ponte: a espera pelo jogador não junta dois pedidos dos plugins', async (t) => {
  t.mock.method(Math, 'random', () => 0);
  const state = new GameState();
  const bridge = new Bridge(state);
  const sent = [];
  bridge.current = { tcp: { readyState: 'open', write: () => sent.push(Date.now()) } };
  state.onServer({ cmd: 'moveToArea', data: { areaId: 7 } });
  state.onServer({ cmd: 'getQuests', data: { quests: Object.fromEntries([5, 6].map((id) => [id, { QuestID: id, turnin: [{ ItemID: id, iQty: 1 }] }])) } });
  state.onServer({ cmd: 'addItems', data: { items: { 5: { iQty: 1 }, 6: { iQty: 1 } } } });
  for (const id of ['5', '6']) state.onClient({ cmd: 'acceptQuest', args: [id] });
  bridge.fromPlayer({ cmd: 'tryQuestComplete', args: ['99'] });
  await Promise.all([bridge.completeQuest(5, 400), bridge.completeQuest(6, 400)]);
  assert.ok(sent[1] - sent[0] >= 1245, `intervalo de ${sent[1] - sent[0]} ms`);
});

test('login: o fundo é nosso, e o pedido à Artix continua igual', async (t) => {
  const { titleScreen } = require('../src/title');
  const jpeg = fs.readFileSync(path.join(__dirname, '..', 'ui', 'art', 'login.jpg'));
  const swf = titleScreen(jpeg);
  assert.equal(swf.toString('latin1', 0, 3), 'FWS');
  assert.equal(swf.readUInt32LE(4), swf.length);
  assert.ok(swf.includes(jpeg) && swf.includes('TitleScreen'));
  assert.throws(() => titleScreen(Buffer.from('não é foto')), /JPEG/);
  const small = titleScreen({ width: 2, height: 1, bgra: Buffer.from([1, 2, 3, 255, 4, 5, 6, 255]) }); // sem perdas
  assert.equal(small.readUInt32LE(4), small.length);
  const at = small.indexOf(Buffer.from([1, 0, 5, 2, 0, 1, 0]));
  assert.deepEqual([...zlib.inflateSync(small.subarray(at + 7))], [0, 3, 2, 1, 0, 6, 5, 4]);

  const asked = [];
  let title = () => swf;
  const mirror = new Mirror({ bridge: {}, title: () => title(), fetch: async (url) => { asked.push(url); return new Response('original'); } });
  t.after(() => mirror.close());
  const port = await mirror.listen();
  const get = async (file) => Buffer.from(await (await fetch(`http://127.0.0.1:${port}/game/gamefiles/${file}`)).arrayBuffer());
  assert.ok((await get('title/Generic2.swf')).equals(swf));
  assert.deepEqual(asked, ['https://game.aq.com/game/gamefiles/title/Generic2.swf']);
  assert.equal((await get('maps/battleon.swf')).toString(), 'original');
  title = () => { throw new Error('sem imagem'); }; // sem a nossa imagem, fica a do jogo
  assert.equal((await get('title/Outro.swf')).toString(), 'original');
});

test('login: a imagem escolhida vem da pasta do jogador', (t) => {
  const { LoginArt } = require('../src/login-art');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'login-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const own = path.join(__dirname, '..', 'ui', 'art', 'login.jpg');
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 55, 0, 96, 1, 1, 0x11, 0, 0xff, 0xd9]);
  const dir = path.join(root, 'imagens');
  const config = { login: '' };
  const art = new LoginArt({ dir, ready: path.join(root, 'login.jpg'), own, config });
  assert.deepEqual(art.state(), { images: [], current: '' }); // sem a pasta
  fs.mkdirSync(dir);
  for (const name of ['foto 10.PNG', 'foto 2.webp', 'nota.txt']) fs.writeFileSync(path.join(dir, name), 'x');
  fs.mkdirSync(path.join(dir, 'pasta.png'));
  assert.deepEqual(art.images().map(({ name }) => name), ['foto 2.webp', 'foto 10.PNG']);

  assert.ok(art.screen().includes(fs.readFileSync(own)));
  art.choose('foto 2.webp', new Uint8Array(jpeg));
  assert.equal(art.state().current, 'foto 2.webp');
  assert.ok(art.screen().includes(jpeg));
  for (const [name, data] of [['../fora.png', jpeg], ['nota.txt', jpeg], ['foto 10.PNG', Buffer.from('não é foto')], ['foto 10.PNG', null]]) {
    assert.throws(() => art.choose(name, data));
  }
  assert.equal(config.login, 'foto 2.webp'); // a recusada não muda nada
  art.choose(':jogo');
  assert.equal(art.screen(), null);
  config.login = 'foto 2.webp';
  fs.rmSync(path.join(dir, 'foto 2.webp')); // apagada da pasta: volta a do Doomgate
  assert.equal(art.state().current, '');
  assert.ok(art.screen().includes(fs.readFileSync(own)));
});

test('sempre aceitar: acha a linha do drop em qualquer tamanho, com ou sem o entalhe no X, e ignora o mapa', { skip: process.platform !== 'win32' }, () => {
  const { COMMAND } = require('../src/embed.js');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'linha-')), 'linha.ps1');
  // Desenha os botões nas medidas do jogo. entalhe: o risco preto que às vezes corta o lado do X. mapa: a seta verde ao
  // lado de um botão vermelho, sobre o papel. sem vão: verde e vermelho encostados, em fundo escuro.
  fs.writeFileSync(file, `${COMMAND.replace(/^\[Embed\]::Run.*$/m, '')}
Add-Type -AssemblyName System.Drawing
$ruins = @(); $n = 0
foreach ($caso in 'inteiro', 'entalhe', 'sem o X', 'mapa', 'sem vao') { for ($s = 0.8; $s -lt 2.4; $s += 0.02) {
  $b = New-Object Drawing.Bitmap ([int][math]::Floor(32 * $s) + 1), ([int][math]::Floor(48 * $s)); $g = [Drawing.Graphics]::FromImage($b); $g.Clear($(if ($caso -eq 'mapa') { [Drawing.Color]::FromArgb(172, 152, 72) } else { [Drawing.Color]::FromArgb(38, 38, 37) }))
  $verde = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(0, 153, 0)); $vermelho = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(153, 0, 0))
  $g.FillRectangle($verde, [single](-1 * $s), [single](18 * $s), [single](15.5 * $s), [single](12 * $s))
  if ($caso -ne 'sem o X') { $g.FillRectangle($vermelho, [single](17.7 * $s), [single](18 * $s), [single](16 * $s), [single](12 * $s)) }
  if ($caso -eq 'entalhe') { $g.FillRectangle([Drawing.Brushes]::Black, [single](17 * $s), [single](21 * $s), [single](3.6 * $s), [single](3 * $s)) }
  if ($caso -eq 'sem vao') { $g.FillRectangle($verde, [single](14 * $s), [single](18 * $s), [single](4 * $s), [single](12 * $s)) }
  $y = [Embed]::FindRow($b, $s); $n++
  $certo = if ($caso -in 'sem o X', 'mapa', 'sem vao') { $y -eq -1 } else { [math]::Abs($y - 24 * $s) -lt 2 * $s }
  if (!$certo) { $ruins += "$caso $s = $y" }
  $g.Dispose(); $b.Dispose()
} }
"$n casos, ruins: $($ruins -join '; ')"
`, 'utf8');
  try {
    const out = require('node:child_process').execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], { encoding: 'utf8', windowsHide: true, timeout: 40000 });
    assert.match(out.trim(), /^40\d casos, ruins:$/);
  } finally { fs.rmSync(path.dirname(file), { recursive: true, force: true }); }
});

test('moldura: com um guia em cima do ícone de drops, vale o que se sabia dele, em qualquer tamanho', { skip: process.platform !== 'win32' }, () => {
  const { COMMAND } = require('../src/embed.js');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'drops-')), 'drops.ps1');
  // A cor do ícone, a pintura que marca a janela de plugins e a moldura fechada, no lugar do ícone.
  fs.writeFileSync(file, `${COMMAND.replace(/^\[Embed\]::Run.*$/m, '')}
Add-Type -AssemblyName System.Drawing
$ruins = @(); $n = 0
foreach ($caso in @('icone', 192, 149, 69), @('guia', 255, 0, 254), @('moldura', 20, 90, 60)) { foreach ($antes in $true, $false) { for ($s = 0.8; $s -lt 2.4; $s += 0.1) {
  $b = New-Object Drawing.Bitmap ([int](206 * $s)), ([int](114 * $s)); $g = [Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::FromArgb($caso[1], $caso[2], $caso[3]))
  $certo = if ($caso[0] -eq 'guia') { $antes } else { $caso[0] -eq 'icone' }
  $n++; if ([Embed]::HasBag($b, $s, $antes) -ne $certo) { $ruins += "$($caso[0]) $antes $s" }
  $g.Dispose(); $b.Dispose()
} } }
"$n casos, ruins: $($ruins -join '; ')"
`, 'utf8');
  try {
    const out = require('node:child_process').execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], { encoding: 'utf8', windowsHide: true, timeout: 40000 });
    assert.match(out.trim(), /^9\d casos, ruins:$/);
  } finally { fs.rmSync(path.dirname(file), { recursive: true, force: true }); }
});

test('moldura: barra vazia não é o menu do personagem, em qualquer tamanho', { skip: process.platform !== 'win32' }, () => {
  const { COMMAND } = require('../src/embed.js');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'barras-')), 'barras.ps1');
  // Desenha a placa nas medidas do jogo. A parte gasta da barra é preta; o menu escurece o fundo de 39 para 6.
  fs.writeFileSync(file, `${COMMAND.replace(/^\[Embed\]::Run.*$/m, '')}
Add-Type -AssemblyName System.Drawing
$ruins = @(); $n = 0
function Caixa($x, $y, $w, $h, $r, $v, $a, $t = 255) { $c = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb($t, $r, $v, $a)); $g.FillRectangle($c, [single]($x * $s), [single]($y * $s), [single]($w * $s), [single]($h * $s)) }
foreach ($cheio in 1, 0.5, 0) { foreach ($menu in $false, $true) { for ($s = 0.9; $s -lt 2.4; $s += 0.02) {
  $b = New-Object Drawing.Bitmap ([int](215 * $s)), ([int](116 * $s)); $g = [Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::FromArgb(39, 39, 39)); $g.SmoothingMode = 'AntiAlias'; $g.PixelOffsetMode = 'Half'
  Caixa 6 48 13 9 243 228 192; Caixa 23 70 5 8 255 255 0
  foreach ($barra in @(49.7, 9.2, 255, 21, 21), @(59.9, 9.1, 47, 50, 194), @(69.9, 8.8, 0, 145, 0)) {
    Caixa 91.7 $barra[0] 105.6 $barra[1] 0 0 0; if ($cheio) { Caixa 91.7 $barra[0] (105.6 * $cheio) $barra[1] $barra[2] $barra[3] $barra[4] } }
  if ($menu) { Caixa 120 30 82.5 93 0 0 0 216 }
  Caixa 91 80 107 5 255 200 60
  $n++; $viu = [Embed]::HasMenu($b, $s)
  if ($viu -ne $menu -or (!$menu -and ![Embed]::Shows('moldura', $b, 0, 0, $s))) { $ruins += "cheio $cheio menu $menu $s" }
  $g.Dispose(); $b.Dispose()
} } }
"$n casos, ruins: $($ruins -join '; ')"
`, 'utf8');
  try {
    const out = require('node:child_process').execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], { encoding: 'utf8', windowsHide: true, timeout: 40000 });
    assert.match(out.trim(), /^4\d\d casos, ruins:$/);
  } finally { fs.rmSync(path.dirname(file), { recursive: true, force: true }); }
});

test('moldura: o marrom do cenário não é uma janela do jogo, em qualquer tamanho', { skip: process.platform !== 'win32' }, () => {
  const { COMMAND } = require('../src/embed.js');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cena-')), 'cena.ps1');
  // As mesmas bordas marrons, com a carta da placa (é uma janela do jogo) e sem ela (é uma cutscene).
  fs.writeFileSync(file, `${COMMAND.replace(/^\[Embed\]::Run.*$/m, '')}
Add-Type -AssemblyName System.Drawing
$ruins = @(); $n = 0
function Caixa($x, $y, $w, $h, $r, $v, $a) { $c = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb($r, $v, $a)); $g.FillRectangle($c, [single]($x * $s), [single]($y * $s), [single]($w * $s), [single]($h * $s)) }
foreach ($onde in 'direita', 'esquerda', 'baixo') { foreach ($carta in $false, $true) { for ($s = 0.9; $s -lt 2.4; $s += 0.02) {
  $b = New-Object Drawing.Bitmap ([int](206 * $s)), ([int](114 * $s)); $g = [Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::FromArgb(39, 39, 39))
  if ($carta) { Caixa 6 48 13 9 243 228 192 }
  if ($onde -eq 'direita') { Caixa 150 45 60 70 93 51 24 } elseif ($onde -eq 'esquerda') { Caixa 40 20 4 94 93 51 24 } else { Caixa 3 87 203 3 93 51 24 }
  $n++; if (($null -ne [Embed]::WindowCorner($b, $s)) -ne $carta) { $ruins += "$onde carta $carta $s" }
  $g.Dispose(); $b.Dispose()
} } }
"$n casos, ruins: $($ruins -join '; ')"
`, 'utf8');
  try {
    const out = require('node:child_process').execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], { encoding: 'utf8', windowsHide: true, timeout: 40000 });
    assert.match(out.trim(), /^4\d\d casos, ruins:$/);
  } finally { fs.rmSync(path.dirname(file), { recursive: true, force: true }); }
});

test('motor: avisa quando o programa escolhido não abre o jogo', async () => {
  const { Engine, realEngine } = require('../src/engine');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'motor-'));
  const engine = (code, wait) => {
    const one = new Engine(root, wait);
    one.args = () => ['-e', code];
    return one;
  };
  const trouble = (one) => new Promise((resolve) => one.once('trouble', resolve));

  const other = engine('setTimeout(() => {}, 20000)', 300); // fica aberto e nunca pede o jogo
  other.start(process.execPath);
  assert.match(await trouble(other), /não abriu o jogo/);
  assert.equal(other.running, true, 'não fecha o programa sozinho');
  other.loading();
  assert.equal(other.trouble, null, 'se era só lentidão, o aviso some');
  await other.stop();
  assert.equal(other.trouble, null);

  const quiet = engine('', 20000); // fecha na hora, sem erro
  quiet.start(process.execPath);
  assert.match(await trouble(quiet), /não abriu o jogo/);
  assert.equal(quiet.running, false);

  const slow = engine('setTimeout(() => {}, 20000)', 300);
  slow.start(process.execPath);
  slow.asked();
  assert.match(await trouble(slow), /Confira a internet/);
  await slow.stop();

  const changed = engine('setTimeout(() => {}, 20000)', 20000); // o jogador trocou de launcher
  changed.start(process.execPath);
  await changed.stop();
  assert.equal(changed.trouble, null);

  const played = engine('setTimeout(() => {}, 300)', 20000); // jogou e fechou: nada de aviso
  played.start(process.execPath);
  played.loading();
  await new Promise((resolve) => played.once('exit', resolve));
  assert.equal(played.trouble, null);

  const bad = path.join(root, 'ruim.exe');
  fs.writeFileSync(bad, 'isto não é um programa');
  const broken = engine('', 20000);
  const said = trouble(broken);
  broken.start(bad);
  assert.match(await said, /não abriu o jogo/);

  const name = 'Artix Games Launcher.exe';
  fs.mkdirSync(path.join(root, 'starter'));
  const starter = path.join(root, 'starter', name);
  assert.equal(realEngine(starter), starter, 'sem o outro ao lado, fica o escolhido');
  fs.writeFileSync(path.join(root, name), '');
  assert.equal(realEngine(starter), path.join(root, name));
});

test('nameplates do jogador: adiciona, escolhe, mostra, atualiza e remove', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'minhas-'));
  const [dir, ownDir] = [path.join(root, 'plugins'), path.join(root, 'minhas')];
  const write = (id, own) => {
    fs.mkdirSync(path.join(dir, id), { recursive: true });
    fs.writeFileSync(path.join(dir, id, 'plugin.json'), JSON.stringify({ name: id, main: 'main.js', permissions: ['nameplate'],
      settings: { moldura: { type: 'choice', ...(own && { own: 'nameplate' }), default: 'b', options: [{ value: 'a' }, { value: 'b' }] } } }));
    fs.writeFileSync(path.join(dir, id, 'main.js'), '');
  };
  write('placa', true); write('outra', false);
  const saved = {}; const sent = [];
  const manager = new PluginManager({ dir, ownDir, config: { get: (id) => saved[id] ?? {}, set: (id, value) => { saved[id] = value; } }, bridge: {}, state: new EventEmitter(),
    createHost: () => ({ send: (name, data) => sent.push([name, data]), close() {} }) });
  saved.placa = { enabled: true };
  manager.nameplates = true;
  manager.scan();
  const png = (w, h) => { const b = Buffer.alloc(60); Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(b); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return new Uint8Array(b); };
  const good = png(1075, 520);
  const moving = png(645, 312);
  const options = (id) => manager.list().find((p) => p.id === id).settings[0].options;

  for (const bad of [png(100, 100), new Uint8Array(10), 'texto', new Uint8Array(17 * 1024 * 1024)]) assert.throws(() => manager.addOwn('placa', 'x.png', bad), /inválida/);
  assert.throws(() => manager.addOwn('outra', 'x.png', good), /não aceita/, 'só o plugin que pede tem a opção');
  assert.throws(() => manager.addOwn('nada', 'x.png', good), /não aceita/);

  manager.addOwn('placa', 'Dragão de Gelo!.PNG', good);
  assert.equal(manager.settings('placa').moldura, 'minha:dragao-de-gelo');
  assert.deepEqual(sent.at(-1), ['settings', { moldura: 'minha:dragao-de-gelo' }]);
  assert.deepEqual(options('placa').slice(2).map((o) => [o.value, o.label]), [['minha:dragao-de-gelo', 'Dragao de gelo']], 'sem versão animada inventada');
  manager.setSetting('placa', 'moldura', 'minha:dragao-de-gelo-animada');
  assert.equal(manager.settings('placa').moldura, 'minha:dragao-de-gelo', 'a animada automática de antes vira a estática');
  manager.addOwn('placa', 'dragão de gelo.gif', moving);
  assert.equal(manager.settings('placa').moldura, 'minha:dragao-de-gelo-animada');
  assert.deepEqual(options('placa').slice(2).map((o) => o.label), ['Dragao de gelo', 'Dragao de gelo animada'], 'a animada logo depois da estática');
  assert.match(options('placa')[2].image, /^own-image\/placa\/dragao-de-gelo\.png\?\d+$/);
  assert.equal(options('outra').length, 2);
  manager.addOwn('placa', '..\\..\\fora-animada.png', good);
  manager.addOwn('placa', 'dragão de gelo.png', good);
  manager.addOwn('placa', '???', good);
  assert.deepEqual(fs.readdirSync(path.join(ownDir, 'placa')).sort(), ['dragao-de-gelo-2.png', 'dragao-de-gelo-animada.png', 'dragao-de-gelo.png', 'fora.png', 'moldura.png']);
  assert.deepEqual(fs.readdirSync(root).sort(), ['minhas', 'plugins']);

  assert.equal(await manager.call('placa', 'nameplate.show', { image: 'minha:dragao-de-gelo' }), true);
  assert.match(manager.nameplate.image, /^own-image\/placa\/dragao-de-gelo\.png/);
  for (const image of ['minha:nada', 'minha:../fora', 'minha:']) await assert.rejects(manager.call('placa', 'nameplate.show', { image }), /não encontrada/);
  assert.equal(manager.ownFile('placa', '../../plugins/placa/main.js'), null);

  manager.setSetting('placa', 'moldura', 'minha:dragao-de-gelo-animada');
  fs.rmSync(path.join(dir, 'placa'), { recursive: true }); write('placa', true); // atualizar troca a pasta do plugin
  manager.scan();
  assert.equal(manager.settings('placa').moldura, 'minha:dragao-de-gelo-animada');

  const trash = []; const discard = async (file) => { trash.push(path.basename(file)); fs.rmSync(file); };
  await manager.removeOwn('placa', 'a', discard);
  await manager.removeOwn('placa', 'minha:nada', discard);
  assert.deepEqual(trash, [], 'as do plugin não saem');
  await manager.removeOwn('placa', 'minha:fora', discard);
  assert.equal(manager.settings('placa').moldura, 'minha:dragao-de-gelo-animada', 'remover outra não troca a escolhida');
  await manager.removeOwn('placa', 'minha:dragao-de-gelo-animada', discard);
  assert.deepEqual(trash, ['fora.png', 'dragao-de-gelo-animada.png'], 'tira só a animada');
  assert.equal(manager.settings('placa').moldura, 'b', 'volta para a padrão');
  for (let n = 0; n < 27; n++) manager.addOwn('placa', `n${n}.png`, good);
  assert.throws(() => manager.addOwn('placa', 'mais.png', good), /até 30/);
});

test('versão: usa a lista publicada, sem gastar as buscas do GitHub, e pergunta a ele se ela faltar', async (t) => {
  const { fetchRelease, readRelease } = require('../src/updater');
  const { describe } = require('../tools/versao');
  const { version } = require('../package.json');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  fs.writeFileSync(path.join(dir, `AQW-Launcher-${version}-instalador.exe`), 'instalador');
  const list = describe(dir);
  assert.equal(readRelease(list).size, 10); // passa pelas mesmas conferências
  const run = async (first, second) => {
    const asked = [];
    const fetch = async (url) => { asked.push(new URL(url).host); return asked.length === 1 ? first() : second(); };
    return { asked, result: await fetchRelease(fetch).catch((error) => error.message) };
  };
  const api = () => new Response(JSON.stringify({ tag_name: 'v9.0.0', assets: [] }));
  assert.deepEqual(await run(() => new Response(JSON.stringify(list)), api), { asked: ['github.com'], result: list });
  for (const bad of [() => new Response('', { status: 404 }), () => new Response('<html>'), () => new Response('{}'), () => { throw new Error('fetch failed'); }]) {
    const { asked, result } = await run(bad, api);
    assert.deepEqual(asked, ['github.com', 'api.github.com']);
    assert.equal(result.tag_name, 'v9.0.0');
  }
  const limit = (headers) => run(() => new Response('', { status: 404 }), () => new Response('', { status: 403, headers }));
  assert.match((await limit({ 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 600) })).result, /tente de novo depois das \d\d:\d\d$/);
  assert.match((await limit({})).result, /mais tarde$/);
});

test('guia de encantamentos: botão ao lado do menu de outro plugin, janela com imagens e texto nos dois idiomas', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  for (const id of ['encantamentos', 'olho-no-estoque']) fs.cpSync(path.join(__dirname, '..', 'plugins', id), path.join(dir, id), { recursive: true });
  const saved = new Map(); const config = { get: (id) => saved.get(id) ?? {}, set: (id, value) => saved.set(id, value) };
  const plugins = new PluginManager({ dir, config, state: new GameState(), createHost: () => ({ send() {}, close() {} }) });
  plugins.canPanel = true;
  plugins.scan();
  const id = 'encantamentos'; const other = 'olho-no-estoque'; const events = {}; const notes = []; const opened = [];
  plugins.on('open-page', (one) => opened.push(one));
  for (const one of [id, other]) plugins.setEnabled(one, true);
  const aqw = { on: (name, fn) => { events[name] = fn; }, notify: (text) => notes.push(text), language: async () => 'pt', window: { show: (page) => plugins.call(id, 'window.show', page), toggle: () => plugins.call(id, 'window.toggle') } };
  await new ((async () => {}).constructor)('aqw', fs.readFileSync(path.join(dir, id, 'main.js'), 'utf8'))(aqw);
  await plugins.call(other, 'panel.show', { title: 'Itens', rows: [] });
  assert.deepEqual(plugins.openPanels.map((one) => [one.id, one.open, one.button === true]), [[id, false, true], [other, true, false]]);
  const pt = plugins.page(id);
  assert.deepEqual(pt.tabs.map((tab) => tab.cards.length), [5, 10, 6, 6, 2]);
  for (const card of pt.tabs.flatMap((tab) => tab.cards)) {
    assert.match(card.image, /^plugin-image\/encantamentos\/[a-z-]+\.svg/, card.title);
    assert.ok(card.tag && card.lines.length >= 2 && card.lines.every(([label, text]) => label && text && text.length < 300), card.title);
  }
  plugins.togglePanel(id);
  events.key({ setting: 'tecla' });
  assert.deepEqual(opened, [id, id]);
  plugins.togglePanel(other);
  assert.deepEqual(plugins.openPanels.map((one) => one.open), [false, false]);
  plugins.movePanel(id, { x: 900, y: 40, right: true });
  assert.deepEqual(plugins.openPanels.map((one) => one.at), [{ x: 900, y: 40, right: true }, null]);
  for (const card of pt.tabs.flatMap((tab) => tab.cards)) assert.equal(card.lines[0][0], 'Ativa', `${card.title}: quando ativa`);
  await events.language('en');
  const en = plugins.page(id);
  assert.deepEqual(en.tabs.map((tab) => tab.cards.map((card) => card.lines.length)), pt.tabs.map((tab) => tab.cards.map((card) => card.lines.length)));
  assert.doesNotMatch(JSON.stringify(en), /[à-ú]|undefined/);
  assert.doesNotMatch(JSON.stringify(pt), /undefined/);
  await assert.rejects(plugins.call(other, 'window.show', {}), /permissão/);
  plugins.setEnabled(id, false);
  assert.equal(plugins.page(id), null);
  assert.equal(plugins.openPanels.length, 1);
  assert.equal(notes.length, 0);
});

test('botão flutuante: só os plugins ligados, abre e fecha, muda o automático, e o jogador escolhe quem fica nele', async (t) => {
  const { TRAY } = require('../src/plugins');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  for (const id of ['encantamentos', 'pocoes', 'olho-no-estoque', 'aceitar-drops']) fs.cpSync(path.join(__dirname, '..', 'plugins', id), path.join(dir, id), { recursive: true });
  const saved = new Map(); const config = { get: (id) => saved.get(id) ?? {}, set: (id, value) => saved.set(id, value) };
  const plugins = new PluginManager({ dir, config, state: new GameState(), createHost: () => ({ send() {}, close() {} }) });
  plugins.canPanel = plugins.canTray = true;
  plugins.scan();
  const opened = []; plugins.on('open-page', (id) => opened.push(id));
  const start = async (id) => { plugins.setEnabled(id, true); if (id === 'olho-no-estoque') await plugins.call(id, 'panel.show', { title: 'Itens', rows: [] }); else await plugins.call(id, 'window.show', { title: id, tabs: [] }); };
  for (const id of ['encantamentos', 'pocoes', 'olho-no-estoque']) await start(id);
  const seen = () => plugins.openPanels.map((look) => look.id);
  const tray = () => plugins.openPanels.find((look) => look.id === TRAY);
  assert.deepEqual(seen(), [TRAY, 'olho-no-estoque']); // os botões dos guias saíram da tela; o menu aberto fica
  assert.equal(tray().open, false);
  plugins.togglePanel('olho-no-estoque');
  assert.deepEqual([seen(), plugins.openPanels[1].open], [[TRAY, 'olho-no-estoque'], false]); // recolhido, o ícone dele continua na tela
  plugins.togglePanel(TRAY);
  assert.equal(tray().open, true);
  const apps = () => tray().tray.map((app) => [app.id, app.opens, app.on]);
  assert.deepEqual(apps(), [['encantamentos', true, false], ['pocoes', true, false], ['olho-no-estoque', true, true]]); // aceitar-drops está desligado
  plugins.tapTray('olho-no-estoque'); // só esconde e mostra: volta recolhido, como estava
  assert.deepEqual([seen(), apps()[2][2]], [[TRAY], false]);
  plugins.tapTray('olho-no-estoque');
  assert.deepEqual([seen(), plugins.openPanels[1].open], [[TRAY, 'olho-no-estoque'], false]);
  plugins.tapTray('olho-no-estoque');
  plugins.togglePanel('olho-no-estoque'); // a tecla mostra de novo, aberto
  assert.equal(plugins.openPanels[1].open, true);
  plugins.tapTray('olho-no-estoque');
  plugins.tapTray('pocoes');
  assert.deepEqual(opened, ['pocoes']);
  plugins.showPage('pocoes');
  assert.deepEqual(apps()[1], ['pocoes', true, true]);
  plugins.setEnabled('aceitar-drops', true); // ligado, entra no fim, com a chave do automático
  assert.deepEqual([apps()[3], tray().tray[3].name], [['aceitar-drops', false, true], 'Aceitar sozinho']);
  plugins.tapTray('aceitar-drops');
  assert.deepEqual([apps()[3][2], plugins.settings('aceitar-drops').automatico, plugins.isEnabled('aceitar-drops')], [false, false, true]);
  plugins.setEnabled('pocoes', false);
  assert.deepEqual(apps().map(([id]) => id), ['encantamentos', 'olho-no-estoque', 'aceitar-drops']);
  plugins.sortTray(['aceitar-drops', 'encantamentos', 'olho-no-estoque', 'nao-existe']); // a ordem do jogador
  assert.deepEqual(apps().map(([id]) => id), ['aceitar-drops', 'encantamentos', 'olho-no-estoque']);
  assert.deepEqual(saved.get(TRAY).order, ['aceitar-drops', 'pocoes', 'encantamentos', 'olho-no-estoque']); // o desligado guarda o lugar dele
  plugins.sortTray(['encantamentos', 'olho-no-estoque', 'aceitar-drops']);
  plugins.setInTray('encantamentos', false);
  assert.deepEqual(apps().map(([id]) => id), ['olho-no-estoque', 'aceitar-drops']);
  assert.deepEqual(seen(), [TRAY, 'encantamentos']); // fora dele, volta o ícone próprio
  plugins.movePanel(TRAY, { x: 300, y: 40, right: false });
  assert.equal(tray().at.x, 300);
  plugins.trayOn = false;
  assert.deepEqual(seen(), ['encantamentos', 'olho-no-estoque']);
});

test('fade: abre e fecha aos poucos, e abrir no meio do fechamento não esconde a janela', async () => {
  const { Fade } = require('../src/fade');
  const levels = []; let visible = false;
  const window = { isDestroyed: () => false, isVisible: () => visible, show: () => { visible = true; }, hide: () => { visible = false; }, setOpacity: (level) => levels.push(level) };
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const fade = new Fade(window);
  fade.show();
  assert.equal(levels[0], 0);
  assert.equal(fade.open, true);
  await wait(400);
  assert.equal(levels.at(-1), 1);
  assert.ok(levels.filter((level) => level > 0 && level < 1).length >= 2);
  fade.hide();
  assert.deepEqual([visible, fade.open], [true, false]);
  await wait(30);
  fade.show();
  await wait(400);
  assert.deepEqual([visible, fade.open, levels.at(-1)], [true, true, 1]);
  fade.hide();
  await wait(400);
  assert.deepEqual([visible, fade.open, levels.at(-1)], [false, false, 0]);
  const still = new Fade(window, { still: () => true });
  still.show();
  assert.equal(levels.at(-1), 1);
  still.hide();
  assert.equal(visible, false);
});

test('guia de poções: um botão só dele, textos nos dois idiomas e o desenho do craft nos scrolls que têm craft', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  for (const id of ['encantamentos', 'pocoes']) fs.cpSync(path.join(__dirname, '..', 'plugins', id), path.join(dir, id), { recursive: true });
  const saved = new Map(); const config = { get: (id) => saved.get(id) ?? {}, set: (id, value) => saved.set(id, value) };
  const plugins = new PluginManager({ dir, config, state: new GameState(), createHost: () => ({ send() {}, close() {} }) });
  plugins.canPanel = true;
  plugins.scan();
  const events = {};
  for (const id of ['encantamentos', 'pocoes']) {
    plugins.setEnabled(id, true);
    const aqw = { on: (name, fn) => { (events[id] ??= {})[name] = fn; }, notify: assert.fail, language: async () => 'pt', window: { show: (page) => plugins.call(id, 'window.show', page) } };
    await new ((async () => {}).constructor)('aqw', fs.readFileSync(path.join(dir, id, 'main.js'), 'utf8'))(aqw);
  }
  assert.deepEqual(plugins.openPanels.map((one) => [one.id, one.button === true]), [['encantamentos', true], ['pocoes', true]]);
  const pt = plugins.page('pocoes');
  assert.deepEqual(pt.tabs.map((tab) => [tab.title, tab.cards.length]), [['Elixires', 10], ['Tônicos', 6], ['Poções', 8], ['Scrolls', 5], ['Alquimia', 18]]);
  for (const card of pt.tabs.flatMap((tab) => tab.cards)) {
    assert.match(card.image, /^plugin-image\/pocoes\/[a-z-]+\.svg/, card.title);
    assert.ok(card.tag && card.lines.length >= 1 && card.lines.every(([label, text]) => label && text && text.length < 300), card.title);
  }
  assert.deepEqual(pt.tabs.flatMap((tab) => tab.cards).filter((card) => card.picture).map((card) => card.title), ['Scroll of Enrage', 'Scroll of Bane', 'Scroll of Dark Grip']);
  for (const card of pt.tabs.slice(0, 3).flatMap((tab) => tab.cards)) assert.ok(card.lines.some(([label, text]) => label === 'Loja' && (text.includes('no /') || text.startsWith('não vende'))), `${card.title}: onde compra`);
  const reagents = pt.tabs[4].cards.map((card) => card.title);
  for (const [, text] of pt.tabs.flatMap((tab) => tab.cards.flatMap((card) => card.lines)).filter(([label]) => label === 'Fazer')) for (const name of text.split(', no /')[0].split(' + ')) assert.ok(reagents.includes(name), name);
  const drawing = new Map(pt.tabs[4].cards.map((card) => [card.title, card.image]));
  for (const [, text, icons] of pt.tabs.flatMap((tab) => tab.cards.flatMap((card) => card.lines)).filter(([label]) => label === 'Fazer')) assert.deepEqual(icons, text.split(', no /')[0].split(' + ').map((name) => [name, drawing.get(name)])); // o mesmo ícone da aba Alquimia
  assert.doesNotMatch(JSON.stringify(pt), /unstable/i);
  await events.pocoes.language('en');
  const en = plugins.page('pocoes');
  assert.deepEqual(en.tabs.map((tab) => tab.cards.map((card) => card.lines.length)), pt.tabs.map((tab) => tab.cards.map((card) => card.lines.length)));
  assert.doesNotMatch(JSON.stringify(en), /[à-ú]|undefined/);
  assert.doesNotMatch(JSON.stringify(pt), /undefined/);
});

test('olho no estoque: conta ao vivo, guarda o máximo e lembra se está recolhido', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  for (const id of ['olho-no-estoque', 'moldura']) fs.cpSync(path.join(__dirname, '..', 'plugins', id), path.join(dir, id), { recursive: true });
  const saved = new Map(); const config = { get: (id) => saved.get(id) ?? {}, set: (id, value) => saved.set(id, value) };
  const id = 'olho-no-estoque'; const events = {}; const notes = [];
  const start = async (state) => {
    const plugins = new PluginManager({ dir, config, state, createHost: () => ({ send: (name, data) => events[name]?.(data), close() {} }) });
    plugins.canPanel = true;
    plugins.scan();
    plugins.setEnabled(id, true);
    const aqw = { on: (name, fn) => { events[name] = fn; }, notify: (text) => notes.push(text), settings: async () => plugins.settings(id),
      items: { count: (names) => plugins.call(id, 'items.count', names) }, panel: { show: (panel) => plugins.call(id, 'panel.show', panel), toggle: () => plugins.call(id, 'panel.toggle') } };
    await new ((async () => {}).constructor)('aqw', fs.readFileSync(path.join(dir, id, 'main.js'), 'utf8'))(aqw);
    return plugins;
  };
  const settle = () => new Promise((resolve) => { setTimeout(resolve, 150); });
  const values = (plugins) => plugins.openPanels[0].rows.map(({ text, value, full }) => [text, value, full]);

  const state = new GameState();
  const plugins = await start(state);
  assert.match(plugins.openPanels[0].rows[0].text, /Marque no invent/);
  plugins.setSetting(id, 'itens', ['tainted gem', 'Dark Orb', 'Nunca Visto']);
  state.onServer({ cmd: 'loadInventoryBig', data: { items: [{ ItemID: 1, CharItemID: 11, sName: 'Tainted Gem', iQty: 998, iStk: 1000 }, { ItemID: 3, CharItemID: 13, sName: 'Bone', iQty: 1, iStk: 1, sIcon: 'iibag', bCoins: 1 }, { ItemID: 4, CharItemID: 14, sName: 'Iron Hammer', iQty: 1, iStk: 1, sIcon: 'iwmace', sES: 'Weapon' }] } });
  state.onServer({ cmd: 'loadBank', data: { items: [{ ItemID: 2, CharItemID: 12, sName: 'Dark Orb', iQty: 5, iStk: 300 }] } });
  await settle();
  assert.deepEqual(values(plugins), [['Tainted Gem', '998/1.000', false], ['Dark Orb', '5/300', false], ['Nunca Visto', '0/?', false]]);
  assert.deepEqual(plugins.openPanels[0].rows.map((row) => row.empty), [false, false, true]);
  assert.deepEqual(state.itemNames(), ['Bone', 'Dark Orb', 'Tainted Gem']);
  assert.ok(state.itemNames({ gear: true }).includes('Iron Hammer'));
  assert.equal(plugins.takesItems, true);
  assert.equal(plugins.toggleItem('Bone'), true);
  assert.equal(plugins.settings(id).itens.at(-1), 'Bone');
  assert.equal(plugins.toggleItem('Bone'), false);
  assert.equal(plugins.hasItem('Tainted Gem'), true);
  plugins.movePanel(id, { x: 900, y: 40, right: true });
  plugins.pinPanel(id);
  assert.equal(plugins.openPanels[0].pinned, true);
  assert.match(plugins.openPanels[0].icon, /^plugin-icon\/olho-no-estoque/);
  assert.deepEqual(plugins.openPanels[0].at, { x: 900, y: 40, right: true });
  state.onServer({ cmd: 'addItems', data: { items: { 1: { iQty: 2 } } } });
  await settle();
  assert.deepEqual(values(plugins)[0], ['Tainted Gem', '1.000/1.000', true]);
  // Drops de vários de uma vez: só contam depois de aceitos.
  state.onServer({ cmd: 'turnIn', data: { sItems: '1:80' } });
  state.onServer({ cmd: 'dropItem', data: { items: { 1: { ItemID: 1, sName: 'Tainted Gem', iQty: 50, iStk: 1000 } } } });
  await settle();
  assert.equal(values(plugins)[0][1], '920/1.000');
  state.onServer({ cmd: 'getDrop', data: { ItemID: 1, bSuccess: 1, iQty: 50, CharItemID: 11 } });
  await settle();
  assert.equal(values(plugins)[0][1], '970/1.000');
  state.onServer({ cmd: 'getDrop', data: { ItemID: 1, bSuccess: 1, iQty: 30, iQtyNow: 1000, CharItemID: 11 } });
  await settle();
  assert.equal(values(plugins)[0][1], '1.000/1.000');
  state.onServer({ cmd: 'turnIn', data: { sItems: '1:400' } });
  await settle();
  assert.deepEqual(values(plugins)[0], ['Tainted Gem', '600/1.000', false]);

  plugins.setEnabled('moldura', true);
  assert.equal(plugins.openPanels[0].open, true);
  events.key({ setting: 'tecla' });
  assert.equal(plugins.openPanels[0].open, false);
  assert.deepEqual(plugins.settings(id).itens, ['tainted gem', 'Dark Orb', 'Nunca Visto']);
  await assert.rejects(plugins.call('moldura', 'items.count', []), /permissão/);
  await assert.rejects(plugins.call('moldura', 'panel.show', {}), /permissão/);
  plugins.setEnabled(id, false);
  assert.equal(plugins.openPanels.length, 0);

  // Ao abrir de novo, sem o item no inventário, o máximo continua conhecido.
  const again = await start(new GameState());
  assert.equal(again.openPanels[0].open, false);
  assert.deepEqual(values(again)[0], ['tainted gem', '0/1.000', false]);
  assert.equal(notes.length, 0);
});

test('contagem: item gasto, no banco ou que o jogador nunca teve', () => {
  const { GameState } = require('../src/game-state');
  const state = new GameState();
  const see = (name) => { const { qty, max } = state.count([name])[0]; return [qty, max]; };
  state.onServer({ cmd: 'loadInventoryBig', data: { items: [{ ItemID: 7, CharItemID: 70, sName: 'Armor of Awe Pass', iQty: 1, iStk: 1, sES: 'None' }] } });
  assert.deepEqual(see('armor of awe pass'), [1, 1]);
  state.onServer({ cmd: 'turnIn', data: { sItems: '7:1' } });
  assert.deepEqual(see('Armor of Awe Pass'), [0, 1]);
  assert.deepEqual(see('Loja Gem'), [0, null]);
  let told = 0;
  state.on('items', () => told++);
  state.onServer({ cmd: 'loadShop', data: { shopinfo: { items: [{ ItemID: 8, sName: 'Loja Gem', iStk: 300, iQty: 1, sES: 'None' }] } } });
  assert.deepEqual(see('Loja Gem'), [0, 300]);
  state.onServer({ cmd: 'getQuests', data: { quests: { 5: { QuestID: 5, sName: 'Q', oItems: { 9: { ItemID: 9, sName: 'Quest Gem', iStk: 50 } } } } } });
  assert.deepEqual(see('Quest Gem'), [0, 50]);
  assert.equal(told, 2);
  assert.deepEqual(state.itemNames(), []); // vender não é ter
  state.onServer({ cmd: 'loadBank', data: { items: [{ ItemID: 9, CharItemID: 90, sName: 'Quest Gem', iQty: 12, iStk: 50, sES: 'None' }] } });
  assert.deepEqual(see('Quest Gem'), [12, 50]);
  assert.deepEqual(state.itemNames(), ['Quest Gem']);
});

test('contagem: itens temporários ficam de fora', () => {
  const { GameState } = require('../src/game-state');
  const state = new GameState();
  state.onServer({ cmd: 'addItems', data: { items: { 1: { ItemID: 1, sName: 'Makai Fang', iQty: 4, iStk: 10, bTemp: 1 }, 2: { ItemID: 2, sName: 'Defeated Makai', iQty: 3, iStk: 7, bTemp: 1 } } } });
  state.onServer({ cmd: 'addItems', data: { items: { 3: { ItemID: 3, sName: 'Defeated Makai', iQty: 2, iStk: 50, bTemp: 0 } } } });
  assert.deepEqual(state.itemNames(), ['Defeated Makai']);
  assert.deepEqual(state.count(['Makai Fang', 'Defeated Makai']).map(({ qty, max }) => [qty, max]), [[0, null], [2, 50]]);
});

test('wiki: máximo de um item que o jogador nunca teve', async (t) => {
  const { WikiItems, pageOf } = require('../src/wiki-items');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const html = (title, body) => `<div id="page-title">${title}</div><div id="page-content">${body}</div><div id="page-info"></div>Stacks up to 5`;
  const site = {
    'void-aura': html('Void Aura', '<b>Type:</b> Item <li>Stacks up to 7,500.</li>'),
    'defeated-makai': html('Defeated Makai', '<b>Type:</b> Quest Item Can stack up to x50.'),
    'armor-of-awe-pass': html('Armor of Awe Pass', '<b>Type:</b> Item'),
    'fish-oil': html('Fish Oil', '<a href="/fish-oil-1">Fish Oil (1)</a> <a href="/fish-oil-2">Fish Oil (2)</a> <a href="/bone">Bone</a>'),
    'fish-oil-1': html('Fish Oil (1)', 'Type: Item Stacks up to 150.'), 'fish-oil-2': html('Fish Oil (2)', 'Type: Item'),
    'blade': html('Dual Blade', 'Type: Item'),
  };
  const asked = [];
  let online = true;
  const fetch = async (url) => { const page = url.split('/').at(-1); asked.push(page); if (!online) throw new Error('sem internet'); return { ok: page in site, status: page in site ? 200 : 404, text: async () => site[page] }; };
  const file = path.join(dir, 'itens.json');
  const wiki = new WikiItems(file, fetch);
  assert.equal(pageOf("Scroll of Ssikari's Breath"), 'scroll-of-ssikari-s-breath');
  const first = await wiki.learn(['Void Aura', 'Defeated Makai', 'Armor of Awe Pass', 'Fish Oil', 'Blade', 'Nada']);
  assert.deepEqual([first.news, first.failed, first.missing.sort()], [true, 0, ['Blade', 'Fish Oil', 'Nada']]);
  assert.deepEqual(['void aura', 'Defeated Makai', 'Armor of Awe Pass', 'Fish Oil', 'Blade'].map((name) => wiki.max(name)), [7500, 50, 1, null, null]);
  asked.length = 0;
  assert.equal((await wiki.learn(['Void Aura', 'Nada'])).news, false);
  assert.deepEqual(asked, []); // já sabe, ou já não achou
  site['void-aura'] = site['void-aura'].replace('7,500', '10,000');
  assert.equal((await wiki.learn(['Void Aura'], { again: true })).news, true);
  online = false;
  assert.equal((await wiki.learn(['Void Aura'], { again: true })).failed, 1);
  assert.equal(new WikiItems(file, fetch).max('Void Aura'), 10000);
});

test('prévia: acha o item pelo texto lido, e na dúvida não escolhe', () => {
  const { findItem } = require('../src/preview');
  const names = ['Gear of Doom', 'Iron Hammer', 'Blood Gem of the Archfiend', 'Unidentified 13', 'Unidentified 19', 'Bone'];
  assert.equal(findItem(['Gear of Doom', 'Resource - 3/3'], names), 'Gear of Doom');
  assert.equal(findItem(['~', 'Gear ot D0om', 'Resource - 3/3'], names), 'Gear of Doom');
  assert.equal(findItem(['Blood Gem of the', 'Archfiend', 'Item'], names), 'Blood Gem of the Archfiend');
  assert.equal(findItem(['Unidentified 13'], names), 'Unidentified 13');
  assert.equal(findItem(['Unidentified 1'], names), null);
  assert.equal(findItem(['Void Aura', 'Collect a Bone to win'], names), null);
  assert.equal(findItem([], names), null);
  // O leitor come pedaços de alguns nomes: aí a quantidade escrita embaixo desempata.
  const has = (qty, max) => ({ qty, max, banked: 0 });
  const scrolls = new Map([["Scroll of Ssikari's Breath", has(99, 99)], ['Scroll of Plague Flare', has(99, 99)], ['Scroll of Ssikari', has(5, 99)]]);
  const read = (...lines) => findItem(lines, [...scrolls.keys()], scrolls);
  assert.equal(read("Scroll of Ssik i's B", 'Item - 99/99', 'Breathes fire'), "Scroll of Ssikari's Breath");
  assert.equal(read('Scroll of', 'Item - 99/99'), null); // serve para dois
  assert.equal(read("Scroll of Ssik i's B", 'Item - 7/99'), null);
  assert.equal(read("Scroll of Ssik i's B"), null);
  const pass = new Map([['Armor of Awe Pass', has(1, 1)], ['Armor of Awe Relic', has(4, 9)]]);
  assert.equal(findItem(['Armor of Awe Pass', 'Item', 'Keep this Pass'], [...pass.keys()], pass), 'Armor of Awe Pass');
  assert.equal(findItem(['Armor of A', 'Item', 'Keep this Pass'], [...pass.keys()], pass), 'Armor of Awe Pass');
  const numbers = new Map([['Unidentified 1', has(2, 10)], ['Unidentified 13', has(13, 13)]]);
  assert.equal(findItem(['Unidentified 1', 'Item - 13/13'], [...numbers.keys()], numbers), 'Unidentified 13');
  assert.equal(findItem(['Unidentified 1', 'Item - 2/10'], [...numbers.keys()], numbers), 'Unidentified 1');
});

const lang = require('../ui/lang');
/** Roda em inglês e volta ao português, que é o dos outros testes. */
const inEnglish = async (work) => { lang.language = 'en'; try { return await work(); } finally { lang.language = 'pt'; } };

test('idioma: todo texto do launcher tem inglês, com os mesmos valores, e nenhum sobra', () => {
  const root = path.join(__dirname, '..');
  const files = ['src', 'ui'].flatMap((dir) => fs.readdirSync(path.join(root, dir)).filter((name) => /\.(js|html)$/.test(name) && name !== 'lang.js').map((name) => path.join(root, dir, name)));
  const code = files.map((file) => fs.readFileSync(file, 'utf8')).join('\n');
  const used = [...code.matchAll(/\b(?:t|fail|failNewer)\('([^']+)'/g)].map(([, text]) => text);
  assert.ok(used.length > 150);
  assert.deepEqual([...new Set(used)].filter((text) => !Object.hasOwn(lang.ENGLISH, text)), [], 'sem tradução em ui/lang.js');
  const values = (text) => [...text.matchAll(/\{\w+\}/g)].map(String).sort();
  for (const [text, english] of Object.entries(lang.ENGLISH)) {
    assert.ok(code.includes(text), `sobrando em ui/lang.js: ${text}`);
    assert.deepEqual(values(english), values(text), text);
  }
  assert.deepEqual(['pt-BR', 'pt-PT', 'pt', 'en-US', 'es-ES', 'pl', undefined].map(lang.detect), ['pt', 'pt', 'pt', 'en', 'en', 'en', 'en']);
});

test('idioma: os plugins do launcher têm tudo em inglês, e a lista troca na hora', async () => {
  const root = path.join(__dirname, '..', 'plugins');
  const saved = {};
  const plugins = new PluginManager({ dir: root, config: { get: (id) => saved[id] ?? {}, set: (id, value) => { saved[id] = value; } }, bridge: {}, state: new EventEmitter(), createHost: () => ({ send() {}, close() {} }) });
  plugins.scan();
  const portuguese = plugins.list();
  await inEnglish(() => {
    plugins.relanguage();
    for (const [at, plugin] of plugins.list().entries()) {
      const before = portuguese[at];
      assert.equal(plugin.id, before.id);
      assert.notEqual(plugin.description, before.description, plugin.id);
      plugin.permissions.forEach((text, i) => assert.notEqual(text, before.permissions[i]));
      plugin.settings.forEach((def, i) => {
        const old = before.settings[i];
        assert.deepEqual([def.key, def.type, def.value, def.default], [old.key, old.type, old.value, old.default]);
        assert.notEqual(def.help, old.help, `${plugin.id} ${def.key}`);
        const texts = JSON.stringify([def.label, def.help, def.options?.map((o) => o.label)]);
        assert.doesNotMatch(texts, /[áàâãéêíóôõúç]|animad[ao]/, `${plugin.id} ${def.key}`);
      });
    }
  });
  assert.deepEqual(plugins.list(), portuguese);
});

test('idioma: o plugin pergunta e é avisado, e um só em português continua aparecendo', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'aqw-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const put = (id, info) => { fs.mkdirSync(path.join(dir, id)); fs.writeFileSync(path.join(dir, id, 'plugin.json'), JSON.stringify(info)); fs.writeFileSync(path.join(dir, id, 'main.js'), '//'); };
  put('dois', { name: 'Dois', main: 'main.js', permissions: ['drops'], settings: { a: { type: 'text', label: 'Um', help: 'Ajuda' } }, en: { name: 'Two', settings: { a: { label: 'One' } } } });
  put('so', { name: 'Só', main: 'main.js', en: 'errado' });
  put('ruim', { name: 'Ruim', main: 'main.js', permissions: ['voar'] });
  const sent = [];
  const plugins = new PluginManager({ dir, config: { get: () => ({ enabled: true }), set() {} }, bridge: {}, state: new EventEmitter(), createHost: ({ id }) => ({ send: (name, data) => sent.push([id, name, data]), close() {} }) });
  plugins.scan();
  const notes = [];
  plugins.on('notify', (one) => notes.push(one.plugin));
  const one = (id) => plugins.list().find((p) => p.id === id);
  assert.equal(await plugins.call('dois', 'language'), 'pt');
  assert.match(one('ruim').error, /Permissão desconhecida: voar/);
  await inEnglish(async () => {
    plugins.relanguage();
    assert.deepEqual(sent, [['dois', 'language', 'en'], ['so', 'language', 'en']]);
    assert.equal(await plugins.call('dois', 'language'), 'en');
    await plugins.call('dois', 'notify', 'oi');
    assert.deepEqual(notes, ['Two']);
    assert.deepEqual([one('dois').name, one('dois').settings[0].label, one('dois').settings[0].help, one('dois').permissions], ['Two', 'One', 'Ajuda', ['See and accept drops']]);
    assert.equal(one('so').name, 'Só');
    assert.match(one('ruim').error, /Unknown permission: voar/);
    await assert.rejects(plugins.call('so', 'drops.list'), /did not ask for the "drops" permission/);
  });
});

test('idioma: as páginas em inglês existem, e os links para arquivos daqui funcionam', () => {
  const root = path.join(__dirname, '..');
  const pages = ['.', 'plugins', ...fs.readdirSync(path.join(root, 'plugins'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => `plugins/${e.name}`)]
    .flatMap((dir) => fs.readdirSync(path.join(root, dir)).filter((name) => name.endsWith('.md')).map((name) => path.join(root, dir, name)));
  for (const page of pages) {
    const text = fs.readFileSync(page, 'utf8');
    for (const [, link] of text.matchAll(/(?:\]\(|href="|src=")([^)"\s]+)/g)) {
      if (/^(https?:|#)/.test(link)) continue;
      assert.ok(fs.existsSync(path.join(path.dirname(page), decodeURIComponent(link.split('#')[0]))), `${path.relative(root, page)}: ${link}`);
    }
    if (path.basename(page) === 'README.md') assert.match(text, /README\.en\.md/, page);
  }
});

test('lugar dos menus: nenhum cobre a placa do personagem', () => {
  const covers = ({ left, top }) => left < PLATE.width && top < PLATE.height;
  for (let left = 0; left <= 928; left += 4) for (let top = 0; top <= 518; top += 4) {
    const at = offPlate({ left, top });
    assert.ok(!covers(at), `${left},${top}`);
    if (!covers({ left, top })) assert.deepEqual(at, { left, top }); // fora da placa, fica onde o jogador pôs
  }
  // Arrastando: encosta na borda e não pula para o outro lado enquanto o mouse segue por cima da placa.
  let side = null;
  const drag = (left, top) => { side = plateSide({ left, top }, side); return offPlate({ left, top }, side); };
  assert.deepEqual(drag(50, 200), { left: 50, top: 200 });
  assert.deepEqual(drag(50, 90), { left: 50, top: 104 });
  assert.deepEqual(drag(200, 5), { left: 200, top: 104 });
  assert.deepEqual(drag(230, 20), { left: 230, top: 20 });
  assert.deepEqual(drag(100, 90), { left: 216, top: 90 });
  // O botão flutuante e a barrinha, com 1 a 9 ícones, em qualquer altura.
  const [gap, button] = [3, 34];
  for (let count = 1; count <= 9; count++) for (let y = 0; y <= 516; y++) for (const right of [false, true]) {
    const h = 40 + (count + 1) * 35 + 8;
    const { by, start, up } = trayPlace({ y, right }, { h, gap, button });
    assert.ok(start >= (right ? 0 : PLATE.height - gap) && start + h <= 550, `${count} ícones em ${y}`);
    assert.equal(by, up ? h - gap - button : gap);
    if (y >= PLATE.height && y + h <= 550) assert.equal(start + by, y); // com espaço, não sai do lugar
  }
});

test('menus em telas menores: cabem com folga, e o conteúdo não encolhe além de 80%', () => {
  const { menuSize, gameSize } = require('../src/place');
  for (const base of [{ wide: 780, tall: 580 }, { wide: 1020, tall: 620 }]) {
    assert.deepEqual(menuSize(base, { width: 1920, height: 1032 }), { width: base.wide, height: base.tall });
    assert.deepEqual(menuSize(base, { width: 1280, height: 672 }), { width: base.wide, height: base.tall }); // 1080p com o Windows em 150%
    for (const [width, height] of [[1366, 720], [1093, 566], [1024, 720], [911, 464], [853, 432], [800, 552]]) {
      const size = menuSize(base, { width, height });
      assert.ok(size.width <= width * 0.94 + 1 && size.height <= height * 0.94 + 1, `${base.wide} em ${width}x${height}`);
      assert.ok(size.width >= Math.min(base.wide * 0.8, width * 0.94) - 1);
    }
  }
  const old = { width: 819, height: 614 }; // monitor 4:3, com faixas pretas em cima e embaixo do jogo
  const game = { width: 819, height: 469 };
  for (const base of [{ wide: 780, tall: 580 }, { wide: 1020, tall: 620 }]) {
    const size = menuSize(base, old, game);
    assert.ok(size.width <= game.width && size.height <= game.height);
    assert.deepEqual(menuSize(base, { width: 1920, height: 1032 }, { width: 560, height: 321 }), { width: 620, height: 400 }); // launcher pequeno em um monitor grande
  }
  assert.deepEqual(gameSize({ width: 1920, height: 1032 }), { width: 1138, height: 652 });
  const small = gameSize({ width: 1093, height: 566 });
  assert.ok(small.width + 16 <= 1093 && small.height + 39 <= 566);
  assert.ok(Math.abs(small.width / small.height - 1138 / 652) < 0.01);
});

test('as novidades são as desta versão, e cada desenho existe', () => {
  const root = path.join(__dirname, '..');
  const code = fs.readFileSync(path.join(root, 'ui', 'news.js'), 'utf8');
  assert.equal(code.match(/CURRENT = '([\d.]+)'/)[1], require('../package.json').version, 'versão nova: atualize ui/news.js');
  for (const [, image] of code.matchAll(/^  \['([a-z]+)', t\(/gm)) assert.ok(fs.existsSync(path.join(root, 'ui', 'art', `news-${image}.svg`)), image);
});
