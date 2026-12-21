import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3, MathUtils } from 'three'
import { createMotorcycle, type BikeInput } from '../index'
export const routines = ['Full line', 'Wheelie', 'Drift', 'Front spin'] as const
type Routine = (typeof routines)[number]
const dt = 1 / 120
const spawn = { position: new Vector3(0, 0, 28) }
export function createLine() {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = dt
  for (const k of [-1, 1]) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 1.5, 106).setTranslation(85 * k, 1.5, 0))
    world.createCollider(RAPIER.ColliderDesc.cuboid(86, 1.5, 0.5).setTranslation(0, 1.5, 105 * k))
  }
  world.createCollider(RAPIER.ColliderDesc.cuboid(86, 0.1, 106).setTranslation(0, -0.1, 0))
  world.step()
  const bike = createMotorcycle(world, {}, spawn),
    s = bike.state
  const t = {
    routine: 'Full line' as Routine,
    replay: 'idle' as 'idle' | 'running' | 'done',
    phase: 'start',
    angle: 0,
    wheelie: 0,
    drift: 0,
    front: 0,
  }
  let timer = 0,
    rest = 0,
    skid = 0
  function phase(name: string) {
    t.phase = name
    timer = 0
  }
  function reset(play = false) {
    bike.reset()
    Object.assign(t, { replay: play ? 'running' : 'idle', angle: 0, wheelie: 0, drift: 0, front: 0 })
    phase(t.routine === 'Wheelie' || t.routine === 'Full line' ? 'wheelie' : 'run')
    rest = skid = 0
  }
  function guide(): BikeInput {
    switch (t.phase) {
      case 'wheelie':
        if (timer >= 3.42) phase('settle')
        return { wheelie: s.balance < 0.72 }
      case 'settle':
        if (timer > 0.91) phase(t.routine === 'Wheelie' ? 'finish' : 'drift')
        return {}
      case 'run':
        if (s.speed >= 9.5) phase(t.routine === 'Drift' ? 'drift' : 'front')
        return { throttle: 1 }
      case 'drift':
        if (timer > 1.05) phase('exit')
        return { drift: true, throttle: 1, steer: 1 }
      case 'exit':
        if (timer > 0.88 && s.speed > 6) phase(t.routine === 'Drift' ? 'finish' : 'front')
        return { throttle: 0.9 }
      case 'front':
        // Cut steering just before 360. Integrate the remaining yaw as the pivot damps out.
        if (
          Math.abs(s.spin) + MathUtils.degToRad(1) >=
          Math.PI * 2 - (Math.abs(s.spin - t.angle) / dt) * 0.096
        )
          phase('lower')
        t.angle = s.spin
        return { brake: s.balance < 0.73 ? 1 : 0, steer: -1 }
      case 'lower':
        if (timer > 1) phase('finish')
        return {}
      case 'finish':
        if (s.speed < 0.01 && s.contact === 'both') {
          t.replay = 'done'
          phase('landed')
        }
        return { brake: 0.68 }
      default:
        return {}
    }
  }
  function advance(seconds: number, input: BikeInput = {}) {
    if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid elapsed time')
    if (Object.values(input).some(Boolean)) {
      t.replay = 'idle'
      phase('manual')
    }
    rest += Math.min(0.25, seconds)
    while (rest + 1e-9 >= dt) {
      const replay = t.replay === 'running'
      bike.step(replay ? guide() : input)
      world.step()
      if (s.mode === 'wheelie' && s.pitch > 0.3) t.wheelie = Math.max(t.wheelie, s.stuntTime)
      if (s.mode === 'drift' && Math.abs(s.slip) > 0.3) skid += dt * s.speed
      else skid = 0
      t.drift = Math.max(t.drift, skid)
      t.front = Math.max(t.front, Math.abs(s.spin))
      if (replay && (s.time > 22 || s.blocked || s.mode === 'recovery')) {
        t.replay = 'idle'
        phase('interrupted')
      }
      timer += dt
      rest -= dt
    }
  }
  function dispose() {
    bike.dispose()
    world.free()
  }
  reset()
  return { bike, world, status: t, advance, reset, dispose }
}
export type Line = ReturnType<typeof createLine>
