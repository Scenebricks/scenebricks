import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { beforeAll, expect, it, onTestFinished } from 'vitest'
import { createActiveRagdoll } from '../../physics/active-ragdoll'
import { createSkateboard } from '../skateboard'
import { createRider } from '../skateboard/rider'
import { createRailGrind, defaults, type GrindInput, type Rail } from './index'

beforeAll(async () => {
  await RAPIER.init()
})

const dt = 1 / 120
const bar = (): Rail => ({
  id: 'flat',
  start: new Vector3(0, 0.57, 11),
  end: new Vector3(0, 0.57, 1),
})

function setup(rails = [bar()]) {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  const floor = world.createCollider(RAPIER.ColliderDesc.cuboid(100, 1, 100).setTranslation(0, -1, 0))
  world.step()
  const board = createSkateboard(world)
  const rider = createRider('stylized')
  const fall = createActiveRagdoll(world, board, rider)
  const grind = createRailGrind(board, fall, rider, rails, { trick: '50-50' })
  onTestFinished(() => {
    grind.dispose()
    fall.dispose()
    rider.dispose()
    board.dispose()
    world.free()
  })

  function ticks(n: number, input: GrindInput = {}) {
    for (let i = 0; i < n; i++) grind.advance(dt, input)
    return grind.state
  }
  // Prescribe just the incoming trajectory. The board still has to cross
  // the rail under gravity, and the controller must choose whether to lock.
  function approach({ x = 0, y = 0.8, z = 9, vx = 0, vy = -2, vz = -5 } = {}) {
    grind.reset({ x, y, z, heading: Math.atan2(vx, -vz) })
    board.state.velocity.set(vx, vy, vz)
    board.state.speed = Math.hypot(vx, vz)
  }
  function drop(incoming?: Parameters<typeof approach>[0]) {
    approach(incoming)
    return ticks(18)
  }
  return { board, fall, grind, world, floor, rider, approach, drop, ticks }
}

it('requires Grind for a manual catch and remembers its direction through the descent', () => {
  const { grind, approach, ticks, board } = setup()
  grind.configure({ autoCatch: false, trick: 'Noseslide' })
  approach()
  expect(ticks(18, { steer: 1 })).toMatchObject({ phase: 'ride', railId: null, armed: false })
  for (const steer of [-0.35, -0.349, 0, 0.349, 0.35]) {
    approach()
    expect(ticks(1, { grind: true, steer })).toMatchObject({ phase: 'ride', armed: true })
    const state = ticks(17)
    expect(state).toMatchObject({ phase: 'grind', railId: 'flat', armed: false })
    if (Math.abs(steer) < 0.35) {
      expect(state.trick).toBe('50-50')
      expect(board.state.motion.noseSlide).toBe(0)
    } else {
      expect(state).toMatchObject({ trick: 'Noseslide', noseSide: steer < 0 ? 'Left' : 'Right' })
      expect(board.state.motion.noseSlide).toBe(Math.sign(steer))
    }
  }
})

it('keeps a short Grind tap and its captured direction even between fixed steps', () => {
  const { grind, approach, ticks } = setup()
  grind.configure({ autoCatch: false })
  approach()
  grind.advance(dt / 4, { grind: true, grindX: -1, steer: 1 })
  expect(grind.advance((3 * dt) / 4)).toMatchObject({ armed: true })
  expect(ticks(17)).toMatchObject({ phase: 'grind', trick: 'Noseslide', noseSide: 'Left' })
  approach()
  grind.advance(dt / 4, { grind: true, grindX: 1 })
  approach()
  expect(ticks(18)).toMatchObject({ phase: 'ride', armed: false })
})

it('allows either button order and distinguishes centering the stick from pressing Grind again', () => {
  const { grind, approach, ticks } = setup()
  grind.configure({ autoCatch: false })
  approach()
  expect(ticks(1, { grind: true }).trick).toBe('50-50')
  ticks(1, { grind: true, steer: -1 })
  expect(ticks(1, { grind: true })).toMatchObject({ trick: 'Noseslide', noseSide: 'Left' })
  ticks(1)
  ticks(1, { grind: true })
  expect(ticks(13)).toMatchObject({ phase: 'grind', trick: '50-50' })
})

