'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const listeners = new Map();
ipcRenderer.on('plugin:event', (_e, name, data) => {
  for (const fn of listeners.get(name) ?? []) {
    try { fn(data); } catch (error) { console.error(error); }
  }
});
const call = async (method, arg) => {
  const result = await ipcRenderer.invoke('plugin:call', method, arg);
  if (result.error) throw new Error(result.error);
  return result.value;
};

contextBridge.exposeInMainWorld('aqw', {
  on: (name, fn) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(fn);
  },
  settings: () => call('settings'),
  language: () => call('language'),
  notify: (text) => call('notify', text),
  drops: { list: () => call('drops.list'), accept: (id) => call('drops.accept', id) },
  maps: {
    suggest: (maps) => call('maps.suggest', maps),
    found: () => call('maps.found'),
    update: (known) => call('maps.update', known),
  },
  nameplate: { show: (image, effects = []) => call('nameplate.show', { image, effects }), hide: () => call('nameplate.hide') },
  skills: { hideTips: (hide = true) => call('skills.hideTips', Boolean(hide)) },
  translate: { start: (what) => call('translate.start', what) },
  items: { count: (names) => call('items.count', names), update: (names) => call('items.update', names) },
  panel: { show: (panel) => call('panel.show', panel), toggle: () => call('panel.toggle'), hide: () => call('panel.hide') },
  window: { show: (page) => call('window.show', page), toggle: () => call('window.toggle'), hide: () => call('window.hide') },
  quests: { list: () => call('quests.list'), complete: (id) => call('quests.complete', id) },
});
