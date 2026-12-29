'use strict';
// Abre o launcher oficial da Artix (um Ruffle modificado) como motor do jogo.
const { spawn } = require('node:child_process');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { t } = require('../ui/lang');

const WAIT = 25000; // o jogo costuma começar a carregar em 2 s
// Ficam em português: main.js traduz na hora de mostrar.
const WRONG = 'O launcher da Artix que você escolheu não abriu o jogo. Baixe a versão mais nova no site da Artix e escolha o "Artix Games Launcher" que vem nela.';
const SLOW = 'O jogo ainda não carregou. Confira a internet. Se continuar assim, baixe a versão mais nova do launcher da Artix e escolha-a aqui.';

// Dentro da pasta "starter" vem um iniciador com o mesmo nome, que abre o jogo por fora e fecha.
function realEngine(file) {
  const beside = path.join(path.dirname(file), '..', path.basename(file));
  return path.basename(path.dirname(file)).toLowerCase() === 'starter' && fs.existsSync(beside) ? beside : file;
}

class Engine extends EventEmitter {
  constructor(dataDir, wait = WAIT) {
    super();
    this.dataDir = dataDir;
    this.wait = wait;
    this.child = null;
    this.trouble = null; // por que o jogo não abriu, para a tela mostrar
  }

  // Um programa errado pode ficar aberto ou fechar sem erro. O que vale é o jogo pedir os arquivos dele.
  asked() { this.heard = true; }
  loading() {
    this.loaded = true;
    clearTimeout(this.timer);
    if (this.trouble) this.#trouble(null); // só estava lento
  }

  #trouble(text) { this.trouble = text; this.emit('trouble', text); }

  get pid() { return this.child?.pid; }
  get running() { return this.child !== null; }

  args(url) {
    const dir = (name) => {
      const full = path.join(this.dataDir, name);
      fs.mkdirSync(full, { recursive: true });
      return full;
    };
    return [
      '--config', dir('motor'), '--cache-directory', dir('motor-cache'), '--save-directory', dir('motor-dados'),
      '--tcp-connections', 'allow', '--open-url-mode', 'confirm',
      '--title', 'Doomgate', url,
    ];
  }

  start(file, url) {
    if (this.child) return;
    if (process.platform !== 'win32') { try { fs.chmodSync(file, 0o755); } catch { /* já pode ser executável */ } }
    file = realEngine(file);
    Object.assign(this, { trouble: null, heard: false, loaded: false });
    let child;
    try {
      child = spawn(file, this.args(url), { stdio: ['ignore', 'pipe', 'pipe'], cwd: path.dirname(file) });
    } catch { this.#trouble(WRONG); return; } // não é um programa que este computador abre
    this.child = child;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.#trouble(this.heard ? SLOW : WRONG), this.wait);
    this.timer.unref();
    let errors = '';
    const keep = (data) => { errors = (errors + data).slice(-4000); };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    const done = (problem) => {
      if (this.child !== child) return;
      this.child = null;
      clearTimeout(this.timer);
      this.emit('exit', problem, errors);
      if (!this.loaded && !this.trouble && !child.stopping) this.#trouble(this.heard ? SLOW : WRONG);
    };
    child.once('error', (error) => done(error.message));
    child.once('exit', (code) => done(code ? t('O jogo fechou com o código {code}.', { code }) : null));
    this.emit('start');
  }

  async stop() {
    const child = this.child;
    if (!child) return;
    child.stopping = true;
    await new Promise((resolve) => { child.once('exit', resolve); child.kill(); });
  }
}

module.exports = { Engine, realEngine };
