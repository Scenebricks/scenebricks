import RAPIER from '@dimforge/rapier3d-compat'

/** Each rope swings in the vertical XY plane through z=0. The player's reference
 * point is the harness at chest level, 1.23 m above the soles when standing. */
export type Anchor = { id: string; x: number; y: number; length: number }
export type Grip = { id: string; radius: number }
export type RopeInput = { swing?: number; climb?: number; jump?: boolean; drop?: boolean }
export const defaults = {
  climbSpeed: 2.4,
  pump: 6,
  leapSpeed: 5.3,
  lift: 5.9,
  damping: 0.22,
  reach: 0.56,
  autoGrab: true,
}
export type RopeSettings = typeof defaults
const ranges = {
  climbSpeed: [0.5, 5],
  pump: [1, 12],
  leapSpeed: [2, 8],
  lift: [3, 8],
  damping: [0, 1.5],
  reach: [0.2, 0.9],
}
const dt = 1 / 120
const limit = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const topStop = 1.05
export const harnessHeight = 1.23

export function createRopeClimb(
  world: RAPIER.World,
  anchors: readonly Anchor[],
  start: Grip,
  settings: Partial<RopeSettings> = {},
) {
  const gravity = -world.gravity.y
  if (!Number.isFinite(gravity) || gravity <= 0) throw RangeError('Use a world with negative Y gravity')
  const ids = new Set<string>()
  const lines = anchors.map(({ id, x, y, length }) => {
    if (!id || ids.has(id) || ![x, y, length].every(Number.isFinite) || length < 2)
      throw RangeError('Each rope needs a unique ID, a finite position and at least 2 m of length')
    ids.add(id)
    return { id, x, y, length, angle: 0, omega: 0, radius: length }
  })
  const position = { x: 0, y: 0, z: 0 },
    velocity = { x: 0, y: 0, z: 0 }
  const state = {
    mode: 'rope' as 'rope' | 'air' | 'deck',
    lines,
    position,
    velocity,
    rope: null as string | null,
    previous: null as string | null,
    facing: 1,
    climbed: 0,
    transfers: 0,
    time: 0,
    airTime: 0,
  }
  let disposed = false,
    active: (typeof lines)[number] | undefined
  let config = { ...defaults },
    remainder = 0,
    jumpHeld = false,
    dropHeld = false,
    jump = false,
    drop = false,
    dropped = false
  let grabWindow = 0
  const floorRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  function check() {
    if (disposed) throw Error('Rope Climb disposed')
  }
  function configure(patch: Partial<RopeSettings>) {
    check()
    for (const [k, v] of Object.entries(patch)) {
      if (k === 'autoGrab' && typeof v === 'boolean') continue
      if (!Object.hasOwn(ranges, k)) throw RangeError('Invalid rope setting ' + k)
      const [low, high] = ranges[k as keyof typeof ranges]
      if (typeof v !== 'number' || !Number.isFinite(v) || v < low || v > high)
        throw RangeError('Invalid ' + k)
    }
    config = { ...config, ...patch }
  }
  function place(line: (typeof lines)[number], radialSpeed: number) {
    const s = Math.sin(line.angle),
      c = Math.cos(line.angle),
      speed = line.radius * line.omega
    position.x = line.x + s * line.radius
    position.y = line.y - c * line.radius
    velocity.x = c * speed + s * radialSpeed
    velocity.y = s * speed - c * radialSpeed
  }
  const spawn = { ...start }
  function reset(grip: Grip = spawn) {
    check()
    const line = lines.find((l) => l.id === grip.id)
    if (!line || !Number.isFinite(grip.radius) || grip.radius < topStop || grip.radius > line.length)
      throw RangeError('Start on an existing rope within reach of the anchor and lower stop')
    for (const l of lines) {
      l.angle = l.omega = 0
      l.radius = l.length
    }
    line.radius = grip.radius
    active = line
    place(line, 0)
    Object.assign(state, {
      rope: line.id,
      previous: null,
      mode: 'rope',
      time: 0,
      airTime: 0,
      transfers: 0,
      climbed: 0,
      facing: 1,
    })
    remainder = grabWindow = 0
    jumpHeld = dropHeld = jump = drop = dropped = false
  }
  // Detect the closest reachable point on a tilted rope, then move the cord
  // to the harness and keep the tangential component of the landing speed.
  function catchLine() {
    let candidate: (typeof lines)[number] | undefined
    let range = config.reach
    for (const line of lines) {
      if (line.id === state.previous && (state.airTime < 0.48 || dropped)) continue
      const dx = position.x - line.x,
        dy = line.y - position.y
      if (dy < 0) continue
      const s = Math.sin(line.angle),
        c = Math.cos(line.angle)
      const r = limit(dx * s + dy * c, topStop, line.length)
      const distance = Math.hypot(dx - r * s, dy - r * c)
      if (distance > range || Math.abs(Math.atan2(dx, dy)) > 1.2) continue
      candidate = line
      range = distance
    }
    if (!candidate) return
    const line = candidate
    const dx = position.x - line.x,
      dy = line.y - position.y
    line.angle = Math.atan2(dx, dy)
    line.radius = limit(Math.hypot(dx, dy), topStop, line.length)
    line.omega = (velocity.x * Math.cos(line.angle) + velocity.y * Math.sin(line.angle)) / line.radius
    active = line
    grabWindow = 0
    if (state.previous && line.id !== state.previous) state.transfers++
    state.rope = line.id
    state.mode = 'rope'
    state.airTime = 0
    place(line, 0)
  }
  function release() {
    dropped = drop
    if (active) {
      state.previous = active.id
      active.radius = active.length
      active = undefined
      state.rope = null
    }
    state.mode = 'air'
    state.airTime = 0
    if (jump && !drop) {
      // A fast swing already supplies most of the take-off speed.
      const assist = 1 - limit((state.facing * velocity.x) / 8, 0, 0.82)
      velocity.x += state.facing * config.leapSpeed * assist
      velocity.y += config.lift
    }
  }
  function tick(x: number, y: number, letGo: boolean) {
    state.time += dt
    // Give manual grabs a short buffer. The launch press itself never grabs.
    grabWindow = jump && state.mode === 'air' ? 0.16 : Math.max(0, grabWindow - dt)
    if (Math.abs(x) > 0.15) state.facing = Math.sign(x)
    if ((active && (drop || jump)) || (state.mode === 'deck' && jump)) release()
    for (const line of lines) {
      const attached = line === active
      const was = line.radius
      if (attached) {
        line.radius = limit(was - y * config.climbSpeed * dt, topStop, line.length)
        // With no external torque, shortening the pendulum preserves
        // angular momentum. Limit speed near the overhead stop.
        line.omega *= (was / line.radius) ** 2
        state.climbed += was - line.radius
      }
      const torque =
        (attached ? x * config.pump * Math.cos(line.angle) : 0) - gravity * Math.sin(line.angle)
      const drag = attached ? config.damping : 0.75
      line.omega = limit((line.omega + (dt * torque) / line.radius) * Math.exp(-drag * dt), -4.8, 4.8)
      line.angle += dt * line.omega
      if (Math.abs(line.angle) > 1.32) {
        line.angle = Math.sign(line.angle) * 1.32
        line.omega = 0
      }
      if (attached) place(line, (line.radius - was) / dt)
    }
    if (active) return
    const deck = state.mode === 'deck'
    const old = position.y
    if (deck) velocity.x = x * 3.6
    else {
      state.airTime += dt
      velocity.x += x * 3.2 * dt
    }
    position.x += velocity.x * dt
    position.y += velocity.y * dt - 0.5 * gravity * dt * dt
    velocity.y -= gravity * dt
    if (!deck && !drop && !letGo && (config.autoGrab || grabWindow > 0)) catchLine()
    if (active) return
    if (velocity.y < 0) {
      floorRay.origin.x = position.x
      floorRay.origin.y = old - harnessHeight + 0.04
      const hit = world.castRayAndGetNormal(
        floorRay,
        old - position.y + 0.04,
        true,
        RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      )
      if (hit && hit.normal.y > 0.92) {
        state.mode = 'deck'
        position.y = floorRay.origin.y - hit.timeOfImpact + harnessHeight
        velocity.y = 0
        state.previous = null
        state.airTime = 0
        return
      }
    }
    state.mode = 'air'
  }
  function advance(seconds: number, input: RopeInput = {}) {
    check()
    const { swing = 0, climb = 0 } = input
    if (
      ![seconds, swing, climb].every(Number.isFinite) ||
      seconds < 0 ||
      [input.jump, input.drop].some((v) => v !== undefined && typeof v !== 'boolean')
    )
      throw TypeError('Invalid rope controls')
    jump ||= !!input.jump && !jumpHeld
    drop ||= !!input.drop && !dropHeld
    jumpHeld = !!input.jump
    dropHeld = !!input.drop
    remainder += Math.min(seconds, 0.25)
    while (remainder + 1e-10 >= dt) {
      tick(limit(swing, -1, 1), limit(climb, -1, 1), dropHeld)
      jump = drop = false
      remainder -= dt
    }
    return state
  }
  configure(settings)
  reset()
  return {
    state,
    advance,
    configure,
    reset,
    dispose() {
      disposed = true
    },
  }
}
