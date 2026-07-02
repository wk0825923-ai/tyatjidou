const { app, BrowserWindow, ipcMain, Menu, screen } = require('electron')
const path = require('path')

const CHAT_URL = 'https://my-app-five-henna-79.vercel.app'
const SUPABASE_URL = 'https://jfalipljqvuzigmxzeoy.supabase.co'
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpmYWxpcGxqcXZ1emlnbXh6ZW95Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI4MDc2ODcsImV4cCI6MjA5ODM4MzY4N30.Wqw8W3LBJetv0edidP8QJNuuQh0-sRjPgB9kXKmcvjA'

const WIN_W = 200
const WIN_H = 280

let mascotWin = null
let chatWin   = null
let unreadCount = 0
let isPinned = false

function createMascot() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize

  mascotWin = new BrowserWindow({
    width: WIN_W,
    height: WIN_H,
    x: width  - WIN_W - 20,
    y: height - WIN_H,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
    },
  })

  mascotWin.loadFile(path.join(__dirname, 'mascot.html'))
  mascotWin.setAlwaysOnTop(true, 'screen-saver')
  mascotWin.setIgnoreMouseEvents(true, { forward: true })
}

function openChat() {
  unreadCount = 0
  mascotWin?.webContents.send('unread', 0)

  if (chatWin && !chatWin.isDestroyed()) {
    if (chatWin.isMinimized()) chatWin.restore()
    chatWin.show(); chatWin.focus()
    return
  }
  const { width, height } = screen.getPrimaryDisplay().workAreaSize
  chatWin = new BrowserWindow({
    width: Math.min(1200, width),
    height: Math.min(900, height),
    title: 'Loku AIアシスタント',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      preload: path.join(__dirname, 'chat-preload.js'),
    },
  })
  chatWin.maximize()
  chatWin.loadURL(CHAT_URL)
  chatWin.once('ready-to-show', () => { chatWin.show(); chatWin.focus() })
  chatWin.on('closed', () => { chatWin = null })
}

async function fetchUnread() {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/loku_friends?select=unread_count`,
      { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
    )
    const data = await res.json()
    const total = (data || []).reduce((sum, f) => sum + (f.unread_count || 0), 0)
    if (total !== unreadCount) {
      unreadCount = total
      mascotWin?.webContents.send('unread', unreadCount)
    }
  } catch {}
}

ipcMain.on('open-chat', () => openChat())

ipcMain.on('toggle-mascot', () => {
  if (!mascotWin || mascotWin.isDestroyed()) {
    createMascot()
  } else if (mascotWin.isVisible()) {
    mascotWin.hide()
  } else {
    mascotWin.show()
  }
})

ipcMain.on('show-context-menu', () => {
  const menu = Menu.buildFromTemplate([
    { label: 'チャットを開く', click: () => openChat() },
    { type: 'separator' },
    {
      label: isPinned ? '固定を解除する' : '固定する',
      click: () => {
        isPinned = !isPinned
        mascotWin?.webContents.send('set-pinned', isPinned)
      }
    },
    { type: 'separator' },
    { label: '終了', click: () => app.quit() },
  ])
  menu.popup({ window: mascotWin })
})

ipcMain.on('set-ignore-mouse', (_, ignore) => {
  mascotWin?.setIgnoreMouseEvents(ignore, { forward: true })
})

// ウィンドウ位置をレンダラーから直接制御
ipcMain.on('move-window', (_, { x, y }) => {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize
  const cx = Math.max(0, Math.min(Math.round(x), width  - WIN_W))
  const cy = Math.max(0, Math.min(Math.round(y), height - WIN_H))
  mascotWin?.setPosition(cx, cy)
})

// 画面サイズをレンダラーに返す
ipcMain.on('get-screen-size', (event) => {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize
  event.returnValue = { width, height, winW: WIN_W, winH: WIN_H }
})

app.whenReady().then(() => {
  createMascot()
  fetchUnread()
  setInterval(fetchUnread, 15000)
})

app.on('window-all-closed', (e) => e.preventDefault())
