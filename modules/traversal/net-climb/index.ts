/** Local XY grid. The net spans [0,columns] × [0,rows] intervals, with +Z
 * pointing toward the climber. Apply the net's world transform in your host. */
export type Grid = { columns: number; rows: number; spacing: number }
export type Cell = { column: number; row: number }
export type NetInput = { x?: number; up?: number; fast?: boolean; hop?: boolean }
export const defaults = { stepTime: 0.38, lift: 0.14, boost: 1.5, mantleTime: 0.8 }
export type NetSettings = typeof defaults
const ranges = { stepTime: [0.25, 0.75], lift: [0.04, 0.25], boost: [1, 2], mantleTime: [0.5, 1.5] }
const dt = 1 / 120
const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(max, x))
function ease(t: number) {
  const x = clamp(t)
  return x * x * (3 - 2 * x)
}
export type Contact = { x: number; y: number; z: number; planted: boolean }
function contact(): Contact {
  return { x: 0, y: 0, z: 0, planted: true }
}
export function createNetClimb(grid: Grid, start: Cell, settings: Partial<NetSettings> = {}) {
  const { columns, rows, spacing } = grid
  if (
    ![rows, columns].every(Number.isSafeInteger) ||
    columns < 3 ||
    rows < 6 ||
    !Number.isFinite(spacing) ||
    spacing < 0.2 ||
    spacing > 0.5
  )
    throw RangeError('Expected at least 3 × 6 intervals spaced 0.2–0.5 m apart')
  const position = { x: 0, y: 0, z: 0 }
  const contacts = {
    leftHand: contact(),
    rightHand: contact(),
    leftFoot: contact(),
    rightFoot: contact(),
  }
  const state = {
    position,
    contacts,
    mode: 'hold' as 'hold' | 'climb' | 'hop' | 'mantle' | 'deck',
    column: 0,
    row: 0,
    progress: 0,
    steps: 0,
    time: 0,
    lean: 0,
  }
  const limbs = [
    { tip: contacts.leftHand, side: -1, hand: true },
    { tip: contacts.rightHand, side: 1, hand: true },
    { tip: contacts.leftFoot, side: -1, hand: false },
    { tip: contacts.rightFoot, side: 1, hand: false },
  ]
  const top = rows - 3,
    height = rows * spacing
  const spawn = { ...start }
  let config = { ...defaults },
    disposed = false
  let dx = 0,
    dy = 0,
    remainder = 0,
    hopHeld = false,
    entering = true,
    lead = 1
  let queuedHop: { x: number; up: number } | undefined
  function check() {
    if (disposed) throw Error('Net Climb disposed')
  }
  function configure(patch: Partial<NetSettings>) {
    check()
    for (const [key, value] of Object.entries(patch)) {
      if (!Object.hasOwn(ranges, key)) throw RangeError('Unknown setting ' + key)
      const [min, max] = ranges[key as keyof NetSettings]
      if (!Number.isFinite(value) || value < min || value > max) throw RangeError('Invalid ' + key)
    }
    config = { ...config, ...patch }
  }
  function pose() {
    const { column, row, progress: t, mode } = state
    const mantle = mode === 'mantle' || mode === 'deck'
    const m = mode === 'deck' ? 1 : mode === 'mantle' ? (entering ? t : 1 - t) : 0
    const leap = mode === 'hop'
    const air = leap ? Math.sin(t * Math.PI) : 0
    const travel = ease(t)
    state.lean = 0.09 * lead * Math.sin(t * Math.PI * 2) * (leap ? 0 : 1)
    position.x = (column + dx * travel) * spacing + state.lean * 0.5
    // Pull the hips over the lip, plant the leading foot, then stand.
    position.y =
      (row + dy * travel) * spacing +
      0.04 +
      air * 0.24 +
      (3 * spacing + 0.18) * ease(m / 0.55) +
      0.54 * ease((m - 0.66) / 0.34)
    position.z = 0.36 + air * 0.18 - 1.02 * ease((m - 0.42) / 0.52)
    for (const { tip, side, hand } of limbs) {
      // Leave one diagonal pair anchored while the opposite pair transfers.
      // A dyno releases all four, with the hands catching before the feet.
      const first = (hand ? side : -side) === lead
      const phase = leap ? clamp((t - (hand ? 0 : 0.12)) / 0.84) : clamp((t - (first ? 0 : 0.53)) / 0.47)
      const move = ease(phase)
      const raised = Math.sin(phase * Math.PI)
      tip.x = (column + side + dx * move) * spacing
      tip.y = (row + (hand ? 3 : -2) + dy * move) * spacing
      tip.planted = phase === 0 || phase === 1
      tip.z = tip.planted ? 0 : raised * (config.lift + (leap ? 0.12 : 0))
      if (!mantle) continue
      const shift = clamp(
        (m - (hand ? 0.53 : side < 0 ? 0 : 0.075)) / (hand ? 0.47 : side < 0 ? 0.78 : 0.86),
      )
      const step = ease(shift)
      tip.x -= side * (spacing - (hand ? 0.37 : 0.14)) * step
      tip.y = hand
        ? height + (0.67 * step + 0.16 * Math.sin(Math.PI * shift))
        : height - 5 * spacing * (1 - ease(shift / 0.68)) + 0.14 * Math.sin(Math.PI * shift)
      tip.z = hand ? -0.6 * step : 0.18 * Math.sin(shift * Math.PI) - 0.66 * ease((shift - 0.64) / 0.36)
      tip.planted = shift === 0 || (!hand && shift === 1)
    }
  }
  function reset(cell: Cell = spawn) {
    check()
    if (
      !Number.isInteger(cell.row) ||
      !Number.isInteger(cell.column) ||
      cell.row < 2 ||
      cell.row > top ||
      cell.column < 1 ||
      cell.column >= columns
    )
      throw RangeError(
        'Start within the net and keep one column, two lower rows and three upper rows free',
      )
    dx = dy = remainder = 0
    hopHeld = false
    queuedHop = undefined
    lead = 1
    entering = true
    Object.assign(state, {
      column: cell.column,
      row: cell.row,
      steps: 0,
      progress: 0,
      time: 0,
      mode: 'hold',
    })
    pose()
  }
  function tick(x: number, up: number, fast: boolean) {
    state.time += dt
    if (state.mode === 'deck' && up < 0) {
      entering = false
      state.mode = 'mantle'
    }
    if (state.mode === 'hold') {
      const hop = queuedHop
      queuedHop = undefined
      if (hop) {
        x = hop.x
        up = hop.up
      }
      if (state.row === top && up > 0 && !x) {
        entering = true
        state.mode = 'mantle'
      } else {
        const amount = hop ? 2 : 1
        if (hop && !x && !up) up = 1
        dx = clamp(state.column + amount * x, 1, columns - 1) - state.column
        dy = clamp(state.row + amount * up, 2, top) - state.row
        if (!dx && !dy) return
        lead = dx ? Math.sign(dx) : state.steps % 2 === 0 ? 1 : -1
        state.mode = hop ? 'hop' : 'climb'
      }
    }
    if (state.mode === 'deck') return
    const duration =
      state.mode === 'mantle'
        ? config.mantleTime
        : state.mode === 'hop'
          ? 0.54
          : (config.stepTime * Math.hypot(dx, dy)) / (fast ? config.boost : 1)
    state.progress += dt / duration
    if (state.progress >= 1 - 1e-10) {
      if (state.mode === 'mantle') state.mode = entering ? 'deck' : 'hold'
      else {
        state.row += dy
        state.column += dx
        state.steps++
        state.mode = 'hold'
      }
      state.progress = dx = dy = 0
    }
    pose()
  }
  function advance(seconds: number, input: NetInput = {}) {
    check()
    const { x = 0, up = 0 } = input
    if (
      ![x, up, seconds].every(Number.isFinite) ||
      seconds < 0 ||
      [input.fast, input.hop].some((v) => v !== undefined && typeof v !== 'boolean')
    )
      throw TypeError('Invalid climb input')
    const axis = (n: number) => (Math.abs(n) >= 0.32 ? Math.sign(n) : 0)
    if (input.hop && !hopHeld && (state.mode === 'hold' || state.mode === 'climb'))
      queuedHop = { x: axis(x), up: axis(up) }
    hopHeld = !!input.hop
    remainder += Math.min(seconds, 0.25)
    while (remainder + 1e-10 >= dt) {
      tick(axis(x), axis(up), !!input.fast)
      remainder -= dt
    }
    return state
  }
  configure(settings)
  reset()
  return {
    state,
    advance,
    reset,
    configure,
    dispose() {
      disposed = true
    },
  }
}
