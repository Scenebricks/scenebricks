import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils, Vector3 } from 'three'
import { createCargo } from '../cargo'
import { createForklift, defaults, type ForkliftInput, type ForkliftSettings } from '../index'

type Fixture = { kind: 'upright' | 'shelf' | 'wall' | 'bumper'; center: Vector3; size: Vector3 }
export const fixtures: Fixture[] = []
function box(kind: Fixture['kind'], x: number, y: number, z: number, w: number, h: number, d: number) {
  fixtures.push({ kind, center: new Vector3(x, y, z), size: new Vector3(w, h, d) })
}
for (const x of [-8.25, -4.95, -1.65, 1.65, 4.95, 8.25]) {
  for (const z of [-9.23, -7.77]) box('upright', x, 2.55, z, 0.14, 5.1, 0.14)
}
for (const x of [-6.6, -3.3, 0, 3.3, 6.6]) {
  for (const y of [1.4, 2.95, 4.5]) box('shelf', x, y, -8.5, 3.16, 0.14, 1.6)
}
box('bumper', 0, 0.17, -9.39, 16.6, 0.34, 0.12)
for (const sign of [-1, 1]) {
  box('wall', sign * 12.1, 5, 0, 0.2, 10, 24)
  box('wall', 0, 5, sign * 12.1, 24, 10, 0.2)
}

export const tasks = [
  { name: 'Shelf A3', goal: new Vector3(0, 1.47, -8.5) },
  { name: 'Stack crates', goal: new Vector3(-3.3, 1.1, -4.25) },
  { name: 'Top shelf A4', goal: new Vector3(3.3, 4.57, -8.5) },
]
const stock = [
  [0, 0, 0.35],
  [-3.3, 0, 0.35],
  [3.3, 0, 0.35],
  [-3.3, 0, -4.25],
  [-6.6, 0, 0.35],
  [6.6, 0, 0.35],
  [-6.6, 1.47, -8.5],
  [-6.6, 3.02, -8.5],
  [6.6, 1.47, -8.5],
  [6.6, 4.57, -8.5],
  [3.3, 1.47, -8.5],
  [-3.3, 3.02, -8.5],
  [0, 4.57, -8.5],
]
const colors = ['#ff8d38', '#00b9a1', '#6794ee', '#808cad', '#ec6050', '#efb232']
const dt = 1 / 120
const { clamp, degToRad } = MathUtils

