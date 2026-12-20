import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount } from '../../../apps/playground/types'
import { createSkateboard } from '../skateboard'
import { park } from '../skateboard/demo/park'
import { createRider } from '../skateboard/rider'
import { createActiveRagdoll } from '../../physics/active-ragdoll'
import { createRailGrind } from './index'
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
  const animate = park(scene, world, capture, true)
  const sparks = addTrack(scene, bar, takeoff)
  addContactBar(world)
  const board = createSkateboard(world, config.skateboard)
  const rider = createRider('stylized')
  scene.add(rider.root)
  const fall = createActiveRagdoll(world, board, rider, config['active-ragdoll'])
  const grind = createRailGrind(board, fall, rider, [bar], config['rail-grind'])
  const replay = createGrindReplay(grind, board)
  const { state } = grind
  const p = board.state.position
  const camera = new T.PerspectiveCamera(capture ? 41 : 48, 1, 0.045, 245)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const unobserve = fit(canvas, renderer, camera, capture, 2)
  const input = createInput(canvas)
  const untouch = !capture ? touch(overlay, input, config, { jump: 'Ollie', sprint: 'Tuck' }) : undefined
  const hud = capture
    ? undefined
    : grindHud(overlay, () => {
        recenter()
        canvas.focus({ preventScroll: true })
        replay.start(true)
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
    const { x, z, jump, sprint } = input.sample(dt)
    if (!replay.practicing && (x || z || jump || sprint)) replay.stop()
    if (replay.status === 'running') replay.advance(dt)
    else grind.advance(dt, { push: -z, brake: z, steer: x, tuck: sprint, ollie: jump })
    if (p.y < -4 || Math.abs(p.x) > 18 || Math.abs(p.z) > 24) reset()
  }
  function render(now: number) {
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1)
    last = now
    const phase = state.phase,
      fallPhase = fall.state.phase,
      preview = replay.status,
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
      replay.start()
    },
    configure(c) {
      board.configure(c.skateboard)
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
        trick: state.trick,
        noseSide: state.noseSide,
        difficulty: state.difficulty,
        hopReady: state.hopReady,
        distance: +state.distance.toFixed(2),
        balance: state.difficulty === 'Ridiculous' ? null : +state.balance.toFixed(3),
        exit: state.exit,
        speed: +board.state.speed.toFixed(2),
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
      grind.dispose()
      fall.dispose()
      rider.dispose()
      disposeScene(scene)
      renderer.dispose()
      board.dispose()
      world.free()
    },
  }
}
export default mount
