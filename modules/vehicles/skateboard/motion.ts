import type { Aerial } from './aerial'

/** Visual cues driven by the board's fixed clock. All distances in metres, angles in radians. */
export type SkatePhase = 'ride' | 'push' | 'load' | 'pop' | 'float' | 'descend' | 'land'

const ease = (t: number) => {
  const u = Math.max(0, Math.min(t, 1))
  return u * u * (3 - 2 * u)
}
const rest = {
  phase: 'ride' as SkatePhase,
  planted: false,
  weight: 0,
  reach: 0,
  sweep: 0,
  heel: 0,
  nose: 0,
  // Signed fraction of a quarter turn. Positive points the nose right.
  noseSlide: 0,
  // Remaining rider yaw in radians during a rolling 180 on flat ground.
  revert: 0,
  deckReversed: false,
  tuck: 0,
  spread: 0,
  impact: 0,
  bend: 0,
}

// Optional contacts let an external support pose the rider without importing
// a particular trick library. Omitting both preserves the front-kick pivot.
type SkateMotion = typeof rest & {
  /** The deck can spin independently of the rider during an ollie. */
  aerial?: Aerial
  /** Normalized time from takeoff (0) to catching the deck with both feet (1). */
  aerialProgress?: number
  /** Deck-local Z in metres. Negative is the nose, positive the tail. */
  railPivot?: number
  /** Blend into the contact pose, from zero in free flight to one on the bar. */
  railWeight?: number
}
export const restMotion = (): SkateMotion => ({ ...rest })

// The acceleration pulse and the foot plant share one contact window.
export const plantStart = (duration: number, contact: number) => (duration - contact) * 0.39

interface Frame {
  grounded: boolean
  speed: number
  charge: number
  crouch: number
  lean: number
  airTime: number
  velocity: { y: number }
}

export function createMotion(dt: number, duration: number, gravity: number) {
  const pose = restMotion()
  let distance = 0
  let takeoff = 0
  let landing = Infinity
  let load = 0
  let turn = 0,
    turnTime = 0
  const turnDuration = 0.275
  function revert(angle: number) {
    turn = pose.revert = angle
    turnTime = turnDuration
  }
  function clearTricks() {
    pose.aerial = pose.aerialProgress = undefined
    pose.noseSlide = 0
    pose.railPivot = pose.railWeight = undefined
  }
  function reset() {
    Object.assign(pose, rest)
    clearTricks()
    distance = takeoff = load = turnTime = 0
    landing = Infinity
  }

  function push(stroke: number, contact: number, speed: number) {
    const start = plantStart(duration, contact)
    const end = start + contact
    const step = stroke / start
    const returnTime = (stroke - end) / (duration - end)
    pose.planted = stroke >= start && stroke <= end
    if (stroke < start) distance = 0
    // Match the ground speed under the rear shoe, including shortened pushes at speed.
    distance += Math.max(0, Math.min(stroke, end) - Math.max(stroke - dt, start)) * speed
    const lift = ease(step / 0.74)
    const recover = ease((returnTime - 0.31) / 0.69)
    pose.weight = ease(step / 0.79) * (1 - ease((returnTime - 0.3) / 0.7))
    pose.reach = lift * (1 - recover)
    // A longer planted stroke leaves less room to kick back before recovery.
    // Keep the ground-speed match through toe-off, then shorten only the airborne arc.
    const followThrough = Math.min(0.36, Math.max(0, 0.69 - distance))
    pose.sweep = pose.reach * (-0.34 + distance + followThrough * ease(returnTime / 0.42))
    pose.heel =
      0.146 * Math.sin(Math.PI * ease(step)) +
      0.31 * ease(returnTime / 0.37) * (1 - ease((returnTime - 0.37) / 0.63))
  }

  function step(board: Frame, stroke: number, contact: number, pop: boolean, touchdown: number) {
    clearTricks()
    if (stroke >= 0 && board.grounded) push(stroke, contact, board.speed)
    else {
      pose.planted = false
      // A brake or jump can interrupt a push halfway through its arc.
      const release = Math.exp(-dt * (board.grounded ? 30 : 48))
      pose.weight *= release
      pose.reach *= release
      pose.sweep *= release
      pose.heel *= release
    }

    if (pop) takeoff = Math.max(0, board.velocity.y)
    if (touchdown >= 0) {
      landing = 0
      load = ease(touchdown / 6)
      takeoff = 0
    }
    const air = board.airTime
    const vertical = board.velocity.y
    if (!board.grounded) {
      landing = Infinity
      const rise = takeoff / gravity
      // Pop from the tail, draw up the back leg, level out before the descent.
      const t = rise > 0 ? air / rise : 0
      pose.nose = 0.52 * ease(t / 0.28) * (1 - ease((t - 0.28) / 0.68))
      pose.tuck = ease((air - 0.045) / 0.13) * (1 - 0.86 * ease(-vertical / 4))
      pose.spread = ease(air / 0.15) * (1 - 0.14 * ease(-vertical / 4))
      pose.phase = vertical < -0.65 ? 'descend' : rise > 0 && t < 0.6 ? 'pop' : 'float'
    } else {
      pose.nose = 0
      pose.tuck *= Math.exp(-dt * 22)
      pose.spread *= Math.exp(-dt * (landing < 0.075 ? 1.5 : 10))
      pose.phase = board.charge > 0 ? 'load' : landing < 0.28 ? 'land' : stroke >= 0 ? 'push' : 'ride'
      landing += dt
    }
    pose.impact = load * ease(landing / 0.09) * (1 - ease((landing - 0.09) / 0.23))
    // Extend through the pop, then draw the rear knee up. The short response
    // time prevents a pose discontinuity when control switches to gravity.
    const target = board.grounded
      ? board.crouch + pose.weight * 0.39 + pose.impact * 0.82 + Math.abs(board.lean) * 0.18
      : 0.21 + pose.tuck * 0.66
    const response = pop || (!board.grounded && air < 0.05) ? 20 : 32
    pose.bend += (Math.min(1, target) - pose.bend) * (1 - Math.exp(-dt * response))
    if (turnTime > 0) {
      turnTime = Math.max(0, turnTime - dt)
      const t = turnTime / turnDuration
      pose.revert = turn * ease(t)
      const slide = Math.sin(Math.PI * t)
      pose.bend = Math.max(pose.bend, 0.42 * slide)
      pose.spread = Math.max(pose.spread, 0.65 * slide)
    }
  }
  function release(popSpeed: number) {
    pose.revert = turnTime = 0
    takeoff = popSpeed
    landing = Infinity
    clearTricks()
    pose.nose = pose.tuck = pose.impact = 0
    pose.phase = popSpeed > 0 ? 'pop' : 'float'
  }
  return { pose, step, reset, release, revert }
}
