const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronBridge', {
  toggleMascot: () => ipcRenderer.send('toggle-mascot'),
  isElectron: true,
})

// Webhook 通知をメインプロセスに転送
window.addEventListener('webhook-notification', () => {
  ipcRenderer.send('webhook-notification')
})

// 受信トレイの未読数をメインプロセスへ転送
window.addEventListener('update-unread', (e) => {
  ipcRenderer.send('update-unread', e.detail)
})

// カスタムメッセージをメインプロセスへ転送
window.addEventListener('mascot-messages', (e) => {
  ipcRenderer.send('mascot-messages', e.detail)
})

// マスコット設定をメインプロセスへ転送
window.addEventListener('mascot-config', (e) => {
  ipcRenderer.send('mascot-config', e.detail)
})
