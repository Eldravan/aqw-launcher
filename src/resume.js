'use strict';
// O jogo e o servidor contam as mensagens enviadas para retomar uma conexão que
// caiu (mensagens "~"). O launcher também envia mensagens, então as contagens
// que o servidor confirma precisam ser traduzidas antes de chegar ao jogo.
class ResumeLedger {
  #sent = [];   // true = do jogo, false = do launcher; ainda não confirmadas
  #server = 0;  // total confirmado pelo servidor
  #client = 0;  // dessas, quantas eram do jogo
  active = false;

  start() {
    this.#sent = [];
    this.#server = 0;
    this.#client = 0;
    this.active = true;
  }

  record(fromGame) {
    if (this.active) this.#sent.push(fromGame);
  }

  #ack(total) {
    const count = Math.max(0, Math.min(total - this.#server, this.#sent.length));
    for (const fromGame of this.#sent.splice(0, count)) if (fromGame) this.#client++;
    this.#server += count;
    return this.#client;
  }

  /** Total de mensagens que o servidor deve ter visto até aqui. */
  get serverTotal() { return this.#server + this.#sent.length; }

  /** Reescreve um controle vindo do servidor. */
  fromServer(text) {
    const kind = text[1];
    if (kind === 'h') { this.start(); return text; }
    if (!this.active || (kind !== 'a' && kind !== 'R')) return text;
    const mapped = this.#ack(parseInt(text.slice(2), 10) || 0);
    // Na retomada o jogo reenvia o que faltou; o que era do launcher se perde.
    if (kind === 'R') this.#sent = [];
    return `~${kind}${mapped}`;
  }

  /** Reescreve um controle vindo do jogo ("~r" token,recebidas,enviadas,tentativa). */
  fromClient(text) {
    if (!this.active || text[1] !== 'r') return text;
    const parts = text.slice(2).split(',');
    if (parts.length === 4) parts[2] = String(this.serverTotal);
    return `~r${parts.join(',')}`;
  }
}

module.exports = { ResumeLedger };
