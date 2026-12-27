'use strict';
// Imagem da tela de login: a do Doomgate, a do próprio jogo ou uma da pasta do jogador.
const fs = require('node:fs');
const path = require('node:path');
const { titleScreen } = require('./title');

const TYPES = /\.(jpe?g|png|webp|bmp|gif|avif)$/i;
const MAX_JPEG = 20 * 1024 * 1024;
const ORIGINAL = ':jogo'; // o Windows não aceita ":" em nome de arquivo, então não confunde com uma imagem

class LoginArt {
  /** ready: a imagem escolhida, já em JPEG; own: a do Doomgate; build: monta o SWF a partir do JPEG. */
  constructor({ dir, ready, own, config, build = titleScreen }) {
    Object.assign(this, { dir, ready, own, config, build });
  }

  images() {
    let files = [];
    try { files = fs.readdirSync(this.dir, { withFileTypes: true }); } catch { /* a pasta ainda não existe */ }
    return files.filter((file) => file.isFile() && TYPES.test(file.name)).flatMap(({ name }) => {
      try { return [{ name, changed: Math.round(fs.statSync(path.join(this.dir, name)).mtimeMs) }]; } catch { return []; }
    }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true }));
  }

  /** '' é a do Doomgate; também quando a imagem escolhida saiu da pasta. */
  current(images = this.images()) {
    const { login } = this.config;
    return login === ORIGINAL || images.some(({ name }) => name === login) ? login : '';
  }

  state() {
    const images = this.images();
    return { images, current: this.current(images) };
  }

  /** jpeg: a imagem da pasta já convertida pela janela de plugins. */
  choose(name, jpeg) {
    if (name && name !== ORIGINAL) {
      if (!this.images().some((image) => image.name === name)) throw new Error('A imagem não está mais na pasta');
      if (!(jpeg instanceof Uint8Array) || jpeg.length > MAX_JPEG) throw new Error('Imagem inválida');
      const data = Buffer.from(jpeg);
      titleScreen(data); // recusa o que o jogo não abriria
      fs.writeFileSync(`${this.ready}.tmp`, data);
      fs.renameSync(`${this.ready}.tmp`, this.ready);
    } else if (name !== '' && name !== ORIGINAL) throw new Error('Imagem inválida');
    this.config.login = name;
  }

  /** O fundo para o jogo, ou null para deixar o dele. */
  screen() {
    const current = this.current();
    if (current === ORIGINAL) return null;
    if (current) try { return this.build(fs.readFileSync(this.ready)); } catch { /* sem a cópia, fica a do Doomgate */ }
    return this.build(fs.readFileSync(this.own));
  }
}

module.exports = { LoginArt };
