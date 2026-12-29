'use strict';
// Procura mapas novos na AQW Wiki, quando o jogador pede. Lê a lista de locais e abre
// só as páginas ainda desconhecidas e as que não davam mapa, porque um raro pode voltar ao jogo. Guarda o que achou, para valer nas próximas vezes.
const fs = require('node:fs');
const { t } = require('../ui/lang');

const WIKI = 'https://aqwwiki.wikidot.com';
const LIST = '/system:page-tags/tag/location';
const MAX_NEW = 300; // páginas por busca; o resto fica para a próxima
const AT_ONCE = 3;

const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** Páginas da lista de locais: [{ page, title }]. */
function parseList(html) {
  const pages = new Map();
  for (const [, page, title] of html.slice(html.indexOf('id="tagged-pages-list"')).matchAll(/<a href="(\/[a-z0-9_-]+)"[^>]*>([^<]+)<\/a>/g)) pages.set(page, plain(title));
  return [...pages].map(([page, title]) => ({ page, title }));
}

/** Nome usado no /join; null se a página não disser ou se o mapa saiu do jogo. */
function parseMap(html, title) {
  const tags = plain(html.match(/class="page-tags"[\s\S]*?<\/div>/)?.[0] ?? '').split(' ');
  if (tags.includes('rare') || tags.includes('pseudo-rare') || /\((PTR|Old|Test)\)/i.test(title)) return null;
  const text = plain(html.slice(html.indexOf('id="page-content"')));
  const name = [text.match(/Map Name:\s*([a-z0-9]+)/i)?.[1], text.match(/\/join\s+([a-z0-9]+)/i)?.[1]].find((n) => n && n.toLowerCase() !== 'room');
  if (!name) return null;
  const notes = [tags.includes('seasonal') && 'sazonal', tags.includes('legend') && 'Legend'].filter(Boolean);
  return { name: name.toLowerCase(), title: [title.replace(/ \(Location\)$/, ''), ...notes].join(' · ') };
}

class WikiMaps {
  constructor(file, fetch) {
    Object.assign(this, { file, fetch, busy: null });
    this.pages = {}; // página -> { name, title } ou null
    try { this.pages = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* nunca procurou */ }
  }

  /** Mapas achados nas buscas anteriores. */
  found() { return Object.values(this.pages).filter(Boolean); }

  /** Procura fora das páginas conhecidas; devolve só os mapas novos desta vez. */
  update(known) {
    this.busy ??= this.#update(new Set(known)).finally(() => { this.busy = null; });
    return this.busy;
  }

  async #get(page) {
    const response = await this.fetch(WIKI + page, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(t('a wiki respondeu {status}', response));
    return response.text();
  }

  async #update(known) {
    const all = parseList(await this.#get(LIST));
    if (!all.length) throw new Error(t('a lista de mapas da wiki mudou de formato'));
    const queue = all.filter(({ page }) => !known.has(page) && !this.pages[page])
      .sort((a, b) => Object.hasOwn(this.pages, a.page) - Object.hasOwn(this.pages, b.page)).slice(0, MAX_NEW); // as nunca lidas primeiro
    const found = [];
    const work = async () => {
      for (let next; (next = queue.shift());) {
        const map = parseMap(await this.#get(next.page), next.title);
        this.pages[next.page] = map;
        if (map) found.push(map);
      }
    };
    try { await Promise.all(Array.from({ length: AT_ONCE }, work)); }
    finally { fs.writeFileSync(this.file, JSON.stringify(this.pages, null, 2)); }
    return found;
  }
}

module.exports = { WikiMaps, parseList, parseMap };
