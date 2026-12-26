'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const call = (name) => (...args) => ipcRenderer.invoke(`ui:${name}`, ...args);
contextBridge.exposeInMainWorld('launcher', {
  state: call('state'),
  play: call('play'),
  chooseEngine: call('choose-engine'),
  setEnabled: call('set-enabled'),
  setSetting: call('set-setting'),
  capturingKey: call('capturing-key'),
  togglePanel: call('toggle-panel'),
  setLeft: call('set-left'),
  rescan: call('rescan'),
  openFolder: call('open-folder'),
  on: (name, fn) => {
    if (['notify', 'state'].includes(name)) ipcRenderer.on(`ui:${name}`, (_e, data) => fn(data));
  },
});
