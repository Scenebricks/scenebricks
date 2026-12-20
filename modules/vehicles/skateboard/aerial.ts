export const aerials = ['Kickflip', 'Heelflip', 'Shove-it'] as const
export type Aerial = (typeof aerials)[number]

export function flipFor(x = 0): Aerial {
  if (!Number.isFinite(x)) throw TypeError('Expected a finite flip direction')
  return x <= -0.4 ? 'Heelflip' : x >= 0.4 ? 'Shove-it' : 'Kickflip'
}

/** A single board owns the trick across ground, rail and free flight.
 * Selection and rotation never change the physical trajectory. */
export function createAerials(
  motion: { aerial?: Aerial; aerialProgress?: number; deckReversed: boolean },
  dt: number,
) {
  const state = {
    queued: null as Aerial | null,
    active: null as Aerial | null,
    landed: null as Aerial | null,
    count: 0,
  }
  let flying = false
  let elapsed = 0,
    remaining = 0,
    progress = 0
  function clear() {
    state.queued = state.active = null
    motion.aerial = motion.aerialProgress = undefined
    flying = false
    elapsed = remaining = progress = 0
  }
  function reset() {
    clear()
    motion.deckReversed = false
    state.landed = null
    state.count = 0
  }
  function start(trick: Aerial) {
    state.active = motion.aerial = trick
    state.queued = null
    motion.aerialProgress = 0
  }
  function select(trick: Aerial) {
    if (!aerials.includes(trick)) throw TypeError('Unknown aerial trick')
    if (!flying) state.queued = trick
    // Accept a slightly late button after release, never on the way down.
    else if (!state.active && elapsed <= 0.2 && remaining >= 0.22) start(trick)
  }
  function launch(seconds: number) {
    flying = true
    state.landed = null
    remaining = Math.min(0.59, seconds)
    if (state.queued) start(state.queued)
  }
  function anticipate(seconds: number) {
    // A raised support shortens the catch window. Only speed up the
    // remaining rotation, so a late Grind press never rewinds the deck.
    if (flying) remaining = Math.min(remaining, seconds)
  }
  function step() {
    if (!flying) return
    elapsed += dt
    if (state.active) {
      progress += (1 - progress) * (dt / Math.max(dt, remaining))
      motion.aerial = state.active
      motion.aerialProgress = progress
    }
    remaining -= dt
  }
  function land() {
    if (state.active && progress >= 0.9) {
      if (state.active === 'Shove-it') motion.deckReversed = !motion.deckReversed
      state.landed = state.active
      state.count++
    }
    clear()
  }
  return { state, select, launch, anticipate, land, step, reset }
}