export function createDepot(options: Partial<ForkliftSettings> = {}) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = dt
  world.numSolverIterations = 6
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(12, 0.1, 12).setTranslation(0, -0.1, 0).setFriction(0.88),
  )
  for (const { size, center } of fixtures)
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2).setTranslation(
        center.x,
        center.y,
        center.z,
      ),
    )
  const cases = stock.map(([x, y, z], i) => ({
    ...createCargo(world, new Vector3(x, y + 0.002, z)),
    id: String(i + 1).padStart(2, '0'),
    color: colors[i % colors.length],
  }))
  const truck = createForklift(world, options)
  const { state: s } = truck
  let config = { ...defaults, ...options }
  function configure(settings: Partial<ForkliftSettings>) {
    truck.configure(settings)
    config = { ...config, ...settings }
  }
  const status = {
    selected: 0,
    guide: 0,
    replay: 'idle' as 'idle' | 'running' | 'done',
    time: 0,
    task: tasks[0],
    active: cases[0],
    carrying: false,
    load: '',
    delivered: false,
    stable: 0,
    stage: 'insert',
    hint: '',
    clearance: 0,
    assist: true,
  }
  let remainder = 0,
    hold = 0,
    contact = 0
  function reset(selected = status.selected, play = false) {
    if (!tasks[selected]) throw RangeError('Unknown warehouse task')
    const task = tasks[selected]
    Object.assign(status, {
      selected,
      task,
      active: cases[selected],
      time: 0,
      guide: 0,
      replay: play ? 'running' : 'idle',
      carrying: false,
      load: '',
      delivered: false,
      stable: 0,
    })
    for (const item of cases) item.reset()
    truck.reset({ position: new Vector3(task.goal.x, 0, 3.5), spread: selected === 2 ? 1.08 : 0.66 })
    remainder = hold = contact = 0
    // Refresh Rapier scene queries and let the skids settle.
    for (let i = 0; i < 12; i++) world.step()
    evaluate()
  }
  const offset = new Vector3()
  function evaluate() {
    const { active, task } = status
    const goal = task.goal,
      b = active.body
    const p = b.translation(),
      q = b.rotation(),
      v = b.linvel()
    const touching = truck.supported()
    if (touching.length) {
      contact = 0.1
      status.load = cases.find((c) => c.body.handle === touching[0].handle)?.id ?? ''
    } else if ((contact -= dt) <= 0) status.load = ''
    status.carrying = status.load === active.id
    const upright = q.x * q.x + q.z * q.z < 0.008
    const close = Math.hypot(p.x - goal.x, p.z - goal.z) < 0.245 && Math.abs(p.y - goal.y) < 0.04
    const moving = Math.hypot(v.x, v.y, v.z) > 0.08
    const stack = cases[3].body.translation()
    const solid =
      status.selected !== 1 ||
      (Math.hypot(stack.x - goal.x, stack.z - goal.z) < 0.23 && Math.abs(stack.y) < 0.035)
    const placed = close && solid && upright && !moving
    // A successful deposit requires the steel to have cleared the pallet.
    const clear =
      s.tips.every((t) => t.z > p.z + 0.6 || Math.abs(t.x - p.x) > 1) &&
      Math.hypot(s.forkCenter.x - p.x, s.forkCenter.z - p.z) > 1.26
    status.stable = placed && clear && !status.carrying ? status.stable + dt : 0
    status.delivered = status.stable >= 0.45
    status.clearance = p.y - goal.y
    const inside = offset.copy(s.forkCenter).sub(p)
    const gap = inside.z
    const near = Math.abs(inside.x) < 0.22
    const guideHeight = goal.y + 0.32
    const name = task.name,
      number = '#' + active.id
    function cue(stage: string, hint: string) {
      status.stage = stage
      status.hint = hint
    }
    if (status.delivered) cue('complete', name + ' complete')
    else if (placed) cue('clear', clear ? 'Let the load settle' : 'Retract and reverse')
    else if (!upright) cue('fallen', 'Load tipped · Reset to retry')
    else if (s.blocked) cue('blocked', 'Blocked · back away or level')
    else if (status.carrying || (p.y > 0.08 && Math.hypot(inside.x, inside.z) < 0.65)) {
      if (p.y < 0.1 && p.z - goal.z > 2.75) cue('lift', 'Lift ' + number + ' to 0.50 m')
      else if (p.z - goal.z > 2.75) cue('carry', 'Drive toward ' + name)
      else if (Math.abs(s.tilt) > 0.008) cue('level', 'Level the forks')
      else if (p.y < goal.y + 0.05 && p.z - goal.z > 0.23)
        cue('raise', 'Raise to ' + guideHeight.toFixed(2) + ' m')
      else if (p.y > goal.y + 0.2 && p.z - goal.z > 0.23)
        cue('raise', 'Lower to ' + guideHeight.toFixed(2) + ' m')
      else if (Math.abs(p.z - goal.z) < 0.23 && Math.abs(p.x - goal.x) < 0.23)
        cue('lower', 'Lower to ' + (goal.y + 0.14).toFixed(2) + ' m')
      else if (p.z - goal.z > 0.8) cue('approach', 'Drive closer to the marker')
      else if (p.z - goal.z > 0.23) cue('extend', 'Extend into the marker')
      else cue('align', 'Align with the marker')
    } else if (s.spread > 1 || s.spread < 0.36) cue('space', 'Set spacing to 0.66 m')
    else if (!near || gap < -0.42) cue('align', 'Align forks with ' + number)
    else if (gap < 0.23) cue('lift', 'Lift ' + number + ' to 0.50 m')
    else if (s.height > p.y + 0.21) cue('low', 'Lower to ' + (p.y + 0.15).toFixed(2) + ' m')
    else cue('insert', 'Drive into pallet ' + number)
  }

  // Only limit a player's command. Never steer, couple the cargo, or add motion.
  function assist(input: ForkliftInput) {
    if (!status.assist || input.steer || Math.abs(Math.sin(s.heading / 2)) > 0.04) return input
    const p = status.active.body.translation(),
      goal = status.task.goal
    if (Math.abs(p.x - s.position.x) > 0.18) return input
    const out = { ...input }
    if (input.drive && input.drive > 0) {
      let stop: number | undefined
      if (status.carrying && Math.abs(s.position.x - goal.x) < 0.19) {
        const inBand = p.y - goal.y > 0.05 && p.y - goal.y < 0.2 && Math.abs(s.tilt) < 0.008
        stop = goal.z + (inBand ? 2.01 : 3.55)
      } else if (!status.delivered && p.y < 0.04 && s.height < 0.22 && Math.abs(s.tilt) < 0.02) {
        stop = p.z + 1.34 + s.reach
      }
      if (stop !== undefined) {
        const d = Math.max(0, s.position.z - stop)
        out.drive = Math.min(input.drive, Math.sqrt(4 * d) / config.speed, (6 * d) / config.speed)
        if (d < 0.006) out.drive = 0
      }
    }
    if (input.lift && Math.abs(p.x - goal.x) < 0.2 && Math.abs(p.z - goal.z) < 3 && !status.delivered) {
      const after = Math.abs(p.z - goal.z) < 0.24
      const y = goal.y + (after ? 0.137 : 0.32)
      if (((input.lift > 0 && !after) || (input.lift < 0 && after)) && Math.abs(s.height - y) < 0.6) {
        const dir = Math.sign(input.lift),
          d = Math.max(0, (y - s.height) * dir)
        out.lift = dir * Math.min(Math.abs(input.lift), (5 * d) / config.liftRate)
      }
    }
    return out
  }

  // A guided operation issues only normal driving and hydraulic inputs.
  function guide(): ForkliftInput {
    const goal = status.task.goal
    const next = () => {
      status.guide++
      hold = 0
      return {}
    }
    function wait(seconds: number) {
      hold += dt
      return hold >= seconds ? next() : {}
    }
    function driveTo(z: number) {
      const dist = s.position.z - z
      if (Math.abs(dist) < 0.012 && Math.abs(s.speed) < 0.025) return next()
      const limit =
        (config.speed / (1 + 0.19 * Math.max(0, s.height - 0.65) + 0.22 * s.reach)) *
        (dist < 0 ? 0.76 : 1)
      const rate = Math.min(Math.sqrt(6 * Math.abs(dist)), Math.abs(dist) * 6, 2.5)
      return { drive: Math.sign(dist) * Math.min(1, rate / limit) }
    }
    function liftTo(y: number) {
      const diff = y - s.height
      return Math.abs(diff) < 0.004 && Math.abs(s.liftSpeed) < 0.05
        ? next()
        : { lift: clamp((diff * 6) / config.liftRate, -1, 1) }
    }
    function axis(key: 'spread' | 'tilt' | 'reach', target: number, rate: number) {
      const diff = target - s[key]
      return Math.abs(diff) < 0.001 ? next() : { [key]: clamp(diff / (rate * dt), -1, 1) }
    }
    switch (status.guide) {
      case 0:
        return wait(0.3)
      case 1:
        return axis('spread', 0.66, config.spreadRate)
      case 2:
        return driveTo(1.68)
      case 3:
        return liftTo(0.49)
      case 4:
        return axis('tilt', degToRad(5), degToRad(config.tiltRate))
      case 5:
        return driveTo(goal.z + 3.55)
      case 6:
        return axis('tilt', 0, degToRad(config.tiltRate))
      case 7:
        return liftTo(goal.y + 0.32)
      case 8:
        return driveTo(goal.z + 2.01)
      case 9:
        return axis('reach', 0.68, config.reachRate)
      case 10:
        return wait(0.28)
      case 11:
        return liftTo(goal.y + 0.137)
      case 12:
        return wait(0.3)
      case 13:
        return axis('reach', 0, config.reachRate)
      case 14:
        return driveTo(goal.z + 3.65)
      case 15:
        return liftTo(0.15)
      default:
        status.replay = 'done'
        return {}
    }
  }
  function advance(seconds: number, input: ForkliftInput = {}) {
    if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid elapsed time')
    if (Object.values(input).some(Boolean)) status.replay = 'idle'
    remainder += Math.min(0.25, seconds)
    while (remainder + 1e-10 >= dt) {
      truck.step(status.replay === 'running' ? guide() : assist(input))
      world.step()
      evaluate()
      status.time += dt
      remainder -= dt
    }
  }
  reset()
  function dispose() {
    truck.dispose()
    for (const c of cases) c.dispose()
    world.free()
  }
  return { world, truck, cases, status, reset, advance, configure, dispose }
}
export type Depot = ReturnType<typeof createDepot>
