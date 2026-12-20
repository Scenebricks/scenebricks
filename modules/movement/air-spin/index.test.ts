import { expect, it } from 'vitest'
import { createAirSpin, type Spin } from './index'

it.each([-360, -180, 180, 360] as const)('keeps %i° continuous until actual contact', (degrees) => {
  for (const hz of [30, 60, 120, 240]) {
    const s = createAirSpin()
    s.select(degrees)
    s.launch(0.8)
    for (let i = 0; i < hz * 0.6; i++) {
      if (i === hz * 0.2) s.anticipate(0.4)
      const before = s.state.yaw
      const step = s.advance(1 / hz)
      expect((step.yaw - before) * degrees).toBeGreaterThanOrEqual(-1e-8)
      expect(step.count).toBe(0)
    }
    expect(s.state.yaw).toBeCloseTo((degrees * Math.PI) / 180)
    expect(s.land()).toMatchObject({ count: 1, landed: degrees, switched: Math.abs(degrees) === 180 })
    expect(s.land().count).toBe(1)
    s.select(180)
    s.launch(0.5)
    s.advance(0.5)
    expect(s.land().switched).toBe(Math.abs(degrees) === 360)
    expect(s.state.yaw).toBeCloseTo(((degrees + 180) * Math.PI) / 180)
  }
})

it('extends an early turn, keeps the current yaw and ignores late presses', () => {
  const s = createAirSpin()
  s.tap(-1)
  s.tap(-1)
  expect(s.state.queued).toBe(-360)
  s.tap(-1)
  expect(s.state.queued).toBeNull()
  s.tap(2)
  s.tap(-1)
  s.launch(0.6)
  s.advance(0.1)
  const yaw = s.state.yaw
  expect(s.tap(-1)).toBe(true)
  expect(s.state.yaw).toBe(yaw)
  expect(s.advance(0.2).yaw).toBeLessThan(yaw)
  expect(s.tap(1)).toBe(false)
  s.advance(0.3)
  expect(s.land().landed).toBe(-360)
  s.launch(0.6)
  s.advance(0.25)
  expect(s.select(180)).toBe(false)
  expect(s.land().queued).toBeNull()
})

it('rejects bad input, resets after a short landing and cleans up', () => {
  const s = createAirSpin({ duration: 0.5 })
  expect(() => s.select(90 as Spin)).toThrow()
  expect(() => s.configure({ duration: 0 })).toThrow()
  expect(() => s.launch(Infinity)).toThrow()
  expect(() => s.advance(-1)).toThrow()
  s.select(180)
  s.launch(1)
  expect(() => s.launch(1)).toThrow()
  expect(s.advance(0.25).yaw).toBeCloseTo(Math.PI / 2)
  expect(s.land()).toMatchObject({ count: 0, switched: false, yaw: 0, landed: null })
  s.configure({ duration: 0.3 })
  s.select(-180)
  s.launch(1)
  expect(s.advance(0.3).progress).toBe(1)
  s.reset()
  expect(s.state).toMatchObject({
    active: null,
    queued: null,
    landed: null,
    switched: false,
    yaw: 0,
    count: 0,
  })
  s.dispose()
  expect(() => s.tap(1)).toThrow(/disposed/)
})
