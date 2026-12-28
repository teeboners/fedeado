const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lol', {
  // Electron antepone «Error invoking remote method…»: se deja solo el motivo.
  pedir: (que, dato) => ipcRenderer.invoke('pedir', que, dato).catch(e => { throw new Error(e.message.replace(/^Error invoking remote method 'pedir': (\w*Error: )?/, '')); }),
  alCambiar: f => ipcRenderer.on('vista', (_, v) => f(v)),
});
