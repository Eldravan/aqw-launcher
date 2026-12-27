'use strict';
// Sugestões de mapas no chat: escolhe os nomes e decide o que o Tab escreve.
const MAX = 7;

class Suggester {
  constructor() { this.maps = []; this.clear(); }

  /** maps: [{ name, title }], sendo name o que se escreve depois de /join. */
  setMaps(maps) { this.maps = maps; this.clear(); }

  clear() { this.typed = ''; this.items = []; this.selected = -1; }

  /** O jogador escreveu: refaz a lista. */
  type(text) {
    this.typed = text;
    this.selected = -1;
    this.items = this.#find(text.trimStart().toLowerCase());
  }

  // Primeiro os nomes que começam com o texto, depois os que o contêm e, por fim, os
  // que têm uma palavra do título começando com ele ("inn" acha yulgar, Yulgar's Inn).
  #find(text) {
    if (!text) return [];
    const rank = ({ name, title }) => {
      if (name.startsWith(text)) return 0;
      if (name.split('-')[0].includes(text)) return 1; // o número da sala não conta
      return title.toLowerCase().split(/[^a-z0-9]+/).some((word) => word.startsWith(text)) ? 2 : 3;
    };
    return this.maps.map((map) => ({ map, rank: rank(map) })).filter((m) => m.rank < 3)
      .sort((a, b) => a.rank - b.rank || (a.rank === 0 && a.map.name.length - b.map.name.length) || a.map.name.localeCompare(b.map.name))
      .slice(0, MAX).map((m) => m.map);
  }

  /** Tab (1) ou Shift+Tab (-1): devolve quantas letras apagar e o que escrever. */
  tab(step) {
    if (!this.items.length) return null;
    const count = this.items.length;
    this.selected = this.selected === -1 ? (step > 0 ? 0 : count - 1) : (this.selected + step + count) % count;
    const next = this.items[this.selected].name;
    let same = 0;
    while (same < next.length && this.typed[same] === next[same]) same++;
    const edit = { erase: this.typed.length - same, write: next.slice(same) };
    this.typed = next;
    return edit;
  }
}

module.exports = { Suggester };
