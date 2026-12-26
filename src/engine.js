'use strict';
// Abre o launcher oficial da Artix (um Ruffle modificado) como motor do jogo.
const { spawn } = require('node:child_process');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');

class Engine extends EventEmitter {
  constructor(dataDir) {
    super();
    this.dataDir = dataDir;
    this.child = null;
  }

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
      '--title', 'AQW Launcher', url,
    ];
  }

  start(file, url) {
    if (this.child) return;
    if (process.platform !== 'win32') { try { fs.chmodSync(file, 0o755); } catch { /* já pode ser executável */ } }
    const child = spawn(file, this.args(url), { stdio: ['ignore', 'pipe', 'pipe'], cwd: path.dirname(file) });
    this.child = child;
    let errors = '';
    const keep = (data) => { errors = (errors + data).slice(-4000); };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    const done = (problem) => {
      if (this.child !== child) return;
      this.child = null;
      this.emit('exit', problem, errors);
    };
    child.once('error', (error) => done(error.message));
    child.once('exit', (code) => done(code ? `O jogo fechou com o código ${code}.` : null));
    this.emit('start');
  }

  async stop() {
    const child = this.child;
    if (!child) return;
    await new Promise((resolve) => { child.once('exit', resolve); child.kill(); });
  }
}

module.exports = { Engine };