it('keeps the selecting stick from tipping the rider but allows a directed exit', () => {
  const { approach, ticks, board } = setup()
  approach()
  const landing = ticks(22, { grind: true, steer: -1 })
  expect(landing).toMatchObject({ phase: 'grind', trick: 'Noseslide', noseSide: 'Left' })
  expect(Math.abs(landing.balance)).toBeLessThan(0.01)
  ticks(1, { steer: -1, ollie: true })
  expect(ticks(1, { steer: -1, exitRail: true }).exit).toBe('pop')
  expect(board.state.velocity.x).toBeLessThan(0)
})

it('clears a missed selection on touchdown before the next ollie', () => {
  const { approach, ticks, board } = setup()
  // Land on the flat before the bar, then ollie again without a reset.
  approach({ z: 15.4, vz: -4 })
  expect(ticks(1, { grind: true, steer: -1 }).armed).toBe(true)
  expect(ticks(31)).toMatchObject({ phase: 'ride', armed: false })
  expect(board.state.grounded).toBe(true)
  ticks(56, { ollie: true })
  expect(ticks(90)).toMatchObject({ phase: 'grind', trick: '50-50' })
})

it('locks the selected trick until a hop and returns to the preset after a single override', () => {
  const { grind, approach, ticks } = setup()
  grind.configure({ difficulty: 'Easy' })
  approach({ vz: -3.5 })
  ticks(1, { grind: true, steer: -1 })
  expect(ticks(17)).toMatchObject({ phase: 'grind', trick: 'Noseslide', noseSide: 'Left' })
  expect(ticks(1, { grind: true, steer: 1 })).toMatchObject({ noseSide: 'Left', armed: false })
  function hop() {
    expect(ticks(22, { ollie: true }).hopReady).toBe(true)
    expect(ticks(1)).toMatchObject({ phase: 'ride', exit: 'pop' })
  }
  hop()
  ticks(1, { grind: true, steer: 1 })
  expect(ticks(73)).toMatchObject({ phase: 'grind', trick: 'Noseslide', noseSide: 'Right' })
  hop()
  expect(ticks(74)).toMatchObject({ phase: 'grind', trick: '50-50', armed: false })
})

it('requires a descending, aligned crossing inside the finite rail and live catch radius', () => {
  const { drop, grind, board } = setup()
  for (const approach of [
    { y: 0.3 },
    { y: 0.4, vy: 3 },
    { vz: 0 },
    { vz: -1.15 },
    { x: -0.46, vx: 5, vz: -0.2 },
    { z: -1 },
    { x: 1 },
  ]) {
    expect(drop(approach).phase).toBe('ride')
  }
  grind.configure({ catchRadius: 0.06 })
  expect(drop({ x: 0.12 }).phase).toBe('ride')
  grind.configure({ catchRadius: 0.25 })
  expect(drop({ x: 0.12 })).toMatchObject({ phase: 'grind', railId: 'flat' })
  expect(Math.abs(board.state.position.x)).toBeLessThan(0.12)
})

it('chooses the closer of two rails caught on the same tick', () => {
  const other = bar()
  other.id = 'parallel'
  other.start.x = other.end.x = 0.3
  const { drop } = setup([bar(), other])
  expect(drop({ x: 0.21 }).railId).toBe('parallel')
  expect(drop({ x: 0.09 }).railId).toBe('flat')
})

it('tracks an inclined bar across X, gaining speed downhill until the drag increases', () => {
  const rail = { id: 'slope', start: new Vector3(-5, 1.77, 0), end: new Vector3(5, 0.57, 0) }
  const { drop, grind, board, rider, ticks } = setup([rail])
  grind.configure({ drag: 0, assist: 1 })
  expect(drop({ x: -2.5, y: 1.75, z: 0, vx: 4, vy: -3, vz: 0 })).toMatchObject({
    phase: 'grind',
    railId: 'slope',
  })
  const { velocity } = board.state
  const initial = velocity.x
  ticks(30)
  const rolling = velocity.x
  expect(rolling).toBeGreaterThan(initial)
  expect(velocity.y / velocity.x).toBeCloseTo(-0.12, 4)
  // The Stylized deck has truck bottoms at y=0.0335 and z=±0.248.
  // Checking both contacts catches a level deck floating on a slope.
  const deck = rider.root.getObjectByName('Board')!
  for (const z of [-0.248, 0.248]) {
    const point = deck.localToWorld(new Vector3(0, 0.0335, z))
    expect(point.y).toBeCloseTo(1.17 - 0.12 * point.x, 2)
    expect(point.z).toBeCloseTo(0, 2)
  }
  grind.configure({ drag: 4 })
  expect(ticks(30).phase).toBe('grind')
  expect(velocity.x).toBeLessThan(rolling)
})

