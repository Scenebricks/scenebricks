import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { beforeAll, expect, it, onTestFinished } from 'vitest'
import { createSkateboard } from '../../vehicles/skateboard'
import { createRider } from '../../vehicles/skateboard/rider'
import { createActiveRagdoll } from './index'
import { createFallReplay } from './demo/replay'

beforeAll(async () => {
  await RAPIER.init()
})

const dt = 1 / 120
function setup(height = 0) {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  world.timestep = 1 / 90
  const timestep = world.timestep
  const floor = world.createCollider(
    RAPIER.ColliderDesc.cuboid(100, 1, 100).setTranslation(0, height - 1, 0),
  )
  world.step()
  const board = createSkateboard(world)
  const rider = createRider('stylized')
  const fall = createActiveRagdoll(world, board, rider)
  onTestFinished(() => {
    fall.dispose()
    rider.dispose()
    board.dispose()
    world.free()
  })
  fall.reset({ x: 0, y: height, z: 0 })
  const bone = (name: string) => rider.skeleton!.getBoneByName(name)!.getWorldPosition(new Vector3())
  return { world, floor, board, rider, fall, bone, timestep }
}

it('braces on a raised surface, gets back onto the deck and rearms only after release', () => {
  const top = 1.25
  const { world, floor, bone, fall, board } = setup(top)
  const upright = bone('head').y
  const phases = [fall.state.phase]
  let low = upright
  let impact = 0
  let firstContact: Vector3 | undefined
  for (let i = 0; i < 600; i++) {
    const state = fall.advance(dt, { fall: true })
    if (state.phase !== phases.at(-1)) phases.push(state.phase)
    if (state.phase === 'ride') continue
    low = Math.min(low, bone('head').y)
    impact = Math.max(impact, state.peakImpact)
    expect(state.focus.distanceTo(bone('chest'))).toBeLessThan(0.3)
    if (firstContact) {
      expect(state.handContact).toBe(true)
      expect(state.contactPoint).toEqual(firstContact)
      continue
    }
    if (!state.handContact) continue
    // Validate the first reported contact against Rapier and the actual
    // skeleton on the same tick, even when the floor is above world zero.
    const point = state.contactPoint.clone()
    let error = Infinity
    const touching: RAPIER.Collider[] = []
    world.contactPairsWith(floor, (c) => touching.push(c))
    const hands = [bone('hand_front'), bone('hand_rear')]
    for (const c of touching) {
      world.contactPair(floor, c, (manifold) => {
        for (let j = 0; j < manifold.numSolverContacts(); j++) {
          const p = manifold.solverContactPoint(j)
          if (p) error = Math.min(error, point.distanceTo(p))
        }
      })
    }
    expect(error).toBeLessThan(0.05)
    expect(Math.min(...hands.map((hand) => hand.distanceTo(point)))).toBeLessThan(0.2)
    firstContact = point
  }
  expect(phases).toEqual(['ride', 'brace', 'fall', 'down', 'rise', 'ride'])
  expect(impact).toBeGreaterThan(0)
  expect(firstContact).toBeDefined()
  expect(low).toBeLessThan(upright - 0.5)
  expect(low).toBeGreaterThan(top)
  expect(bone('head').y).toBeCloseTo(upright, 2)
  expect(board.state.grounded).toBe(true)
  expect(board.state.position.y).toBeCloseTo(top, 4)
  expect(world.bodies.len()).toBe(0)
  for (let i = 0; i < 60; i++) fall.advance(dt, { push: 1 })
  expect(board.state.speed).toBeGreaterThan(1)
  // A tap shorter than one fixed step must survive until the next tick.
  expect(fall.advance(dt / 2, { fall: true }).phase).toBe('ride')
  expect(fall.advance(dt / 2).phase).toBe('brace')
  expect(fall.state.handContact).toBe(false)
})

