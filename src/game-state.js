'use strict';
// Acompanha inventário, drops e quests a partir das mensagens do jogo.
const { EventEmitter } = require('node:events');

const int = (v) => Math.trunc(Number(v)) || 0;
const values = (v) => Object.entries(v ?? {});
const MAX_TURN_INS = 250; // limite do próprio jogo
// Campo que marca as quests com prazo: diária, semanal ou mensal.
const limitOf = ({ sField }) => (sField == null ? null : sField === 'iw0' ? 'weekly' : sField === 'im0' ? 'monthly' : 'daily');

// Mensagens que mudam quantos itens o jogador tem, ou dizem quantos cabem.
const ITEMS = new Set(['loadShop', 'loadInventoryBig', 'initInventory', 'loadBank', 'getQuests', 'getQuests2', 'dropItem', 'getDrop', 'addItems', 'forceAddItem',
  'buyItem', 'sellItem', 'removeItem', 'turnIn', 'bankFromInv', 'bankToInv', 'bankSwapInv']);

const GEAR = new Set(['Weapon', 'ar', 'co', 'he', 'ba', 'pe', 'am', 'mi', 'ho', 'hi']); // lugares do corpo e da casa (sES)

class GameState extends EventEmitter {
  constructor() {
    super();
    // Iguais para todas as contas. O jogo guarda e não pede de novo ao sair e entrar.
    this.quests = new Map(); // QuestID -> dados
    this.names = new Map();
    this.gear = new Set(); // ItemID do que se veste ou vai na casa; o resto são os saquinhos e as poções
    this.temps = new Set(); // ItemID dos temporários, das quests: ficam fora do inventário e do banco, e não contam
    this.stacks = new Map(); // ItemID -> quantos cabem; ao contrário de limits, continua ao trocar de conta
    this.reset();
  }

  reset() {
    this.room = null;
    this.items = new Map();  // ItemID -> { id, charId, name, qty, equipped, temp }
    this.banked = new Map();
    this.limits = new Map(); // ItemID -> quantos cabem (iStk)
    this.refused = new Set(); // drops que o jogo recusou
    this.blocked = new Set(); // drops esperando que não adiantava pedir
    this.taking = new Map(); // drops que o jogador já pediu -> até quando esperar a resposta
    this.turning = new Map(); // o mesmo para as quests que o jogador mandou completar
    this.active = new Set();
    this.drops = new Map();
    this.ready = new Set();
  }

  // ---- consultas -------------------------------------------------------
  /**
   * full: o jogador já tem o máximo do item. No inventário, o jogo para de dropar; no banco, continua,
   * e recusa. O banco só é conhecido depois que o jogador o abre, ou pela recusa. refused: o jogo
   * já recusou, e nada mudou no inventário ou no banco desde então.
   */
  drop(id) {
    const drop = this.drops.get(id);
    if (!drop) return null;
    const have = Math.max(this.items.get(id)?.qty ?? 0, this.banked.get(id)?.qty ?? 0);
    return { ...drop, full: have > 0 && have >= (this.limits.get(id) ?? Infinity), refused: this.refused.has(id) };
  }

  /** O jogador clicou neste drop, e a resposta ainda não veio? */
  isTaking(id) { return this.taking.get(id) > Date.now(); }

  /** O jogador mandou completar esta quest, e a resposta ainda não veio? */
  isTurning(id) { return this.turning.get(id) > Date.now(); }

  /** Quantos o jogador tem de cada nome: [{ name, qty, max, banked }]. max é null se o jogo ainda não disse. */
  count(names) {
    const key = (name) => String(name).trim().toLowerCase();
    const found = new Map(names.map((name) => [key(name), { name, qty: 0, max: null, banked: 0 }]));
    for (const [id, name] of this.names) {
      const one = found.get(key(name));
      if (!one || this.temps.has(id)) continue;
      // O mesmo nome pode ser de dois itens (com e sem AC): vale o que o jogador tem mais.
      const banked = this.banked.get(id)?.qty ?? 0;
      const qty = (this.items.get(id)?.qty ?? 0) + banked;
      const max = this.stacks.get(id) ?? null;
      if (qty > one.qty || (qty === one.qty && one.max === null)) Object.assign(one, { name, qty, max, banked });
    }
    return names.map((name) => found.get(key(name)));
  }