it('pivots the deck around its nose and mirrors tail lift on either side of the rail', () => {
  const { grind, drop, ticks, rider } = setup()
  const deck = rider.root.getObjectByName('Board')!
  for (const noseSide of ['Right', 'Left'] as const) {
    const side = noseSide === 'Right' ? 1 : -1
    grind.configure({ trick: 'Noseslide', noseSide })
    for (const vz of [-4, 4]) {
      // Inspect the rendered deck. Its underside must stay on the crown as
      // the opposite tip pivots, even when approaching from the other end.
      function tailHeight() {
        const nose = deck.localToWorld(new Vector3(0, 0.1, -0.4))
        const tail = deck.localToWorld(new Vector3(0, 0.1, 0.4))
        expect(Math.hypot(nose.x, nose.y - 0.57)).toBeLessThan(0.001)
        expect(tail.z).toBeCloseTo(nose.z, 4)
        expect(tail.x * side * Math.sign(vz)).toBeGreaterThan(0.6)
        const boot = rider.skeleton!.getBoneByName('foot_front')!.getWorldPosition(new Vector3())
        expect(deck.worldToLocal(boot).z).toBeLessThan(-0.327)
        return tail.y
      }
      for (const steer of [-1, 1]) {
        expect(drop({ z: 6, vz })).toMatchObject({ phase: 'grind', trick: 'Noseslide', noseSide })
        const neutral = tailHeight()
        expect(ticks(24, { steer }).balance * steer).toBeGreaterThan(0)
        expect((tailHeight() - neutral) * side * steer).toBeGreaterThan(0.01)
      }
    }
  }
})

it('slides on the nose along a sloped rail across X', () => {
  const slope = { id: 'slope', start: new Vector3(-5, 1.77, 0), end: new Vector3(5, 0.57, 0) }
  const { grind, drop, ticks, rider } = setup([slope])
  grind.configure({ trick: 'Noseslide', noseSide: 'Left' })
  expect(drop({ x: -2.5, y: 1.75, z: 0, vx: 4, vy: -3, vz: 0 }).phase).toBe('grind')
  const deck = rider.root.getObjectByName('Board')!
  let lastX = -2.5
  for (const steer of [-1, 0, 1]) {
    expect(ticks(18, { steer }).phase).toBe('grind')
    const nose = deck.localToWorld(new Vector3(0, 0.1, -0.4))
    expect(nose.x).toBeGreaterThan(lastX)
    expect(Math.hypot(nose.y - (1.17 - 0.12 * nose.x), nose.z)).toBeLessThan(0.001)
    lastX = nose.x
  }
})

it('carries momentum off either end and returns to rolling on the actual floor', () => {
  const { drop, grind, board, ticks } = setup()
  grind.configure({ assist: 1, drag: 0 })
  for (const sign of [-1, 1]) {
    const end = sign < 0 ? 1 : 11
    expect(drop({ z: end - sign * 3, vz: sign * 5 }).phase).toBe('grind')
    for (let i = 0; i < 120 && grind.state.phase === 'grind'; i++) grind.advance(dt)
    expect(grind.state).toMatchObject({ phase: 'ride', exit: 'end' })
    expect(grind.state.distance).toBeGreaterThan(1.8)
    expect(board.state.velocity.z * sign).toBeGreaterThan(4)
    expect(Math.abs(board.state.position.z - end)).toBeLessThan(0.5)
    expect(board.state.grounded).toBe(false)
    const distance = grind.state.distance
    ticks(60)
    expect(board.state.grounded).toBe(true)
    expect(board.state.position.y).toBeCloseTo(0, 4)
    expect(grind.state.distance).toBe(distance)
  }
})

