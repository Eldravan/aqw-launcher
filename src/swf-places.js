'use strict';
// Descobre, pela montagem do arquivo, quais textos são botões (têm um fundo justo atrás) e quais
// ficam alinhados à esquerda com outros, como o título embaixo do nome de um NPC.
const SHAPES = new Set([2, 22, 32, 83, 11, 33, 37]); const PLACE = 26; const PLACE3 = 70; const SPRITE = 39; const BUTTON = 34; const SHOW = 1; const REMOVE = 5; const REMOVE2 = 28; const FACE = 4600; // maior que isto, em vigésimos de pixel, é balão ou janela

function* walk(b, p) {
  while (p + 2 <= b.length) {
    const head = b.readUInt16LE(p); p += 2;
    let size = head & 63; if (size === 63) { size = b.readUInt32LE(p); p += 4; }
    yield [head >> 6, b.subarray(p, p + size)];
    p += size;
  }
}

function reader(b, p) {
  let at = p * 8;
  const u = (n) => { let r = 0; for (; n; n--, at++) r = r * 2 + (b[at >> 3] >> (7 - (at & 7)) & 1); return r; };
  const s = (n) => { const r = u(n); return n && r >= 2 ** (n - 1) ? r - 2 ** n : r; };
  return { u, s, end: () => Math.ceil(at / 8) };
}
const rect = (b, p) => { const r = reader(b, p); const n = r.u(5); return [r.s(n), r.s(n), r.s(n), r.s(n)]; };
function matrix(b, p) {
  const r = reader(b, p); let [sx, sy] = [1, 1];
  if (r.u(1)) { const n = r.u(5); sx = r.s(n) / 65536; sy = r.s(n) / 65536; }
  if (r.u(1)) { const n = r.u(5); r.s(n); r.s(n); }
  const n = r.u(5);
  return { sx, sy, x: r.s(n), y: r.s(n), end: r.end() };
}

