import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, it, expect, onTestFinished } from 'vitest'
import { Vector3 } from 'three'
import { createMotorcycle, type BikeInput, wheelRadius } from './index'
import { createLine, routines } from './demo/line'
beforeAll(async () => {
  await RAPIER.init()
})
function rig(hz = 120) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = 1 / hz
  const bike = createMotorcycle(world),
    s = bike.state
  function hold(seconds: number, input: BikeInput = {}) {
    for (let i = 0; i < Math.round(seconds * hz); i++) {
      bike.step(input)
      world.step()
    }
  }
  onTestFinished(() => {
    bike.dispose()
    world.free()
  })
  return { bike, s, world, hold }
}
it('rides on the rear wheel, releases smoothly and preserves both axle spacings', () => {
  const { s, hold } = rig()
  hold(2, { wheelie: true })
  expect(s.mode).toBe('wheelie')
  expect(s.front.y).toBeGreaterThan(1.3)
  expect(s.rear.y).toBeCloseTo(wheelRadius)
  expect(s.front.distanceTo(s.rear)).toBeCloseTo(1.54)
  expect(Math.abs(s.balance)).toBeLessThan(0.1)
  hold(0.12)
  expect(s.pitch).toBeGreaterThan(0.5)
  hold(0.9)
  expect(s.contact).toBe('both')
  expect(s.pitch).toBe(0)
})
it('pins a braked front wheel during a spin and steers the rear in either direction', () => {
  const { s, hold } = rig()
  hold(1.3, { throttle: 1 })
  hold(1.3, { brake: 1 })
  expect(s.mode).toBe('stoppie')
  const pin = s.front.clone(),
    rear = s.rear.clone()
  expect(s.speed).toBe(0)
  expect(pin.y).toBeCloseTo(wheelRadius)
  hold(1.1, { brake: 1, steer: 1 })
  expect(s.spin).toBeLessThan(-2.9)
  expect(s.front.distanceTo(pin)).toBeLessThan(1e-6)
  expect(s.rear.distanceTo(rear)).toBeGreaterThan(1.5)
  hold(2.4, { brake: 1, steer: -1 })
  expect(s.spin).toBeGreaterThan(2)
  expect(s.front.distanceTo(pin)).toBeLessThan(1e-6)
  hold(1)
  expect(s.mode).toBe('ride')
})
it('requires speed to lift the rear and lets a partial brake stop on two wheels', () => {
  const { hold, s } = rig()
  hold(0.3, { throttle: 1 })
  hold(0.9, { brake: 1 })
  expect(s.mode).toBe('ride')
  hold(2, { throttle: 1 })
  hold(3, { brake: 0.62 })
  expect(s).toMatchObject({ speed: 0, contact: 'both', falls: 0 })
})
it('separates the drift heading from travel and recovers at the configured grip rate', () => {
  const { s, bike, hold } = rig()
  hold(1.5, { throttle: 1 })
  hold(0.75, { steer: 1, drift: true, throttle: 1 })
  expect(s.mode).toBe('drift')
  expect(s.slip).toBeGreaterThan(0.9)
  const slip = s.slip
  bike.configure({ grip: 2 })
  hold(0.5)
  expect(s.slip).toBeCloseTo(slip / Math.E, 4)
  bike.configure({ grip: 9 })
  hold(0.5)
  expect(s.slip).toBeLessThan(0.01)
})
it('overbalances on low assist, recovers, then lets the rider feather the lift', () => {
  const { s, bike, hold } = rig()
  bike.configure({ balanceAssist: 0 })
  hold(3.6, { wheelie: true })
  expect(s).toMatchObject({ mode: 'recovery', falls: 1 })
  hold(1.5)
  expect(s.mode).toBe('ride')
  for (let i = 0; i < 720; i++) bike.step({ wheelie: s.balance < 0.42 })
  expect(s).toMatchObject({ falls: 1, mode: 'wheelie' })
})
it('stops at a fixed barrier, resets and rejects invalid control values', () => {
  const { s, bike, world, hold } = rig()
  world.createCollider(RAPIER.ColliderDesc.cuboid(3, 2, 0.2).setTranslation(0, 1, -6))
  world.step()
  hold(2, { throttle: 1 })
  expect(s.blocked).toBe(true)
  expect(s.position.z).toBeGreaterThan(-4.7)
  bike.reset({ position: new Vector3(1, 0, 1) })
  expect(s).toMatchObject({ speed: 0, blocked: false, spin: 0, distance: 0 })
  expect(() => bike.step({ brake: NaN })).toThrow()
  expect(() => bike.configure({ balanceAssist: 1.1 })).toThrow()
  bike.dispose()
  expect(() => bike.step()).toThrow(/disposed/)
})
it('keeps cornering close across fixed step frequencies', () => {
  const run = (hz: number) => {
    const { hold, s } = rig(hz)
    hold(1.5, { throttle: 1 })
    hold(0.8, { steer: 0.52, throttle: 1 })
    return s.position
  }
  const p = run(120)
  for (const rate of [30, 60]) expect(run(rate).distanceTo(p)).toBeLessThan(0.5)
})
it.each(routines)('demonstrates %s with normal input, then returns control', (routine) => {
  const line = createLine()
  onTestFinished(line.dispose)
  const t = line.status
  t.routine = routine
  line.reset(true)
  for (let i = 0; i < 170 && t.replay === 'running'; i++) line.advance(0.1)
  expect(t.replay).toBe('done')
  if (routine === 'Full line' || routine === 'Wheelie') expect(t.wheelie).toBeGreaterThan(2)
  if (routine === 'Full line' || routine === 'Drift') expect(t.drift).toBeGreaterThan(6)
  if (routine === 'Full line' || routine === 'Front spin') expect(t.front).toBeGreaterThan(6.2)
  line.reset(true)
  line.advance(0.1, { throttle: 1 })
  expect(t.replay).toBe('idle')
})
