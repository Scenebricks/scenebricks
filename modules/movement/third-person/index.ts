import {
  clamp,
  createClock,
  createPhysics,
  finite,
  parameters,
  validateVector,
  type Extension,
  type Input,
  type Level,
  type State,
  type Frame,
  type Vec,
  type ActorEvent,
} from '../../../packages/core/index'

export const defaults = {
  walkSpeed: 2.4,
  runSpeed: 5.6,
  sprintSpeed: 8.8,
  jumpHeight: 1.5,
  gravity: 24,
  acceleration: 38,
  stepHeight: 0.38,
  slopeAngle: 48,
}
export type Settings = Partial<typeof defaults>
const ranges = {
  walkSpeed: [0.5, 5],
  runSpeed: [1, 12],
  sprintSpeed: [2, 18],
  jumpHeight: [0.3, 4],
  gravity: [6, 48],
  acceleration: [6, 90],
  stepHeight: [0, 0.55],
  slopeAngle: [10, 65],
} as const
const empty: Input = {
  x: 0,
  z: 0,
  yaw: 0,
  jump: false,
  walk: false,
  sprint: false,
  climb: false,
  grapple: false,
  dive: false,
  reel: 0,
}

function resolve(extensions: Extension[]) {
  if (new Set(extensions.map((e) => e.id)).size !== extensions.length)
    throw new Error('Duplicate movement extension')
  const jumps = extensions.filter((e) => e.jumping)
  if (jumps.length > 1) throw new Error('Only one jump policy may own takeoff')
  const sorted = [...extensions].sort((a, b) => (b.motion?.priority ?? 0) - (a.motion?.priority ?? 0))
  const order = sorted.flatMap((e) => (e.motion ? [e.motion.priority] : []))
  if (new Set(order).size !== order.length)
    throw new Error('Traversal systems must have distinct priorities')
  return { sorted, jump: jumps[0] }
}

function spawnState(position: Vec): State {
  return {
    position: { ...position },
    velocity: { x: 0, y: 0, z: 0 },
    facing: 0,
    grounded: false,
    time: 0,
    mode: 'idle',
    ropeLength: 0,
    anchor: undefined,
  }
}

function locomotion(frame: Frame, settings: typeof defaults, policy?: Extension['jumping']) {
  const { dt, state, input, gravity, wish } = frame
  const v = state.velocity
  const speed = input.walk ? settings.walkSpeed : input.sprint ? settings.sprintSpeed : settings.runSpeed
  const acceleration = settings.acceleration * (state.grounded ? 1 : (policy?.airControl ?? 0.5))
  const dx = speed * wish.x - v.x,
    dz = speed * wish.z - v.z
  const ratio = Math.min(1, (acceleration * dt) / (Math.hypot(dx, dz) || 1))
  v.x += dx * ratio
  v.z += dz * ratio
  if (wish.x || wish.z) {
    const delta = Math.atan2(-wish.x, -wish.z) - state.facing
    state.facing += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-23 * dt))
  }
  if (policy) policy.takeoff(frame)
  else if (frame.pressedJump && state.grounded) {
    v.y = Math.sqrt(2 * gravity * settings.jumpHeight)
    frame.emit({ type: 'jump', count: 1 })
  }
  v.y = Math.max(-55, v.y - gravity * dt)
}