it('pops out before the end without recatching the same bar on descent', () => {
  const { drop, grind, board, ticks } = setup()
  expect(drop().phase).toBe('grind')
  ticks(10, { ollie: true })
  expect(grind.advance(dt, { exitRail: true })).toMatchObject({ phase: 'ride', exit: 'pop' })
  expect(board.state.velocity.y).toBeGreaterThan(0)
  expect(board.state.velocity.z).toBeLessThan(-3)
  expect(board.state.motion.phase).toBe('pop')
  // Force a descent directly over the bar to exercise the lockout,
  // independent of the sideways speed normally provided by a pop.
  expect(Math.abs(board.state.velocity.x)).toBeGreaterThan(0)
  board.state.velocity.x = 0
  ticks(6)
  expect(board.state.motion.nose).toBeGreaterThan(0.1)
  expect(ticks(120)).toMatchObject({ phase: 'ride', exit: 'pop' })
  expect(board.state.grounded).toBe(true)
})

it('buffers a quick tap between two simulation steps for a single regrind', () => {
  const { grind, drop } = setup()
  drop()
  grind.advance(dt * 0.25, { ollie: true })
  grind.advance(dt * 0.75)
  expect(grind.state.phase).toBe('grind')
  expect(grind.advance(dt).exit).toBe('pop')
  for (let i = 0; i < 59; i++) grind.advance(dt)
  expect(grind.state).toMatchObject({ phase: 'grind', combo: 2 })
})

it('charges a hop back onto the same bar, then explicitly exits', () => {
  const { grind, board, drop, ticks } = setup()
  grind.configure({ trick: 'Noseslide', noseSide: 'Right', difficulty: 'Easy' })
  expect(drop({ vz: -3.5 }).phase).toBe('grind')
  grind.configure({ noseSide: 'Left' })
  expect(ticks(21, { ollie: true }).hopReady).toBe(true)
  expect(ticks(1, { ollie: true, steer: 1 }).hopReady).toBe(true)
  expect(ticks(1, { ollie: true })).toMatchObject({ noseSide: 'Right', hopReady: true })
  const launchZ = board.state.position.z
  expect(ticks(1)).toMatchObject({ phase: 'ride', railId: null, exit: 'pop', hopReady: false })
  expect(board.state.velocity.y).toBeGreaterThan(0)
  expect(ticks(26).phase).toBe('ride')
  expect(board.state.position.y).toBeGreaterThan(0.95)
  for (let i = 0; i < 100 && grind.state.phase === 'ride'; i++) ticks(1)
  expect(grind.state).toMatchObject({
    phase: 'grind',
    railId: 'flat',
    exit: null,
    trick: 'Noseslide',
    noseSide: 'Left',
  })
  expect(board.state.position.z).toBeLessThan(launchZ - 1)
  expect(board.state.grounded).toBe(false)
  expect(ticks(1, { exitRail: true }).exit).toBe('pop')
  expect(ticks(110)).toMatchObject({ phase: 'ride', railId: null, exit: 'pop' })
  expect(board.state.grounded).toBe(true)
  expect(board.state.motion.noseSlide).toBe(0)
})

it('keeps taps, charged hops and residual balance steering on the original line', () => {
  const { grind, board, drop, ticks } = setup()
  grind.configure({ trick: 'Noseslide' })
  for (const frames of [1, 6, 21, 22, 32]) {
    for (const steer of [0, 0.22, -0.8]) {
      drop()
      ticks(frames, { ollie: true, steer })
      const launch = ticks(1, { steer })
      expect(launch).toMatchObject({ phase: 'ride', exit: 'pop', combo: 1 })
      expect(board.state.velocity.x).toBeCloseTo(0)
      const first = launch.distance
      ticks(1, { grind: true, grindX: 0 })
      expect(ticks(85)).toMatchObject({ phase: 'grind', railId: 'flat', combo: 2, trick: '50-50' })
      expect(board.state.position.x).toBeCloseTo(0)
      expect(grind.state.comboDistance).toBeCloseTo(first + grind.state.distance)
    }
  }
})

