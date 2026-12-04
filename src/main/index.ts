import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'

import { SerialPortService } from './services/serial-port.service'
import { registerSerialHandlers } from './ipc/serial.handlers'
import { SERIAL_CHANNELS } from '../shared/ipc.channels'
import { formatSerialError } from './services/serial.errors'

const SHUTDOWN_TIMEOUT_MS = 3000

let mainWindow: BrowserWindow | null = null
let isQuitting = false
let canQuit = false

function sendToRenderer<T>(channel: string, data: T): void {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send(channel, data)
  }
}

const serialService = new SerialPortService({
  onData: (data) => sendToRenderer(SERIAL_CHANNELS.DATA, data),

  onStateChange: (state) => sendToRenderer(SERIAL_CHANNELS.STATE_CHANGED, state),

  onError: (message) => {
    console.error('[serial:error]', message)
    sendToRenderer(SERIAL_CHANNELS.ERROR, formatSerialError(message))
  }
})

function createWindow(): void {
  const window = new BrowserWindow({
    width: 900,
    height: 650,
    minWidth: 640,
    minHeight: 480,
    backgroundColor: '#202329',
    show: false,
    autoHideMenuBar: true,
    title: 'Тестовый терминал',

    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainWindow = window

  window.once('ready-to-show', () => {
    window.show()
  })

  window.on('closed', () => {
    if (mainWindow === window) {
      mainWindow = null
    }
  })

  window.webContents.setWindowOpenHandler(() => {
    return { action: 'deny' }
  })

  window.webContents.on('will-navigate', (event) => {
    event.preventDefault()
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.serialterminal.app')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  registerSerialHandlers(serialService, () => mainWindow)

  createWindow()

  app.on('activate', () => {
    if (!isQuitting && BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  app.quit()
})

app.on('before-quit', (event) => {
  if (canQuit) return

  event.preventDefault()

  if (isQuitting) return

  isQuitting = true

  const timeout = setTimeout(() => {
    console.error('Serial port cleanup timed out')
    app.exit(1)
  }, SHUTDOWN_TIMEOUT_MS)

  const cleanup = async (): Promise<void> => {
    try {
      await serialService.dispose()
    } catch (error) {
      console.error('Serial port cleanup failed:', error)
    } finally {
      clearTimeout(timeout)
      canQuit = true
      app.quit()
    }
  }

  void cleanup()
})
