export const SERIAL_CHANNELS = {
  LIST: 'serial:list',
  OPEN: 'serial:open',
  CLOSE: 'serial:close',
  SEND: 'serial:send',
  GET_STATE: 'serial:get-state',

  DATA: 'serial:data',
  STATE_CHANGED: 'serial:state-changed',
  ERROR: 'serial:error'
} as const
