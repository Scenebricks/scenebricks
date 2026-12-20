import { beforeAll, it, expect, onTestFinished } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { createSpiralTrack, createSpiralGravity } from './index'

beforeAll(async () => {
  await RAPIER.init()
})

function runner() {
  const motion = createSpiralGravity()
  onTestFinished(motion.dispose)
  return motion
}
const localUp = new Vector3(0, 1, 0)
it('unrolls a finite spiral with flat ends and a smooth orthonormal basis on all lanes', () => {
  const path = createSpiralTrack()
  const epsilon = 1e-4
  for (const lane of [-2, 0, 2]) {
    for (let n = 0; n <= 120; n++) {
      const s = (path.length * n) / 120
      const frame = path.sample(s, lane)
      const a = path
        .sample(s + epsilon, lane)
        .position.sub(frame.position)
        .divideScalar(epsilon)
      const b = path
        .sample(s, lane + epsilon)
        .position.sub(frame.position)
        .divideScalar(epsilon)
      expect(a.distanceTo(frame.forward)).toBeLessThan(1e-5)
      expect(b.distanceTo(frame.right)).toBeLessThan(1e-5)
      expect(frame.forward.clone().cross(frame.up).distanceTo(frame.right)).toBeLessThan(1e-10)
      expect(localUp.clone().applyQuaternion(frame.rotation).distanceTo(frame.up)).toBeLessThan(1e-10)
    }
  }
  expect(path.sample(0).up.y).toBeCloseTo(1)
  expect(path.sample(path.length).up.y).toBeCloseTo(1)
  expect(path.sample(path.lead + path.perTurn).position.x).toBeCloseTo(path.pitch)
})

it('orients the runner at vertical walls, upside down and upright again without losing contact', () => {
  const { track, state, reset, advance } = runner()
  for (const turn of [0, 0.25, 0.5, 0.75, 1, 1.5, 2]) {
    reset(track.lead + track.perTurn * turn)
    expect(state.gravity.y).toBeCloseTo(-22 * Math.cos(turn * 2 * Math.PI))
    expect(state.gravity.z).toBeCloseTo(-22 * Math.sin(turn * 2 * Math.PI))
  }
  reset()
  for (let i = 0; i < 1800; i++) {
    const old = state.rotation.clone()
    advance(1 / 120, { forward: 1, sprint: true })
    expect(old.angleTo(state.rotation)).toBeLessThan(0.02)
    expect(
      state.gravity.clone().normalize().dot(localUp.clone().applyQuaternion(state.rotation)),
    ).toBeCloseTo(-1)
    expect(state.grounded).toBe(true)
  }
  expect(state.distance).toBeCloseTo(track.length, 4)
  expect(state.speed).toBeCloseTo(0)
  advance(0.2, { forward: -1 })
  expect(state.distance).toBeLessThan(track.length - 0.4)
})
it('jumps downward at the crown and lands on the ceiling even when the button stays held', () => {
  const { track, reset, state, advance } = runner()
  reset(track.lead + track.perTurn * 0.5)
  const y = state.position.y
  let apex = y
  for (let i = 0; i < 220; i++) {
    advance(1 / 120, { jump: true })
    apex = Math.min(apex, state.position.y)
    expect(state.inverted).toBe(true)
  }
  expect(y - apex).toBeCloseTo(1.65, 1)
  expect(state.position.y).toBeCloseTo(y)
  expect(state).toMatchObject({ grounded: true, jumps: 1, landings: 1 })
  advance(0, { jump: false })
  advance(0, { jump: true })
  advance(1 / 120)
  expect(state).toMatchObject({ grounded: false, jumps: 2, landings: 1 })
})
it('lands on the next part of the loop when moving in mid-air', () => {
  const r = runner()
  const { track, state } = r
  r.reset(track.lead + track.perTurn * 0.45)
  for (let i = 0; i < 120; i++) r.advance(1 / 120, { forward: 1, jump: i === 0 })
  expect(state).toMatchObject({ grounded: true, landings: 1, inverted: true })
  expect(state.surface.angle).toBeGreaterThan(Math.PI)
  expect(state.position.distanceTo(track.sample(state.distance, state.lane).position)).toBeLessThan(
    1e-10,
  )
})
it('matches a steering, sprinting and jumping run at different render rates', () => {
  const r = runner()
  function run(hz: number) {
    r.reset()
    for (let i = 0; i < hz * 10; i++)
      r.advance(1 / hz, {
        forward: 1,
        right: i < hz * 0.5 ? 1 : 0,
        sprint: i >= hz * 2,
        jump: i === hz * 4,
      })
    return { x: r.state.position.toArray(), d: r.state.distance, landings: r.state.landings }
  }
  const reference = run(30)
  expect(reference.landings).toBe(1)
  for (const hz of [60, 120, 240]) expect(run(hz)).toEqual(reference)
})
it('applies live settings, contains the runner at the edges and clears a jump on reset', () => {
  const r = runner()
  r.configure({ gravity: 9, jumpHeight: 2, runSpeed: 10 })
  expect(r.state.gravity.y).toBe(-9)
  for (let i = 0; i < 50; i++) r.advance(1 / 60, { forward: 1 })
  expect(r.state.speed).toBeCloseTo(10)
  for (let i = 0; i < 60; i++) r.advance(1 / 60, { right: 1 })
  expect(r.state.lane).toBeCloseTo(r.track.width / 2 - 0.29)
  r.advance(0.15, { jump: true })
  r.reset()
  r.advance(0.1)
  expect(r.state).toMatchObject({
    grounded: true,
    jumps: 0,
    landings: 0,
    lane: 0,
    distance: 0,
    height: 0,
  })
})
it('catches repeated jumps against both end stops even at maximum pull', () => {
  const r = runner()
  r.configure({ runSpeed: 11, sprintMultiplier: 2, gravity: 40, jumpHeight: 3 })
  for (const sign of [-1, 1]) {
    const stop = sign < 0 ? 0 : r.track.length
    r.reset(stop, sign * 2.21)
    for (let i = 0; i < 440; i++) {
      r.advance(1 / 120, { forward: sign, right: sign, sprint: true, jump: i % 110 === 0 })
    }
    expect(r.state.distance).toBeCloseTo(stop)
    expect(r.state.lane).toBeCloseTo(sign * 2.21)
    expect(r.state).toMatchObject({ grounded: true, jumps: 4, landings: 4 })
  }
})
it('rejects overlapping turns, invalid input and use after disposal', () => {
  expect(() => createSpiralTrack({ pitch: 2 })).toThrow()
  expect(() => createSpiralTrack({ turns: 0.5 })).toThrow()
  const r = runner()
  expect(() => r.configure({ gravity: 0 })).toThrow()
  expect(() => r.reset(Infinity)).toThrow()
  expect(() => r.advance(NaN)).toThrow()
  expect(() => r.advance(0, { right: Infinity })).toThrow()
  r.dispose()
  expect(() => r.advance(0.2)).toThrow(/disposed/)
  expect(() => r.configure({})).toThrow(/disposed/)
})
