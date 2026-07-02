const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronBridge', {
  toggleMascot: () => ipcRenderer.send('toggle-mascot'),
  isElectron: true,
})
