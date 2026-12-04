export type SerialStatus = 'closed' | 'opening' | 'open' | 'closing'

export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: string }

export interface SerialConfig {
  path: string
  baudRate: number
}

export interface SerialDevice {
  path: string
  manufacturer?: string
  serialNumber?: string
}

export interface SerialState {
  status: SerialStatus
  config: SerialConfig | null
}

export interface SerialServiceEvents {
  onData: (data: string) => void
  onStateChange: (state: SerialState) => void
  onError: (message: string) => void
}

export interface SerialAPI {
  list(): Promise<SerialDevice[]>
  open(config: SerialConfig): Promise<void>
  close(): Promise<void>
  send(data: string): Promise<void>
  getState(): Promise<SerialState>

  onData(callback: (data: string) => void): () => void

  onStateChange(callback: (state: SerialState) => void): () => void

  onError(callback: (message: string) => void): () => void
}
