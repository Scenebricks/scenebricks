import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount } from '../../../apps/playground/types'
import { park } from '../skateboard/demo/park'
import { flipFor } from '../skateboard'
import { railBindings, skateTouch } from '../skateboard/controls'
import { trickStats } from '../skateboard/demo/tricks'
import { createSkatePack } from './pack'
import { addTrack } from './demo/track'
import { grindCamera } from './demo/camera'
import { grindHud } from './demo/hud'
import { bar, createGrindReplay, takeoff } from './demo/replay'

// Only the dynamic ragdoll and loose deck collide with this kinematic bar.
// Fixed-terrain probes on the skateboard must never mistake it for a ramp.
function addContactBar(world: RAPIER.World) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
  const radius = 0.038
  const length = bar.start.distanceTo(bar.end)
  const { x, y, z } = bar.start
  const metal = RAPIER.ColliderDesc.capsule(length / 2 - radius, radius)
    .setTranslation(x, y - radius, z - length / 2)
    .setRotation(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2))
  world.createCollider(metal, body)
  const spans = Math.ceil(length / 2.6)
  for (let i = 0; i <= spans; i++) {
    const post = z - 0.27 - (i * (length - 0.54)) / spans
    world.createCollider(RAPIER.ColliderDesc.cylinder(y / 2, 0.052).setTranslation(x, y / 2, post), body)
  }
  world.step()
}

