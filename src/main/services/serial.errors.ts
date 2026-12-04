export function formatSerialError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)

  if (/ENOENT|no such file or directory|file not found|cannot find the file/i.test(message)) {
    return 'Устройство не найдено. Проверьте путь к порту.'
  }

  if (/EACCES|EPERM|permission denied|access denied|access is denied/i.test(message)) {
    return 'Нет доступа к порту. Проверьте права доступа или не занят ли порт.'
  }

  if (/EBUSY|resource busy|cannot lock port|sharing violation/i.test(message)) {
    return 'Порт занят другим приложением.'
  }

  if (/EIO|i\/o error|disconnected|ENODEV/i.test(message)) {
    return 'Потеряно соединение с устройством или произошла ошибка ввода-вывода.'
  }

  switch (message) {
    case 'Invalid serial configuration':
      return 'Некорректная конфигурация порта.'

    case 'Invalid port path':
      return 'Некорректный путь к порту.'

    case 'Invalid baud rate':
      return 'Некорректная скорость передачи.'

    case 'Invalid message':
      return 'Сообщение пустое или превышает допустимый размер.'

    case 'Serial port is not closed':
      return 'Порт уже открыт или выполняется подключение.'

    case 'Serial port is not open':
      return 'Порт не открыт.'

    case 'Serial port is busy':
      return 'Дождитесь завершения текущей операции.'

    case 'Serial port service is shutting down':
      return 'Приложение завершает работу.'

    case 'Serial port closed during transmission':
      return 'Соединение закрыто во время отправки.'

    default:
      return `Не удалось выполнить операцию с последовательным портом: ${message}`
  }
}
