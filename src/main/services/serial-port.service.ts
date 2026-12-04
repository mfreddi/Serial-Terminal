import { SerialPort } from 'serialport'
import { StringDecoder } from 'node:string_decoder'

import type {
  SerialConfig,
  SerialDevice,
  SerialState,
  SerialServiceEvents
} from '../../shared/serial.types'

export class SerialPortService {
  private port: SerialPort | null = null
  private transition: Promise<void> | null = null
  private disposed = false

  private state: SerialState = {
    status: 'closed',
    config: null
  }

  constructor(private readonly events: SerialServiceEvents) {}

  private assertActive(): void {
    if (this.disposed) {
      throw new Error('Serial port service is shutting down')
    }
  }

  getState(): SerialState {
    return {
      status: this.state.status,
      config: this.state.config ? { ...this.state.config } : null
    }
  }

  private setState(state: SerialState): void {
    this.state = state
    this.events.onStateChange(this.getState())
  }

  async list(): Promise<SerialDevice[]> {
    this.assertActive()

    const ports = await SerialPort.list()

    return ports.map(({ path, manufacturer, serialNumber }) => ({
      path,
      manufacturer,
      serialNumber
    }))
  }

  async open(config: SerialConfig): Promise<void> {
    this.assertActive()

    if (this.state.status !== 'closed') {
      throw new Error('Serial port is not closed')
    }

    const port = new SerialPort({
      path: config.path,
      baudRate: config.baudRate,
      dataBits: 8,
      stopBits: 1,
      parity: 'none',
      autoOpen: false
    })

    const decoder = new StringDecoder('utf8')

    this.port = port

    port.on('data', (data: Buffer) => {
      if (this.port !== port) return

      const text = decoder.write(data)

      if (text) {
        this.events.onData(text)
      }
    })

    port.on('error', (error) => {
      if (this.port === port) {
        this.events.onError(error.message)
      }
    })

    port.on('close', (error) => {
      if (this.port !== port) return

      const remaining = decoder.end()

      if (remaining) {
        this.events.onData(remaining)
      }

      this.port = null

      this.setState({
        status: 'closed',
        config: null
      })

      if (error) {
        this.events.onError(error.message)
      }
    })

    this.setState({
      status: 'opening',
      config: { ...config }
    })

    const operation = new Promise<void>((resolve, reject) => {
      port.open((error) => {
        if (error) reject(error)
        else resolve()
      })
    })

    this.transition = operation

    try {
      await operation

      if (this.port !== port || !port.isOpen) {
        throw new Error('Serial port disconnected during opening')
      }

      this.setState({
        status: 'open',
        config: { ...config }
      })
    } catch (error) {
      if (this.port === port) {
        this.port = null

        this.setState({
          status: 'closed',
          config: null
        })
      }

      throw error
    } finally {
      if (this.transition === operation) {
        this.transition = null
      }
    }
  }

  async close(): Promise<void> {
    this.assertActive()
    await this.closePort()
  }

  private async closePort(): Promise<void> {
    const port = this.port

    if (this.state.status === 'closed') return

    if (!port || this.state.status !== 'open') {
      throw new Error('Serial port is busy')
    }

    this.setState({
      ...this.state,
      status: 'closing'
    })

    const operation = new Promise<void>((resolve, reject) => {
      port.close((error) => {
        if (error) reject(error)
        else resolve()
      })
    })

    this.transition = operation

    try {
      await operation
    } catch (error) {
      if (this.port === port) {
        if (port.isOpen) {
          this.setState({
            ...this.state,
            status: 'open'
          })
        } else {
          this.port = null

          this.setState({
            status: 'closed',
            config: null
          })
        }
      }

      throw error
    } finally {
      if (this.transition === operation) {
        this.transition = null
      }
    }
  }

  async send(data: string): Promise<void> {
    this.assertActive()

    const port = this.port

    if (!port?.isOpen || this.state.status !== 'open') {
      throw new Error('Serial port is not open')
    }

    return new Promise<void>((resolve, reject) => {
      let settled = false

      const finish = (error?: Error | null): void => {
        if (settled) return

        settled = true

        port.removeListener('close', onClose)
        port.removeListener('error', onError)

        if (error) reject(error)
        else resolve()
      }

      const onClose = (error?: Error): void => {
        finish(error ?? new Error('Serial port closed during transmission'))
      }

      const onError = (error: Error): void => {
        finish(error)
      }

      port.once('close', onClose)
      port.once('error', onError)

      try {
        port.write(data, 'utf8', (error) => {
          if (settled) return

          if (error) {
            finish(error)
            return
          }

          if (this.port !== port || !port.isOpen) {
            finish(new Error('Serial port disconnected during transmission'))
            return
          }

          try {
            port.drain(finish)
          } catch (error) {
            finish(error instanceof Error ? error : new Error(String(error)))
          }
        })
      } catch (error) {
        finish(error instanceof Error ? error : new Error(String(error)))
      }
    })
  }

  async dispose(): Promise<void> {
    this.disposed = true

    if (this.transition) {
      try {
        await this.transition
      } catch {
        // The original operation handles its own error.
      }
    }

    if (this.port?.isOpen) {
      await this.closePort()
    }
  }
}
