'use strict';
// Ponte entre o motor do jogo e os servidores da Artix (TCP). É por aqui que os
// plugins enxergam e enviam comandos.
const net = require('node:net');
const { EventEmitter } = require('node:events');
const { Framer, frame, parseServer, parseClient, command } = require('./protocol');
const { ResumeLedger } = require('./resume');

const ALLOWED_HOST = /^([a-z0-9-]+\.)*(aq|artix)\.com$/i;
// Intervalo mínimo entre envios, igual ao que o próprio jogo respeita.
const COOLDOWN = { tryQuestComplete: 1250, getDrop: 400 };
// Espera padrão, em ms, desde o último pedido de qualquer plugin, para não derrubar
// o FPS. O jogador muda na opção "delay" do plugin. Completar a mesma quest várias
// vezes é um pedido só, então não espera.
const GAP = 1000;
// Atraso sorteado a cada pedido, em ms, somado à espera, como o de um clique.
// Ao quadrado, os atrasos curtos são mais comuns que os longos.
const JITTER = { min: 100, max: 1000 };
const jitter = () => JITTER.min + Math.floor(Math.random() ** 2 * (JITTER.max - JITTER.min + 1));

class Bridge extends EventEmitter {
  constructor(state, { allowHost = (host) => ALLOWED_HOST.test(host) } = {}) {
    super();
    this.state = state;
    this.allowHost = allowHost;
    this.ledger = new ResumeLedger();
    this.current = null; // conexão ativa com o jogo
    this.nextAt = {};
    this.lastAny = 0; // horário do último pedido, que pode estar na fila
    this.listeners = new Map(); // "host:porta" -> promessa da porta local
    this.servers = new Set();
    this.sockets = new Set();
  }

  /** Porta local que leva ao servidor pedido; null se ele não for da Artix. */
  async portFor(host, port) {
    if (!this.allowHost(host) || !(port > 0 && port < 65536)) return null;
    const key = `${host}:${port}`;
    if (!this.listeners.has(key)) {
      this.listeners.set(key, new Promise((resolve, reject) => {
        const server = net.createServer({ noDelay: true }, (socket) => this.#connect(socket, host, port));
        this.servers.add(server);
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => resolve(server.address().port));
      }));
    }
    return this.listeners.get(key);
  }

  close() {
    for (const server of this.servers) server.close();
    for (const socket of this.sockets) socket.destroy();
  }

  #connect(game, host, port) {
    const tcp = net.createConnection({ host, port, noDelay: true });
    const conn = { game, tcp };
    const fromGame = new Framer();
    const fromServer = new Framer();
    let first = true;
    this.sockets.add(game).add(tcp);

    game.on('data', (data) => {
      for (const raw of fromGame.push(data)) {
        let text = raw.toString('utf8');
        if (first) {
          first = false;
          this.current = conn;
          this.emit('status', true);
          // Conexão nova (não é retomada): começa tudo do zero.
          if (!text.startsWith('~r')) { this.ledger.active = false; this.state.reset(); }
        }
        if (text[0] === '~') {
          text = this.ledger.fromClient(text);
        } else {
          this.ledger.record(true);
          this.#observe(() => { const msg = parseClient(text); if (msg) { this.emit('message', 'jogo', msg); this.state.onClient(msg); } });
        }
        tcp.write(frame(text));
      }
    });

    tcp.on('data', (data) => {
      for (const raw of fromServer.push(data)) {
        const text = raw.toString('utf8');
        const control = text[0] === '~';
        // O jogo recebe primeiro; só depois os plugins ficam sabendo.
        if (!game.destroyed) game.write(control ? frame(this.ledger.fromServer(text)) : Buffer.concat([raw, Buffer.from([0])]));
        if (!control) this.#observe(() => { const msg = parseServer(text); if (msg) this.#server(msg); });
      }
    });

    const drop = () => {
      if (this.current === conn) { this.current = null; this.emit('status', false); }
      for (const socket of [game, tcp]) { this.sockets.delete(socket); socket.destroy(); }
    };
    tcp.on('error', (error) => this.emit('problem', `Conexão com ${host}:${port}: ${error.message}`));
    game.on('error', () => {});
    tcp.on('close', drop);
    game.on('close', drop);
  }

  #server(msg) {
    if (msg.cmd === 'loginResponse' && msg.args?.[1] === 'true') this.state.userId = Number(msg.args[2]);
    this.emit('message', 'servidor', msg);
    this.state.onServer(msg);
  }

  // Um formato inesperado nunca pode derrubar o jogo.
  #observe(work) {
    try { work(); } catch (error) { this.emit('problem', `Mensagem não entendida: ${error.message}`); }
  }

  async #send(cmd, args, stillValid, gap = GAP) {
    const now = Date.now();
    const at = Math.max(now, this.lastAny + gap, this.nextAt[cmd] ?? 0) + jitter();
    this.lastAny = at;
    this.nextAt[cmd] = at + (COOLDOWN[cmd] ?? 1000);
    if (at > now) await new Promise((resolve) => setTimeout(resolve, at - now));
    const finalArgs = stillValid() ?? args;
    const conn = this.current;
    if (!conn || conn.tcp.readyState !== 'open' || this.state.room == null) throw new Error('O jogo não está conectado.');
    this.ledger.record(false);
    conn.tcp.write(frame(command(cmd, this.state.room, finalArgs)));
    this.emit('message', 'plugin', { cmd, args: finalArgs });
  }

  async acceptDrop(id, gap) {
    const check = () => {
      if (!this.state.drops.has(id)) throw new Error('Esse item não está na lista de drops.');
      if (this.state.isTaking(id)) throw new Error('O jogador já pediu esse item.');
    };
    check();
    await this.#send('getDrop', [id], check, gap);
  }

  async completeQuest(id, gap) {
    const check = () => {
      const quest = this.state.quest(id);
      if (!quest?.ready) throw new Error('Essa quest ainda não está pronta.');
      if (quest.needsRewardChoice) throw new Error('Essa quest pede para escolher a recompensa.');
      return [id, -1, false, quest.times, 'wvz']; // conta de novo na hora de enviar
    };
    await this.#send('tryQuestComplete', check(), check, gap);
  }
}

module.exports = { Bridge };