const mount: Mount = async ({ canvas, overlay, config, capture, frame }) => {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  const scene = new T.Scene()
  const animate = park(scene, world, capture, true, bar.end.z - 5)
  const sparks = addTrack(scene, bar, takeoff)
  addContactBar(world)
  const pack = createSkatePack(world, [bar], {
    skateboard: config.skateboard,
    spin: config['air-spin'],
    fall: config['active-ragdoll'],
    grind: config['rail-grind'],
  })
  const { board, rider, fall, grind, state } = pack
  scene.add(pack.root)
  const replay = createGrindReplay(grind, board)
  const p = board.state.position
  const camera = new T.PerspectiveCamera(capture ? 41 : 48, 1, 0.045, 245)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const unobserve = fit(canvas, renderer, camera, capture, 2)
  const input = createInput(canvas, railBindings)
  const untouch = !capture
    ? touch(overlay, input, config, {
        ...skateTouch,
        grind: 'Grind',
        exitRail: 'Exit',
      })
    : undefined
  const hud = capture
    ? undefined
    : grindHud(overlay, (approach, choice, flip) => {
        recenter()
        canvas.focus({ preventScroll: true })
        const opening = flip ?? board.state.air.queued
        const turn = board.state.spin.queued
        replay.start(approach, choice)
        if (opening) board.air.select(opening)
        if (turn) board.spin.select(turn)
      })
  const view = grindCamera(camera, world, input, board.state, state, fall.state)
  let skeleton: T.SkeletonHelper | undefined
  let changed = true,
    elapsed = 0,
    raf = 0,
    last = performance.now()
  function recenter() {
    input.clear()
    view.reset()
    elapsed = 0
    changed = true
  }
  function reset() {
    recenter()
    replay.reset()
  }
  function advance(dt: number) {
    const {
      x,
      z,
      jump,
      sprint,
      grind: select,
      grindX,
      grindZ,
      exitRail,
      flip,
      flipX,
      spin,
    } = input.sample(dt)
    if (!replay.practicing && (x || z || jump || sprint || select || exitRail || flip || spin))
      replay.stop()
    if (spin && state.phase !== 'bail') board.spin.tap(spin)
    if (replay.status === 'running') {
      if (flip) board.air.select(flipFor(flipX))
      replay.advance(dt, select ? { x: grindX ?? x, z: grindZ ?? z } : undefined)
    } else
      pack.advance(dt, {
        push: -z,
        brake: z,
        steer: x,
        tuck: sprint,
        ollie: jump,
        grind: select,
        grindX,
        grindZ,
        exitRail,
        flip: flip ? flipFor(flipX) : undefined,
      })
    if (p.y < -4 || Math.abs(p.x) > 18 || Math.abs(p.z) > 24) reset()
  }
  function render(now: number) {
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1)
    last = now
    const phase = state.phase,
      fallPhase = fall.state.phase,
      preview = replay.status,
      target = state.targetRailId,
      armed = state.armed,
      queued = state.queued,
      aerial = board.state.air.active,
      nextFlip = board.state.air.queued,
      turning = board.state.spin.active,
      nextSpin = board.state.spin.queued,
      ready = state.hopReady
    if (!capture) advance(dt)
    elapsed += dt
    animate?.(capture ? 0 : elapsed)
    view.follow(dt, replay.status !== 'idle' ? replay.time : undefined, capture)
    sparks(dt, state, board.state)
    hud?.(state, board.state, replay.status === 'running', dt, replay.practicing)
    renderer.render(scene, camera)
    frame(
      changed ||
        phase !== state.phase ||
        fallPhase !== fall.state.phase ||
        preview !== replay.status ||
        target !== state.targetRailId ||
        armed !== state.armed ||
        queued !== state.queued ||
        aerial !== board.state.air.active ||
        nextFlip !== board.state.air.queued ||
        turning !== board.state.spin.active ||
        nextSpin !== board.state.spin.queued ||
        ready !== state.hopReady,
    )
    changed = false
    if (!capture) raf = requestAnimationFrame(render)
  }
  recenter()
  if (capture) replay.thumbnail()
  else replay.reset()
  raf = requestAnimationFrame(render)
  return {
    reset,
    replayPreview: {
      label: 'Play grind',
      title: 'Watch the selected trick at 0.85×. Take over with the stick or Ollie.',
    },
    replay() {
      recenter()
      const opening = board.state.air.queued
      const turn = board.state.spin.queued
      replay.start()
      if (opening) board.air.select(opening)
      if (turn) board.spin.select(turn)
    },
    configure(c) {
      board.configure(c.skateboard)
      if (c['air-spin']) board.spin.configure(c['air-spin'])
      fall.configure(c['active-ragdoll'])
      grind.configure(c['rail-grind'])
      changed = true
    },
    debug(visible) {
      if (visible && !skeleton) {
        skeleton = new T.SkeletonHelper(rider.root)
        skeleton.setColors(new T.Color('#50ffda'), new T.Color('#fff98c'))
        skeleton.frustumCulled = false
        skeleton.renderOrder = 99
        scene.add(skeleton)
      }
      if (skeleton) skeleton.visible = visible
      changed = true
    },
    stats() {
      return {
        mode: state.phase,
        phase: state.phase,
        replay: replay.status,
        railId: state.railId,
        targetRailId: state.targetRailId,
        trick: state.trick,
        noseSide: state.noseSide,
        autoCatch: state.autoCatch,
        armed: state.armed,
        queued: state.queued?.trick ?? null,
        ...trickStats(board.state),
        combo: state.combo,
        comboDistance: +state.comboDistance.toFixed(2),
        grounded: board.state.grounded,
        difficulty: state.difficulty,
        hopReady: state.hopReady,
        distance: +state.distance.toFixed(2),
        balance: state.difficulty === 'Ridiculous' ? null : +state.balance.toFixed(3),
        exit: state.exit,
        speed: +board.state.speed.toFixed(2),
        cameraHeading: +view.heading.toFixed(3),
        fallPhase: fall.state.phase,
        bodyCount: fall.state.bodyCount,
        colliders: world.colliders.len(),
        x: +p.x.toFixed(2),
        y: +p.y.toFixed(3),
        z: +p.z.toFixed(2),
        draws: renderer.info.render.calls,
      }
    },
    dispose() {
      cancelAnimationFrame(raf)
      untouch?.()
      input.dispose()
      overlay.replaceChildren()
      unobserve()
      pack.dispose()
      disposeScene(scene)
      renderer.dispose()
      world.free()
    },
  }
}
export default mount
