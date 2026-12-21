import { beforeAll, it, expect, onTestFinished } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { createWingsuit, type FlightInput } from './index'
import { createRun } from './demo/run'
import { siteHeight } from './demo/sites'

beforeAll(async () => {
  await RAPIER.init()
})
function setup(height?: (x: number, z: number) => number) {
  const pilot = createWingsuit({}, height)
  onTestFinished(pilot.dispose)
  return pilot
}
function run(pilot: ReturnType<typeof setup>, seconds: number, controls: FlightInput = {}, fps = 60) {
  for (let i = 0; i < seconds * fps; i++) pilot.advance(1 / fps, { ...controls, launch: i === 0 })
  return pilot.state
}
it('holds a ready pose, then follows the neutral glide ratio and speed', () => {
  const f = setup()
  expect(f.advance(1).time).toBe(0)
  const s = run(f, 6)
  expect(s.distance / (300 - s.position.y)).toBeCloseTo(3.3, 1)
  expect(s.speed).toBeCloseTo(32, 1)
  expect(s.position.z).toBeLessThan(-180)
  expect(s.clearance).toBeCloseTo(s.position.y - 0.6)
  expect(
    new Vector3(0, 0, -1).applyQuaternion(s.rotation).dot(s.velocity.clone().normalize()),
  ).toBeCloseTo(1)
})
it('can exchange height for speed and flare, but cannot climb indefinitely', () => {
  const f = setup()
  const s = run(f, 3, { dive: 1 })
  const peak = s.speed
  expect(peak).toBeGreaterThan(42)
  expect(s.pitch).toBeLessThan(-0.8)
  run(f, 2.5, { dive: -1 })
  expect(s.pitch).toBeGreaterThan(0)
  expect(s.speed).toBeLessThan(peak)
  const height = s.position.y
  run(f, 12, { dive: -1 })
  expect(s.position.y).toBeLessThan(height)
  expect(s.pitch).toBeLessThan(0)
})
it('rolls both ways and applies new banking and glide limits without resetting', () => {
  const f = setup()
  const s = run(f, 1, { right: 1 })
  const first = s.bank
  expect(s.position.x).toBeGreaterThan(2)
  expect(new Vector3(1, 0, 0).applyQuaternion(s.rotation).y).toBeLessThan(0)
  f.reset()
  run(f, 1, { right: -1 })
  expect(s.bank).toBeCloseTo(-first)
  expect(s.position.x).toBeLessThan(-2)
  f.configure({ bankAngle: 20, glideRatio: 5 })
  run(f, 2, { right: -1 })
  expect(s.bank).toBeCloseTo(-Math.PI / 9, 3)
  expect(s.time).toBeCloseTo(3)
  run(f, 4)
  expect(s.pitch).toBeCloseTo(-Math.atan(0.2), 2)
})
it('samples identically after reset and at different render rates', () => {
  const f = setup()
  function sequence(fps: number) {
    run(f, 1, { right: 0.35, dive: 0.44 }, fps)
    run(f, 1, { right: -0.41, dive: -0.71 }, fps)
    run(f, 4, {}, fps)
    return [...f.state.position.toArray(), ...f.state.velocity.toArray(), f.state.time]
  }
  const initial = sequence(60)
  for (const hz of [30, 60, 90, 120, 144, 240]) {
    f.reset()
    expect(sequence(hz)).toEqual(initial)
  }
})
it('finds the first cliff contact, freezes the pose and can relaunch above a different surface', () => {
  const f = setup((_, z) => (z < -25 ? 400 : 0))
  const s = run(f, 2)
  expect(s.phase).toBe('contact')
  expect(s.position.z).toBeGreaterThanOrEqual(-25)
  expect(s.position.z).toBeCloseTo(-25, 3)
  expect(s.impactSpeed).toBeGreaterThan(30)
  const t = s.time
  f.advance(0.2, { launch: true })
  expect(s.time).toBe(t)
  f.reset({ position: new Vector3(0, 402, -40) })
  run(f, 1)
  expect(s.position.y).toBeCloseTo(400.6, 3)
  expect(s.clearance).toBe(0)
})
it('validates the launch, caps a long frame and disposes only once', () => {
  const f = setup()
  expect(() => f.reset({ position: new Vector3() })).toThrow()
  expect(() => f.advance(0, { dive: Infinity })).toThrow()
  expect(() => f.advance(-1)).toThrow()
  expect(() => f.configure({ response: 12 })).toThrow()
  expect(() => f.configure({ flare: NaN })).toThrow()
  expect(() => createWingsuit({}, () => NaN)).toThrow()
  f.advance(3, { launch: true })
  expect(f.state.time).toBeCloseTo(0.25)
  f.dispose()
  f.dispose()
  expect(() => f.advance(0.1)).toThrow(/disposed/)
})
it('runs off the lip, transfers momentum and scores one repeatable guided landing', () => {
  const f = setup(siteHeight)
  const route = createRun(f, siteHeight)
  const land = (hz: number) => {
    route.start(true)
    expect(route.current().position.z).toBe(13)
    for (let i = 0; i < hz; i++) route.advance(1 / hz)
    expect(route.result.phase).toBe('leap')
    expect(f.state.velocity.y).toBeGreaterThan(0)
    expect(f.state.position.z).toBeLessThan(8)
    for (let i = 0; i < hz * 44; i++) route.advance(1 / hz)
    expect(route.result).toMatchObject({ phase: 'landed', hits: 10, next: 10, replay: 'done' })
    expect(f.state.position.z).toBeLessThanOrEqual(-820)
    expect(route.chute.impactVelocity.length()).toBeLessThan(4)
    expect(route.score()?.points).toBe(100)
    return route.chute.position.clone()
  }
  expect(land(30)).toEqual(land(144))
  route.options.scoreLanding = false
  expect(route.score()).toBe(null)
  route.reset()
  expect(route.result).toMatchObject({ phase: 'ready', hits: 0, next: 0 })
  expect(route.chute.phase).toBe('packed')
})
it('takes over, opens manually, and crashes on a dive or a missed deployment', () => {
  const f = setup(siteHeight)
  const route = createRun(f, siteHeight)
  route.options.autoDeploy = false
  route.start(true)
  for (let i = 0; i < 31; i++) route.advance(0.1, { right: -0.4 })
  expect(route.result.replay).toBe('idle')
  expect(f.state.bank).toBeLessThan(0)
  route.advance(0.01, { open: true })
  expect(route.result.phase).toBe('opening')
  expect(route.chute.position.distanceTo(f.state.position)).toBeLessThan(0.2)
  expect(route.chute.velocity).toEqual(f.state.velocity)
  for (const dive of [1, 0]) {
    route.start()
    for (let i = 0; i < 400; i++) route.advance(0.1, { dive })
    expect(route.result.phase).toBe('crash')
    expect(route.current().impactVelocity.length()).toBeGreaterThan(dive ? 50 : 30)
    expect(route.score()).toBeNull()
  }
})
it('lets a player land and repeat practice without gates or scoring', () => {
  const route = createRun(setup(siteHeight), siteHeight)
  for (const enabled of [true, false]) {
    route.options.scoreLanding = enabled
    route.start(false, true)
    for (let i = 0; i < 150; i++) route.advance(0.1)
    expect(route.result).toMatchObject({ phase: 'landed', next: 0, hits: 0 })
    expect(!!route.score()).toBe(enabled)
  }
})
