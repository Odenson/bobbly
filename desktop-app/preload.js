const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('blobby', {
  cmd: (n) => ipcRenderer.send('cmd', n),
  onMood: (f) => ipcRenderer.on('mood', (_e, d) => f(d)),
  onView: (f) => ipcRenderer.on('view', (_e, d) => f(d)),
  getCfg: () => ipcRenderer.invoke('cfg:get'),
  setCfg: (c) => ipcRenderer.invoke('cfg:set', c),
  toggle: () => ipcRenderer.send('blobby:toggle'),
  closePanel: () => ipcRenderer.send('panel:close'),
  ignore: (b) => ipcRenderer.send('win:ignore', b),
  moveBy: (dx, dy) => ipcRenderer.send('win:moveBy', dx, dy),
  openMail: (u) => ipcRenderer.send('open:mail', u),
  minimize: () => ipcRenderer.send('win:minimize'),
  quit: () => ipcRenderer.send('win:quit')
});
