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

test('o plugin beta é válido, tem só Oaklore e guarda as marcas do jogo', () => {
  assert.deepEqual(readManifest(PLUGIN).permissions, ['translate']);
  const { maps, texts } = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'textos.json'), 'utf8')); assert.deepEqual(maps, ['oaklore']);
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
