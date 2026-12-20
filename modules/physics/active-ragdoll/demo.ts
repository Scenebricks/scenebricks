import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount } from '../../../apps/playground/types'
import { createSkateboard } from '../../vehicles/skateboard'
import { park } from '../../vehicles/skateboard/demo/park'
import { createRider } from '../../vehicles/skateboard/rider'
import { createActiveRagdoll } from './index'
import { followRider } from './demo/camera'
import { controls, impact } from './demo/feedback'

const mount: Mount = async ({ canvas, overlay, config, capture, frame }) => {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  const scene = new T.Scene()
  const animate = park(scene, world, capture, true)
  const board = createSkateboard(world, config.skateboard)
  const rider = createRider('stylized')
  scene.add(rider.root)
  const fall = createActiveRagdoll(world, board, rider, config['active-ragdoll'])
  const { state } = fall
  const p = board.state.position
  const camera = new T.PerspectiveCamera(capture ? 39 : 49, 1, 0.045, 245)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const unobserve = fit(canvas, renderer, camera, capture, 2)
  const input = createInput(canvas)
  const coarse = matchMedia('(any-pointer: coarse)')
  const untouch = !capture ? touch(overlay, input, config, { jump: 'Fall', sprint: 'Tuck' }) : undefined
  const hud = !capture ? controls(overlay, canvas, input, coarse) : undefined
  const follow = followRider(camera, world, rider.skeleton!, input, board.state, state)
  const flash = impact(scene)
  let skeleton: T.SkeletonHelper | undefined
  let replay: 'idle' | 'running' | 'done' = 'idle'
  let tick = 0,
    remainder = 0,
    elapsed = 0,
    changed = true
  function reset() {
    replay = 'idle'
    tick = remainder = elapsed = 0
    input.clear()
    fall.reset({ x: 0, y: 0, z: 11.5 })
    follow.reset()
    changed = true
  }
  // Drive the real controls on fixed ticks, including the thumbnail's approach and spill.
  const step = 1 / 120
  const launch = 132
  function previewTick() {
    fall.advance(step, { push: tick < 114 ? 1 : 0, fall: tick === launch })
    if (tick > launch && state.phase === 'ride') replay = 'done'
    tick++
  }
  function advance(dt: number) {
    const { x, z, jump, sprint } = input.sample(dt)
    if (x || z || jump || sprint) replay = 'idle'
    if (replay === 'running') {
      remainder += dt * 0.65
      while (remainder + 1e-12 >= step && replay === 'running') {
        previewTick()
        remainder -= step
      }
    } else {
      fall.advance(dt, { push: -z, brake: z, steer: x, tuck: sprint, fall: jump })
    }
    if (p.y < -4 || Math.abs(p.x) > 18 || Math.abs(p.z) > 24) reset()
  }
  reset()
  if (capture) {
    while (tick < launch + 34) previewTick()
  }
  let raf = 0,
    last = performance.now()
  function render(now: number) {
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1)
    last = now
    const { phase, handContact } = state
    const previousReplay = replay
    if (!capture) advance(dt)
    elapsed += dt
    animate?.(capture ? 0 : elapsed)
    rider.root.updateMatrixWorld(true)
    follow.update(
      dt,
      capture || replay === 'running' ? tick / launch : undefined,
      !capture && coarse.matches && canvas.clientHeight < 500,
    )
    flash(camera, state.handContact, state.contactPoint, state.elapsed)
    renderer.render(scene, camera)
    changed ||= phase !== state.phase || handContact !== state.handContact || previousReplay !== replay
    if (changed) hud?.update(state.phase, replay === 'running')
    frame(changed)
    changed = false
    if (!capture) raf = requestAnimationFrame(render)
  }
  raf = requestAnimationFrame(render)
  return {
    replayPreview: {
      label: 'Play fall',
      title: 'Watch a fall and recovery at 0.65× speed. Drag to orbit or move to take over.',
    },
    replay() {
      reset()
      replay = 'running'
    },
    configure(c) {
      if (c.skateboard) board.configure(c.skateboard)
      fall.configure(c['active-ragdoll'])
    },
    debug(show) {
      // Read the posed bones without introducing another animation or IK owner.
      if (show && !skeleton) {
        skeleton = new T.SkeletonHelper(rider.root)
        skeleton.setColors(new T.Color('#50ffda'), new T.Color('#fff98c'))
        skeleton.frustumCulled = false
        skeleton.renderOrder = 99
        scene.add(skeleton)
      }
      if (skeleton) skeleton.visible = show
      changed = true
    },
    stats() {
      return {
        mode: state.phase,
        phase: state.phase,
        fallPhase: state.phase,
        replay,
        handContact: state.handContact,
        peakImpact: +state.peakImpact.toFixed(2),
        bodyCount: state.bodyCount,
        colliders: world.colliders.len(),
        speed: +board.state.speed.toFixed(2),
        x: +p.x.toFixed(2),
        y: +p.y.toFixed(2),
        z: +p.z.toFixed(2),
        draws: renderer.info.render.calls,
      }
    },
    reset,
    dispose() {
      cancelAnimationFrame(raf)
      hud?.dispose()
      untouch?.()
      input.dispose()
      overlay.replaceChildren()
      unobserve()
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
