/** Optional presets for createInput or an equivalent host. Omit rail
 * actions in free skate. No listeners or controller polling on import. */
export const skateBindings = {
  flip: ['KeyF'],
  spinLeft: ['KeyZ'],
  spinRight: ['KeyX'],
} as const
export const railBindings = { ...skateBindings, grind: ['KeyG'], exitRail: ['KeyE'] } as const
export const skateTouch = {
  jump: 'Ollie',
  sprint: 'Tuck',
  flip: 'Flip',
  spinLeft: '↶',
  spinRight: '↷',
} as const

/** Standard-mapped pad in the browser. Use label order for button prompts,
 * independent of the player's chosen input device or gamepad ID string. */
export const skatePrompts = {
  PS5: { jump: '×', exitRail: '○', flip: '□', grind: '△', spinLeft: 'L1', spinRight: 'R1' },
  Xbox: { jump: 'A', exitRail: 'B', flip: 'X', grind: 'Y', spinLeft: 'LB', spinRight: 'RB' },
} as const
