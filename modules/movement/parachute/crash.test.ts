import RAPIER from '@dimforge/rapier3d-compat'
import { Object3D, Vector3 } from 'three'
import { beforeAll, expect, test } from 'vitest'
import { createFlightCrash } from './crash'

beforeAll(async () => {
  await RAPIER.init()
})

function pose(y = 0.6) {
  const root = new Object3D()
  root.position.set(0, y, 0)
  root.rotation.x = -0.42
  function part(x: number, y: number, z: number, turn = 0) {
    const node = new Object3D()
    root.add(node)
    node.position.set(x, y, z)
    node.rotation.y = turn
    return node
  }
  const head = part(0, 0.186, -0.529)
  const arms = [-1, 1].map((i) => part(i * 0.202, 0, -0.293, i * 1.1))
  const legs = [-1, 1].map((i) => part(i * 0.102, 0, 0.131, i * 0.3))
  return { root, head, arms, legs }
}
const incoming = new Vector3(3, -11, -32)

test('flight release carries forward motion, tumbles, moves limbs within limits and settles on land', () => {
  const crash = createFlightCrash(() => 2, 0)
  const rig = pose(2.6)
  const start = rig.root.quaternion.clone(),
    shoulder = rig.arms[0].quaternion.clone()
  crash.begin(rig, incoming)
  try {
    expect(crash.state.bodyCount).toBe(6)
    expect(rig.root.quaternion.equals(start)).toBe(true)
    let largest = 0
    for (let i = 0; i < 30; i++) {
      crash.advance(1 / 60)
      largest = Math.max(largest, shoulder.angleTo(rig.arms[0].quaternion))
    }
    expect(largest).toBeGreaterThan(0.12)
    expect(largest).toBeLessThanOrEqual(1.551)
    expect(start.angleTo(rig.root.quaternion)).toBeGreaterThan(0.32)
    expect(rig.root.position.z).toBeLessThan(-1)
    for (let i = 0; i < 120; i++) crash.advance(1 / 30)
    expect(crash.state.floating).toBe(false)
    expect(rig.root.position.y).toBeGreaterThan(2.18)
    expect(rig.root.position.y).toBeLessThan(2.5)
    expect(crash.state.focus.distanceTo(rig.root.position)).toBeLessThan(0.15)
    crash.reset()
    expect(rig.root.position.toArray()).toEqual([0, 2.6, 0])
    expect(rig.root.quaternion.equals(start)).toBe(true)
    expect(rig.arms[0].quaternion.equals(shoulder)).toBe(true)
    expect(crash.state.bodyCount).toBe(0)
    expect(crash.state.active).toBe(false)
  } finally {
    crash.dispose()
  }
})

test('water impact damps into a float and replays independently of frame rate', () => {
  const rig = pose()
  const crash = createFlightCrash(() => 0, 0)
  const start = rig.root.quaternion.clone()
  const run = (hz: number) => {
    crash.begin(rig, incoming)
    for (let i = 0; i < hz / 2; i++) crash.advance(1 / hz)
    expect(start.angleTo(rig.root.quaternion)).toBeGreaterThan(0.6)
    for (let i = hz / 2; i < hz * 3; i++) crash.advance(1 / hz)
    expect(crash.state.floating).toBe(true)
    expect(crash.state.time).toBeCloseTo(3)
    expect(rig.root.position.y).toBeGreaterThan(-0.15)
    expect(rig.root.position.y).toBeLessThan(0.25)
    const position = rig.root.position.clone()
    crash.advance(0.25)
    expect(rig.root.position.distanceTo(position)).toBeLessThan(0.08)
    crash.reset()
    return position
  }
  try {
    expect(run(30).distanceTo(run(144))).toBeLessThan(0.001)
  } finally {
    crash.dispose()
  }
})

test('the same ground at sea level stays solid when water is omitted', () => {
  const crash = createFlightCrash(() => 0)
  const rig = pose()
  crash.begin(rig, incoming)
  try {
    for (let i = 0; i < 12; i++) crash.advance(0.25)
    expect(crash.state.floating).toBe(false)
    expect(rig.root.position.y).toBeGreaterThan(0.18)
  } finally {
    crash.dispose()
  }
  expect(crash.state.bodyCount).toBe(0)
  expect(rig.root.position.toArray()).toEqual([0, 0.6, 0])
})

test('cliff impact slides down the sampled slope, including across patch boundaries', () => {
  const floor = (x: number) => Math.max(0, 20 + 3 * x)
  const rig = pose(20.6)
  const crash = createFlightCrash(floor, 0)
  crash.begin(rig, new Vector3(25, -9, -5))
  try {
    for (let i = 0; i < 120; i++) {
      crash.advance(1 / 60)
      const { x, y } = rig.root.position
      expect(y - floor(x)).toBeGreaterThan(-0.12)
    }
    expect(rig.root.position.x).toBeLessThan(-3)
    expect(rig.root.position.y).toBeLessThan(12)
  } finally {
    crash.dispose()
  }
})

test('invalid inputs are rejected and dispose is final', () => {
  const crash = createFlightCrash((x) => (x === 1.5 ? NaN : 0))
  expect(() => crash.begin(pose(), incoming)).toThrow(/terrain/)
  expect(crash.state.active).toBe(false)
  expect(() => crash.advance(-1)).toThrow(/timestep/)
  expect(() => crash.begin(pose(), new Vector3(NaN, 0, 0))).toThrow(/input/)
  crash.dispose()
  crash.dispose()
  expect(() => crash.begin(pose(), incoming)).toThrow(/disposed/)
})
