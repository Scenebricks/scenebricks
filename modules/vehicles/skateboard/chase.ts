type Travel = {
  heading: number
  velocity: { x: number; z: number }
  motion?: { aerialProgress?: number }
}
type Orbit = { yaw: number; pitch?: number; looking?: boolean }

const angle = (radians: number) => Math.atan2(Math.sin(radians), Math.cos(radians))

/** Horizontal follow heading, right-positive from -Z. Pass an optional mutable
 * orbit to ease its yaw back to zero after the player stops looking around. */
export function createSkateChase() {
  let initialized = false
  let heading = 0,
    target = 0,
    reversing = 0,
    aerial = 0,
    idle = 0,
    lastYaw = 0
  let lastPitch: number | undefined

  function reset() {
    initialized = false
    heading = target = reversing = aerial = idle = lastYaw = 0
    lastPitch = undefined
  }

  function follow(seconds: number, board: Travel, orbit?: Orbit) {
    const { x, z } = board.velocity
    const progress = board.motion?.aerialProgress ?? 0
    if (
      seconds < 0 ||
      ![seconds, board.heading, x, z, progress, orbit?.yaw ?? 0, orbit?.pitch ?? 0].every(
        Number.isFinite,
      )
    )
      throw new RangeError('Invalid skate camera input')
    const dt = Math.min(seconds, 0.1)
    if (!initialized) {
      heading = target = board.heading
      initialized = true
    }

    // Follow the wheels even when the nose still points up the bank. Require
    // sustained motion before reversing so a stall can't whip the camera around.
    const moving = Math.hypot(x, z) > 0.55
    const travel = Math.atan2(x, -z)
    const opposite = moving && Math.abs(angle(travel - target)) > Math.PI * 0.65
    reversing = opposite ? reversing + dt : 0
    if (moving && (!opposite || reversing >= 0.08)) target = travel
    const turn = angle(target - heading) * (1 - Math.exp(-dt * 16))
    heading += Math.max(-7 * dt, Math.min(turn, 7 * dt))

    // Cue the camera around the flick without snapping back at touchdown.
    aerial += (Math.sin(Math.PI * progress) - aerial) * (1 - Math.exp(-dt * 11))
    if (orbit) {
      const looking = orbit.looking || orbit.yaw !== lastYaw || orbit.pitch !== lastPitch
      idle = moving && !looking ? idle + dt : 0
      if (idle > 0.75) {
        const offset = angle(orbit.yaw)
        orbit.yaw = Math.abs(offset) < 0.001 ? 0 : offset * Math.exp(-dt * 4)
      }
      lastYaw = orbit.yaw
      lastPitch = orbit.pitch
    } else idle = 0
    return heading
  }
  return {
    reset,
    follow,
    get heading() {
      return heading
    },
    /** Smoothed 0–1 camera cue for framing the spinning deck. */
    get aerial() {
      return aerial
    },
  }
}