it('queues a diagonal, keeps it on staggered release, then allows a new airborne choice', () => {
  const { grind, ticks, approach } = setup([{ ...bar(), end: new Vector3(0, 0.57, -7) }])
  grind.configure({ autoCatch: false })
  approach({ vz: -3 })
  ticks(1, { grind: true })
  ticks(17)
  for (const [x, z, trick] of [
    [-1, -1, 'Boardslide'],
    [1, 1, 'Tailslide'],
    [0, -1, 'Nosegrind'],
    [0, 1, '5-0'],
  ] as const) {
    const current = grind.state.trick
    ticks(1, { grind: true, grindX: x, grindZ: z })
    if (x) ticks(1, { grind: true, grindX: x })
    expect(ticks(2)).toMatchObject({ trick: current, queued: { trick } })
    ticks(1, { ollie: true })
    expect(ticks(1)).toMatchObject({ armed: true, queued: null, trick })
    expect(ticks(58)).toMatchObject({ phase: 'grind', trick })
  }
  expect(grind.state.combo).toBe(5)
  ticks(1, { ollie: true, grind: true, grindZ: -1 })
  expect(ticks(3).trick).toBe('Nosegrind')
  ticks(1, { grind: true, grindX: -1, grindZ: 1 })
  ticks(1, { grind: true, grindZ: 1 })
  expect(ticks(56)).toMatchObject({ phase: 'grind', combo: 6, trick: 'Tailslide', noseSide: 'Left' })
  grind.reset()
  expect(grind.state).toMatchObject({ queued: null, combo: 0, comboDistance: 0 })
})

it('lets the player balance while holding the entry button and warns when an ollie would clear the end', () => {
  const { approach, ticks, grind } = setup()
  approach({ vz: -2.5 })
  ticks(18, { grind: true, grindX: -1 })
  for (let i = 0; i < 392; i++) ticks(1, { grind: true, steer: -1.5 * grind.state.balance })
  expect(grind.state).toMatchObject({ phase: 'grind', queued: null, hopReady: false })
  ticks(1, { ollie: true })
  expect(ticks(100)).toMatchObject({ phase: 'ride', combo: 1 })
})

it('keeps enough speed for a slow Easy regrind uphill', () => {
  const rail = { id: 'uphill', start: new Vector3(0, 0.57, 11), end: new Vector3(0, 5.57, 1) }
  const { drop, grind, ticks } = setup([rail])
  grind.configure({ difficulty: 'Easy' })
  expect(drop({ y: 1.8, vz: -3 }).phase).toBe('grind')
  ticks(27, { brake: 1 })
  expect(ticks(6, { ollie: true }).hopReady).toBe(true)
  expect(ticks(70)).toMatchObject({ phase: 'grind', combo: 2, railId: 'uphill' })
})

it('rolls off level without replaying the approach ollie', () => {
  const { board, grind, ticks } = setup()
  grind.reset({ x: 0, y: 0, z: 17.5 })
  ticks(120, { push: 1 })
  ticks(56, { ollie: true })
  ticks(18)
  expect(board.state.motion.nose).toBeGreaterThan(0.3)
  for (let i = 0; i < 550 && !grind.state.exit; i++) ticks(1)
  expect(grind.state.exit).toBe('end')
  for (let i = 0; i < 26; i++) {
    ticks(1)
    expect(board.state.motion.nose).toBe(0)
    expect(board.state.grounded).toBe(false)
  }
})

it.each(['50-50', 'Noseslide'] as const)('replays %s at 30, 60 and 120 Hz', (trick) => {
  const { board, grind, rider } = setup()
  const deck = rider.root.getObjectByName('Board')!
  grind.configure({ trick, drag: 0.2, assist: 1 })
  function trace(hz: number) {
    grind.reset({ x: 0, y: 0, z: 17.5 })
    const frames = []
    for (let i = 0; i < hz * 6; i++) {
      const tick = (i * 120) / hz
      const state = grind.advance(1 / hz, {
        push: tick < 120 ? 1 : 0,
        ollie: tick >= 120 && tick < 176,
      })
      if ((i + 1) % (hz / 30)) continue
      const values = [
        ...board.state.position.toArray(),
        ...deck.localToWorld(new Vector3(0, 0.1, 0.4)).toArray(),
        board.state.speed,
        state.distance,
        state.balance,
      ]
      frames.push([state.phase, state.exit, ...values.map((v) => Math.round(v * 1e5))])
    }
    expect(grind.state).toMatchObject({ phase: 'ride', exit: 'end' })
    expect(grind.state.distance).toBeGreaterThan(8)
    expect(board.state.grounded).toBe(true)
    return frames
  }
  const reference = trace(120)
  expect(trace(60)).toEqual(reference)
  expect(trace(30)).toEqual(reference)
})