/** Map(id do texto -> { button: largura do fundo, center: o meio dele } ou { left: true }). `texts` são os ids. */
function places(content, first, texts) {
  const bounds = new Map(); const inside = new Map(); const scenes = []; // scenes: o que está junto em cada quadro em que um texto entra
  for (const [type, v] of walk(content, first)) {
    if (SHAPES.has(type)) bounds.set(v.readUInt16LE(0), rect(v, 2));
    else if (type === SPRITE) {
      const list = []; const now = new Map(); let fresh = new Set(); // now: profundidade -> peça
      for (const [kind, w] of walk(v, 4)) {
        if (kind === SHOW) { if (fresh.size) scenes.push({ parts: [...now.values()], fresh }); fresh = new Set(); continue; }
        if (kind === REMOVE) { now.delete(w.readUInt16LE(2)); continue; }
        if (kind === REMOVE2) { now.delete(w.readUInt16LE(0)); continue; }
        if (kind !== PLACE && kind !== PLACE3) continue;
        let p = 3; if (kind === PLACE3) { p = 4; if (w[1] & 8) p = w.indexOf(0, p) + 1; }
        const depth = w.readUInt16LE(kind === PLACE3 ? 2 : 1); const old = now.get(depth);
        const named = Boolean(w[0] & 2); if (!named && !old) continue;
        const id = named ? w.readUInt16LE(p) : old.id; if (named) p += 2;
        const part = { id, ...(w[0] & 4 ? matrix(w, p) : old ? { sx: old.sx, sy: old.sy, x: old.x, y: old.y } : { sx: 1, sy: 1, x: 0, y: 0 }) };
        now.set(depth, part); if (texts.has(id)) fresh.add(part); if (named) list.push(w[0] & 4 ? part : { id, sx: 1, sy: 1, x: 0, y: 0 });
      }
      if (fresh.size) scenes.push({ parts: [...now.values()], fresh });
      inside.set(v.readUInt16LE(0), list);
    } else if (type === BUTTON) {
      const list = []; let p = 5;
      while (p < v.length && v[p]) {
        const flags = v[p]; const m = matrix(v, p + 5); list.push({ id: v.readUInt16LE(p + 1), ...m });
        const r = reader(v, m.end); const kinds = r.u(1) + r.u(1); const n = r.u(4); for (let i = 0; i < kinds * 4; i++) r.u(n); p = r.end();
        if (flags & 16) break; // com filtros: o que já foi lido basta
        if (flags & 32) p++;
      }
      inside.set(v.readUInt16LE(0), list);
    }
  }
  const sizes = new Map();
  const size = (id, depth = 0) => {
    if (bounds.has(id)) return bounds.get(id);
    if (sizes.has(id) || depth > 6) return sizes.get(id) ?? null;
    let all = null;
    for (const part of inside.get(id) ?? []) { const b = put(part, depth + 1); if (b) all = all ? [Math.min(all[0], b[0]), Math.max(all[1], b[1]), Math.min(all[2], b[2]), Math.max(all[3], b[3])] : b; }
    sizes.set(id, all);
    return all;
  };
  const put = (part, depth = 0) => {
    const b = size(part.id, depth); if (!b) return null;
    const [x1, x2, y1, y2] = [b[0] * part.sx + part.x, b[1] * part.sx + part.x, b[2] * part.sy + part.y, b[3] * part.sy + part.y];
    return [Math.min(x1, x2), Math.max(x1, x2), Math.min(y1, y2), Math.max(y1, y2)];
  };
  // Os desenhos de dentro de uma peça, um a um: a face do botão, sem o ícone que vem ao lado.
  const leaves = (part, depth = 0) => {
    if (bounds.has(part.id)) return texts.has(part.id) ? [] : [put(part)];
    if (depth > 4) return [];
    return (inside.get(part.id) ?? []).flatMap((child) => leaves({ id: child.id, sx: child.sx * part.sx, sy: child.sy * part.sy, x: child.x * part.sx + part.x, y: child.y * part.sy + part.y }, depth + 1));
  };
  // O fundo mais justo; entre dois quase iguais, o que tem o texto em inglês no meio.
  const cost = (o, b) => o[1] - o[0] + Math.abs(o[0] + o[1] - b[0] - b[1]);
  const faceOf = (one, b, others) => {
    const [wide, tall] = [b[1] - b[0], b[3] - b[2]]; const slack = Math.max(20, wide * 0.06); // há textos em inglês que já passam um pouco do botão
    return others.filter((o) => o[0] <= b[0] + slack && o[1] >= b[1] - slack && o[2] <= b[2] + 80 && o[3] >= b[3] - 80 && o[3] - o[2] < tall * 3.5 && Math.abs((o[0] + o[1]) - (b[0] + b[1])) / 2 < Math.max(200, (o[1] - o[0]) * 0.15))
      .sort((x, y) => cost(x, b) - cost(y, b))[0];
  };
  // A etiqueta amarela embaixo (ou em cima) de um botão, como "Open Site": acompanha o meio dele.
  const labelOf = (b, others) => {
    const tall = b[3] - b[2]; if (tall > 420) return null;
    return others.filter((o) => { const wide = o[1] - o[0]; const gap = Math.max(b[2] - o[3], o[2] - b[3]); return wide > 1500 && wide < FACE && o[3] - o[2] > tall * 1.5 && o[3] - o[2] < 1100 && wide > (b[1] - b[0]) * 0.95 && gap > -tall * 0.6 && gap < tall * 0.8 && Math.abs(o[0] + o[1] - b[0] - b[1]) / 2 < 160; })
      .sort((x, y) => cost(x, b) - cost(y, b))[0];
  };
  const faces = (parts) => parts.filter(({ id }) => !texts.has(id)).flatMap((part) => leaves(part).slice(0, 400)).filter(Boolean);
  // icon: onde termina a moeda que cobre a ponta esquerda do botão e sai um pouco dele.
  const spot = (one, face, others) => {
    const wide = face[1] - face[0]; const tall = face[3] - face[2];
    const icon = Math.max(...others.filter((o) => o[0] < face[0] - 20 && o[0] > face[0] - wide * 0.3 && o[1] > face[0] + wide * 0.05 && o[1] < face[0] + wide * 0.35 && o[3] - o[2] > tall * 0.7 && o[3] - o[2] < tall * 2 && Math.abs(o[2] + o[3] - face[2] - face[3]) < tall).map((o) => o[1]));
    return { button: wide / Math.abs(one.sx), center: ((face[0] + face[1]) / 2 - one.x) / one.sx, ...(Number.isFinite(icon) ? { icon: (icon - one.x) / one.sx } : {}) };
  };
  const out = new Map(); out.stacked = []; // [de cima, de baixo]: dois textos no mesmo botão
  for (const parts of inside.values()) {
    const mine = parts.filter(({ id }) => texts.has(id));
    if (!mine.length) continue;
    const others = faces(parts);
    for (const one of mine) {
      const b = put(one); if (!b || !one.sx) continue;
      const [wide, tall] = [b[1] - b[0], b[3] - b[2]];
      for (const o of mine) { const c = o !== one && put(o); if (c && Math.abs(c[0] + c[1] - b[0] - b[1]) < 200 && c[2] - b[2] > tall * 0.5 && c[2] - b[2] < tall * 1.6) out.stacked.push([one.id, o.id]); }
      const behind = faceOf(one, b, others);
      const before = out.get(one.id);
      if (behind) { const place = spot(one, behind, others); if (!(before?.button <= place.button)) out.set(one.id, place); }
      else if (!before?.button && labelOf(b, others)) { const face = labelOf(b, others); out.set(one.id, { center: ((face[0] + face[1]) / 2 - one.x) / one.sx }); }
      else if (!before && mine.filter((o) => { const c = o !== one && put(o); return c && Math.abs(c[0] - b[0]) < 60 && Math.abs(c[2] - b[2]) > tall * 0.5; }).length) out.set(one.id, { left: true, wide });
    }
  }
  // O fundo de um botão pode mudar de lugar de um quadro para outro: vale onde ele está quando o texto aparece.
  const seen = new Set();
  for (const { parts, fresh } of scenes) {
    const others = faces(parts);
    for (const one of fresh) {
      const b = put(one); const face = b && one.sx && !seen.has(one.id) && faceOf(one, b, others); if (!face) continue;
      const place = spot(one, face, others); const before = out.get(one.id);
      if (place.button > FACE || before && !(Math.abs(before.button - place.button) < 2)) continue;
      seen.add(one.id); out.set(one.id, place);
    }
  }
  out.box = put; // a caixa de uma peça posta em { id, sx, sy, x, y }
  return out;
}

module.exports = { places };
