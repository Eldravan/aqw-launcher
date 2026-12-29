'use strict';
// Abre e fecha uma janela com um fade curto, pela opacidade dela. Mudar de ideia no meio continua de onde está.
const IN = 170; const OUT = 130; const STEP = 15; // ms

class Fade {
  constructor(window, { still = () => false, reveal = () => window.show() } = {}) { this.window = window; this.still = still; this.reveal = reveal; this.closing = false; this.level = 0; this.timer = null; }

  /** Aberta de verdade: a que está sumindo não conta. */
  get open() { return !this.window.isDestroyed() && this.window.isVisible() && !this.closing; }

  show() {
    this.closing = false;
    if (!this.window.isVisible()) this.set(0);
    this.reveal();
    this.run(1, IN);
  }

  hide() {
    if (!this.open) return;
    this.closing = true;
    this.run(0, OUT, () => { this.closing = false; this.window.hide(); });
  }

  /** Some na hora, sem fade. */
  cut() { clearInterval(this.timer); this.closing = false; if (!this.window.isDestroyed()) this.window.hide(); }

  set(level) { this.level = level; this.window.setOpacity(level); }

  run(to, time, done) {
    clearInterval(this.timer);
    const from = this.level; const start = Date.now(); const length = this.still() ? 0 : time * Math.abs(to - from);
    const step = () => {
      if (this.window.isDestroyed()) { clearInterval(this.timer); return; }
      const part = length ? Math.min(1, (Date.now() - start) / length) : 1;
      this.set(from + (to - from) * part * (2 - part)); // começa rápido e termina suave
      if (part === 1) { clearInterval(this.timer); done?.(); }
    };
    this.timer = setInterval(step, STEP);
    step();
  }
}
module.exports = { Fade };