it('lets countersteering save an unassisted 50-50 and a Ridiculous noseslide', () => {
  const { drop, grind } = setup()
  grind.configure({ drag: 0, assist: 0 })
  function run(correction: number) {
    const state = drop({ vz: -3.5 })
    for (let i = 0; i < 360 && state.phase === 'grind'; i++)
      grind.advance(dt, { steer: -correction * state.balance })
    return state.exit
  }
  expect(run(0)).toBe('balance')
  expect(run(1.5)).toBe('end')
  grind.configure({ assist: 1 })
  expect(run(0)).toBe('end')
  grind.configure({ trick: 'Noseslide', difficulty: 'Ridiculous', assist: defaults.assist })
  expect(run(0)).toBe('balance')
  expect(run(1.5)).toBe('end')
})

it('keeps Easy on the bar under sustained full steer, friction and braking', () => {
  const { grind, drop, ticks, world } = setup()
  for (const trick of ['Noseslide', '50-50'] as const) {
    grind.configure({ trick, difficulty: 'Easy', assist: 0, drag: 4 })
    const state = drop({ z: 4.5, vz: -2.5 })
    expect(state.phase).toBe('grind')
    for (let i = 0; i < 1200 && state.phase === 'grind'; i++)
      ticks(1, { steer: trick === 'Noseslide' ? 1 : -1, brake: 1 })
    expect(state).toMatchObject({ phase: 'ride', exit: 'end' })
    expect(state.distance).toBeGreaterThan(3)
    expect(world.bodies.len()).toBe(0)
  }
})

it('updates difficulty immediately but saves a trick change until the next catch', () => {
  const { grind, drop, ticks } = setup()
  grind.configure({ trick: 'Noseslide', difficulty: 'Easy' })
  expect(drop({ vz: -3 }).phase).toBe('grind')
  grind.configure({ trick: '50-50', difficulty: 'Expert' })
  expect(ticks(1)).toMatchObject({ phase: 'grind', trick: 'Noseslide', difficulty: 'Expert' })
  for (let i = 0; i < 180 && grind.state.phase === 'grind'; i++) ticks(1, { steer: 1 })
  expect(grind.state).toMatchObject({ phase: 'bail', exit: 'balance' })
  expect(drop()).toMatchObject({ phase: 'grind', trick: '50-50', difficulty: 'Expert' })
})

it('tips the rider in either direction and gives less time to recover on harder levels', () => {
  const { board, grind, drop, ticks, world, rider, fall } = setup()
  const pelvis = rider.skeleton!.getBoneByName('pelvis')!
  const deck = rider.root.getObjectByName('Board')!
  fall.configure({ force: 8 })
  function timeToFall(steer: number, difficulty: 'Normal' | 'Expert' | 'Ridiculous') {
    grind.configure({ trick: 'Noseslide', difficulty })
    const state = drop({ vz: -3 })
    let frames = 0
    while (frames < 240 && state.phase === 'grind') {
      ticks(1, { steer })
      frames++
    }
    expect(state).toMatchObject({ phase: 'bail', exit: 'balance' })
    expect(board.state.velocity.x * steer).toBeGreaterThan(0)
    expect(world.bodies.len()).toBeGreaterThan(1)
    // The loose deck starts sideways. Even the strongest ragdoll launch
    // must send the actual body to the side that lost balance.
    const nose = deck.localToWorld(new Vector3(0, 0.1, -0.4))
    const tail = deck.localToWorld(new Vector3(0, 0.1, 0.4))
    expect(Math.abs(tail.z - nose.z)).toBeLessThan(0.05)
    ticks(36)
    expect(pelvis.getWorldPosition(new Vector3()).x * steer).toBeGreaterThan(0.3)
    return frames
  }
  for (const steer of [-1, 1]) {
    const normal = timeToFall(steer, 'Normal')
    const expert = timeToFall(steer, 'Expert')
    expect(expert).toBeLessThan(normal)
    expect(timeToFall(steer, 'Ridiculous')).toBeLessThanOrEqual(expert)
  }
})

