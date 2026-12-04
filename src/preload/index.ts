import { contextBridge, ipcRenderer } from 'electron'

import { SERIAL_CHANNELS } from '../shared/ipc.channels'
import type { IpcResult, SerialAPI } from '../shared/serial.types'

async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const result: IpcResult<T> = await ipcRenderer.invoke(channel, ...args)

  if (!result.ok) {
    throw new Error(result.error)
  }

  return result.data
}

function subscribe<T>(channel: string, callback: (data: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, data: T): void => {
    callback(data)
  }

  ipcRenderer.on(channel, listener)

  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const serialAPI: SerialAPI = {
  list: () => invoke(SERIAL_CHANNELS.LIST),

  open: (config) => invoke(SERIAL_CHANNELS.OPEN, config),

  close: () => invoke(SERIAL_CHANNELS.CLOSE),

  send: (data) => invoke(SERIAL_CHANNELS.SEND, data),

  getState: () => invoke(SERIAL_CHANNELS.GET_STATE),

  onData: (callback) => subscribe(SERIAL_CHANNELS.DATA, callback),

  onStateChange: (callback) => subscribe(SERIAL_CHANNELS.STATE_CHANGED, callback),

  onError: (callback) => subscribe(SERIAL_CHANNELS.ERROR, callback)
}

contextBridge.exposeInMainWorld('serial', serialAPI)
