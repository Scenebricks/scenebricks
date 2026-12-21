import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { beforeAll, expect, it, onTestFinished } from 'vitest'
import { createDepot } from '../modules/vehicles/forklift/demo/depot'
import type { ForkliftInput } from '../modules/vehicles/forklift'

beforeAll(async () => {
  await RAPIER.init()
})

function warehouse() {
  const depot = createDepot()
  onTestFinished(depot.dispose)
  function run(seconds: number, input: ForkliftInput = {}) {
    for (let i = 0; i < Math.round(seconds * 60); i++) depot.advance(1 / 60, input)
  }
  return { ...depot, run }
}

const jobs = [
  { index: 0, name: 'Shelf A3', position: new Vector3(0, 1.47, -8.5) },
  { index: 1, name: 'Stack crates', position: new Vector3(-3.3, 1.1, -4.25) },
  { index: 2, name: 'Top shelf A4', position: new Vector3(3.3, 4.57, -8.5) },
]

it.each(jobs)('guides $name to the same placement at 30 and 60 Hz', ({ index, position }) => {
  const { reset, status, advance, truck, cases } = warehouse()
  const outcomes = [30, 60].map((hz) => {
    reset(index, true)
    const load = cases[index].body
    let carried = false
    for (let i = 0; i < 35 * hz && status.replay === 'running'; i++) {
      advance(1 / hz)
      if (status.carrying && load.translation().y > 0.2) carried = true
    }
    expect(carried).toBe(true)
    expect(status).toMatchObject({ replay: 'done', stage: 'complete', delivered: true, carrying: false })
    expect(truck.state.reach).toBeCloseTo(0, 2)
    expect(truck.state.height).toBeCloseTo(0.15, 2)
    const location = new Vector3().copy(load.translation())
    expect(location.distanceTo(position)).toBeLessThan(0.1)
    expect(Math.abs(load.rotation().w)).toBeCloseTo(1, 2)
    return { location, time: status.time }
  })
  expect(outcomes[0].location.distanceTo(outcomes[1].location)).toBeLessThan(0.01)
  expect(Math.abs(outcomes[0].time - outcomes[1].time)).toBeLessThan(1 / 30)
})

it.each(jobs)(
  'assists manual delivery to $name and waits for fork withdrawal',
  ({ index, position }) => {
    const { reset, status, run, truck } = warehouse()
    reset(index)
    if (index === 2) {
      expect(status.stage).toBe('space')
      run(1, { spread: -1 })
    }
    run(3, { drive: 1 })
    expect(status.stage).toBe('lift')
    run(0.3, { lift: 1 })
    run(0.3)
    expect(truck.supported()).toContain(status.active.body)
    run(5, { drive: 1 })
    expect(status.stage).toBe('raise')
    run(5, { lift: 1 })
    expect(truck.state.height).toBeCloseTo(position.y + 0.32, 2)
    run(3, { drive: 1 })
    run(1.5, { reach: 1 })
    expect(status.stage).toBe('lower')
    run(2, { lift: -1 })
    run(0.6)
    // The pallet rests on the shelf or lower case. The blades are still in the pockets.
    expect(status.active.body.translation().y).toBeCloseTo(position.y, 2)
    expect(truck.supported()).toHaveLength(0)
    expect(status).toMatchObject({ stage: 'clear', carrying: false, delivered: false, stable: 0 })
    run(1.6, { reach: -1 })
    expect(status.delivered).toBe(false)
    run(1.6, { drive: -1 })
    run(0.7)
    expect(status).toMatchObject({ replay: 'idle', delivered: true })
  },
)

it('limits held drive only with assist enabled and never advances by itself', () => {
  const { run, truck, status, reset } = warehouse()
  run(1)
  expect(truck.state.position.z).toBe(3.5)
  run(2, { drive: 1 })
  expect(truck.state.position.z).toBeCloseTo(1.7, 1)
  expect(status.active.body.translation().z).toBeCloseTo(0.35, 2)
  reset()
  status.assist = false
  run(2, { drive: 1 })
  expect(truck.state.position.z).toBeLessThan(0)
  expect(status.active.body.translation().z).toBeLessThan(0)
})

it('hands over a running guide on input and resets the truck and load after pickup', () => {
  const { run, truck, status, reset } = warehouse()
  reset(0, true)
  for (let i = 0; i < 60 && !status.carrying; i++) run(0.1)
  expect(status.carrying).toBe(true)
  run(0.5, { lift: 1 })
  expect(status.replay).toBe('idle')
  expect(status.active.body.translation().y).toBeGreaterThan(0.4)
  run(1)
  expect(truck.state.position.z).toBeCloseTo(1.68, 1)
  reset()
  expect(truck.state.position.toArray()).toEqual([0, 0, 3.5])
  expect(truck.state.height).toBe(0.15)
  expect(status.active.body.translation().y).toBeCloseTo(0, 2)
  expect(status.active.body.translation().z).toBeCloseTo(0.35, 2)
  expect(status).toMatchObject({
    time: 0,
    guide: 0,
    stage: 'insert',
    load: '',
    carrying: false,
    delivered: false,
  })
})

it('requires uninterrupted rest and revokes delivery if the load moves off target', () => {
  const { status, run, advance } = warehouse()
  const load = status.active.body
  load.setTranslation(status.task.goal, true)
  run(0.4)
  expect(status.stable).toBeGreaterThan(0.3)
  expect(status.delivered).toBe(false)
  load.setLinvel(new Vector3(0, 1, 0), true)
  advance(1 / 120)
  expect(status.stable).toBe(0)
  run(1)
  expect(status.delivered).toBe(true)
  load.setTranslation(new Vector3(0, 0, 0), true)
  advance(1 / 120)
  expect(status.delivered).toBe(false)
})

it('rejects a stack immediately if the supporting crate is removed', () => {
  const { status, run, advance, cases, reset } = warehouse()
  reset(1)
  status.active.body.setTranslation(status.task.goal, true)
  run(0.7)
  expect(status.delivered).toBe(true)
  cases[3].body.setTranslation(new Vector3(-6, 0, -4), true)
  advance(1 / 120)
  expect(status.active.body.translation().y).toBeCloseTo(status.task.goal.y, 2)
  expect(status.delivered).toBe(false)
})
