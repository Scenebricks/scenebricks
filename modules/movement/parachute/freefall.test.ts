import { Vector3 } from 'three'
import { expect, it } from 'vitest'
import { createParachute, type Parachute, type ParachuteInput } from './index'

const door = new Vector3(0, 560, 0)
const aircraft = new Vector3(0, 0, -32)

function fly(chute: Parachute, seconds: number, axes: ParachuteInput = {}, hz = 60) {
  for (let i = 0; i < Math.round(seconds * hz); i++) chute.advance(1 / hz, axes)
  return chute.state
}

it('waits for an explicit pull, then carries the falling pose and momentum into line stretch', () => {
  const chute = createParachute()
  expect(chute.deploy()).toBe(false)
  const start = door.clone()
  const incoming = aircraft.clone()
  const s = chute.jump(start, incoming)
  start.setScalar(0)
  incoming.setScalar(0)
  expect(s.position).toEqual(door)
  expect(s.velocity).toEqual(aircraft)
  expect(() => chute.jump(door, aircraft)).toThrow()
  expect(() => chute.open(door, aircraft)).toThrow()
  fly(chute, 9, { right: 0.15 })
  expect(s).toMatchObject({ phase: 'freefall', sinceDeploy: 0, inflation: 0 })
  expect(s.heading).toBeGreaterThan(0)
  expect(s.position.x).toBeGreaterThan(0)
  expect(s.velocity.y).toBeLessThan(-40)
  const atPull = { ...s, position: s.position.clone(), velocity: s.velocity.clone() }
  expect(chute.deploy()).toBe(true)
  expect(s).toEqual({ ...atPull, phase: 'opening' })
  chute.advance(1 / 120)
  expect(s.position.distanceTo(atPull.position)).toBeLessThan(0.5)
  expect(s.velocity.distanceTo(atPull.velocity)).toBeLessThan(0.1)
  for (let i = 0; i < 90; i++) {
    expect(chute.deploy()).toBe(false)
    chute.advance(1 / 60)
  }
  expect(s.phase).toBe('canopy')
  expect(s.freefallTime).toBeCloseTo(9)
  expect(s.sinceDeploy).toBeCloseTo(1.5 + 1 / 120)
  expect(s.time).toBeCloseTo(s.freefallTime + s.sinceDeploy)
})

it('loses aircraft speed and falls faster in a dive than with limbs spread', () => {
  function descend(dive: number) {
    const chute = createParachute()
    chute.jump(door, aircraft)
    return fly(chute, 9, { dive })
  }
  const spread = descend(-1)
  const neutral = descend(0)
  const dive = descend(1)
  expect(-neutral.velocity.z).toBeLessThan(-aircraft.z / 2)
  expect(-dive.velocity.y).toBeGreaterThan(-neutral.velocity.y)
  expect(-neutral.velocity.y).toBeGreaterThan(-spread.velocity.y)
  expect(spread.clearance).toBeGreaterThan(neutral.clearance)
  expect(neutral.clearance).toBeGreaterThan(dive.clearance)
  expect(dive.phase).toBe('freefall')
})

it('crashes on an unprotected impact or last-second pull and clears all jump state on reset', () => {
  const chute = createParachute()
  for (const latePull of [false, true]) {
    const s = chute.jump(door, aircraft)
    for (let i = 0; i < 240 && s.clearance > 10; i++) chute.advance(0.1)
    expect(s.phase).toBe('freefall')
    if (latePull) expect(chute.deploy()).toBe(true)
    fly(chute, 1)
    expect(s.phase).toBe('crash')
    expect(s.inflation).toBeLessThan(1)
    expect(s.impactVelocity.y).toBeLessThan(-40)
    expect(chute.deploy()).toBe(false)
    chute.reset()
    expect(s).toEqual(createParachute().state)
  }
})

