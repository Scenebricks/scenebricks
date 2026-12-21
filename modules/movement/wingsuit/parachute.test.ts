import { Vector3 } from 'three'
import { expect, it } from 'vitest'
import { scoreLanding } from './landing'
import { createParachute, harnessHeight } from './parachute'

const start = new Vector3(0, 55, 0)
const inbound = new Vector3(0, -9, -31)
type Canopy = ReturnType<typeof createParachute>
function finish(chute: Canopy, dive = 0) {
  for (let i = 0; i < 360 && (chute.state.phase === 'opening' || chute.state.phase === 'canopy'); i++) {
    chute.advance(0.25, { dive })
  }
  return chute.state
}

it('takes over the incoming pose without packed time, inflates gradually and lands on level ground', () => {
  const chute = createParachute(() => 2)
  chute.advance(0.22)
  const s = chute.open(start, inbound)
  expect(s.phase).toBe('opening')
  expect(s.position.equals(start)).toBe(true)
  expect(s.velocity.equals(inbound)).toBe(true)
  const clearance = s.clearance
  chute.advance(1 / 120)
  expect(s.time).toBeCloseTo(1 / 120)
  expect(s.clearance).toBeLessThan(clearance)
  chute.advance(0.25)
  expect(s.inflation).toBeGreaterThan(0)
  expect(s.inflation).toBeLessThan(1)
  for (let i = 0; i < 16; i++) chute.advance(0.25)
  expect(s.phase).toBe('canopy')
  expect(s.inflation).toBe(1)
  expect(-s.velocity.z).toBeGreaterThan(9)
  expect(-s.velocity.z).toBeLessThan(12)
  expect(-s.velocity.y).toBeGreaterThan(3)
  expect(-s.velocity.y).toBeLessThan(4)
  finish(chute)
  expect(s.phase).toBe('landed')
  expect(s.position.y).toBeCloseTo(2 + harnessHeight, 3)
  expect(s.distance).toBeCloseTo(-s.position.z, 3)
  expect(s.clearance).toBe(0)
  expect(s.velocity.length()).toBe(0)
  expect(s.impactVelocity.z).toBeLessThan(-9)
  const landed = s.position.clone(),
    time = s.time
  chute.advance(0.2, { right: 1 })
  expect(s.position.equals(landed)).toBe(true)
  expect(s.time).toBe(time)
  expect(start.toArray()).toEqual([0, 55, 0])
  expect(inbound.toArray()).toEqual([0, -9, -31])
})

it('banks symmetrically and repeats the same path at different display rates after reset', () => {
  const chute = createParachute()
  function turn(hz: number, right: number) {
    chute.reset()
    expect(chute.state).toMatchObject({ phase: 'packed', inflation: 0, bank: 0, time: 0, distance: 0 })
    const s = chute.open(start, inbound)
    for (let n = 0; n < 2 * hz; n++) chute.advance(1 / hz, { right: n >= hz ? right : 0 })
    return {
      heading: s.heading,
      bank: s.bank,
      position: s.position.toArray(),
      velocity: s.velocity.toArray(),
    }
  }
  const right = turn(30, 1)
  expect(right.heading).toBeGreaterThan(0)
  expect(right.bank).toBeGreaterThan(0)
  expect(right.position[0]).toBeGreaterThan(1)
  expect(turn(144, 1)).toEqual(right)
  expect(turn(60, -1).position[0]).toBeCloseTo(-right.position[0])
})

it('flaring reduces the landing speed while sustained diving crashes under an open canopy', () => {
  function touchdown(dive: number) {
    const chute = createParachute()
    chute.open(start, inbound)
    return finish(chute, dive)
  }
  const flare = touchdown(-1),
    neutral = touchdown(0),
    dive = touchdown(1)
  expect(flare.phase).toBe('landed')
  expect(flare.impactVelocity.length()).toBeLessThan(neutral.impactVelocity.length())
  expect(flare.time).toBeGreaterThan(neutral.time)
  expect(dive.inflation).toBe(1)
  expect(dive.phase).toBe('crash')
  expect(dive.impactVelocity.y).toBeLessThan(neutral.impactVelocity.y)
})

it('hands off an early collision to the crash rig, then clears impact data on reset', () => {
  const chute = createParachute()
  chute.open(new Vector3(0, 3, 0), inbound)
  const s = finish(chute, -1)
  expect(s.phase).toBe('crash')
  expect(s.inflation).toBeLessThan(1)
  expect(s.impactVelocity.z).toBeLessThan(-20)
  expect(s.velocity.length()).toBe(0)
  chute.reset()
  expect(s.impactVelocity.length()).toBe(0)
  expect(s.position.length()).toBe(0)
})

it('rejects steep ground and forbidden water even at normal descent speed', () => {
  const slope = createParachute((x) => x * 2)
  const water = createParachute(
    () => 0,
    (_x, z) => z >= -10,
  )
  for (const chute of [slope, water]) {
    chute.open(start, inbound)
    const s = finish(chute)
    expect(s.phase).toBe('crash')
    expect(s.inflation).toBe(1)
    expect(s.position.z).toBeLessThan(-10)
  }
})

it('stops at a cliff edge instead of tunnelling through the height jump', () => {
  const chute = createParachute((_, z) => (z < -70 ? 100 : 0))
  chute.open(start, inbound)
  const s = finish(chute)
  expect(s.phase).toBe('crash')
  expect(s.position.z).toBeGreaterThanOrEqual(-70)
  expect(s.position.z).toBeCloseTo(-70, 3)
})

it('validates opening, terrain and controls before accepting updates', () => {
  const chute = createParachute()
  expect(() => chute.open(new Vector3(), inbound)).toThrow()
  expect(() => chute.open(start, new Vector3(NaN, 0, 1))).toThrow()
  expect(() => createParachute(() => NaN).open(start, inbound)).toThrow()
  chute.open(start, inbound)
  expect(() => chute.open(start, inbound)).toThrow()
  expect(() => chute.advance(-1)).toThrow()
  expect(() => chute.advance(0.1, { dive: NaN })).toThrow()
  expect(() => chute.advance(0.1, { right: Infinity })).toThrow()
  expect(chute.state.time).toBe(0)
})

it('scores horizontal distance from an offset centre and distinguishes the rim from a miss', () => {
  const center = { x: 12, z: -4 }
  const score = (x: number, z: number) => scoreLanding({ x, z }, center, 10)
  expect(score(12, -4)).toEqual({ distance: 0, inside: true, points: 100 })
  expect(score(15, 0)).toEqual({ distance: 5, inside: true, points: 53 })
  expect(score(6, 4)).toEqual({ distance: 10, inside: true, points: 1 })
  expect(score(12, 6.01)).toMatchObject({ inside: false, points: 0 })
  expect(() => scoreLanding(center, center, 0)).toThrow()
  expect(() => score(NaN, 0)).toThrow()
})
