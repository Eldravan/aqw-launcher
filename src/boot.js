'use strict';
// Primeiro arquivo a rodar. Escolhe entre o código instalado e o de uma atualização leve.
// Uma atualização leve não troca este arquivo nem o light.js que ele usa: se um deles mudar,
// publique só com o instalador. main.js avisa com o evento `launcher-opened` que abriu até o fim.
const path = require('node:path');
const { app } = require('electron');
const { pick, settle } = require('./light');

const OPEN_LIMIT = 60000; // ms para a janela abrir

const profile = app.commandLine.getSwitchValue('profile');
if (profile) app.setPath('userData', path.resolve(profile));

function start() {
  const dir = path.join(app.getPath('userData'), 'codigo');
  const light = app.isPackaged ? pick(dir, { version: app.getVersion(), electron: process.versions.electron }) : null;
  if (!light) { require('./main'); return; }

  // Se o código baixado falhar antes de abrir, tenta de novo; na segunda falha, light.js volta ao instalado.
  const retry = (error) => { console.error(error); app.relaunch(); app.exit(1); };
  const timer = setTimeout(() => retry(new Error('o código baixado não abriu')), OPEN_LIMIT);
  process.on('uncaughtException', retry);
  process.on('unhandledRejection', retry);
  app.once('launcher-opened', () => {
    clearTimeout(timer);
    process.off('uncaughtException', retry);
    process.off('unhandledRejection', retry);
    settle(dir, path.basename(light, '.asar'));
  });
  app.once('will-quit', () => clearTimeout(timer));
  try { require(path.join(light, 'src', 'main.js')); } catch (error) { retry(error); }
}

// Abrir pela segunda vez só traz a janela para a frente, e não pode contar como uma falha.
if (app.requestSingleInstanceLock()) start(); else app.quit();