it('keeps the knees, boots and deck above the landing plane and remounts before steering', () => {
  const top = 1.25
  const { board, bone, rider, fall } = setup(top)
  const deck = rider.root.getObjectByName('Board')!
  const origin = deck.position.clone()
  let lowest = Infinity,
    samples = 0,
    deckError = 0
  for (let i = -132; i < 400; i++) {
    const state = fall.advance(dt, { push: i < -18 ? 1 : 0, fall: i === 0 })
    if (state.phase !== 'rise') continue
    samples++
    deckError = Math.max(deckError, Math.abs(deck.getWorldPosition(new Vector3()).y - top))
    for (const joint of ['shin_front', 'shin_rear', 'foot_front', 'foot_rear'])
      lowest = Math.min(lowest, bone(joint).y - top)
  }
  expect(samples).toBeGreaterThan(120)
  expect(lowest).toBeGreaterThan(0.12)
  expect(deckError).toBeLessThan(0.01)
  expect(fall.state.phase).toBe('ride')
  expect(deck.position).toEqual(origin)
  for (let i = 0; i < 80; i++) fall.advance(dt, { steer: 1, push: 1 })
  expect(Math.abs(board.state.heading)).toBeGreaterThan(0.05)
  expect(deck.position).toEqual(origin)
})

it('samples the thumbnail on the same input sequence used in the portable clip', () => {
  const { fall, bone } = setup()
  const replay = createFallReplay(fall)
  replay.thumbnail()
  const hand = bone('hand_front')
  const approach = replay.approach
  expect(fall.state.phase).toBe('fall')
  replay.start()
  for (let i = 0; i < 64; i++) replay.advance(1 / 30)
  expect(replay.approach).toEqual(approach)
  expect(bone('hand_front').distanceTo(hand)).toBeLessThan(1e-5)
  for (let i = 0; i < 120; i++) replay.advance(1 / 30)
  expect(replay.status).toBe('done')
  expect(fall.state).toMatchObject({ phase: 'ride', handContact: true, bodyCount: 0 })
})

it('keeps the rider aboard on a low-speed bump but triggers a fall on a hard collision', () => {
  const { world, board, fall } = setup()
  world.createCollider(RAPIER.ColliderDesc.cuboid(4, 1, 0.5).setTranslation(0, 1, -6.5))
  world.step()
  function hitWall(z: number) {
    fall.reset({ x: 0, y: 0, z })
    for (let tick = 0; tick < 300; tick++) {
      const { phase } = fall.advance(dt, { push: 1 })
      if (board.state.velocity.z > 0 || phase !== 'ride') {
        expect(board.state.position.z).toBeGreaterThan(-6)
        expect(board.state.position.z).toBeLessThan(-5.5)
        return phase
      }
    }
    throw Error('Rider never hit the wall')
  }
  expect(hitWall(-5)).toBe('ride')
  expect(hitWall(0)).toBe('brace')
})

it('replays the moving fall on the same physical ticks at 30, 60 and 120 Hz', () => {
  function trace(hz: number) {
    const { fall, bone, board } = setup()
    for (let i = 0; i < hz; i++) fall.advance(1 / hz, { push: 1 })
    expect(board.state.speed).toBeGreaterThan(3)
    const frames = []
    let sawFall = false
    for (let i = 0; i < hz * 4; i++) {
      const state = fall.advance(1 / hz, { fall: i === 0 })
      if (state.phase === 'fall') sawFall = true
      if ((i + 1) % (hz / 30)) continue
      const sample = [
        ...state.focus.toArray(),
        ...bone('pelvis').toArray(),
        ...bone('hand_front').toArray(),
        state.peakImpact,
      ]
      frames.push([state.phase, state.handContact, ...sample.map((v) => Math.round(v * 10000))])
    }
    expect(sawFall).toBe(true)
    expect(fall.state.phase).toBe('ride')
    return frames
  }
  const reference = trace(120)
  expect(trace(60)).toEqual(reference)
  expect(trace(30)).toEqual(reference)
})

