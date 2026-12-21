import { MathUtils, Vector3 } from 'three'
import type { FloorAt, FlightInput } from './index'

const dt = 1 / 120
const { clamp, smootherstep } = MathUtils
export const harnessHeight = 1

/** Optional, deterministic glide model for an arcade canopy.
 * Supply a ground test for special surfaces such as water. */
export function createParachute(
  floorAt: FloorAt = () => 0,
  canLand: (x: number, z: number) => boolean = () => true,
) {
  const position = new Vector3(),
    velocity = new Vector3(),
    impactVelocity = new Vector3()
  const state = {
    phase: 'packed' as 'packed' | 'opening' | 'canopy' | 'crash' | 'landed',
    position,
    velocity,
    impactVelocity,
    heading: 0,
    bank: 0,
    dive: 0,
    inflation: 0,
    time: 0,
    clearance: 0,
    distance: 0,
  }
  let remainder = 0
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
      clearance: 0,
      distance: 0,
    })
    remainder = 0
  }
  function open(at: Vector3, incoming: Vector3) {
    if (state.phase !== 'packed') throw Error('Reset the parachute before opening again')
    if (![at.x, at.y, at.z, incoming.x, incoming.y, incoming.z].every(Number.isFinite))
      throw RangeError('Invalid parachute launch')
    const h = floor(at.x, at.z)
    if (at.y <= h) throw RangeError('Canopy must open above terrain')
    position.copy(at)
    velocity.copy(incoming)
    state.heading = Math.hypot(incoming.x, incoming.z) > 1e-5 ? Math.atan2(incoming.x, -incoming.z) : 0
    state.clearance = Math.max(0, at.y - h - 0.6)
    state.phase = 'opening'
    return state
  }
  function step(right: number, dive: number) {
    state.time += dt
    state.inflation = smootherstep(state.time, 0, 1.25)
    if (state.inflation === 1) state.phase = 'canopy'
    state.bank += (right * 0.42 - state.bank) * (1 - Math.exp(-6 * dt))
    state.dive += (dive - state.dive) * (1 - Math.exp(-6 * dt))
    state.heading += state.bank * 3.7 * state.inflation * dt
    const brake = Math.max(0, -state.dive),
      push = Math.max(0, state.dive)
    const forward = 10.8 - 7.8 * brake + 3.4 * push
    const sink = 3.5 - 2.3 * brake + 3.5 * push + 3 * state.bank ** 2
    // Preserve momentum through line stretch. Drag grows as the canopy fills.
    const blend = 1 - Math.exp(-3.2 * state.inflation * dt)
    velocity.x += (Math.sin(state.heading) * forward - velocity.x) * blend
    velocity.z += (-Math.cos(state.heading) * forward - velocity.z) * blend
    velocity.y -= 9.81 * (1 - state.inflation) * dt
    velocity.y += (-sink - velocity.y) * blend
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
  function advance(seconds: number, { right = 0, dive = 0 }: Pick<FlightInput, 'right' | 'dive'> = {}) {
    if (![seconds, right, dive].every(Number.isFinite) || seconds < 0)
      throw RangeError('Invalid parachute input')
    if (state.phase !== 'opening' && state.phase !== 'canopy') return state
    remainder += Math.min(seconds, 0.25)
    while (remainder + 1e-10 >= dt && (state.phase === 'opening' || state.phase === 'canopy')) {
      step(clamp(right, -1, 1), clamp(dive, -1, 1))
      remainder -= dt
    }
    return state
  }
  return { state, open, advance, reset }
}
