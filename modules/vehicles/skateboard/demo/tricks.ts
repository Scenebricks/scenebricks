import type { createSkateboard } from '../index'

type Board = ReturnType<typeof createSkateboard>['state']

export function trickLabel(board: Board, phase: 'queued' | 'active' | 'landed') {
  const degrees = board.spin[phase]
  const flip = board.air[phase] ?? ''
  if (!degrees) return flip
  return (degrees > 0 ? '↷ ' : '↶ ') + Math.abs(degrees) + '°' + (flip ? ' ' + flip : '')
}

export function trickStats({ air, spin }: Board) {
  return {
    flip: air.active,
    queuedFlip: air.queued,
    landedFlip: air.landed,
    flips: air.count,
    spin: spin.active,
    queuedSpin: spin.queued,
    landedSpin: spin.landed,
    spins: spin.count,
    switched: spin.switched,
    spinYaw: +spin.yaw.toFixed(3),
  }
}
