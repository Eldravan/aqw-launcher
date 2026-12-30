'use strict';
// Servidor local que entrega os arquivos de game.aq.com ao motor do jogo. Muda
// só o endereço dos servidores, que passa a apontar para a ponte.
const http = require('node:http');
const { EventEmitter } = require('node:events');

const ORIGIN = 'https://game.aq.com';
const MAX_BODY = 5 * 1024 * 1024;
// Cabeçalhos que valem só entre o motor e este servidor. Os outros seguem para a Artix: o
// jogo põe a identificação do personagem em alguns pedidos, e sem ela o banco vem vazio.
const LOCAL_HEADERS = /^(host|connection|keep-alive|proxy-.*|te|trailer|transfer-encoding|upgrade|expect|content-length|accept-encoding|origin|referer|cookie|sec-.*|if-.*|range)$/;

class Mirror extends EventEmitter {
  constructor({ bridge, fetch, title, text = null }) {
    super();
    Object.assign(this, { bridge, fetch, title, text });
  }

  listen() {
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => this.#handle(req, res).catch((error) => {
        this.emit('problem', `${req.url.split('?')[0]}: ${error.message}`);
        if (!res.headersSent) res.writeHead(502);
        res.end();
      }));
      this.server.once('error', reject);
      this.server.listen(0, '127.0.0.1', () => {
        this.port = this.server.address().port;
        resolve(this.port);
      });
    });
  }

  // Mesmo carregador do site e do launcher oficial. A versão do SWF inicial define as classes
  // que o motor oferece: com o Loader3 (versão 15) falta flash.ui.GameInput, a montagem da
  // interface para no meio e os dois chats do jogo aparecem sobrepostos.
  get gameUrl() { return `http://127.0.0.1:${this.port}/game/gamefiles/Loader4.swf`; }

  close() { this.server?.close(); this.server?.closeAllConnections(); }

  async #handle(req, res) {
    // Só o motor do jogo usa este endereço; páginas da web ficam de fora.
    if (req.headers.host !== `127.0.0.1:${this.port}` || req.headers.origin?.startsWith('http') && req.headers.origin !== `http://127.0.0.1:${this.port}`) {
      res.writeHead(403).end();
      return;
    }
    this.emit('asked');
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY) throw new Error('Pedido grande demais');
      chunks.push(chunk);
    }
    const headers = { referer: `${ORIGIN}/game/` };
    for (const [name, value] of Object.entries(req.headers)) if (!LOCAL_HEADERS.test(name)) headers[name] = String(value);
    const url = new URL(req.url, ORIGIN);
    if (url.origin !== ORIGIN) { res.writeHead(403).end(); return; }
    const upstream = await this.fetch(url.href, {
      method: req.method, headers, body: size ? Buffer.concat(chunks) : undefined, credentials: 'include',
    });
    let body = Buffer.from(await upstream.arrayBuffer());
    const original = body;
    if (upstream.ok) body = await this.#rewrite(url.pathname, body);
    const out = { 'content-length': body.length };
    if (this.text?.on && body !== original) out['cache-control'] = 'no-store'; // com o plugin desligado, volta o original
    for (const name of ['content-type', 'last-modified']) if (upstream.headers.get(name)) out[name] = upstream.headers.get(name);
    res.writeHead(upstream.status, out);
    res.end(req.method === 'HEAD' ? undefined : body);
  }

  async #rewrite(pathname, body) {
    if (/^\/game\/gamefiles\/game[^/]*\.swf$/i.test(pathname)) {
      this.emit('game-loading');
      if (this.text?.wanted()) try { this.text.learnFonts(body); } catch (error) { this.emit('problem', `Fontes do jogo: ${error.message}`); }
      return body;
    }
    // O fundo do login é nosso. O pedido à Artix continua o mesmo; só o que chega ao jogo muda.
    if (this.title && /^\/game\/gamefiles\/title\/[^/]+\.swf$/i.test(pathname)) {
      try { return this.title() ?? body; } catch (error) { this.emit('problem', `Fundo do login: ${error.message}`); return body; }
    }
    if (this.text?.on && /^\/game\/gamefiles\/maps\/.+\.swf$/i.test(pathname)) {
      try { return this.text.file(pathname, body) ?? body; } catch (error) { this.emit('problem', `Tradução de ${pathname.split('/').pop()}: ${error.message}`); return body; }
    }
    if (pathname === '/game/api/char/bank') {
      // Só anota no PC o que há no banco. Não faz pedido nenhum, e a resposta segue igual para o jogo.
      try {
        const data = JSON.parse(body.toString('utf8'));
        this.emit('bank', data?.items ?? data);
      } catch { /* o jogo mostra o próprio erro */ }
      return body;
    }
    if (pathname.startsWith('/game/api/') && body.includes('"sIP"')) {
      const data = JSON.parse(body.toString('utf8'));
      await this.#redirect(data);
      return Buffer.from(JSON.stringify(data), 'utf8');
    }
    return body;
  }

  /** Troca o endereço de cada servidor da lista pelo da ponte. */
  async #redirect(node) {
    if (!node || typeof node !== 'object') return;
    if (typeof node.sIP === 'string' && node.iPort != null) {
      const port = await this.bridge.portFor(node.sIP, Number(node.iPort));
      if (port) { node.sIP = '127.0.0.1'; node.iPort = typeof node.iPort === 'string' ? String(port) : port; }
      return;
    }
    for (const value of Object.values(node)) await this.#redirect(value);
  }
}

module.exports = { Mirror };
