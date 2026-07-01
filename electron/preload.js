const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('loku', {
  onUnread:       (cb) => ipcRenderer.on('unread', (_, count) => cb(count)),
  onSetPinned:    (cb) => ipcRenderer.on('set-pinned', (_, v) => cb(v)),
  openChat:       () => ipcRenderer.send('open-chat'),
  showMenu:       () => ipcRenderer.send('show-context-menu'),
  setIgnoreMouse: (v) => ipcRenderer.send('set-ignore-mouse', v),
  moveWindow:     (x, y) => ipcRenderer.send('move-window', { x, y }),
  screenSize:     () => ipcRenderer.sendSync('get-screen-size'),
})
