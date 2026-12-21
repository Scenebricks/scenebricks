import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils, Vector3 } from 'three'
import { createExcavator, defaults, type ExcavatorInput, type ExcavatorSettings } from '../index'
import { createSoil } from '../soil'

const truck = { x: 5.85, w: 1.55, d: 2.35, floor: 1.14, rim: 2.12, wall: 0.15 }
const bin = { x: -5.85, w: 1.6, d: 1.85, floor: 0.09, rim: 0.8, wall: 0.16 }
export const tasks = [
  { name: 'Load dumper', goal: 'truck', required: 10 },
  { name: 'Fill bin', goal: 'bin', required: 10 },
  { name: 'Two loads', goal: 'truck', required: 22 },
] as const
const dt = 1 / 120
const { clamp, degToRad } = MathUtils
const bearing = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

function yard(world: RAPIER.World) {
  function box(x: number, y: number, z: number, w: number, h: number, d: number) {
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setTranslation(x, y, z)
        .setFriction(0.85),
    )
  }
  box(0, -0.1, 0, 24, 0.2, 24)
  for (const sign of [-1, 1]) {
    box(0, 0.42, sign * 10, 20, 0.84, 0.15)
    box(sign * 10, 0.42, 0, 0.15, 0.84, 20)
  }
  for (const { x, w, d, floor, rim, wall } of [truck, bin]) {
    const y = (floor + rim) / 2,
      h = rim - floor
    box(x, floor / 2, 0, w * 2 + wall * 2, floor, d * 2 + wall * 2)
    for (const sign of [-1, 1]) {
      box(x + sign * (w + wall / 2), y, 0, wall, h, d * 2 + wall * 2)
      box(x, y, sign * (d + wall / 2), w * 2, h, wall)
    }
  }
  box(truck.x, 1.56, 5.025, 2.86, 3.12, 3.35)
  box(truck.x, 0.85, 2.925, 1.24, 0.5, 0.85)
}

