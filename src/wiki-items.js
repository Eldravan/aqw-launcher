'use strict';
// Quantos cabem de um item que o jogador ainda não teve: o jogo não diz, mas a AQW Wiki sim ("Stacks up to 99.").
// Só pergunta pelos itens que o jogador marcou, uma vez, e guarda a resposta.
const fs = require('node:fs');
const { t } = require('../ui/lang');

const WIKI = 'https://aqwwiki.wikidot.com/';
const DAYS = 30; // depois disso, pergunta de novo: o jogo às vezes aumenta o máximo
const AT_ONCE = 2;

const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&#0?39;|’/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const same = (text) => text.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');

/** O endereço da página de um item: letras e números, o resto vira um traço. */
const pageOf = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** { max } de uma página de item, { pages } de uma que só aponta para outras, ou null. */
function parseItem(html, name) {
  const title = plain(html.match(/id="page-title"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '');
  if (same(title) !== same(name) && same(title.replace(/\s*\([^)]*\)$/, '')) !== same(name)) return null; // outro item
  const from = html.indexOf('id="page-content"');
  const body = html.slice(from, html.indexOf('id="page-info', from) + 1 || undefined);
  const text = plain(body);
  if (/\bType: ?\S/.test(text)) {
    const max = text.match(/\bStacks? up to x? ?([\d.,]+)/i)?.[1].replace(/\D/g, '');
    return { max: Number(max) || 1 }; // sem o número, só cabe um
  }
  const pages = [...body.matchAll(/<a href="\/([a-z0-9_-]+)"[^>]*>([\s\S]*?)<\/a>/g)].filter(([, , label]) => same(plain(label).replace(/\s*\([^)]*\)$/, '')) === same(name)).map(([, page]) => page);
  return pages.length ? { pages: [...new Set(pages)].slice(0, 6) } : null;
}

class WikiItems {
  constructor(file, fetch) {
    Object.assign(this, { file, fetch });
    this.known = {}; // página -> { max, at }
    this.missed = new Set(); // não achou desta vez; tenta de novo quando o launcher abrir
    try { this.known = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* nunca procurou */ }
  }

  max(name) { return this.known[pageOf(name)]?.max ?? null; }

  async #page(page) {
    const response = await this.fetch(WIKI + page, { signal: AbortSignal.timeout(15000) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(t('a wiki respondeu {status}', response));
    return response.text();
  }

  async #ask(name) {
    const read = async (page) => { const html = await this.#page(page); return html && parseItem(html, name); };
    const found = await read(pageOf(name));
    if (!found?.pages) return found?.max ?? null;
    const all = [];
    for (const page of found.pages) all.push((await read(page))?.max);
    const sizes = [...new Set(all.filter(Boolean))];
    return sizes.length === 1 ? sizes[0] : null; // itens de mesmo nome com máximos diferentes: não dá para saber
  }

  /** Procura os que faltam, ou todos, com `again`. Devolve { news, missing, failed }: se algo mudou, os nomes que a wiki não tem e quantos não deu para perguntar. */
  async learn(names, { again = false } = {}) {
    const old = Date.now() - DAYS * 86400000;
    const queue = names.filter((name) => { const page = pageOf(name); return page && (again || (!this.missed.has(page) && !(this.known[page]?.at > old))); });
    const missing = [];
    let failed = 0;
    let news = false;
    const work = async () => {
      for (let name; (name = queue.shift());) {
        const page = pageOf(name);
        this.missed.add(page); // duas buscas ao mesmo tempo não pedem a mesma página
        let max = null;
        try { max = await this.#ask(name); } catch { failed++; continue; } // sem internet, fica o "?"
        if (!max) missing.push(name); else { news ||= this.known[page]?.max !== max; this.known[page] = { max, at: Date.now() }; }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    fs.writeFileSync(this.file, JSON.stringify(this.known, null, 2));
    return { news, missing, failed };
  }
}

module.exports = { WikiItems, pageOf, parseItem };
