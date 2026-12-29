'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const call = (name) => (...args) => ipcRenderer.invoke(`ui:${name}`, ...args);
contextBridge.exposeInMainWorld('launcher', {
  language: ipcRenderer.sendSync('ui:language'),
  setLanguage: call('set-language'),
  state: call('state'),
  play: call('play'),
  chooseEngine: call('choose-engine'),
  openLoginFolder: call('open-login-folder'),
  chooseLogin: call('choose-login'),
  setEnabled: call('set-enabled'),
  setSetting: call('set-setting'),
  capturingKey: call('capturing-key'),
  rescan: call('rescan'),
  openFolder: call('open-folder'),
  checkUpdate: call('check-update'),
  installUpdate: call('install-update'),
  updatePlugins: call('update-plugins'),
  loadHub: call('load-hub'),
  installPlugin: call('install-plugin'),
  addPlate: call('add-plate'),
  removePlate: call('remove-plate'),
  plateGuide: call('plate-guide'),
  openRelease: call('open-release'),
  togglePlugins: call('toggle-plugins'),
  closePlugins: call('close-plugins'),
  tapSkill: call('tap-skill'),
  togglePanel: call('toggle-panel'),
  pinPanel: call('pin-panel'),
  dragPanel: call('drag-panel'),
  dropPanel: call('drop-panel'),
  toggleItem: call('toggle-item'),
  itemNames: call('item-names'),
  on: (name, fn) => {
    if (['state', 'language', 'size', 'suggest', 'hover', 'nameplate', 'bag', 'cut', 'behind', 'motion', 'panel', 'mark'].includes(name)) ipcRenderer.on(`ui:${name}`, (_e, data) => fn(data));
  },
});