/** One controller owns one capsule, simulation clock and ordered set of extensions. */
export async function createController(
  level: Level,
  params: Settings = {},
  extensions: Extension[] = [],
) {
  let settings = parameters(defaults, params, ranges)
  let systems = resolve(extensions)
  let owner: Extension | undefined
  let disposed = false,
    jumpPending = false,
    held = false
  const state = spawnState(level.spawn)
  const clock = createClock()
  const physics = await createPhysics(level, clock.step)
  physics.terrain(settings.stepHeight, settings.slopeAngle)
  physics.reset(state)
  const listeners = new Set<(event: ActorEvent) => void>()
  const emit: Frame['emit'] = (event) => {
    for (const listener of listeners) listener(event)
  }
  const animators = new Set<(state: Readonly<State>, dt: number) => void>()
  function assertActive() {
    if (disposed) throw new Error('Controller already disposed')
  }
  function transfer(next?: Extension) {
    if (next === owner) return
    owner?.motion?.exit?.(state, emit)
    systems.jump?.reset()
    owner = next
  }
  function tick(dt: number, input: Input) {
    const before = state.mode
    state.time += dt
    const scale = 1 / Math.max(1, Math.hypot(input.x, input.z))
    const c = Math.cos(input.yaw),
      s = Math.sin(input.yaw)
    const wish = { x: (c * input.x + s * input.z) * scale, y: 0, z: (c * input.z - s * input.x) * scale }
    const frame: Frame = {
      state,
      input,
      level,
      dt,
      wish,
      emit,
      pressedJump: jumpPending,
      gravity: settings.gravity,
      jumpHeight: settings.jumpHeight,
      visible: physics.visible,
    }
    jumpPending = false
    transfer(systems.sorted.find((e) => e.motion?.wants(frame)))
    if (owner?.motion) owner.motion.drive(frame)
    else locomotion(frame, settings, systems.jump?.jumping)
    physics.move(state, emit)
    if (!owner) {
      const v = state.velocity
      state.mode = !state.grounded
        ? v.y > 0
          ? 'jump'
          : 'fall'
        : Math.hypot(v.x, v.z) < 0.1
          ? 'idle'
          : input.walk
            ? 'walk'
            : input.sprint
              ? 'sprint'
              : 'run'
    }
    if (before !== state.mode) emit({ type: 'mode', from: before, to: state.mode })
    for (const animate of animators) animate(state, dt)
  }
  return {
    state,
    on(listener: (event: ActorEvent) => void) {
      assertActive()
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    animate(listener: (state: Readonly<State>, dt: number) => void) {
      assertActive()
      animators.add(listener)
      return () => {
        animators.delete(listener)
      }
    },
    use(next: Extension[]) {
      assertActive()
      const replacement = resolve(next)
      if (owner && !next.includes(owner)) transfer()
      for (const ext of systems.sorted) if (!next.includes(ext)) ext.reset()
      systems = replacement
    },
    configure(patch: Settings) {
      assertActive()
      settings = parameters(settings, patch, ranges)
      physics.terrain(settings.stepHeight, settings.slopeAngle)
    },
    advance(seconds: number, actions: Partial<Input> = {}) {
      assertActive()
      if (finite(seconds, 'seconds') < 0) throw new RangeError('Expected non-negative time')
      const input = { ...empty, ...actions }
      for (const key of ['x', 'z', 'reel'] as const) input[key] = clamp(finite(input[key], key), -1, 1)
      finite(input.yaw, 'yaw')
      for (const key of ['jump', 'walk', 'sprint', 'climb', 'grapple', 'dive'] as const) {
        if (typeof input[key] !== 'boolean') throw new TypeError(key + ' must be boolean')
      }
      jumpPending ||= input.jump && !held
      held = input.jump
      return clock.advance(seconds, (dt) => tick(dt, input))
    },
    reset(position = level.spawn) {
      assertActive()
      validateVector(position)
      transfer()
      for (const ext of systems.sorted) ext.reset()
      jumpPending = held = false
      Object.assign(state, spawnState(position))
      clock.reset()
      physics.reset(state)
      emit({ type: 'reset' })
    },
    debug() {
      assertActive()
      return physics.debug()
    },
    dispose() {
      if (disposed) return
      disposed = true
      listeners.clear()
      animators.clear()
      physics.dispose()
      transfer()
      for (const ext of systems.sorted) ext.reset()
    },
  }
}
export type Controller = Awaited<ReturnType<typeof createController>>
