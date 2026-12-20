/** Clockwise degrees from the travel heading, looking down from above. */
export type Spin = -360 | -180 | 180 | 360
export const defaults = { duration: 0.62, landingLead: 0.04, inputWindow: 0.2 }
export type SpinSettings = typeof defaults
const limits = { duration: [0.3, 1], landingLead: [0, 0.1], inputWindow: [0, 0.3] }
const rad = Math.PI / 180

/** One yaw channel per rider. The host supplies flight time and contact.
 * Keep physics, steering and the chase camera in the travel frame. */
export function createAirSpin(options: Partial<SpinSettings> = {}) {
  const state = {
    queued: null as Spin | null,
    active: null as Spin | null,
    landed: null as Spin | null,
    yaw: 0,
    progress: 0,
    switched: false,
    count: 0,
  }
  let config = { ...defaults }
  let flying = false,
    disposed = false
  let start = 0,
    origin = 0,
    elapsed = 0,
    remaining = 0,
    fraction = 0
  function check() {
    if (disposed) throw Error('Air Spin disposed')
  }
  function time(seconds: number) {
    check()
    if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Expected nonnegative seconds')
  }
  function configure(patch: Partial<SpinSettings>) {
    check()
    for (const [key, value] of Object.entries(patch)) {
      if (!Object.hasOwn(limits, key)) throw RangeError('Unknown spin setting: ' + key)
      const [min, max] = limits[key as keyof SpinSettings]
      if (!Number.isFinite(value) || value < min || value > max) throw RangeError('Invalid ' + key)
    }
    config = { ...config, ...patch }
  }
  function select(degrees: Spin | null) {
    check()
    if (degrees !== null && ![-360, -180, 180, 360].includes(degrees))
      throw RangeError('Select a signed 180 or 360, or null to clear')
    if (!flying) {
      state.queued = degrees
      return true
    }
    if (!degrees || elapsed > config.inputWindow || remaining < 0.16) return false
    // A second shoulder tap can extend an in-progress 180 without
    // reversing or snapping the pose. Ignore other changes in flight.
    if (state.active && degrees !== state.active * 2) return false
    origin = state.yaw
    fraction = 0
    state.active = degrees
    state.progress = Math.abs((origin - start) / (degrees * rad))
    return true
  }
  function tap(presses: -2 | -1 | 1 | 2) {
    check()
    if (![-2, -1, 1, 2].includes(presses)) throw RangeError('Expected one or two signed presses')
    const next = Math.sign(presses) * 180
    const current = state.active ?? state.queued
    if (Math.abs(presses) === 2 || current === next) return select((next * 2) as Spin)
    return select(current === next * 2 ? null : (next as Spin))
  }
  function launch(flightSeconds: number) {
    time(flightSeconds)
    if (flying) throw Error('Land or reset before another takeoff')
    flying = true
    start = origin = state.yaw
    elapsed = fraction = 0
    remaining = Math.min(config.duration, flightSeconds - config.landingLead)
    state.landed = null
    const choice = state.queued
    state.queued = null
    if (choice) select(choice)
  }
  function anticipate(secondsToContact: number) {
    time(secondsToContact)
    // A raised support can shorten the remaining arc. Never rewind it.
    if (flying) remaining = Math.min(remaining, secondsToContact - config.landingLead)
  }
  function advance(seconds: number) {
    time(seconds)
    if (!flying || !seconds) return state
    elapsed += seconds
    if (state.active && fraction < 1) {
      fraction += (1 - fraction) * (seconds / Math.max(seconds, remaining))
      const t = fraction
      const ease = t * (0.36 + 0.64 * t * (3 - 2 * t))
      const angle = state.active * rad
      state.yaw = origin + (start + angle - origin) * ease
      state.progress = Math.min(1, Math.abs((state.yaw - start) / angle))
    }
    remaining -= seconds
    return state
  }
  function land() {
    check()
    const choice = state.active
    if (choice && state.progress >= 0.97) {
      state.yaw = start + choice * rad
      if (Math.abs(choice) === 180) state.switched = !state.switched
      state.landed = choice
      state.count++
    } else if (flying) state.yaw = start
    flying = false
    state.progress = 0
    state.queued = state.active = null
    return state
  }
  function reset() {
    check()
    flying = false
    state.queued = state.active = state.landed = null
    state.yaw = state.progress = state.count = 0
    state.switched = false
  }
  configure(options)
  return {
    state,
    configure,
    select,
    tap,
    launch,
    anticipate,
    advance,
    land,
    reset,
    dispose() {
      disposed = true
    },
  }
}
