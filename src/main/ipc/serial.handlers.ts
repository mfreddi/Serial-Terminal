import { ipcMain } from 'electron'
import type { IpcMainInvokeEvent, BrowserWindow } from 'electron'

import { SERIAL_CHANNELS } from '../../shared/ipc.channels'
import type { IpcResult, SerialConfig } from '../../shared/serial.types'
import type { SerialPortService } from '../services/serial-port.service'
import { formatSerialError } from '../services/serial.errors'

function validateConfig(value: unknown): SerialConfig {
  if (typeof value !== 'object' || value === null) {
    throw new Error('Invalid serial configuration')
  }

  const { path, baudRate } = value as Partial<SerialConfig>

  if (typeof path !== 'string' || !path.trim() || path.length > 1024 || path.includes('\0')) {
    throw new Error('Invalid port path')
  }

  if (
    typeof baudRate !== 'number' ||
    !Number.isInteger(baudRate) ||
    baudRate <= 0 ||
    baudRate > 4_000_000
  ) {
    throw new Error('Invalid baud rate')
  }

  return {
    path: path.trim(),
    baudRate
  }
}

async function execute<T>(channel: string, operation: () => T | Promise<T>): Promise<IpcResult<T>> {
  try {
    const data = await operation()

    return {
      ok: true,
      data
    }
  } catch (error) {
    console.error(`[${channel}]`, error)

    return {
      ok: false,
      error: formatSerialError(error)
    }
  }
}

export function registerSerialHandlers(
  service: SerialPortService,
  getWindow: () => BrowserWindow | null
): void {
  function validateSender(event: IpcMainInvokeEvent): void {
    if (event.sender.isDestroyed()) {
      throw new Error('IPC sender is destroyed')
    }

    const window = getWindow()

    if (
      !window ||
      window.isDestroyed() ||
      event.sender !== window.webContents ||
      event.senderFrame !== window.webContents.mainFrame
    ) {
      throw new Error('Unauthorized IPC sender')
    }
  }

  ipcMain.handle(SERIAL_CHANNELS.LIST, (event) => {
    validateSender(event)

    return execute(SERIAL_CHANNELS.LIST, () => service.list())
  })

  ipcMain.handle(SERIAL_CHANNELS.GET_STATE, (event) => {
    validateSender(event)

    return execute(SERIAL_CHANNELS.GET_STATE, () => service.getState())
  })

  ipcMain.handle(SERIAL_CHANNELS.OPEN, (event, config: unknown) => {
    validateSender(event)

    return execute(SERIAL_CHANNELS.OPEN, () => service.open(validateConfig(config)))
  })

  ipcMain.handle(SERIAL_CHANNELS.CLOSE, (event) => {
    validateSender(event)

    return execute(SERIAL_CHANNELS.CLOSE, () => service.close())
  })

  ipcMain.handle(SERIAL_CHANNELS.SEND, (event, data: unknown) => {
    validateSender(event)

    return execute(SERIAL_CHANNELS.SEND, () => {
      if (
        typeof data !== 'string' ||
        data.length === 0 ||
        Buffer.byteLength(data, 'utf8') > 65536
      ) {
        throw new Error('Invalid message')
      }

      return service.send(data)
    })
  })
}
