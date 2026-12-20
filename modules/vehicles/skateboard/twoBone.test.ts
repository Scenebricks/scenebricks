import { expect, it } from 'vitest'
import { Vector3 } from 'three'
import { createTwoBoneIK } from './twoBone'

it('preserves the skateboard knee bend and the exact planted foot without changing inputs', () => {
  const solve = createTwoBoneIK(0.416, 0.416)
  const hip = new Vector3(0.04, 0.81, -0.14)
  const ankle = new Vector3(-0.25, 0.0745, -0.1)
  const pole = new Vector3(-1, 0, -0.35)
  const before = [hip, ankle, pole].map((v) => v.clone())
  const knee = new Vector3(),
    foot = new Vector3()
  expect(solve(hip, ankle, pole, knee, foot)).toBe(true)
  expect([hip, ankle, pole]).toEqual(before)
  expect(foot).toEqual(ankle)

  // The original rider placed the knee on a circle halfway to the foot.
  const normal = ankle.clone().sub(hip).normalize()
  const radial = pole.clone().projectOnPlane(normal).normalize()
  const radius = Math.sqrt(0.416 ** 2 - hip.distanceToSquared(ankle) / 4)
  const expected = hip.clone().lerp(ankle, 0.5).addScaledVector(radial, radius)
  expect(knee.distanceTo(expected)).toBeLessThan(1e-12)
})

it('aims an unequal arm at the target and mirrors the elbow with the pole', () => {
  const solve = createTwoBoneIK(3, 4)
  const origin = new Vector3(3, 7, 11),
    target = new Vector3(3, 7, 16)
  const joint = new Vector3(),
    tip = new Vector3()
  for (const side of [1, -1]) {
    expect(solve(origin, target, new Vector3(0, side, 0.7), joint, tip)).toBe(true)
    expect(joint.distanceTo(new Vector3(3, 7 + side * 2.4, 12.8))).toBeLessThan(1e-12)
    expect(tip).toEqual(target)
  }
})

it('clamps at both reach limits without stretching either link, including an inverted fold', () => {
  const origin = new Vector3(),
    joint = new Vector3(),
    tip = new Vector3()
  for (const [upper, lower] of [
    [2, 1],
    [1, 2],
  ]) {
    const solve = createTwoBoneIK(upper, lower)
    for (const d of [0.25, 1, 1 + 1e-10, 3 - 1e-10, 3, 20]) {
      const target = new Vector3(0, d, 0)
      expect(solve(origin, target, new Vector3(1, 1, 1), joint, tip)).toBe(d >= 1 && d <= 3)
      expect(tip).toEqual(new Vector3(0, Math.max(1, Math.min(d, 3)), 0))
      expect(joint.length()).toBeCloseTo(upper, 12)
      expect(joint.distanceTo(tip)).toBeCloseTo(lower, 12)
      if (d > 1 && d < 3) expect(joint.x).toBeGreaterThan(0)
      else expect(joint.x).toBe(0)
    }
  }
})

it('folds to coincident targets and uses a deterministic bend for zero and parallel poles', () => {
  const origin = new Vector3(),
    joint = new Vector3(),
    tip = new Vector3()
  const pole = new Vector3(0, 0, -2)
  const equal = createTwoBoneIK(1, 1)
  expect(equal(origin, origin, pole, joint, tip)).toBe(true)
  expect(joint).toEqual(new Vector3(0, 0, -1))
  expect(tip).toEqual(origin)
  expect(createTwoBoneIK(1, 2)(origin, origin, pole, joint, tip)).toBe(false)
  expect(tip).toEqual(new Vector3(0, 0, 1))
  for (const target of [origin, new Vector3(1, 0, 0), new Vector3(1, 1, 1), new Vector3(0, 1e-20, 0)]) {
    for (const direction of [origin, target.clone().negate()]) {
      expect(equal(origin, target, direction, joint, tip)).toBe(true)
      expect(tip).toEqual(target)
      expect(joint.length()).toBeCloseTo(1, 12)
      expect(joint.distanceTo(tip)).toBeCloseTo(1, 12)
      const expected = joint.clone()
      equal(origin, new Vector3(1, 1, 0), pole, joint, tip)
      equal(origin, target, direction, joint, tip)
      expect(joint).toEqual(expected)
    }
  }
})

it('rejects invalid data and aliased outputs before writing a pose', () => {
  for (const length of [0, -1, NaN, Infinity]) {
    expect(() => createTwoBoneIK(length, 1)).toThrow(RangeError)
    expect(() => createTwoBoneIK(1, length)).toThrow(RangeError)
  }
  const solve = createTwoBoneIK(1, 1)
  const v = new Vector3(),
    invalid = new Vector3(1, NaN, 0)
  const joint = new Vector3(1, 2, 3),
    tip = new Vector3(4, 5, 6)
  expect(() => solve(invalid, v, v, joint, tip)).toThrow(RangeError)
  expect(() => solve(v, invalid, v, joint, tip)).toThrow(RangeError)
  expect(() => solve(v, v, invalid, joint, tip)).toThrow(RangeError)
  expect(() => solve(v, v, v, joint, joint)).toThrow()
  expect(() => solve(v, v, v, v, tip)).toThrow()
  expect(() => solve(v, v, v, joint, v)).toThrow()
  expect(joint).toEqual(new Vector3(1, 2, 3))
  expect(tip).toEqual(new Vector3(4, 5, 6))
  expect(v).toEqual(new Vector3())
})