type Phase = 'ready' | 'lower' | 'cut' | 'raise' | 'swing' | 'tip' | 'settle' | 'return'
/** A mobile receiver supplies its own 120 Hz world, truck, boundaries and clock. */
export function createSite(shared?: RAPIER.World) {
  const world = shared ?? new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  if (!shared) {
    world.timestep = dt
    yard(world)
  } else if (Math.abs(shared.timestep - dt) > 1e-7) {
    throw RangeError('Excavator site expects a 120 Hz world')
  }
  const soil = createSoil(new Vector3(0, 0, -5.85))
  const machine = createExcavator(world)
  const { state: s } = machine
  const settings = { ...defaults }
  const status = {
    depthStop: true,
    task: tasks[0] as (typeof tasks)[number],
    phase: 'ready' as Phase,
    replay: 'idle' as 'idle' | 'running' | 'done',
    time: 0,
    delivered: 0,
    complete: false,
    active: false,
    hint: '',
    action: '',
    away: false,
  }
  const t = status
  let remainder = 0,
    hold = 0,
    stall = 0,
    stable = 0
  let single = ''
  const rested = new Map<RAPIER.RigidBody, number>()
  function configure(patch: Partial<ExcavatorSettings>) {
    machine.configure(patch)
    Object.assign(settings, patch)
  }
  const aim = () => (t.task.goal === 'truck' ? -Math.PI / 2 : Math.PI / 2)
  function observe() {
    const target = t.task.goal === 'truck' ? truck : bin
    let n = 0
    for (const body of machine.clods) {
      const p = body.translation(),
        v = body.linvel()
      const inside =
        Math.abs(p.x - target.x) < target.w - 0.07 &&
        Math.abs(p.z) < target.d - 0.07 &&
        p.y > target.floor &&
        p.y < target.rim
      const seconds = inside && Math.hypot(v.x, v.y, v.z) < 0.22 ? (rested.get(body) ?? 0) + dt : 0
      rested.set(body, seconds)
      if (seconds > 0.28) n++
    }
    t.delivered = n
    t.complete = n >= t.task.required
    t.away = Math.hypot(s.position.x, s.position.z) > 0.3
    const onTarget = Math.abs(bearing(s.yaw - aim())) < 0.2
    const overSoil = Math.abs(bearing(s.yaw)) < 0.18
    const action = s.load ? (onTarget ? 'Dump' : 'Swing') : overSoil ? 'Scoop' : 'Return'
    t.action = t.active ? 'Pause' : t.away ? '' : action
    if (t.complete) t.hint = 'Delivery complete'
    else if (s.blocked) t.hint = 'Blocked · raise the boom'
    else if (t.away) t.hint = 'Manual drive · reset to assist'
    else if (t.active)
      t.hint = {
        ready: 'Positioning bucket',
        lower: 'Lowering boom',
        cut: 'Curling through soil',
        raise: 'Raising load',
        swing: t.task.goal === 'truck' ? 'Swinging right' : 'Swinging left',
        tip: 'Opening bucket',
        settle: 'Waiting for soil',
        return: 'Returning to pile',
      }[t.phase]
    else
      t.hint = s.load
        ? onTarget
          ? 'Open above the target'
          : t.task.goal === 'truck'
            ? 'Lift and swing right'
            : 'Lift and swing left'
        : overSoil
          ? 'Lower and curl in soil'
          : 'Return to the pile'
  }
  function reset(selected = 0, play = false) {
    if (!tasks[selected]) throw RangeError('Unknown excavation task')
    machine.reset()
    rested.clear()
    soil.reset()
    if (!shared) world.step()
    remainder = hold = stable = stall = 0
    Object.assign(t, {
      task: tasks[selected],
      phase: 'ready',
      time: 0,
      replay: play ? 'running' : 'idle',
      active: play,
    })
    observe()
  }
  function pause() {
    t.active = false
    t.replay = 'idle'
    t.phase = 'ready'
    hold = stall = stable = 0
  }
  function assist() {
    if (t.active) {
      pause()
      observe()
      return
    }
    if (t.away) return
    single = t.action
    t.replay = 'idle'
    t.phase = s.load ? 'raise' : Math.abs(bearing(s.yaw)) < 0.18 ? 'ready' : 'return'
    t.active = true
    hold = stall = stable = 0
    observe()
  }
  function next(phase: Phase, boundary = false) {
    t.phase = phase
    hold = stall = 0
    if (boundary && t.replay !== 'running') t.active = false
    return {}
  }
  function guide(): ExcavatorInput {
    // The step buttons use the same rate-limited axes as free control.
    const axis = (distance: number, rate: number) => clamp(distance / (degToRad(rate) * dt), -1, 1)
    function move(boom: number, stick: number, bucket: number, yaw: number, done: () => ExcavatorInput) {
      const diffs = [boom - s.boom, stick - s.stick, s.bucket - bucket, bearing(s.yaw - yaw)]
      if (diffs.every((x) => Math.abs(x) < 0.0001)) return done()
      return {
        boom: axis(diffs[0], settings.boomRate),
        stick: axis(diffs[1], settings.stickRate),
        curl: axis(diffs[2], settings.bucketRate),
        swing: axis(diffs[3], settings.slewRate),
      }
    }
    if (s.blocked) stall += dt
    else stall = 0
    if (stall > 0.45) {
      pause()
      return {}
    }
    switch (t.phase) {
      case 'ready':
        return move(0.8, -1.26, -0.2, 0, () => next('lower'))
      case 'lower':
        return move(0.48, -1.26, -0.2, 0, () => next('cut'))
      case 'cut':
        return move(0.51, -1.38, -2.35, 0, () => next('raise'))
      case 'raise':
        return move(0.995, -1.26, -2.38, s.yaw, () => {
          if (!s.load) {
            pause()
            return {}
          }
          const aligned = Math.abs(bearing(s.yaw - aim())) < 0.2
          return next(aligned ? 'tip' : 'swing', !aligned && single === 'Scoop')
        })
      case 'swing':
        return move(0.995, -1.26, -2.38, aim(), () => next('tip', true))
      case 'tip':
        return move(0.995, -1.26, -0.3, aim(), () => next('settle'))
      case 'settle':
        hold += dt
        stable = t.complete ? stable + dt : 0
        if (stable > 0.38) {
          t.active = false
          if (t.replay === 'running') t.replay = 'done'
          return {}
        }
        if (hold > (s.released < t.task.required ? 1.45 : 3.8)) return next('return', true)
        return {}
      case 'return':
        return move(0.995, -1.26, -0.3, 0, () => next('ready', true))
    }
  }
  // Leave clearance for the arc of the teeth when the operator holds Lower.
  function manual(input: ExcavatorInput) {
    if (
      t.depthStop &&
      !t.away &&
      input.boom &&
      input.boom < 0 &&
      Math.abs(bearing(s.yaw)) < 0.23 &&
      Math.abs(s.stick + 1.26) < 0.1 &&
      s.bucket > -0.55
    ) {
      const limit = Math.max(0, (s.boom - 0.47) / (dt * degToRad(settings.boomRate)))
      return { ...input, boom: Math.max(input.boom, -limit) }
    }
    return input
  }
  function beforeStep(input: ExcavatorInput = {}) {
    if (Object.values(input).some(Boolean)) pause()
    machine.step(t.active ? guide() : manual(input), soil)
  }
  function afterStep() {
    observe()
    t.time += dt
  }
  function advance(seconds: number, input: ExcavatorInput = {}) {
    if (shared) throw Error('Step the shared world between beforeStep and afterStep')
    if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid elapsed time')
    remainder += Math.min(seconds, 0.25)
    while (remainder + 1e-9 >= dt) {
      beforeStep(input)
      world.step()
      afterStep()
      remainder -= dt
    }
  }
  function dispose() {
    machine.dispose()
    if (!shared) world.free()
  }
  reset()
  return {
    world,
    machine,
    soil,
    status,
    configure,
    reset,
    assist,
    advance,
    beforeStep,
    afterStep,
    dispose,
  }
}
export type Site = ReturnType<typeof createSite>