it('changes recovery duration on the next fall without rebuilding the rider', () => {
  const { fall } = setup()
  function ticks(recovery: number) {
    fall.reset()
    fall.configure({ recovery })
    let rising = 0
    for (let i = 0; i < 720; i++) {
      const { phase } = fall.advance(dt, { fall: i === 0 })
      if (phase === 'rise') rising++
      if (phase === 'ride' && rising) return rising
    }
    throw Error('Recovery never completed')
  }
  expect(ticks(1.6) * dt).toBeCloseTo(1.6, 1)
  expect(ticks(0.6) * dt).toBeCloseTo(0.6, 1)
})

it('changes launch distance and bracing pose independently', () => {
  const { fall, bone } = setup()
  function launch(force: number, balance: number) {
    fall.reset()
    fall.configure({ force, balance })
    const start = bone('pelvis')
    for (let i = 0; i < 36; i++) fall.advance(dt, { fall: i === 0 })
    const travel = bone('pelvis').sub(start)
    return {
      distance: Math.hypot(travel.x, travel.z),
      reach: bone('hand_front').sub(bone('chest')),
    }
  }
  const soft = launch(1, 1)
  const firm = launch(6, 1)
  const loose = launch(6, 0)
  expect(firm.distance).toBeGreaterThan(soft.distance + 0.2)
  expect(firm.reach.distanceTo(loose.reach)).toBeGreaterThan(0.03)
})

it('releases the physical rig on reset and disposal and preserves host resources', () => {
  const { world, floor, board, rider, fall, timestep } = setup()
  const host = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setAdditionalMass(1).setTranslation(30, 20, 30),
  )
  function released() {
    expect(rider.root.getObjectByName('Board')!.position.length()).toBe(0)
    expect(floor.isValid() && host.isValid()).toBe(true)
    expect(world.bodies.len()).toBe(1)
    expect(world.colliders.len()).toBe(1)
    expect(world.impulseJoints.len() + world.multibodyJoints.len()).toBe(0)
    expect(world.timestep).toBe(timestep)
  }
  function start() {
    for (let i = 0; i < 40; i++) fall.advance(dt, { fall: i === 0 })
    expect(fall.state.bodyCount).toBeGreaterThan(1)
    expect(world.bodies.len()).toBe(1 + fall.state.bodyCount)
    expect(world.impulseJoints.len() + world.multibodyJoints.len()).toBeGreaterThan(0)
  }
  for (let i = 0; i < 60; i++) fall.advance(dt, { push: 1 })
  expect(host.translation().y).toBe(20)
  start()
  expect(host.translation().y).toBeLessThan(20)
  fall.reset({ x: 2, y: 0, z: 4, heading: 1 })
  released()
  expect(fall.state).toMatchObject({
    phase: 'ride',
    elapsed: 0,
    handContact: false,
    peakImpact: 0,
    bodyCount: 0,
  })
  expect(board.state.position.distanceTo(new Vector3(2, 0, 4))).toBeLessThan(1e-5)
  expect(board.state.heading).toBe(1)
  start()
  fall.dispose()
  fall.dispose()
  released()
  expect(() => fall.advance(dt)).toThrow()
  rider.pose(board.advance(dt, { push: 1 }))
})

it('rejects invalid time, settings and an unrigged rider before entering physics', () => {
  const { world, board, fall } = setup()
  const simple = createRider('simple')
  try {
    expect(() => createActiveRagdoll(world, board, simple)).toThrow()
  } finally {
    simple.dispose()
  }
  for (const bad of [NaN, Infinity, -1]) expect(() => fall.advance(bad, { fall: true })).toThrow()
  expect(() => fall.advance(dt, { steer: NaN, fall: true })).toThrow()
  for (const bad of [{ force: NaN }, { force: -1 }, { balance: 1.01 }, { recovery: 0 }]) {
    expect(() => fall.configure(bad)).toThrow()
  }
  expect(fall.state.phase).toBe('ride')
  expect(world.bodies.len()).toBe(0)
  expect(fall.advance(dt, { fall: true })).toBe(fall.state)
})
