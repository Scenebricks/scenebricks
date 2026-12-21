import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils, Vector3 } from 'three'
import { createHelicopter, defaults, type HelicopterInput, type HelicopterSettings } from '../index'
const dt = 1 / 120
const { clamp } = MathUtils
export const pads = [
  { x: 0, z: 0, y: 0, w: 15, d: 14 },
  { x: 0, z: -26, y: 4, w: 14, d: 13 },
  { x: 0, z: -41, y: 7, w: 14, d: 14 },
]
const eye = new Vector3(0, 0.98, 0)
export function floor(x: number, z: number) {
  if (Math.abs(x) > 19 || z > 14 || z < -54) return 100
  for (const pad of pads)
    if (Math.abs(x - pad.x) <= pad.w / 2 + 0.6 && Math.abs(z - pad.z) <= pad.d / 2 + 0.6) return pad.y
  return -1
}
type Phase = 'pickup' | 'climb' | 'cross' | 'lower' | 'deliver' | 'approach' | 'land' | 'complete'
export function createRun() {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = dt
  for (const p of pads)
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(p.w / 2, (p.y + 2) / 2, p.d / 2).setTranslation(
        p.x,
        (p.y - 2) / 2,
        p.z,
      ),
    )
  world.createCollider(RAPIER.ColliderDesc.cuboid(30, 0.2, 55).setTranslation(0, -1.2, -20))
  const cargo = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setLinearDamping(0.82).setAngularDamping(2).setCcdEnabled(true),
  )
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.87, 0.72, 0.87).setMass(95).setFriction(0.85), cargo)
  const helicopter = createHelicopter(world, {}, {}, floor)
  const s = helicopter.state,
    config = { ...defaults }
  const status = {
    time: 0,
    phase: 'pickup' as Phase,
    replay: 'idle' as 'idle' | 'running' | 'done',
    assisted: false,
    delivered: false,
    complete: false,
    missed: false,
    canHook: false,
    distance: 0,
    command: 'Hook',
    hint: '',
    deck: 0,
  }
  const t = status
  let accumulator = 0,
    rest = 0,
    everLifted = false
  const cargoPos = new Vector3()
  function observe() {
    cargoPos.copy(cargo.translation())
    const c = cargoPos,
      v = cargo.linvel()
    const above = Math.hypot(c.x, c.z + 26)
    const settled =
      !s.attached && above < 3.75 && Math.abs(c.y - 4.72) < 0.1 && Math.hypot(v.x, v.y, v.z) < 0.24
    rest = settled ? rest + dt : 0
    t.delivered = rest >= 0.38
    everLifted ||= s.attached
    t.missed = everLifted && !s.attached && (c.y < 0.25 || (!settled && c.y < 4.85 && above >= 3.75))
    t.canHook =
      !s.attached &&
      Math.hypot(c.x - s.hook.x, c.y + eye.y - s.hook.y, c.z - s.hook.z) < 0.94 &&
      s.anchor.y - c.y - eye.y >= 1.35
    t.deck = t.delivered ? 2 : s.attached || everLifted ? 1 : 0
    const target = pads[t.deck]
    t.distance = Math.hypot(s.position.x - target.x, s.position.z - target.z)
    t.complete = t.delivered && s.grounded && t.distance < 4.5
    if (t.complete) {
      t.phase = 'complete'
      t.assisted = false
      if (t.replay === 'running') t.replay = 'done'
    }
    if (!t.assisted && t.replay !== 'running' && !t.complete)
      t.phase = t.delivered ? 'approach' : s.attached ? 'cross' : everLifted ? 'deliver' : 'pickup'
    const guided = t.assisted || t.replay === 'running'
    t.command = guided
      ? 'Take over'
      : t.complete
        ? ''
        : t.delivered
          ? 'Land'
          : t.missed
            ? 'Retry'
            : s.attached
              ? t.distance < 3.3
                ? 'Drop'
                : 'Fly'
              : t.canHook
                ? 'Hook'
                : everLifted
                  ? ''
                  : 'Align'
    t.hint = t.complete
      ? 'Delivery complete'
      : s.blocked
        ? 'Climb for clearance'
        : t.missed
          ? 'Cargo off target'
          : t.delivered
            ? 'Land on the H'
            : s.attached
              ? t.distance < 3.3
                ? 'Lower over circle'
                : 'Fly to the ring'
              : everLifted
                ? 'Let cargo settle'
                : t.canHook
                  ? 'Lift the crate'
                  : 'Hover over crate'
  }
  function reset(play = false) {
    helicopter.reset()
    cargo.setTranslation({ x: 0, y: 0.722, z: 0 }, true)
    cargo.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true)
    cargo.setLinvel({ x: 0, y: 0, z: 0 }, true)
    cargo.setAngvel({ x: 0, y: 0, z: 0 }, true)
    accumulator = rest = 0
    everLifted = false
    Object.assign(t, { time: 0, phase: 'pickup', replay: play ? 'running' : 'idle', assisted: false })
    world.step()
    observe()
  }
  function pause() {
    t.assisted = false
    if (t.replay === 'running') t.replay = 'idle'
  }
  function hook() {
    pause()
    if (s.attached) helicopter.release()
    else if (!t.delivered && helicopter.attach(cargo, eye)) everLifted = true
  }
  function assist() {
    switch (t.command) {
      case 'Retry':
        reset()
        break
      case 'Take over':
        pause()
        break
      case 'Hook':
      case 'Drop':
        hook()
        break
      case 'Align':
        t.assisted = true
        t.phase = 'pickup'
        break
      case 'Fly':
        t.assisted = true
        t.phase = 'climb'
        break
      case 'Land':
        t.assisted = true
        t.phase = 'approach'
        break
    }
  }
  function guide(): HelicopterInput {
    const p = s.position
    const h = s.heading,
      c = Math.cos(h),
      sn = Math.sin(h)
    const limit = Math.min(6, config.cruiseSpeed)
    function target(y: number, z: number, x = 0, line = 3.6) {
      const vx = clamp((x - p.x) * 1.15, -limit, limit),
        vz = clamp((z - p.z) * 1.15, -limit, limit)
      return {
        lift: ((y - p.y) * 1.9) / config.climbSpeed,
        forward: (-sn * vx - c * vz) / config.cruiseSpeed,
        right: (vx * c - vz * sn) / config.cruiseSpeed,
        winch: ((s.line - line) * 3) / config.winchSpeed,
      }
    }
    switch (t.phase) {
      case 'pickup':
        if (t.canHook && helicopter.attach(cargo, eye)) {
          t.phase = 'climb'
          t.assisted = false
        }
        return target(6.3, cargoPos.z, cargoPos.x, 4.9)
      case 'climb':
        if (p.y > 11.75) t.phase = 'cross'
        return target(12.35, p.z, p.x)
      case 'cross':
        if (t.distance < 0.55 && Math.hypot(cargoPos.x, cargoPos.z + 26) < 1.75) t.phase = 'lower'
        return target(12.35, -26)
      case 'lower':
        if (cargoPos.y < 5.35 && Math.hypot(cargoPos.x, cargoPos.z + 26) < 2.5) {
          if (t.assisted) t.assisted = false
          else {
            helicopter.release()
            t.phase = 'deliver'
          }
        }
        return target(10.8, -26, 0, 5.6)
      case 'deliver':
        if (t.delivered) t.phase = 'approach'
        else if (t.missed) pause()
        return target(11.5, -26, 0, 1.35)
      case 'approach':
        if (p.y < 9.5 && p.z > -33) return target(11.5, p.z, p.x, 1.35)
        if (t.distance < 0.5) t.phase = 'land'
        return target(11.5, -41, 0, 1.35)
      case 'land':
        return target(6.5, -41, 0, 1.35)
      default:
        return {}
    }
  }
  function advance(seconds: number, input: HelicopterInput = {}) {
    if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid elapsed time')
    if (Object.values(input).some(Boolean)) pause()
    accumulator += Math.min(seconds, 0.25)
    while (accumulator + 1e-9 >= dt) {
      const command = t.assisted || t.replay === 'running' ? guide() : input
      const capped = s.position.y > 26 && (command.lift ?? 0) > 0
      helicopter.step(capped ? { ...command, lift: 0 } : command)
      world.step()
      helicopter.sync()
      observe()
      accumulator -= dt
      t.time += dt
    }
  }
  function configure(patch: Partial<HelicopterSettings>) {
    helicopter.configure(patch)
    Object.assign(config, patch)
  }
  function dispose() {
    helicopter.dispose()
    world.free()
  }
  reset()
  return { world, helicopter, status, cargo, advance, configure, assist, hook, reset, dispose }
}
export type Run = ReturnType<typeof createRun>