it('detects a raised ridge during freefall even when one display frame spans it', () => {
  const chute = createParachute((_, z) => (z <= -5 && z >= -6 ? 600 : 0))
  chute.jump(door, aircraft)
  const s = chute.advance(0.25)
  expect(s.phase).toBe('crash')
  expect(s.position.z).toBeCloseTo(-5, 3)
  expect(s.position.z).toBeGreaterThanOrEqual(-5)
  expect(s.impactVelocity.z).toBeLessThan(-25)
  expect(s.sinceDeploy).toBe(0)
})

it('repeats the same steered jump, opening and landing at 30, 60 and 144 Hz', () => {
  function drop(hz: number) {
    const chute = createParachute()
    chute.jump(door, aircraft)
    fly(chute, 4, { dive: 0.4, right: 0.15 }, hz)
    fly(chute, 8, { right: -0.1 }, hz)
    chute.deploy()
    fly(chute, 2, { right: 0.4 }, hz)
    return fly(chute, 60, {}, hz)
  }
  const landing = drop(60)
  expect(landing.phase).toBe('landed')
  expect(landing.freefallTime).toBeCloseTo(12)
  expect(drop(30)).toEqual(landing)
  expect(drop(144)).toEqual(landing)
})

it('completes every supported opening duration on the exact simulation tick', () => {
  const chute = createParachute()
  // 0.70–2.20 s in 0.05 s increments. Each increment is six simulation ticks.
  for (let ticks = 84; ticks <= 264; ticks += 6) {
    chute.reset()
    chute.configure({ openingTime: ticks / 120 })
    const s = chute.jump(door, aircraft)
    chute.deploy()
    fly(chute, (ticks - 1) / 120, {}, 120)
    expect(s.phase).toBe('opening')
    expect(s.inflation).toBeLessThan(1)
    chute.advance(1 / 120)
    expect(s).toMatchObject({ phase: 'canopy', inflation: 1 })
  }
})

it('samples the opening duration when pulling and uses updated tuning for the next jump', () => {
  const chute = createParachute()
  chute.jump(door, aircraft)
  chute.configure({ openingTime: 2.2 })
  chute.deploy()
  fly(chute, 0.5)
  chute.configure({ openingTime: 0.7 })
  const s = fly(chute, 0.6)
  expect(s.inflation).toBeCloseTo(0.5)
  expect(s.phase).toBe('opening')
  fly(chute, 1.1)
  expect(s).toMatchObject({ phase: 'canopy', inflation: 1 })
  chute.reset()
  chute.jump(door, aircraft)
  chute.deploy()
  fly(chute, 0.7)
  expect(s).toMatchObject({ phase: 'canopy', inflation: 1 })
})

it('retunes drag, glide and steering live and rejects invalid patches atomically', () => {
  expect(() => createParachute(undefined, undefined, { openingTime: 0 })).toThrow()
  const chute = createParachute(undefined, undefined, { terminalSpeed: 40 })
  const s = chute.jump(new Vector3(0, 3500, 0), new Vector3())
  fly(chute, 20)
  expect(s.velocity.y).toBeCloseTo(-40, 1)
  chute.configure({ terminalSpeed: 70 })
  fly(chute, 20)
  expect(s.velocity.y).toBeCloseTo(-70, 0)
  chute.deploy()
  fly(chute, 4)
  chute.configure({ canopySpeed: 7, sinkRate: 4, turnRate: 45 })
  expect(() => chute.configure({ canopySpeed: 11, sinkRate: NaN })).toThrow()
  expect(() => chute.configure({ turnRate: 136 })).toThrow()
  expect(() => chute.configure({ terminalSpeed: 39 })).toThrow()
  fly(chute, 4)
  expect(s.velocity.z).toBeCloseTo(-7, 3)
  expect(s.velocity.y).toBeCloseTo(-4, 3)
  fly(chute, 2, { right: 1 })
  const heading = s.heading
  fly(chute, 1, { right: 1 })
  expect(s.heading - heading).toBeCloseTo(Math.PI / 4, 3)
})
