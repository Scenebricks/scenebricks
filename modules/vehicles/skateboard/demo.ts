import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount, VisualProfile } from '../../../apps/playground/types'
import { createSkateboard, flipFor } from './index'
import { park } from './demo/park'
import { createRider } from './rider'
import { createOllieReplay } from './demo/replay'
import { inspectRig } from './demo/rigView'
import { createSkateChase } from './chase'

const mount: Mount = async ({ canvas, overlay, config, capture, frame, visualProfile }) => {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  // Each look owns its GPU resources. Only the first constructs collision geometry.
  function makeView(profile: VisualProfile, buildWorld?: RAPIER.World) {
    if (profile !== '3d-stylized' && profile !== '3d-simple') throw Error('Unknown skateboard style')
    const scene = new T.Scene()
    const styled = profile === '3d-stylized'
    const animate = park(scene, buildWorld, capture, styled)
    const skater = createRider(styled ? 'stylized' : 'simple')
    scene.add(skater.root)
    return { scene, skater, animate, profile }
  }
  let view = makeView(visualProfile ?? '3d-stylized', world)
  const views = new Map<VisualProfile, typeof view>([[view.profile, view]])
  const board = createSkateboard(world, config.skateboard)
  const replay = createOllieReplay(board)
  const { state } = board
  const input = createInput(canvas, { flip: ['KeyF'] })
  const badge = document.createElement('div')
  if (!capture) {
    touch(overlay, input, config, { jump: 'Ollie', sprint: 'Tuck', flip: 'Flip' })
    badge.style.cssText = `position:absolute;top:max(12px,env(safe-area-inset-top));left:50%;
      translate:-50% 0;padding:8px 13px;border:1px solid #fff3;border-radius:12px;
      background:rgba(9,25,40,.91);color:#85ffda;font:650 12px system-ui;
      white-space:nowrap;pointer-events:none;user-select:none;-webkit-user-select:none`
    badge.hidden = true
    overlay.append(badge)
  }
  const camera = new T.PerspectiveCamera(49, 1, 0.045, 245)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  // Supersample the fine ink contours for the one-frame catalog capture.
  const unobserve = fit(canvas, renderer, camera, capture, 2)
  const lines = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: '#84ff17', depthTest: false }),
  )
  lines.geometry.setAttribute('position', new T.BufferAttribute(world.debugRender().vertices, 3))
  lines.visible = false
  lines.renderOrder = 99
  view.scene.add(lines)
  let inspector: ReturnType<typeof inspectRig> | undefined
  let debug = false
  function refreshDebug() {
    inspector?.dispose()
    const { root, skeleton } = view.skater
    inspector = debug && skeleton ? inspectRig(overlay, camera, root, skeleton) : undefined
    lines.visible = debug && !inspector
    changed = true
  }

  const p = state.position
  const target = new T.Vector3(),
    offset = new T.Vector3()
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 })
  const touchScreen = matchMedia('(any-pointer: coarse)')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const chase = createSkateChase()
  let tracking = 0
  function follow(dt: number) {
    const heading = chase.follow(dt, state, debug || replay.status !== 'idle' ? undefined : input)
    // Ease back to chase view after the shot or when the player takes over.
    if (replay.status !== 'running') tracking = Math.max(0, tracking - dt)
    const shot = T.MathUtils.smoothstep(tracking, 0, 1)
    const aerial = reduced.matches ? 0 : chase.aerial
    const trail = -0.53 / (1 + state.speed * 0.45) + state.lean * 0.1 - aerial * 0.23
    const yaw = heading - input.yaw + T.MathUtils.lerp(trail, 2.02, shot)
    const pitch = T.MathUtils.clamp(input.pitch - shot * 0.18 + aerial * 0.08, 0.035, 1.22)
    // Leave room below the deck for thumb controls and either arm in portrait.
    const compact = touchScreen.matches && canvas.clientHeight < 500
    const close = Math.max((compact ? 3.25 : 2.72) + p.y * 0.23, 2.16 / camera.aspect)
    const distance = T.MathUtils.lerp(3.96 + state.speed * 0.058, close, shot)
    const aim = (compact ? 0.64 : 0.88) + p.y * 0.74
    target.set(p.x, T.MathUtils.lerp(p.y + 0.94, aim, shot), p.z - shot * 0.08)
    offset.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    Object.assign(ray.origin, target)
    Object.assign(ray.dir, offset)
    const hit = world.castRay(ray, distance, true)
    camera.position
      .copy(target)
      .addScaledVector(offset, hit ? Math.max(0.5, hit.timeOfImpact - 0.18) : distance)
    camera.lookAt(target)
  }
  function recenter() {
    inspector?.clear()
    input.clear()
    chase.reset()
    input.yaw = 0
    input.pitch = 0.26
  }
  function reset() {
    replay.stop()
    tracking = 0
    board.reset()
    recenter()
  }

  if (capture) {
    // Reproduce the approach and pop at the lip from ordinary control inputs.
    for (let tick = 0; tick < 520 && state.airTime < 0.14; tick++) {
      board.advance(1 / 120, { push: 1, ollie: p.z < -6.1 && p.z > -8.36 })
    }
    camera.position.set(p.x - 2.41, p.y + 0.94, p.z - 1.38)
    camera.lookAt(p.x, p.y + 0.73, p.z - 0.13)
  }
  let raf = 0,
    elapsed = 0,
    changed = false,
    last = performance.now(),
    lastPhase = state.motion.phase,
    lastReplay = replay.status
  let showLanding = 0
  function render(now: number) {
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1)
    last = now
    if (!capture) {
      const inputFrame = input.sample(dt)
      const { air } = state
      const before = air.active ?? air.queued
      const landed = air.count
      if (
        inputFrame.z ||
        inputFrame.x ||
        inputFrame.jump ||
        inputFrame.sprint ||
        input.yaw ||
        input.pitch !== 0.26
      ) {
        replay.stop()
      }
      if (inputFrame.flip) board.air.select(flipFor(inputFrame.flipX))
      if (replay.status === 'running') replay.advance(dt)
      else {
        board.advance(dt, {
          push: -inputFrame.z,
          brake: inputFrame.z,
          steer: inputFrame.x,
          ollie: inputFrame.jump,
          tuck: inputFrame.sprint,
        })
      }
      if (p.y < -4 || Math.abs(p.x) > 18 || Math.abs(p.z) > 24) reset()
      if (before !== (air.active ?? air.queued) || landed !== air.count) changed = true
      showLanding = landed !== air.count ? 1.4 : Math.max(0, showLanding - dt)
      const action = touchScreen.matches ? 'Ollie' : 'Space'
      const message =
        air.active ??
        (air.queued
          ? air.queued +
            ' · ' +
            (replay.status === 'running' ? 'Ready' : state.charge ? 'Release' : action)
          : air.landed && showLanding
            ? air.landed + ' · Landed'
            : state.charge
              ? (touchScreen.matches ? 'Flip' : 'F') + ' · ← Heel  /  Kick  /  Shove →'
              : '')
      if (badge.textContent !== message) {
        badge.hidden = !message
        badge.textContent = message
      }
      follow(dt)
    }
    elapsed += dt
    view.animate?.(capture ? 0 : elapsed)
    view.skater.pose(state, inspector?.targets)
    renderer.render(view.scene, camera)
    inspector?.draw()
    frame(changed || lastPhase !== state.motion.phase || lastReplay !== replay.status)
    changed = false
    lastPhase = state.motion.phase
    lastReplay = replay.status
    if (!capture) raf = requestAnimationFrame(render)
  }
  raf = requestAnimationFrame(render)
  return {
    setVisualProfile(profile) {
      if (view.profile === profile) return
      view = views.get(profile) ?? makeView(profile)
      views.set(profile, view)
      view.scene.add(lines)
      refreshDebug()
    },
    replayPreview: {
      label: 'Play ollie',
      title: 'Watch an ollie at 0.6× speed. Press Flip during the approach to add a trick.',
    },
    replay() {
      recenter()
      tracking = 1
      const opening = state.air.queued
      replay.start()
      if (opening) board.air.select(opening)
    },
    configure(c) {
      board.configure(c.skateboard)
    },
    debug(show) {
      if (debug === show) return
      debug = show
      refreshDebug()
    },
    stats() {
      return {
        ...inspector?.stats(),
        visualProfile: view.profile,
        colliders: world.colliders.len(),
        replay: replay.status,
        phase: state.motion.phase,
        flip: state.air.active,
        queuedFlip: state.air.queued,
        landedFlip: state.air.landed,
        flips: state.air.count,
        mode: !state.grounded ? 'air' : state.charge ? 'charge' : state.speed > 0.1 ? 'rolling' : 'idle',
        speed: +state.speed.toFixed(2),
        cameraHeading: +Math.atan2(-offset.x, offset.z).toFixed(3),
        x: +p.x.toFixed(2),
        y: +p.y.toFixed(2),
        z: +p.z.toFixed(2),
        draws: renderer.info.render.calls,
      }
    },
    reset,
    dispose() {
      cancelAnimationFrame(raf)
      inspector?.dispose()
      input.dispose()
      overlay.replaceChildren()
      unobserve()
      for (const { skater, scene } of views.values()) {
        skater.dispose()
        disposeScene(scene)
      }
      views.clear()
      renderer.dispose()
      board.dispose()
      world.free()
    },
  }
}
export default mount
