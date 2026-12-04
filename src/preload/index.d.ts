import type { SerialAPI } from '../shared/serial.types'

declare global {
  interface Window {
    serial: SerialAPI
  }
}
