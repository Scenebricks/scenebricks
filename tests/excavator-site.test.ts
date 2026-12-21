import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, expect, it, onTestFinished } from 'vitest'
import { createSite } from '../modules/vehicles/excavator/demo/site'
import { capacity, type ExcavatorInput } from '../modules/vehicles/excavator'

beforeAll(async () => {
  await RAPIER.init()
})

function quarry() {
  const site = createSite()
  onTestFinished(site.dispose)
  function run(seconds: number, input: ExcavatorInput = {}) {
    for (let i = 0; i < Math.round(seconds * 60); i++) site.advance(1 / 60, input)
  }
  return { ...site, run }
}

const truck = { x: 5.85, halfWidth: 1.55, halfDepth: 2.35, floor: 1.14, rim: 2.12 }
const bin = { x: -5.85, halfWidth: 1.6, halfDepth: 1.85, floor: 0.09, rim: 0.8 }
const jobs = [
  { index: 0, name: 'Load dumper', ...truck, quota: 10, loads: 1 },
  { index: 1, name: 'Fill bin', ...bin, quota: 10, loads: 1 },
  { index: 2, name: 'Two loads', ...truck, quota: 22, loads: 2 },
]

it.each(jobs)('guides $name to the same result at 30, 60 and 144 Hz', (job) => {
  const outcomes = [30, 60, 144].map((hz) => {
    const { reset, status, machine, soil, advance } = quarry()
    reset(job.index, true)
    let trips = 0
    for (let i = 0; i < hz * 25 && status.active; i++) {
      const phase = status.phase
      advance(1 / hz)
      if (phase !== 'cut' && status.phase === 'cut') trips++
    }
    expect(trips).toBe(job.loads)
    expect(status).toMatchObject({ replay: 'done', complete: true, active: false })
    expect(status.delivered).toBeGreaterThanOrEqual(job.quota)
    expect(machine.state.load).toBe(0)
    expect(machine.state.released).toBe(job.loads * capacity)
    expect(machine.clods).toHaveLength(soil.initial - soil.remaining)
    // Check the simulated bodies against the physical receiver, independently of the score.
    const inside = machine.clods.filter((body) => {
      const p = body.translation()
      return (
        Math.abs(p.x - job.x) < job.halfWidth &&
        Math.abs(p.z) < job.halfDepth &&
        p.y > job.floor &&
        p.y < job.rim
      )
    })
    expect(inside.length).toBeGreaterThanOrEqual(status.delivered)
    return { time: status.time, count: status.delivered }
  })
  for (const result of outcomes.slice(1)) {
    expect(result.count).toBe(outcomes[0].count)
    expect(Math.abs(result.time - outcomes[0].time)).toBeLessThan(1 / 30)
  }
})

it('adapts the double haul to slow and fast hydraulics', () => {
  const { reset, configure, advance, status, machine } = quarry()
  const times = [
    { slewRate: 25, boomRate: 14, stickRate: 20, bucketRate: 45 },
    { slewRate: 105, boomRate: 55, stickRate: 85, bucketRate: 155 },
  ].map((settings) => {
    configure(settings)
    reset(2, true)
    for (let i = 0; i < 300 && status.active; i++) advance(0.2)
    expect(status.complete).toBe(true)
    expect(machine.state.released).toBe(2 * capacity)
    return status.time
  })
  expect(times[0]).toBeGreaterThan(times[1])
})

it.each([
  { name: 'truck', task: 0, swing: 1, success: true },
  { name: 'bin', task: 1, swing: -1, success: true },
  { name: 'wrong receiver', task: 0, swing: -1, success: false },
  { name: 'short swing', task: 0, swing: 0.5, success: false },
])(
  'scores manual excavation only when settled in the selected receiver ($name)',
  ({ task, swing, success }) => {
    const { reset, run, status, machine, soil } = quarry()
    reset(task)
    run(0.6, { boom: -1 })
    run(1.4, { curl: 1 })
    expect(machine.state.load).toBe(capacity)
    expect(soil.initial - soil.remaining).toBe(capacity)
    run(0.9, { boom: 1 })
    run(1.4, { swing })
    expect(machine.clods).toHaveLength(0)
    run(1.45, { curl: -1 })
    expect(machine.clods).toHaveLength(capacity)
    expect(status.complete).toBe(false)
    run(3)
    expect(status).toMatchObject({ complete: success, replay: 'idle', active: false })
    if (success) expect(status.delivered).toBeGreaterThanOrEqual(10)
    else expect(status.delivered).toBe(0)
  },
)

it('waits for each step command, returns to the pile and finishes a second haul', () => {
  const { status, assist, advance, reset, machine } = quarry()
  reset(2)
  for (const action of ['Scoop', 'Swing', 'Dump', 'Return', 'Scoop', 'Swing', 'Dump']) {
    expect(status.action).toBe(action)
    expect(status.complete).toBe(false)
    assist()
    expect(status.action).toBe('Pause')
    for (let i = 0; i < 60 && status.active; i++) advance(0.1)
    expect(status.active).toBe(false)
    expect(status.replay).toBe('idle')
    if (action === 'Scoop') expect(machine.state.load).toBe(capacity)
    if (action === 'Dump') expect(machine.state.load).toBe(0)
  }
  expect(status.complete).toBe(true)
  expect(machine.state.released).toBe(2 * capacity)
})

it('pauses on request, gives control to the tracks and disables assistance away from the pad', () => {
  const { reset, assist, run, status, machine } = quarry()
  reset(0, true)
  run(0.3)
  assist()
  expect(status).toMatchObject({ active: false, replay: 'idle' })
  const boom = machine.state.boom
  run(0.4)
  expect(machine.state.boom).toBe(boom)
  reset(0, true)
  run(2.4)
  run(0.3, { drive: -1 })
  expect(machine.state.position.z).toBeGreaterThan(0.3)
  expect(machine.state.load).toBe(capacity)
  expect(status).toMatchObject({ active: false, replay: 'idle', away: true })
  assist()
  expect(status.active).toBe(false)
  reset()
  expect(machine.state.load).toBe(0)
  expect(status).toMatchObject({ action: 'Scoop', away: false })
})

it('revokes an unsettled delivery and clears the soil, bodies and score on reset', () => {
  const { reset, run, advance, status, machine, world, soil } = quarry()
  const empty = world.bodies.len()
  reset(0, true)
  run(10)
  expect(status.complete).toBe(true)
  for (const body of machine.clods) body.setLinvel({ x: 0, y: 1.4, z: 0 }, true)
  advance(1 / 120)
  expect(status.delivered).toBe(0)
  expect(status.complete).toBe(false)
  reset(1)
  expect(world.bodies.len()).toBe(empty)
  expect(machine.clods).toHaveLength(0)
  expect(machine.state).toMatchObject({ load: 0, dug: 0, released: 0 })
  expect(soil.remaining).toBe(soil.initial)
  expect(status).toMatchObject({
    time: 0,
    replay: 'idle',
    active: false,
    phase: 'ready',
    delivered: 0,
    complete: false,
  })
  expect(status.task.goal).toBe('bin')
})