it('stalls when braking to a stop before the end', () => {
  const { drop, ticks, world } = setup()
  expect(drop({ vz: -3.5 }).phase).toBe('grind')
  expect(ticks(72, { brake: 1 })).toMatchObject({ phase: 'bail', exit: 'stall' })
  expect(world.bodies.len()).toBeGreaterThan(1)
})

it('hands excessive lean to Rapier, recovers and accepts steering again', () => {
  const { drop, grind, world, fall, board, ticks } = setup()
  grind.configure({ assist: 0 })
  expect(drop().phase).toBe('grind')
  for (let i = 0; i < 180 && grind.state.phase === 'grind'; i++) grind.advance(dt, { steer: 1 })
  expect(grind.state).toMatchObject({ phase: 'bail', exit: 'balance' })
  expect(world.bodies.len()).toBeGreaterThan(1)
  expect(world.impulseJoints.len()).toBeGreaterThan(0)
  expect(ticks(540)).toMatchObject({ phase: 'ride', exit: 'balance' })
  expect(fall.state.peakImpact).toBeGreaterThan(0)
  expect(world.bodies.len()).toBe(0)
  const heading = board.state.heading
  ticks(80, { push: 1, steer: -1 })
  expect(board.state.heading).toBeLessThan(heading)
})

it('hits the rail if the skater skips the ollie and resets cleanly during the fall', () => {
  const { grind, world, fall } = setup()
  grind.reset({ x: 0, y: 0, z: 17.5 })
  for (let i = 0; i < 300 && grind.state.phase === 'ride'; i++) grind.advance(dt, { push: 1 })
  expect(grind.state).toMatchObject({ phase: 'bail', exit: 'impact', distance: 0 })
  expect(world.bodies.len()).toBeGreaterThan(1)
  grind.reset()
  expect(fall.state.phase).toBe('ride')
  expect(world.bodies.len()).toBe(0)
  expect(world.impulseJoints.len()).toBe(0)
})

it('resets mid-grind and releases control without disposing the host', () => {
  const { drop, grind, board, fall, world, floor } = setup()
  expect(drop().distance).toBeGreaterThan(0)
  grind.reset({ x: 2, y: 0, z: 14 })
  expect(grind.state).toMatchObject({ phase: 'ride', balance: 0, distance: 0, exit: null, railId: null })
  expect(board.state.position.x).toBe(2)
  expect(drop().phase).toBe('grind')
  grind.dispose()
  grind.dispose()
  expect(() => grind.advance(dt)).toThrow()
  expect(floor.isValid()).toBe(true)
  expect(world.bodies.len()).toBe(0)
  fall.reset()
  fall.advance(0.25, { push: 1 })
  expect(board.state.speed).toBeGreaterThan(0)
})

it('rejects invalid geometry, settings and samples before moving the rider', () => {
  const { board, fall, rider, grind } = setup()
  const before = board.state.position.clone()
  for (const rails of [
    [bar(), bar()],
    [{ ...bar(), end: bar().start }],
    [{ ...bar(), end: new Vector3(0, 6, 1) }],
    [{ ...bar(), end: new Vector3(NaN, 0, 1) }],
  ]) {
    expect(() => createRailGrind(board, fall, rider, rails)).toThrow()
  }
  for (const patch of [{ catchRadius: 0 }, { assist: 1.01 }, { drag: NaN }])
    expect(() => grind.configure(patch)).toThrow()
  for (const [key, value] of [
    ['trick', 'Nose'],
    ['noseSide', 'Front'],
    ['difficulty', 'Medium'],
    ['autoCatch', 'yes'],
  ])
    expect(() => grind.configure({ [key]: value })).toThrow()
  grind.configure(defaults)
  for (const t of [Infinity, NaN, -1]) expect(() => grind.advance(t)).toThrow()
  for (const [key, value] of [
    ['steer', NaN],
    ['grindX', Infinity],
    ['grindZ', NaN],
    ['exitRail', 1],
    ['grind', 1],
  ] as const)
    expect(() => grind.advance(dt, { [key]: value })).toThrow()
  expect(board.state.position).toEqual(before)
})
