import { useCallback, useEffect, useState } from 'react'

import type { SerialConfig, SerialDevice, SerialState } from '../../../shared/serial.types'

const MAX_BUFFER_LENGTH = 100_000

const INITIAL_STATE: SerialState = {
  status: 'closed',
  config: null
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

interface UseSerialPortResult {
  state: SerialState
  devices: SerialDevice[]
  receivedData: string
  error: string | null
  isLoadingDevices: boolean
  isSending: boolean
  lastScanAt: Date | null

  refreshDevices: () => Promise<void>
  open: (config: SerialConfig) => Promise<void>
  close: () => Promise<void>
  send: (data: string) => Promise<boolean>
  clearReceivedData: () => void
  clearError: () => void
}

export function useSerialPort(): UseSerialPortResult {
  const [state, setState] = useState<SerialState>(INITIAL_STATE)
  const [devices, setDevices] = useState<SerialDevice[]>([])
  const [receivedData, setReceivedData] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isLoadingDevices, setIsLoadingDevices] = useState(true)
  const [isSending, setIsSending] = useState(false)
  const [lastScanAt, setLastScanAt] = useState<Date | null>(null)

  const refreshDevices = useCallback(async (): Promise<void> => {
    setIsLoadingDevices(true)
    setError(null)

    try {
      const ports = await window.serial.list()
      setDevices(ports)
      setLastScanAt(new Date())
    } catch (error) {
      setError(getErrorMessage(error))
    } finally {
      setIsLoadingDevices(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    let stateEventReceived = false

    const unsubscribeData = window.serial.onData((data) => {
      setReceivedData((previous) => (previous + data).slice(-MAX_BUFFER_LENGTH))
    })

    const unsubscribeState = window.serial.onStateChange((nextState) => {
      stateEventReceived = true
      setState(nextState)
    })

    const unsubscribeError = window.serial.onError(setError)

    void window.serial
      .getState()
      .then((initialState) => {
        if (active && !stateEventReceived) {
          setState(initialState)
        }
      })
      .catch((error) => {
        if (active) {
          setError(getErrorMessage(error))
        }
      })

    void window.serial
      .list()
      .then((ports) => {
        if (active) {
          setDevices(ports)
          setLastScanAt(new Date())
        }
      })
      .catch((error) => {
        if (active) {
          setError(getErrorMessage(error))
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingDevices(false)
        }
      })

    return () => {
      active = false

      unsubscribeData()
      unsubscribeState()
      unsubscribeError()
    }
  }, [])

  const open = async (config: SerialConfig): Promise<void> => {
    setError(null)

    try {
      await window.serial.open(config)
    } catch (error) {
      setError(getErrorMessage(error))
    }
  }

  const close = async (): Promise<void> => {
    setError(null)

    try {
      await window.serial.close()
    } catch (error) {
      setError(getErrorMessage(error))
    }
  }

  const send = async (data: string): Promise<boolean> => {
    setError(null)
    setIsSending(true)

    try {
      await window.serial.send(data)
      return true
    } catch (error) {
      setError(getErrorMessage(error))
      return false
    } finally {
      setIsSending(false)
    }
  }

  const clearReceivedData = (): void => {
    setReceivedData('')
  }

  const clearError = (): void => {
    setError(null)
  }

  return {
    state,
    devices,
    receivedData,
    error,
    isLoadingDevices,
    isSending,
    lastScanAt,
    refreshDevices,
    open,
    close,
    send,
    clearReceivedData,
    clearError
  }
}