  /** Nomes do inventário, do banco e dos drops na tela, em ordem. Só saquinhos e poções: dos outros, só cabe um. */
  itemNames({ gear = false } = {}) {
    const ids = [...this.items.keys(), ...this.banked.keys(), ...this.drops.keys()].filter((id) => !this.temps.has(id) && (gear || !this.gear.has(id)));
    return [...new Set(ids.map((id) => this.names.get(id)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  }

  dropList() { return [...this.drops.keys()].map((id) => this.drop(id)); }

  quest(id) {
    const q = this.quests.get(id);
    if (!q) return null;
    return {
      id,
      name: q.sName ?? '',
      active: this.active.has(id),
      ready: this.isReady(id),
      times: this.#times(id),
      limit: limitOf(q),
      once: int(q.bOnce) === 1,
      member: int(q.bUpg) === 1,
      needsRewardChoice: values(q.oRewards?.itemsC).length > 0,
      requirements: this.#requirements(q).map(({ itemId, qty }) => ({
        itemId, qty, have: this.items.get(itemId)?.qty ?? 0, name: this.names.get(itemId) ?? '',
      })),
    };
  }

  #requirements(q) {
    // Um item que não dá para ler vira o item 0, que ninguém tem: a quest fica com o jogador.
    return values(q?.turnin).map(([, t]) => ({ itemId: int(t?.ItemID), qty: int(t?.iQty) }));
  }

  isReady(id) {
    if (!this.active.has(id)) return false;
    const needs = this.#requirements(this.quests.get(id));
    // Quests sem itens (só conversa) ou com tempo mínimo ficam com o jogador.
    if (!needs.length || int(this.quests.get(id).iTime) > 0) return false;
    return needs.every(({ itemId, qty }) => {
      const item = this.items.get(itemId);
      return item && item.qty >= qty && !item.equipped;
    });
  }

  /** Quantas vezes dá para entregar de uma vez, pela mesma regra do jogo. */
  #times(id) {
    if (!this.isReady(id)) return 0;
    const q = this.quests.get(id);
    if (limitOf(q) || int(q.bOnce) !== 0) return 1;
    const fits = this.#requirements(q).filter(({ qty }) => qty > 0)
      .map(({ itemId, qty }) => Math.floor(this.items.get(itemId).qty / qty));
    return Math.max(1, Math.min(MAX_TURN_INS, ...(fits.length ? fits : [1])));
  }

  /** Avisa de novo as quests prontas: um pedido pode ter se perdido com a conexão. */
  remind() {
    this.ready.clear();
    this.#checkQuests();
  }

  #checkQuests() {
    for (const id of this.active) {
      const ready = this.isReady(id);
      if (ready && !this.ready.has(id)) {
        this.ready.add(id);
        this.emit('event', 'quest:ready', this.quest(id));
      } else if (!ready) {
        this.ready.delete(id);
      }
    }
  }

  // ---- inventário ------------------------------------------------------
  #learn(id, raw) {
    if (raw?.sName) this.names.set(id, raw.sName);
    if (GEAR.has(raw?.sES)) this.gear.add(id);
    if (raw?.bTemp != null) { if (int(raw.bTemp)) this.temps.add(id); else this.temps.delete(id); }
    if (int(raw?.iStk) > 0) { this.limits.set(id, int(raw.iStk)); this.stacks.set(id, int(raw.iStk)); }
  }

  #add(id, raw) {
    this.#learn(id, raw);
    if (int(raw.bBank)) { // foi direto para o banco
      const stored = this.banked.get(id);
      if (stored) stored.qty = raw.iQtyNow != null ? int(raw.iQtyNow) : stored.qty + int(raw.iQty ?? 1);
      return;
    }
    const item = this.items.get(id) ?? { id, qty: 0, equipped: false, temp: false };
    item.qty = raw.iQtyNow != null ? int(raw.iQtyNow) : item.qty + int(raw.iQty ?? 1);
    if (raw.CharItemID != null) item.charId = int(raw.CharItemID);
    if (raw.sES) item.slot = raw.sES;
    if (raw.bTemp != null) item.temp = !!int(raw.bTemp);
    this.items.set(id, item);
  }

  #remove(id, qty, now) {
    const item = this.items.get(id);
    if (!item) return;
    item.qty = now != null ? int(now) : item.qty - qty;
    if (item.qty <= 0) this.items.delete(id);
  }

  #byCharId(charId) {
    for (const item of this.items.values()) if (item.charId === charId) return item.id;
    return null;
  }

  #toBank(id) {
    const item = this.items.get(id);
    if (item) { this.items.delete(id); this.banked.set(id, item); }
  }

  #fromBank(id) {
    const item = this.banked.get(id);
    if (item) { this.banked.delete(id); this.items.set(id, item); }
  }

  #loadItems(list) {
    for (const [id, item] of this.items) if (!item.temp) this.items.delete(id);
    for (const [, raw] of values(list)) {
      if (!raw) continue;
      const id = int(raw.ItemID);
      this.#learn(id, raw);
      this.items.set(id, {
        id, charId: int(raw.CharItemID), qty: int(raw.iQty), equipped: !!int(raw.bEquip), temp: false, slot: raw.sES,
      });
    }
  }

  // ---- mensagens -------------------------------------------------------
  /** Comando enviado pelo jogo (ou pelo launcher). */
  onClient({ cmd, args }) {
    if (cmd === 'acceptQuest') {
      const id = int(args[0]);
      this.active.add(id);
      this.ready.delete(id);
      this.emit('event', 'quest:accepted', this.quest(id) ?? { id });
      this.#checkQuests();
    } else if (cmd === 'tryQuestComplete') {
      this.turning.set(int(args[0]), Date.now() + 10000);
    } else if (cmd === 'getDrop') {
      this.taking.set(int(args[0]), Date.now() + 10000);
    } else if (cmd === 'buyItem') {
      this.buying = int(args[0]);
    }
  }

  onServer(message) {
    this.#apply(message);
    this.#checkDrops();
    if (message.data && ITEMS.has(message.cmd)) this.emit('items');
  }

  /** Avisa quando um drop que estava no limite, ou recusado, volta a poder ser pedido. */
  #checkDrops() {
    const before = this.blocked;
    const list = this.dropList();
    this.blocked = new Set(list.filter((d) => d.full || d.refused).map((d) => d.id));
    for (const drop of list) if (before.has(drop.id) && !this.blocked.has(drop.id)) this.emit('event', 'drop:free', drop);
  }

  #apply({ cmd, data, args }) {
    if (!data) {
      if (cmd === 'chatm') this.#chat(args);
      return;
    }
    switch (cmd) {
      case 'moveToArea':
        if (data.areaId != null) this.room = int(data.areaId);
        this.emit('event', 'map', { name: String(data.areaName ?? '') });
        return;
      case 'loadInventoryBig':
      case 'initInventory':
        this.#loadItems(data.items);
        break;
      case 'loadBank':
        for (const [, raw] of values(data.items)) {
          if (!raw) continue;
          const id = int(raw.ItemID);
          this.#learn(id, raw);
          this.banked.set(id, { id, charId: int(raw.CharItemID), qty: int(raw.iQty), equipped: false, temp: false, slot: raw.sES });
        }
        return;
      case 'getQuests':
      case 'getQuests2':
        for (const [key, q] of values(data.quests)) {
          if (!q) continue;
          const id = int(q.QuestID ?? key);
          this.quests.set(id, q);
          for (const group of [q.oItems, q.oReqd, ...Object.values(q.oRewards ?? {})]) {
            for (const [itemKey, raw] of values(group)) this.#learn(int(raw?.ItemID ?? itemKey), raw);
          }
        }
        break;
      case 'loadShop': // a loja diz quantos cabem do que vende, mesmo do que o jogador nunca teve
        for (const [, raw] of values(data.shopinfo?.items)) if (int(raw?.ItemID)) this.#learn(int(raw.ItemID), raw);
        return;
      case 'acceptQuest':
        if (data.bSuccess == null || int(data.bSuccess) !== 0) return;
        this.active.delete(int(data.QuestID));
        this.ready.delete(int(data.QuestID));
        return;
      case 'dropItem':
        for (const [key, raw] of values(data.items)) {
          const id = int(raw.ItemID ?? key);
          this.#learn(id, raw);
          const drop = { id, name: this.names.get(id) ?? '', qty: int(raw.iQty ?? 1) };
          this.drops.set(id, drop);
          this.emit('event', 'drop', this.drop(id));
        }
        return;
      case 'getDrop': {
        const id = int(data.ItemID);
        const ok = int(data.bSuccess) === 1;
        this.taking.delete(id);
        let full = false;
        if (ok) { this.drops.delete(id); this.refused.delete(id); this.#add(id, data); } else {
          this.refused.add(id);
          // Na recusa por item no banco, o jogo diz quantos há lá, mesmo sem o jogador ter aberto o banco.
          if (int(data.bBank) && int(data.iQtyNow) > 0 && !this.items.has(id)) {
            this.banked.set(id, { equipped: false, temp: false, ...this.banked.get(id), id, qty: int(data.iQtyNow) });
          }
          full = this.drop(id)?.full ?? false;
        }
        this.emit('event', 'drop:result', { id, name: this.names.get(id) ?? '', ok, full });
        break;
      }
      case 'addItems':
      case 'forceAddItem':
        for (const [key, raw] of values(data.items)) this.#add(int(raw.ItemID ?? key), raw);
        break;
      case 'buyItem':
        if (int(data.bitSuccess) === 1 && this.buying) this.#add(this.buying, data);
        break;
      case 'sellItem':
      case 'removeItem': {
        const id = int(data.ItemID) || this.#byCharId(int(data.CharItemID));
        if (id) this.#remove(id, int(data.iQty ?? 1), data.iQtyNow);
        if (cmd === 'sellItem' || !this.items.has(id)) this.refused.clear(); // abriu espaço
        break;
      }
      case 'turnIn':
        for (const pair of String(data.sItems ?? '').split(',')) {
          const [id, qty] = pair.split(':').map(int);
          if (id) this.#remove(id, qty);
        }
        break;
      case 'bankFromInv':
        this.refused.clear();
        if (data.bSuccess == null || int(data.bSuccess) === 1) this.#toBank(int(data.ItemID));
        break;
      case 'bankToInv':
        this.refused.clear();
        this.#fromBank(int(data.ItemID));
        break;
      case 'bankSwapInv':
        this.refused.clear();
        this.#toBank(int(data.invItemID));
        this.#fromBank(int(data.bankItemID));
        break;
      case 'ccqr': {
        const id = int(data.QuestID);
        const ok = int(data.bSuccess) !== 0;
        const quest = this.quest(id) ?? { id, name: '' };
        this.turning.delete(id);
        if (ok) { this.active.delete(id); this.ready.delete(id); }
        this.emit('event', 'quest:result', { id, name: quest.name, ok, message: String(data.msg ?? '') });
        break;
      }
      case 'equipItem':
      case 'unequipItem':
        // Também chega para outros jogadores; só marcamos itens que temos.
        if (this.userId != null && int(data.uid) !== this.userId) return;
        {
          const item = this.items.get(int(data.ItemID));
          if (!item) break;
          item.equipped = cmd === 'equipItem';
          // Só vem o aviso do item novo: o que estava no mesmo lugar do corpo sai.
          const slot = data.strES ?? item.slot;
          item.slot = slot; // compras e drops não dizem o lugar
          if (item.equipped && slot) for (const other of this.items.values()) if (other !== item && other.slot === slot) other.equipped = false;
        }
        break;
      default:
        return;
    }
    this.#checkQuests();
  }

  #chat(args) {
    // args: [sala, "canal~texto", autor, ...]
    const text = args[1] ?? '';
    const cut = text.indexOf('~');
    if (cut !== -1) this.emit('event', 'chat', { channel: text.slice(0, cut), text: text.slice(cut + 1), from: args[2] ?? '' });
  }
}

module.exports = { GameState };
