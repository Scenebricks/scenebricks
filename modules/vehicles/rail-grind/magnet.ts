import { MathUtils, Vector3 } from 'three'
import type { createSkateboard } from '../skateboard'
import { hanger, onSpan, railSpans, type Span, type Track } from './rail'

type Board = ReturnType<typeof createSkateboard>['state']

/** Steer toward a predicted crossing. Only the normal swept probe can attach. */
export function createMagnet(tracks: Track[], board: Board, dt: number) {
  const { position, velocity } = board
  const relative = new Vector3()
  const expected = new Vector3()
  const spans = railSpans(tracks)
  let target: Span | undefined
  let time = 0,
    duration = 0,
    initialSpeed = 0,
    finalSpeed = 0,
    initialHeading = 0

  function reset() {
    target = undefined
    time = 0
  }

  function acquire(strength: number, radius: number, requested: boolean, ollie: boolean) {
    const speed = Math.hypot(velocity.x, velocity.z)
    if (speed < 1.25) return
    const angle = Math.min(90, 28 + strength * (requested ? 78 : 40))
    const alignment = Math.cos(MathUtils.degToRad(angle))
    let best = Infinity,
      lift = 0
    for (const rail of spans) {
      const { normal, axis, side, start } = rail
      const length = rail.rail.length
      relative.subVectors(position, start)
      const forward = velocity.x * side.z - velocity.z * side.x
      if (Math.abs(forward) + 1e-8 < speed * alignment) continue
      const offset = relative.dot(side)
      const lateral = velocity.dot(side)
      // Don't pull someone back after they have passed the bar or turned away.
      if (offset * lateral > 0 && Math.abs(lateral) > 0.15 && Math.abs(offset) > radius) continue

      // Predict the apex and descending intersection using Skateboard's
      // semi-implicit gravity. Give only a rising ground ollie a small boost.
      const height = relative.dot(normal) + hanger
      const g = 7 * normal.y
      let up = velocity.dot(normal) - g * dt
      let boost = 0
      if (ollie && board.airTime <= 0.18 && up > 0 && height < 0) {
        const needed = Math.sqrt(4 * g * (0.095 - height))
        boost = MathUtils.clamp((needed - up) / normal.y, 0, strength * 1.85)
        up += boost * normal.y
      }
      const discriminant = up * up + 4 * g * height
      if (discriminant < 0) continue
      const t = (up + Math.sqrt(discriminant)) / (2 * g)
      // Leave time to face along the rail. A last-frame press can still
      // make a normal precision catch, but can't rotate a rider instantly.
      if (t < 0.08 + 0.07 * (Math.abs(lateral) / speed) || t > 0.7) continue
      const projected = offset + lateral * t
      const miss = Math.abs(projected)
      // A deliberate jump *across* a nearby bar can shed lateral speed
      // before the apex. Never extend reach for an undershoot or a flyby.
      const braking =
        requested && offset * projected < 0 ? Math.min(1.3, Math.abs(lateral) * t * 0.5) : 0
      const reach = radius + strength * (requested ? 0.8 + braking : 0.5)
      if (miss > reach || miss > radius + 12 * strength * t * t) continue

      // Redirect a portion of sideways momentum into the run. For a square
      // approach, prefer the direction with more rail remaining.
      const along = relative.dot(axis) + velocity.dot(axis) * t + axis.y * t * (boost - 7 * (t + dt))
      const sign =
        Math.abs(forward) < 0.08 ? (along + rail.offset < length / 2 ? 1 : -1) : Math.sign(forward)
      const endSpeed = sign * Math.max(1.25, MathUtils.lerp(Math.abs(forward), speed, 0.8))
      const landing = along + ((endSpeed - forward) * t * 0.5) / normal.y
      if (!onSpan(rail, landing) || (rail.rail.spans.length === 1 && !onSpan(rail, along))) continue
      const score = miss + boost * 0.2 + t * 0.1
      if (score >= best) continue
      best = score
      // A perfectly aligned line needs no guidance, but must still win
      // against a neighboring bar competing for the same jump.
      if (!boost && Math.abs(lateral) < 0.01 && Math.abs(offset) < 0.01) {
        reset()
        continue
      }
      target = rail
      initialSpeed = forward
      initialHeading = board.heading
      finalSpeed = endSpeed
      time = duration = t
      lift = boost
    }
    if (target) velocity.y += lift
  }

  function steer(strength: number, radius: number, requested: boolean, ollie: boolean) {
    if (!target) acquire(strength, radius, requested, ollie)
    else if (time <= 0 || Math.hypot(velocity.x - expected.x, velocity.z - expected.z) > 0.01) {
      // Return missed jumps to ordinary air motion. A bumper or the
      // host can also redirect the board before it reaches the bar.
      board.heading = Math.atan2(velocity.x, -velocity.z)
      reset()
    }
    if (!target) return null
    const { side, axis, normal } = target
    const offset = relative.subVectors(position, target.start).dot(side)
    const lateral = velocity.dot(side)
    const t = Math.max(dt, time)
    const u = dt / t
    // First step of a cubic Hermite arc that ends with zero offset and
    // sideways velocity. Bound acceleration for very late button presses.
    const desired = lateral * (1 - u) ** 2 - (offset / t) * u * (3 - 2 * u)
    const limit = (12 + 44 * strength) * dt
    // Avoid coasting across an early target and doubling back to land.
    const inward = offset * desired < 0 && Math.abs(desired) > (3 * Math.abs(offset)) / t
    const correction = (inward ? (-3 * offset) / t : desired) - lateral
    velocity.addScaledVector(side, MathUtils.clamp(correction, -limit, limit))
    const turn = MathUtils.smoothstep(duration - time + dt, 0, duration)
    const forward = velocity.x * side.z - velocity.z * side.x
    const change = MathUtils.lerp(initialSpeed, finalSpeed, turn) - forward
    velocity.addScaledVector(axis, change / normal.y)
    expected.copy(velocity)
    board.speed = Math.hypot(velocity.x, velocity.z)
    const delta =
      Math.atan2(axis.x * Math.sign(finalSpeed), -axis.z * Math.sign(finalSpeed)) - initialHeading
    board.heading = initialHeading + turn * Math.atan2(Math.sin(delta), Math.cos(delta))
    time -= dt
    return target.id
  }

  return {
    steer,
    reset,
    get remaining() {
      return time
    },
  }
}
