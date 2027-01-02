'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const zlib = require('node:zlib');
const { Translation } = require('../src/translation');
const { PluginManager, readManifest } = require('../src/plugins');
const { parseServer } = require('../src/protocol');
const { places } = require('../src/swf-places');

const PLUGIN = path.join(__dirname, '..', 'plugins', 'traducao-beta');
const folder = (data) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'traducao-')); fs.writeFileSync(path.join(dir, 'textos.json'), JSON.stringify(data)); return dir; };
const quest = (cmd, text) => JSON.stringify({ t: 'xt', b: { r: -1, o: { cmd, quests: { 1: { sName: 'Rats', sDesc: text, sEndText: 'Other' } } } } });

test('troca só o texto da quest que está na lista, nos dois formatos', () => {
  const text = new Translation(); assert.equal(text.start(folder({ maps: ['oaklore'], texts: { 'Kill the rats': 'Mate os ratos' } })), 1);
  const plain = quest('getQuests', 'Kill  the rats');
  for (const raw of [plain, `Z${zlib.deflateSync(Buffer.from(plain)).toString('base64')}`]) {
    const msg = parseServer(raw); assert.equal(text.wants(msg), true);
    const out = text.message(raw, msg); assert.equal(out[0], raw[0]);
    assert.deepEqual(parseServer(out).data.quests[1], { sName: 'Rats', sDesc: 'Mate os ratos', sEndText: 'Other' });
    assert.equal(msg.data.quests[1].sDesc, 'Kill  the rats'); // os plugins continuam vendo a original
  }
  assert.equal(text.wants(parseServer(quest('getQuests', 'Something else'))), false);
  assert.equal(text.wants(parseServer(quest('dropItem', 'Kill the rats'))), false);
  text.stop(); assert.equal(text.wants(parseServer(plain)), false);
});

test('não toca nos arquivos de outros mapas, nem desligado', () => {
  const text = new Translation(); const broken = Buffer.from('não é swf');
  assert.equal(text.file('/game/gamefiles/maps/Oaklore/town.swf', broken), null);
  text.start(folder({ maps: ['oaklore'], texts: { a: 'b' } }));
  for (const where of ['maps/Battleon/town.swf', 'maps/oaklore2/town.swf', 'items/Oaklore/x.swf', 'game.swf']) assert.equal(text.file(`/game/gamefiles/${where}`, broken), null);
  assert.throws(() => text.file('/game/gamefiles/maps/Oaklore/town.swf', broken)); // aqui ele lê; o espelho entrega o original se falhar
  text.start(folder({ maps: ['oaklore'], texts: { a: 'b' } }), { scenes: false }); assert.equal(text.file('/game/gamefiles/maps/Oaklore/town.swf', broken), null);
});

test('o plugin beta é válido, tem só Oaklore e Battleon e guarda as marcas do jogo', () => {
  assert.deepEqual(readManifest(PLUGIN).permissions, ['translate']);
  const { maps, texts } = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'textos.json'), 'utf8')); assert.deepEqual(maps, ['oaklore', 'battleon']);
  const marks = (one) => (one.match(/<[^>]+>|@name/g) ?? []).sort().join();
  for (const [from, to] of Object.entries(texts)) { assert.ok(to.trim()); assert.equal(marks(to), marks(from), from); }
});

test('só com a permissão, uma tradução por vez, e desligar volta ao original', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plugins-'));
  for (const [id, permissions] of [['um', ['translate']], ['dois', ['translate']], ['sem', []]]) { fs.mkdirSync(path.join(dir, id)); fs.writeFileSync(path.join(dir, id, 'plugin.json'), JSON.stringify({ name: id, version: '1', main: 'main.js', permissions })); fs.writeFileSync(path.join(dir, id, 'main.js'), ''); fs.writeFileSync(path.join(dir, id, 'textos.json'), '{"maps":["oaklore"],"texts":{"a":"b"}}'); }
  const saved = new Map(); const calls = new Map();
  const plugins = new PluginManager({ dir, config: { get: (id) => saved.get(id) ?? {}, set: (id, value) => saved.set(id, value) }, bridge: {}, state: new EventEmitter(), createHost: (plugin) => { calls.set(plugin.id, plugin); return { send() {}, close() {} }; }, wiki: {} });
  plugins.text = new Translation(); plugins.scan(); assert.equal(plugins.translation, '');
  for (const id of ['um', 'dois', 'sem']) plugins.setEnabled(id, true);
  assert.match(plugins.translation, /^(um|dois)@1$/);
  await assert.rejects(plugins.call('sem', 'translate.start', {}));
  assert.equal(await plugins.call('um', 'translate.start', {}), true); assert.equal(await plugins.call('dois', 'translate.start', {}), false);
  plugins.setEnabled('um', false); assert.equal(plugins.text.on, false); assert.equal(await plugins.call('dois', 'translate.start', {}), true);
});

test('a etiqueta acompanha o botão de cima, e entre dois fundos vale o que tem o texto no meio', () => {
  const bits = (all) => { const s = all.map(([v, n]) => (v < 0 ? v + 2 ** n : v).toString(2).padStart(n, '0')).join(''); return Buffer.from((s.match(/.{1,8}/g)).map((b) => parseInt(b.padEnd(8, '0'), 2))); };
  const tag = (type, body) => { const head = Buffer.alloc(6); head.writeUInt16LE(type << 6 | 63); head.writeUInt32LE(body.length, 2); return Buffer.concat([head, body]); };
  const word = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
  const thing = (type, id, box) => tag(type, Buffer.concat([word(id), bits([[16, 5], ...box.map((v) => [v, 16])])]));
  const put = (depth, id) => tag(26, Buffer.concat([Buffer.from([6]), word(depth), word(id), bits([[0, 1], [0, 1], [16, 5], [0, 16], [0, 16]])])); // todos em 0,0
  const show = tag(1, Buffer.alloc(0));
  const scene = tag(39, Buffer.concat([word(9), word(1), put(1, 1), put(2, 2), put(3, 3), put(4, 4), put(5, 5), show]));
  const content = Buffer.concat([thing(2, 1, [1000, 4000, 1000, 1800]), thing(2, 2, [5000, 8200, 1000, 1800]), thing(2, 3, [5600, 8580, 1000, 1800]),
    thing(11, 4, [1400, 3650, 1900, 2150]), thing(11, 5, [5700, 7700, 1560, 1810]), scene]);
  const found = places(content, 0, new Set([4, 5]));
  assert.deepEqual(found.get(4), { center: 2500 });
  assert.equal(found.get(5).center, 6600);
});
