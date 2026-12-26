'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const zlib = require('node:zlib');
const { once } = require('node:events');
const { Framer, frame, parseServer, parseClient } = require('../src/protocol');
const { ResumeLedger } = require('../src/resume');
const { GameState } = require('../src/game-state');
const { Bridge } = require('../src/bridge');
const { Mirror } = require('../src/mirror');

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
  await push({ cmd: 'getQuests', quests: { 5: { QuestID: 5, sName: 'Q', turnin: [{ ItemID: 10, iQty: 1 }] } } });
  await assert.rejects(bridge.completeQuest(5));
  arrived = once(server, 'msg');
  game.write(frame('%xt%zm%acceptQuest%7%5%'));
  await arrived;
  arrived = once(server, 'msg');
  await bridge.completeQuest(5);
  await arrived;
  assert.equal(got.at(-1), '%xt%zm%tryQuestComplete%7%5%-1%false%1%wvz%');
  assert.equal(seen.length, 4);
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

test('espelho: abre o jogo pelo Loader4, como o launcher oficial', () => {
  const mirror = new Mirror({});
  mirror.port = 1234;
  assert.equal(mirror.gameUrl, 'http://127.0.0.1:1234/game/gamefiles/Loader4.swf');
});
