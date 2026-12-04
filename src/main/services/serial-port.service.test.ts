import { EventEmitter } from 'node:events'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SerialPortService } from './serial-port.service'
import type { SerialConfig } from '../../shared/serial.types'

type Callback = (error?: Error | null) => void

const { ports } = vi.hoisted(() => ({
  ports: [] as MockSerialPort[]
}))

class MockSerialPort extends EventEmitter {
  isOpen = false

  openCallback: Callback | null = null
  closeCallback: Callback | null = null
  writeCallback: Callback | null = null
  drainCallback: Callback | null = null

  constructor() {
    super()
    ports.push(this)
  }

  open = vi.fn((callback: Callback): void => {
    this.openCallback = callback
  })

  close = vi.fn((callback: Callback): void => {
    this.closeCallback = callback
  })

  write = vi.fn((_data: string, _encoding: string, callback: Callback): void => {
    this.writeCallback = callback
  })

  drain = vi.fn((callback: Callback): void => {
    this.drainCallback = callback
  })

  completeOpen(error?: Error): void {
    if (!error) {
      this.isOpen = true
      this.emit('open')
    }

    this.openCallback?.(error)
  }

  completeClose(): void {
    this.isOpen = false
    this.emit('close')
    this.closeCallback?.()
  }

  disconnect(error = new Error('Device disconnected')): void {
    this.isOpen = false
    this.emit('close', error)
  }
}

vi.mock('serialport', () => ({
  SerialPort: class {
    constructor() {
      return new MockSerialPort()
    }
  }
}))

const CONFIG: SerialConfig = {
  path: '/dev/test-port',
  baudRate: 9600
}

describe('SerialPortService', () => {
  let service: SerialPortService

  const events = {
    onData: vi.fn(),
    onStateChange: vi.fn(),
    onError: vi.fn()
  }

  function currentPort(): MockSerialPort {
    const port = ports[ports.length - 1]

    if (!port) {
      throw new Error('No mock serial port created')
    }

    return port
  }

  async function connect(): Promise<MockSerialPort> {
    const opening = service.open(CONFIG)
    const port = currentPort()

    port.completeOpen()
    await opening

    return port
  }

  beforeEach(() => {
    ports.length = 0
    vi.clearAllMocks()

    service = new SerialPortService(events)
  })

  it('opens a serial port', async () => {
    const opening = service.open(CONFIG)

    expect(service.getState().status).toBe('opening')

    currentPort().completeOpen()
    await opening

    expect(service.getState()).toEqual({
      status: 'open',
      config: CONFIG
    })
  })

  it('restores closed state when opening fails', async () => {
    const opening = service.open(CONFIG)
    const assertion = expect(opening).rejects.toThrow('Cannot open port')

    currentPort().completeOpen(new Error('Cannot open port'))

    await assertion

    expect(service.getState()).toEqual({
      status: 'closed',
      config: null
    })
  })

  it('closes an open serial port', async () => {
    const port = await connect()

    const closing = service.close()

    expect(service.getState().status).toBe('closing')

    port.completeClose()
    await closing

    expect(service.getState().status).toBe('closed')
  })

  it('writes and drains outgoing data', async () => {
    const port = await connect()

    const sending = service.send('Hello\n')

    expect(port.write).toHaveBeenCalledWith('Hello\n', 'utf8', expect.any(Function))

    expect(port.drain).not.toHaveBeenCalled()

    port.writeCallback?.()

    expect(port.drain).toHaveBeenCalledOnce()

    port.drainCallback?.()

    await expect(sending).resolves.toBeUndefined()
  })

  it('disposes while opening fails without waiting for an event', async () => {
    const opening = service.open(CONFIG)
    const assertion = expect(opening).rejects.toThrow('Cannot open port')

    const disposing = service.dispose()

    currentPort().completeOpen(new Error('Cannot open port'))

    await assertion
    await expect(disposing).resolves.toBeUndefined()

    expect(service.getState().status).toBe('closed')
  })

  it('closes the port when disposed during successful opening', async () => {
    const opening = service.open(CONFIG)
    const port = currentPort()

    const disposing = service.dispose()

    port.completeOpen()

    await opening

    expect(port.close).toHaveBeenCalledOnce()

    port.completeClose()

    await disposing

    expect(service.getState().status).toBe('closed')
  })

  it('rejects sending when disconnected before drain', async () => {
    const port = await connect()

    const sending = service.send('Hello')
    const assertion = expect(sending).rejects.toThrow('Device disconnected')

    port.disconnect()

    // A delayed write callback must not start drain.
    port.writeCallback?.()

    await assertion

    expect(port.drain).not.toHaveBeenCalled()
    expect(service.getState().status).toBe('closed')
  })

  it('rejects sending when the port closes during drain', async () => {
    const port = await connect()

    const sending = service.send('Hello')
    const assertion = expect(sending).rejects.toThrow('Device disconnected')

    port.writeCallback?.()

    expect(port.drain).toHaveBeenCalledOnce()

    port.disconnect()

    await assertion

    // A delayed drain callback must have no effect.
    port.drainCallback?.()

    expect(service.getState().status).toBe('closed')
  })

  it('allows reconnecting after a disconnection', async () => {
    const previousPort = await connect()

    previousPort.disconnect()

    const nextPort = await connect()

    expect(nextPort).not.toBe(previousPort)
    expect(service.getState().status).toBe('open')
  })

  it('rejects new operations after disposal', async () => {
    await service.dispose()

    await expect(service.open(CONFIG)).rejects.toThrow('shutting down')

    await expect(service.close()).rejects.toThrow('shutting down')

    await expect(service.send('Hello')).rejects.toThrow('shutting down')

    await expect(service.list()).rejects.toThrow('shutting down')
  })

  it('reports the reason for an unexpected disconnection', async () => {
    const port = await connect()

    port.disconnect(new Error('Device disconnected'))

    expect(events.onError).toHaveBeenCalledWith('Device disconnected')

    expect(service.getState().status).toBe('closed')
  })

  it('decodes UTF-8 characters split across incoming chunks', async () => {
    const port = await connect()
    const bytes = Buffer.from('Я', 'utf8')

    port.emit('data', bytes.subarray(0, 1))

    expect(events.onData).not.toHaveBeenCalled()

    port.emit('data', bytes.subarray(1))

    expect(events.onData).toHaveBeenCalledExactlyOnceWith('Я')
  })

  it('removes temporary listeners after successful sending', async () => {
    const port = await connect()

    const closeListeners = port.listenerCount('close')
    const errorListeners = port.listenerCount('error')

    const sending = service.send('Hello')

    expect(port.listenerCount('close')).toBe(closeListeners + 1)
    expect(port.listenerCount('error')).toBe(errorListeners + 1)

    port.writeCallback?.()
    port.drainCallback?.()

    await sending

    expect(port.listenerCount('close')).toBe(closeListeners)
    expect(port.listenerCount('error')).toBe(errorListeners)
  })

  it('removes temporary listeners after failed sending', async () => {
    const port = await connect()

    const closeListeners = port.listenerCount('close')
    const errorListeners = port.listenerCount('error')

    const sending = service.send('Hello')
    const assertion = expect(sending).rejects.toThrow('Write failed')

    port.writeCallback?.(new Error('Write failed'))

    await assertion

    expect(port.listenerCount('close')).toBe(closeListeners)
    expect(port.listenerCount('error')).toBe(errorListeners)
    expect(port.drain).not.toHaveBeenCalled()
  })
})
