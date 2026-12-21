import { MathUtils, Vector3 } from 'three'

export type FloorAt = (x: number, z: number) => number
export interface ParachuteInput {
  right?: number
  dive?: number
}
export const defaults = {
  terminalSpeed: 53,
  openingTime: 1.25,
  canopySpeed: 10.8,
  sinkRate: 3.5,
  turnRate: 89,
}
export type ParachuteSettings = typeof defaults
const limits: Record<keyof ParachuteSettings, [number, number]> = {
  terminalSpeed: [40, 70],
  openingTime: [0.7, 2.2],
  canopySpeed: [7, 11.8],
  sinkRate: [2.5, 4],
  turnRate: [45, 135],
}

const dt = 1 / 120
const { clamp, smootherstep } = MathUtils
export const harnessHeight = 1

/** Jump into freefall and deploy on request, or open directly from another controller.
 * Distances in metres, Y up, heading clockwise from -Z. */
export function createParachute(
  floorAt: FloorAt = () => 0,
  canLand: (x: number, z: number) => boolean = () => true,
  options: Partial<ParachuteSettings> = {},
) {
  let config = { ...defaults }
  function configure(patch: Partial<ParachuteSettings>) {
    for (const [key, value] of Object.entries(patch)) {
      if (!Object.hasOwn(limits, key)) throw RangeError('Unknown parachute setting ' + key)
      const [min, max] = limits[key as keyof ParachuteSettings]
      if (!Number.isFinite(value) || value < min || value > max) throw RangeError('Invalid ' + key)
    }
    config = { ...config, ...patch }
  }
  configure(options)
  const position = new Vector3(),
    velocity = new Vector3(),
    impactVelocity = new Vector3()
  const state = {
    phase: 'packed' as 'packed' | 'freefall' | 'opening' | 'canopy' | 'crash' | 'landed',
    position,
    velocity,
    impactVelocity,
    heading: 0,
    bank: 0,
    dive: 0,
    inflation: 0,
    time: 0,
    freefallTime: 0,
    sinceDeploy: 0,
    clearance: 0,
    distance: 0,
  }
  let remainder = 0,
    openingDuration = 0
  function floor(x: number, z: number) {
    const h = floorAt(x, z)
    if (!Number.isFinite(h)) throw RangeError('Expected finite terrain height')
    return h
  }
  function reset() {
    position.setScalar(0)
    velocity.setScalar(0)
    impactVelocity.setScalar(0)
    Object.assign(state, {
      phase: 'packed',
      heading: 0,
      bank: 0,
      dive: 0,
      inflation: 0,
      time: 0,
      freefallTime: 0,
      sinceDeploy: 0,
      clearance: 0,
      distance: 0,
    })
    remainder = 0
  }
  function jump(at: Vector3, incoming: Vector3) {
    if (state.phase !== 'packed') throw Error('Reset the parachute before another launch')
    if (![at.x, at.y, at.z, incoming.x, incoming.y, incoming.z].every(Number.isFinite))
      throw RangeError('Invalid parachute launch')
    const h = floor(at.x, at.z)
    if (at.y <= h) throw RangeError('Canopy must open above terrain')
    position.copy(at)
    velocity.copy(incoming)
    state.heading = Math.hypot(incoming.x, incoming.z) > 1e-5 ? Math.atan2(incoming.x, -incoming.z) : 0
    state.clearance = Math.max(0, at.y - h - 0.6)
    state.phase = 'freefall'
    return state
  }
  /** A held button cannot restart line stretch. Capture tuning for this opening. */
  function deploy() {
    if (state.phase !== 'freefall') return false
    openingDuration = config.openingTime
    state.phase = 'opening'
    return true
  }
  function open(at: Vector3, incoming: Vector3) {
    jump(at, incoming)
    deploy()
    return state
  }
  function freefall() {
    state.freefallTime += dt
    // Body drag opposes vertical speed. Pitch trades surface area for descent rate.
    const terminal = config.terminalSpeed * (1 + 0.42 * state.dive)
    velocity.y -= 9.81 * (1 + (velocity.y * Math.abs(velocity.y)) / (terminal * terminal)) * dt
    // The jumper gradually loses the aircraft's forward momentum.
    const pressure = clamp(Math.abs(velocity.y) / 36, 0, 1)
    state.heading += state.bank * 2.8 * pressure * dt
    const track = (8 + 5 * state.dive) * pressure
    const drag = 1 - Math.exp(-(0.31 + 0.5 * pressure) * dt)
    velocity.x += (Math.sin(state.heading) * track - velocity.x) * drag
    velocity.z += (-Math.cos(state.heading) * track - velocity.z) * drag
  }
  function glide() {
    state.sinceDeploy += dt
    state.inflation =
      state.sinceDeploy + 1e-10 >= openingDuration
        ? 1
        : smootherstep(state.sinceDeploy, 0, openingDuration)
    if (state.inflation === 1) state.phase = 'canopy'
    state.heading += (state.bank / 0.42) * MathUtils.degToRad(config.turnRate) * state.inflation * dt
    const brake = Math.max(0, -state.dive),
      push = Math.max(0, state.dive)
    const forward = config.canopySpeed - (config.canopySpeed - 3) * brake + 3.4 * push
    const sink = config.sinkRate - (config.sinkRate - 1.2) * brake + 3.5 * push + 3 * state.bank ** 2
    // Preserve momentum through line stretch. Drag grows as the canopy fills.
    const blend = 1 - Math.exp(-3.2 * state.inflation * dt)
    velocity.x += (Math.sin(state.heading) * forward - velocity.x) * blend
    velocity.z += (-Math.cos(state.heading) * forward - velocity.z) * blend
    velocity.y -= 9.81 * (1 - state.inflation) * dt
    velocity.y += (-sink - velocity.y) * blend
  }
  function step(right: number, dive: number) {
    state.time += dt
    state.bank += (right * 0.42 - state.bank) * (1 - Math.exp(-6 * dt))
    state.dive += (dive - state.dive) * (1 - Math.exp(-6 * dt))
    if (state.phase === 'freefall') freefall()
    else glide()
    const feet = 0.6 + 0.4 * state.inflation
    function gap(t: number) {
      return (
        position.y +
        velocity.y * t -
        feet -
        floor(position.x + velocity.x * t, position.z + velocity.z * t)
      )
    }
    state.clearance = gap(dt)
    const hit = state.clearance <= 0
    let travel = dt
    if (hit) {
      let low = 0,
        high = dt
      for (let i = 0; i < 12; i++) {
        const t = (low + high) / 2
        if (gap(t) > 0) low = t
        else high = t
      }
      travel = low
    }
    position.addScaledVector(velocity, travel)
    state.distance += Math.hypot(velocity.x, velocity.z) * travel
    if (!hit) return
    state.clearance = 0
    impactVelocity.copy(velocity)
    const { x, z } = position
    const level =
      Math.max(
        Math.abs(floor(x - 0.5, z) - floor(x + 0.5, z)),
        Math.abs(floor(x, z - 0.5) - floor(x, z + 0.5)),
      ) < 0.42
    state.phase =
      state.inflation === 1 &&
      level &&
      velocity.y >= -4.2 &&
      Math.hypot(velocity.x, velocity.z) < 12 &&
      canLand(x, z)
        ? 'landed'
        : 'crash'
    velocity.setScalar(0)
  }
  function airborne() {
    return state.phase === 'freefall' || state.phase === 'opening' || state.phase === 'canopy'
  }
  function advance(seconds: number, { right = 0, dive = 0 }: ParachuteInput = {}) {
    if (![seconds, right, dive].every(Number.isFinite) || seconds < 0)
      throw RangeError('Invalid parachute input')
    if (!airborne()) return state
    remainder += Math.min(seconds, 0.25)
    while (remainder + 1e-10 >= dt && airborne()) {
      step(clamp(right, -1, 1), clamp(dive, -1, 1))
      remainder -= dt
    }
    return state
  }
  return { state, jump, deploy, open, advance, configure, reset }
}
export type Parachute = ReturnType<typeof createParachute>
