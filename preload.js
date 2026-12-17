const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('dnaApp', { quit: () => ipcRenderer.send('dna-quit'), fullscreen: on => ipcRenderer.send('dna-fullscreen', on) });
