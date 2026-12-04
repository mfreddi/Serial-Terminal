import { useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, UIEvent } from 'react'

import { useSerialPort } from '../hooks/useSerialPort'
import type { SerialStatus } from '../../../shared/serial.types'

const BAUD_RATES = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400]

const SCROLL_THRESHOLD = 16

const LINE_ENDINGS = {
  none: '',
  lf: '\n',
  cr: '\r',
  crlf: '\r\n'
} as const

type LineEnding = keyof typeof LINE_ENDINGS

const STATUS_LABELS: Record<SerialStatus, string> = {
  closed: 'Отключён',
  opening: 'Подключение...',
  open: 'Подключён',
  closing: 'Отключение...'
}

export function SerialTerminal(): React.JSX.Element {
  const {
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
  } = useSerialPort()

  const [path, setPath] = useState('')
  const [baudRate, setBaudRate] = useState(9600)
  const [message, setMessage] = useState('')
  const [lineEnding, setLineEnding] = useState<LineEnding>('lf')

  const outputRef = useRef<HTMLTextAreaElement>(null)
  const autoScrollRef = useRef(true)

  const isOpen = state.status === 'open'
  const isClosed = state.status === 'closed'
  const isBusy = !isOpen && !isClosed

  const activePath = state.config?.path ?? path
  const activeBaudRate = state.config?.baudRate ?? baudRate

  useLayoutEffect(() => {
    const output = outputRef.current

    if (output && autoScrollRef.current) {
      output.scrollTop = output.scrollHeight
    }
  }, [receivedData])

  function handleOutputScroll(event: UIEvent<HTMLTextAreaElement>): void {
    const { scrollHeight, scrollTop, clientHeight } = event.currentTarget

    const distanceFromBottom = scrollHeight - scrollTop - clientHeight

    autoScrollRef.current = distanceFromBottom <= SCROLL_THRESHOLD
  }

  function handleClearOutput(): void {
    autoScrollRef.current = true
    clearReceivedData()
  }

  async function handleConnection(): Promise<void> {
    if (isOpen) {
      await close()
    } else if (isClosed && path.trim()) {
      await open({
        path: path.trim(),
        baudRate
      })
    }
  }

  async function handleSend(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()

    if (!isOpen || isSending || !message.length) {
      return
    }

    const success = await send(message + LINE_ENDINGS[lineEnding])

    if (success) {
      setMessage('')
    }
  }

  return (
    <main className="terminal">
      <header className="terminal-header">
        <div>
          <h1>COM-терминал</h1>
          <p>Последовательный интерфейс</p>
        </div>

        <div className={`connection-status status-${state.status}`} role="status">
          <span className="status-dot" />
          {STATUS_LABELS[state.status]}
        </div>
      </header>

      <section className="connection-panel" aria-label="Настройки подключения">
        <label className="field port-field">
          <span>Порт</span>

          <input
            list="serial-devices"
            value={activePath}
            onChange={(event) => setPath(event.target.value)}
            placeholder="COM3 или /dev/ttyUSB0"
            disabled={!isClosed}
            autoComplete="off"
            spellCheck={false}
          />

          <datalist id="serial-devices">
            {devices.map((device) => (
              <option key={device.path} value={device.path} label={device.manufacturer} />
            ))}
          </datalist>
        </label>

        <button
          type="button"
          className="button button-secondary"
          onClick={() => void refreshDevices()}
          disabled={isLoadingDevices || !isClosed}
          title="Обновить список портов"
        >
          {isLoadingDevices ? 'Поиск...' : 'Обновить'}
        </button>

        <label className="field baud-field">
          <span>Скорость, бод</span>

          <select
            value={activeBaudRate}
            onChange={(event) => setBaudRate(Number(event.target.value))}
            disabled={!isClosed}
          >
            {BAUD_RATES.map((rate) => (
              <option key={rate} value={rate}>
                {rate}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className={`button ${isOpen ? 'button-danger' : 'button-primary'}`}
          onClick={() => void handleConnection()}
          disabled={isBusy || isSending || (isClosed && !path.trim())}
        >
          {isOpen || state.status === 'closing' ? 'Закрыть' : 'Открыть'}
        </button>
      </section>

      <div className="scan-status" role="status">
        {isLoadingDevices
          ? 'Поиск последовательных портов...'
          : lastScanAt
            ? `Найдено портов: ${devices.length} · Обновлено в ${lastScanAt.toLocaleTimeString('ru-RU')}`
            : 'Список портов не загружен'}
      </div>

      {error && (
        <div className="error-panel" role="alert">
          <span>{error}</span>

          <button type="button" onClick={clearError} aria-label="Закрыть сообщение об ошибке">
            ×
          </button>
        </div>
      )}

      <section className="receive-panel">
        <div className="section-header">
          <label htmlFor="received-data">Полученные данные</label>

          <button
            type="button"
            className="button button-secondary"
            onClick={handleClearOutput}
            disabled={!receivedData}
          >
            Очистить
          </button>
        </div>

        <textarea
          id="received-data"
          ref={outputRef}
          className="terminal-output"
          value={receivedData}
          onScroll={handleOutputScroll}
          readOnly
          spellCheck={false}
          placeholder="Ожидание входящих данных..."
        />
      </section>

      <form className="send-panel" onSubmit={(event) => void handleSend(event)}>
        <label className="field message-field">
          <span>Отправляемые данные</span>

          <input
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Введите сообщение"
            disabled={!isOpen || isSending}
            autoComplete="off"
            spellCheck={false}
          />
        </label>

        <label className="field ending-field">
          <span>Конец строки</span>

          <select
            value={lineEnding}
            onChange={(event) => setLineEnding(event.target.value as LineEnding)}
            disabled={isSending}
          >
            <option value="none">Без окончания</option>
            <option value="lf">LF (\n)</option>
            <option value="cr">CR (\r)</option>
            <option value="crlf">CRLF (\r\n)</option>
          </select>
        </label>

        <button
          type="submit"
          className="button button-primary"
          disabled={!isOpen || isSending || !message.length}
        >
          {isSending ? 'Отправка...' : 'Отправить'}
        </button>
      </form>

      <footer className="terminal-footer">
        {isOpen && state.config
          ? `${state.config.path} · ${state.config.baudRate} бод`
          : 'Нет активного подключения'}

        <span>8N1 · UTF-8</span>
      </footer>
    </main>
  )
}
