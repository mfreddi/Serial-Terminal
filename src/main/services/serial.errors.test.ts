import { describe, expect, it } from 'vitest'

import { formatSerialError } from './serial.errors'

describe('formatSerialError', () => {
  it.each([
    [
      'Error: No such file or directory, cannot open /tmp/serial-a22',
      'Устройство не найдено. Проверьте путь к порту.'
    ],
    ['Access denied', 'Нет доступа к порту. Проверьте права доступа или не занят ли порт.'],
    ['EBUSY: resource busy', 'Порт занят другим приложением.'],
    [
      'EIO: i/o error, write',
      'Потеряно соединение с устройством или произошла ошибка ввода-вывода.'
    ],
    ['Device disconnected', 'Потеряно соединение с устройством или произошла ошибка ввода-вывода.'],
    ['Invalid port path', 'Некорректный путь к порту.'],
    ['Invalid baud rate', 'Некорректная скорость передачи.'],
    ['Serial port is not open', 'Порт не открыт.'],
    [
      'Unexpected native error',
      'Не удалось выполнить операцию с последовательным портом: Unexpected native error'
    ]
  ])('formats "%s"', (message, expected) => {
    expect(formatSerialError(new Error(message))).toBe(expected)
  })

  it('accepts errors received as strings', () => {
    expect(formatSerialError('Serial port is busy')).toBe('Дождитесь завершения текущей операции.')
  })
})
