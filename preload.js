const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('xiaoer', {
  list: () => ipcRenderer.invoke('apps:list'),
  launch: (id) => ipcRenderer.invoke('apps:launch', id),
  locate: (id) => ipcRenderer.invoke('apps:locate', id),
  forget: (id) => ipcRenderer.invoke('apps:forget', id),
  hide: (id, hide) => ipcRenderer.invoke('apps:hide', id, hide),
  layout: (order, dock) => ipcRenderer.invoke('layout:set', order, dock),
  reveal: (id) => ipcRenderer.invoke('apps:reveal', id),
  closeOnLaunch: (v) => ipcRenderer.invoke('settings:closeOnLaunch', v),
  addFavorite: () => ipcRenderer.invoke('favorites:add'),
  removeFavorite: (id) => ipcRenderer.invoke('favorites:remove', id),
  changeIcon: (id) => ipcRenderer.invoke('icon:change', id),
  resetIcon: (id) => ipcRenderer.invoke('icon:reset', id),
});
