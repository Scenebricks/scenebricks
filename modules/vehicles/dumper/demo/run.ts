import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils, Vector3 } from 'three'
import { createSite } from '../../excavator/demo/site'
import { createDumper, defaults, maxTip, type DumperInput, type DumperSettings } from '../index'
import { createPayload } from '../payload'

const start = new Vector3(5.85, 0, 0)
export const tasks = [
  { name: 'Load and haul', zone: 'south', x: 5.85, z: 26 },
  { name: 'Reverse tip', zone: 'north', x: 5.85, z: -21 },
  { name: 'Quarry bend', zone: 'east', x: 22, z: 26 },
] as const
const dt = 1 / 120
const { clamp } = MathUtils
const wrap = (v: number) => Math.atan2(Math.sin(v), Math.cos(v))
type Phase =
  'parked' | 'loading' | 'clearing' | 'drive' | 'raise' | 'pour' | 'lower' | 'settle' | 'complete'
export function createRun() {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = dt
  function box(x: number, y: number, z: number, w: number, h: number, d: number) {
    return world.createCollider(
      RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setTranslation(x, y, z)
        .setFriction(0.9),
    )
  }
  const ground = box(7, -0.1, 7, 60, 0.2, 80)
  const landed = new Set<RAPIER.RigidBody>()
  for (const sign of [-1, 1]) {
    box(7, 1, 7 + sign * 39, 58, 2, 0.22)
    box(7 + sign * 29, 1, 7, 0.22, 2, 78)
  }
  const loader = createSite(world)
  const truck = createDumper(world, {}, { position: start, heading: Math.PI })
  const s = truck.state
  let cargo: ReturnType<typeof createPayload> | undefined
  const settings = { ...defaults }
  const status = {
    task: tasks[0] as (typeof tasks)[number],
    phase: 'parked' as Phase,
    replay: 'idle' as 'idle' | 'running' | 'done',
    time: 0,
    onboard: 0,
    delivered: 0,
    total: 0,
    complete: false,
    atStop: false,
    assist: true,
    hint: '',
    distance: 0,
    assisted: false,
    command: '',
  }
  const t = status
  let remainder = 0,
    elapsed = 0,
    stable = 0
  const bodies = () => (cargo ? cargo.bodies : loader.machine.clods)
  function configure(patch: Partial<DumperSettings>) {
    truck.configure(patch)
    Object.assign(settings, patch)
  }
  function set(phase: Phase) {
    t.phase = phase
    elapsed = 0
  }
  function observe() {
    const payload = bodies()
    let onboard = 0,
      delivered = 0
    for (const body of payload) {
      const p = body.translation()
      if (truck.inBed(p)) {
        onboard++
        continue
      }
      // Loose quarry ground absorbs rolling energy after first contact, even off target.
      if (p.y < 0.48 && !landed.has(body)) {
        world.contactPair(ground, body.collider(0), (manifold) => {
          if (!manifold.numSolverContacts()) return
          landed.add(body)
          body.setAngularDamping(9)
          body.setLinearDamping(1.65)
        })
      }
      if (Math.abs(p.x - t.task.x) > 3.5 || Math.abs(p.z - (t.task.z - 3.5)) > 3 || p.y > 1.5) continue
      const v = body.linvel()
      if (Math.hypot(v.x, v.y, v.z) < 0.25) delivered++
    }
    t.onboard = onboard
    t.delivered = delivered
    t.distance = Math.hypot(s.position.x - t.task.x, s.position.z - t.task.z)
    t.atStop = t.distance < 1.25 && Math.abs(s.speed) < 0.15
    const enough = delivered >= Math.ceil(t.total * 0.8)
    const down = s.tip < 0.001 && s.gate < 0.001
    stable = enough && down && Math.abs(s.speed) < 0.12 ? stable + dt : 0
    t.complete = stable > 0.36
    if (t.complete) {
      if (t.phase !== 'complete') set('complete')
      if (t.replay === 'running') t.replay = 'done'
      t.assisted = false
    } else if (t.phase === 'complete') set('drive')
    if (t.complete) t.hint = 'Delivery complete'
    else if (t.phase === 'parked') t.hint = 'Load from excavator'
    else if (t.phase === 'loading') t.hint = 'Excavator loading'
    else if (t.phase === 'clearing') t.hint = 'Clearing the bed'
    else if (s.blocked) t.hint = 'Blocked · back away'
    else if (enough) t.hint = down ? 'Let the rocks settle' : 'Lower the bed'
    else if (s.tip > 0.01) t.hint = s.tip < maxTip - 0.01 ? 'Raise the bed' : 'Let the load slide'
    else if (!onboard) t.hint = 'Missed the pad · reset'
    else if (t.atStop) t.hint = 'Raise the bed'
    else if (t.distance < 2) t.hint = 'Brake at the line'
    else if (t.task.zone === 'east') t.hint = 'Follow the bend'
    else t.hint = t.task.zone === 'north' ? 'Reverse to the pad' : 'Drive to the pad'
    const parked = s.position.distanceTo(start) < 0.25 && Math.abs(wrap(s.heading - Math.PI)) < 0.06
    t.command =
      t.phase === 'parked'
        ? 'Load truck'
        : t.phase === 'loading' || t.phase === 'clearing' || t.complete
          ? ''
          : t.assisted || t.replay === 'running'
              ? 'Take over'
            : t.atStop && down && onboard
              ? 'Tip load'
              : parked && down && onboard
                ? 'Drive'
                : ''
  }
  function assist() {
    if (t.command === 'Load truck') load()
    else if (t.command === 'Take over') {
      t.replay = 'idle'
      t.assisted = false
      set('drive')
    } else if (t.command === 'Drive' || t.command === 'Tip load') {
      t.assisted = true
      set(t.command === 'Drive' ? 'drive' : 'raise')
    }
  }
  function load() {
    if (t.phase !== 'parked') return
    loader.reset(0, true)
    set('loading')
  }
  function reset(selected = 0, play = false) {
    if (!tasks[selected]) throw RangeError('Unknown haul route')
    loader.reset()
    truck.reset()
    landed.clear()
    cargo?.dispose()
    cargo = selected === 0 ? undefined : createPayload(world, start, Math.PI)
    for (let i = 0; i < 35; i++) world.step()
    remainder = elapsed = stable = 0
    Object.assign(t, {
      task: tasks[selected],
      time: 0,
      total: selected === 0 ? 12 : bodies().length,
      replay: play ? 'running' : 'idle',
      assisted: false,
    })
    set(selected === 0 ? 'parked' : 'drive')
    if (play) load()
    observe()
  }
  function steerToBend() {
    const p = s.position
    const ahead = 5.2
    const u = clamp((p.z + ahead) / 26, 0, 1)
    // Offset the rear axle so the downhill stream from an angled tailgate lands centrally.
    const x = start.x + (22.67 - start.x) * u * u * (3 - 2 * u)
    const heading = Math.atan2(x - p.x, ahead)
    const diff = wrap(s.heading - Math.PI - heading)
    return clamp(2.5 * diff, -1, 1)
  }
  function driveToStop(drive: number) {
    const gap = t.task.z - s.position.z
    const d = Math.max(0, gap * Math.sign(drive))
    const speed = Math.min(Math.sqrt(1.7 * settings.acceleration * d), d * 3)
    const max = settings.driveSpeed * (drive < 0 ? 0.61 : 1)
    return d < 0.02 ? 0 : Math.sign(drive) * Math.min(Math.abs(drive), speed / max)
  }
  function manual(input: DumperInput) {
    if (
      !input.drive ||
      !t.assist ||
      input.steer ||
      Math.abs(wrap(s.heading - Math.PI)) > 0.1 ||
      Math.abs(s.position.x - t.task.x) > 1.2 ||
      t.complete
    )
      return input
    if (Math.sign(input.drive) !== Math.sign(t.task.z)) return input
    if ((s.position.z - t.task.z) * Math.sign(t.task.z) > 0.5) return input
    return { ...input, drive: driveToStop(input.drive) }
  }
  function guide(): DumperInput {
    switch (t.phase) {
      case 'drive': {
        const bend = t.task.zone === 'east'
        if (Math.abs(s.position.z - t.task.z) < 0.08 && Math.abs(s.speed) < 0.1) {
          if (t.assisted) t.assisted = false
          else set('raise')
          return { brake: true }
        }
        const speed = bend ? Math.min(1, 4.3 / settings.driveSpeed) : 1
        return {
          drive: driveToStop(t.task.zone === 'north' ? -1 : speed),
          steer: bend ? steerToBend() : 0,
        }
      }
      case 'raise':
        if (s.tip >= maxTip - 0.001) set('pour')
        return { tip: 1 }
      case 'pour':
        if ((elapsed > 1.65 && !t.onboard) || elapsed > 3.5) set('lower')
        return { brake: true }
      case 'lower':
        if (s.tip <= 0.001) set('settle')
        return { tip: -1 }
      case 'settle':
        if (elapsed > 3) {
          t.replay = 'idle'
          t.assisted = false
        }
        return { brake: true }
      default:
        return { brake: true }
    }
  }
  function advance(seconds: number, input: DumperInput = {}) {
    if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid elapsed time')
    if (Object.values(input).some(Boolean)) {
      if ((t.replay === 'running' || t.assisted) && t.phase !== 'loading' && t.phase !== 'clearing')
        set('drive')
      t.replay = 'idle'
      t.assisted = false
      if (input.drive) load()
    }
    remainder += Math.min(0.25, seconds)
    while (remainder + 1e-9 >= dt) {
      const waiting = t.phase === 'loading' || t.phase === 'clearing' || t.phase === 'parked'
      const command = waiting
        ? { brake: true }
        : t.replay === 'running' || t.assisted
          ? guide()
          : manual(input)
      loader.beforeStep()
      truck.step(command)
      world.step()
      loader.afterStep()
      if (t.phase === 'loading' && loader.status.replay === 'done') {
        loader.assist()
        set('clearing')
      }
      if (t.phase === 'clearing' && !loader.status.active) set('drive')
      t.time += dt
      elapsed += dt
      observe()
      remainder -= dt
    }
  }
  function dispose() {
    cargo?.dispose()
    truck.dispose()
    loader.dispose()
    world.free()
  }
  reset()
  return { world, loader, truck, status, bodies, advance, configure, reset, load, assist, dispose }
}
export type Run = ReturnType<typeof createRun>
