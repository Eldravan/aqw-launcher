'use strict';
// Troca os textos do jogo pelos de um plugin com a permissão "translate". O plugin traz tudo pronto em
// textos.json: { maps, texts: { original: tradução }, figures }. Nada é pedido nem enviado a ninguém:
// muda só o que já chegou, neste PC. O que não está na lista continua como veio.
const fs = require('node:fs');
const path = require('node:path');
const { fullFonts, openSwf } = require('./swf-text');
const { repack } = require('./protocol');

const MAX_FILE = 4 * 1024 * 1024;
const QUESTS = new Set(['getQuests', 'getQuests2']);
const QUEST_FIELDS = new Set(['sDesc', 'sEndText']);
const APOP = /apop/i;
const APOP_FIELDS = /^(str|s)(text|desc|msg|message|dialog|dialogue|title|label)$/i;
const clean = (text) => text.replace(/\s+/g, ' ').trim();

/** Os campos de texto de uma mensagem: [objeto, campo]. */
function fields(cmd, data) {
  const found = []; const quest = QUESTS.has(cmd);
  if (!quest && !APOP.test(cmd)) return found;
  const visit = (node, depth) => {
    if (!node || typeof node !== 'object' || depth > 12) return;
    for (const [key, value] of Object.entries(node)) {
      if (typeof value === 'string') { if (value && (quest ? QUEST_FIELDS.has(key) : APOP_FIELDS.test(key))) found.push([node, key]); } else visit(value, depth + 1);
    }
  };
  visit(quest ? data.quests : data, 0);
  return found;
}

class Translation {
  constructor() { this.wanted = () => this.on; this.fonts = new Map(); this.stop(); }

  /** Lê o textos.json da pasta do plugin. */
  start(dir, { quests = true, scenes = true } = {}) {
    const file = path.join(dir, 'textos.json');
    if (fs.statSync(file).size > MAX_FILE) throw new Error('textos.json grande demais');
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    this.texts = new Map(Object.entries(data.texts ?? {}).filter(([, to]) => typeof to === 'string' && to).map(([from, to]) => [clean(from), to]));
    this.maps = new Set((Array.isArray(data.maps) ? data.maps : []).map((name) => String(name).toLowerCase()));
    this.figures = data.figures ?? {};
    this.options = { quests, scenes };
    this.on = true;
    return this.texts.size;
  }

  stop() { this.on = false; this.texts = new Map(); this.maps = new Set(); this.figures = {}; this.options = {}; }

  ready(text) { return this.texts.get(clean(text)); }

  /** Guarda na memória as fontes com acentos do arquivo principal do jogo. */
  learnFonts(body) { if (!this.fonts.size) this.fonts = fullFonts(body); }

  /** Esta mensagem tem o que trocar? */
  wants(msg) { return this.on && this.options.quests && Boolean(msg?.data) && fields(msg.cmd, msg.data).some(([node, key]) => this.ready(node[key]) !== undefined); }

  /** A mensagem com os textos trocados, no formato em que veio. `data` não muda. */
  message(raw, { cmd, data }) {
    const copy = structuredClone(data);
    for (const [node, key] of fields(cmd, copy)) node[key] = this.ready(node[key]) ?? node[key];
    return repack(raw, copy);
  }

  /** O SWF do mapa ou da cutscene com os textos trocados, ou null para entregar o original. */
  file(pathname, body) {
    const [, folder, name] = decodeURIComponent(pathname).match(/^\/game\/gamefiles\/maps\/([^/]+)\/([^/]+\.swf)$/i) ?? [];
    if (!this.on || !this.options.scenes || !folder || !this.maps.has(folder.toLowerCase())) return null;
    return openSwf(body, this.fonts, Object.hasOwn(this.figures, name) ? this.figures[name] : {}).replace((text) => this.ready(text));
  }
}

module.exports = { Translation, fields };
