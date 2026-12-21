import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount } from '../../../apps/playground/types'
import { createWingsuit } from './index'
import { createPilot } from './demo/pilot'
import { createFjord, floorAt } from './demo/fjord'
import { createRun } from './demo/run'
import { hoops, slipstream } from './demo/effects'
import { flightPanel } from './demo/hud'

const mount: Mount = async ({ canvas, overlay, config, capture, frame }) => {
  await RAPIER.init()
  const flight = createWingsuit(config.wingsuit, floorAt)
  const { state } = flight
  const run = createRun(flight),
    { result } = run
  const scene = new T.Scene()
  const animate = createFjord(scene)
  const pilot = createPilot()
  scene.add(pilot.root)
  const rings = hoops(scene)
  const stream = slipstream(scene)
  const camera = new T.PerspectiveCamera(55, 1, 0.05, 3600)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  const resize = fit(canvas, renderer, camera, capture, 2)
  const input = createInput(canvas)
  const untouch = capture ? undefined : touch(overlay, input, config, { jump: 'Flare', sprint: 'Dive' })
  const hud = capture
    ? undefined
    : flightPanel(overlay, () => {
        start(false)
        canvas.focus({ preventScroll: true })
      })
  const velocity = new T.ArrowHelper(new T.Vector3(0, 0, -1), state.position, 2, 0x42ffcc)
  velocity.visible = false
  scene.add(velocity)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const target = new T.Vector3(),
    ray = new T.Vector3()
  let last = performance.now(),
    elapsed = 0,
    raf = 0,
    changed = true,
    held = false
  function recenter() {
    input.clear()
    input.pitch = 0.26
    input.yaw = 0
    stream.reset()
    elapsed = 0
    changed = true
  }
  function reset() {
    recenter()
    run.reset()
  }
  function start(auto: boolean) {
    recenter()
    run.start(auto)
  }
  function advance(dt: number) {
    const { x, z, sprint, jump } = input.sample(dt)
    const pressed = jump && !held
    held = jump
    if (result.phase !== 'flight') {
      if (pressed || (result.phase === 'ready' && (x || z || sprint))) {
        run.start()
        stream.reset()
        elapsed = 0
        input.pitch = 0.26
        input.yaw = 0
      } else return
    }
    run.advance(dt, { launch: pressed, right: x, dive: sprint ? 1 : jump && !pressed ? -1 : -z })
  }
  function follow() {
    const { position: p, pitch, heading, bank, speed } = state
    const ready = result.phase === 'ready'
    const intro =
      capture || ready
        ? 1
        : reduced.matches || result.replay !== 'running'
          ? 0
          : 1 - T.MathUtils.smootherstep(state.time, 0, 1.5)
    const narrow = Math.max(1, Math.min(1.58, 1 / camera.aspect))
    const fov = capture
      ? 42
      : ready
        ? 47
        : 55 + (reduced.matches ? 0 : Math.min(12, Math.max(0, speed - 32) * 0.4))
    if (fov !== camera.fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const length = T.MathUtils.lerp(4.6, capture ? 2.73 : 2.77, intro) * narrow
    const angle = heading + input.yaw + (capture ? 2.82 : 2.78) * intro
    const elevation = capture
      ? 0.11
      : T.MathUtils.clamp(input.pitch + T.MathUtils.lerp(-pitch, 0.07, intro), -0.25, 1.45)
    camera.position
      .set(
        -Math.sin(angle) * Math.cos(elevation),
        Math.sin(elevation),
        Math.cos(angle) * Math.cos(elevation),
      )
      .multiplyScalar(length)
      .add(p)
    const min = floorAt(camera.position.x, camera.position.z) + 1
    if (camera.position.y < min) camera.position.y = Math.min(p.y + length, min)
    target.copy(p)
    target.y += length * (0.134 - 0.125 * intro)
    camera.up.set(0, 1, 0)
    if (!reduced.matches && intro < 1) {
      ray.copy(target).sub(camera.position).normalize()
      camera.up.applyAxisAngle(ray, 0.15 * bank * (1 - intro))
    }
    camera.lookAt(target)
  }
  function render(now: number) {
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1)
    last = now
    const { phase, next, replay } = result
    if (!capture) advance(dt)
    elapsed += dt
    const ready = result.phase === 'ready'
    pilot.root.position.copy(state.position)
    pilot.root.quaternion.copy(state.rotation)
    if (ready) {
      pilot.root.rotation.order = 'YXZ'
      pilot.root.rotation.x = 0.08
      pilot.root.rotation.z = -0.19 + (reduced.matches ? 0 : Math.sin(elapsed * 1.8) * 0.035)
      if (!reduced.matches) pilot.root.position.y += 0.028 * Math.sin(elapsed * 2.5)
    } else if (!capture && result.replay === 'running' && !reduced.matches) {
      const blend = 1 - T.MathUtils.smootherstep(state.time, 0, 0.8)
      pilot.root.rotation.order = 'YXZ'
      pilot.root.rotation.x += blend * (0.08 - state.pitch)
      pilot.root.rotation.z -= blend * 0.19
    }
    pilot.pose(elapsed, state.bank, state.dive, state.speed)
    follow()
    if (!ready && !capture) stream.update(camera, state, pilot.hands)
    if (velocity.visible) {
      velocity.position.copy(state.position)
      if (state.speed > 0) velocity.setDirection(ray.copy(state.velocity).normalize())
      velocity.setLength(Math.max(1, state.speed / 9), 0.35, 0.16)
    }
    rings(run)
    animate(elapsed)
    hud?.(state, result)
    renderer.render(scene, camera)
    frame(changed || phase !== result.phase || next !== result.next || replay !== result.replay)
    changed = false
    if (!capture) raf = requestAnimationFrame(render)
  }
  if (capture) {
    start(true)
    for (let i = 0; i < 164; i++) run.advance(0.1)
    elapsed = state.time
  }
  raf = requestAnimationFrame(render)
  return {
    reset,
    replayPreview: { label: 'Play flight', title: 'Follow all ten hoops. Steer to take over.' },
    replay() {
      start(true)
    },
    configure(next) {
      flight.configure(next.wingsuit)
      changed = true
    },
    debug(visible) {
      velocity.visible = visible
      changed = true
    },
    stats() {
      const p = state.position,
        round = (v: number) => +v.toFixed(2)
      return {
        phase: result.phase,
        replay: result.replay,
        rings: result.hits,
        passed: result.next,
        time: round(state.time),
        speed: round(state.speed),
        clearance: round(state.clearance),
        distance: round(state.distance),
        bank: round(state.bank),
        pitch: round(state.pitch),
        dive: round(state.dive),
        heading: round(state.heading),
        peak: round(result.peak),
        impactSpeed: round(state.impactSpeed),
        x: round(p.x),
        y: round(p.y),
        z: round(p.z),
        draws: renderer.info.render.calls,
      }
    },
    dispose() {
      cancelAnimationFrame(raf)
      untouch?.()
      input.dispose()
      overlay.replaceChildren()
      resize()
      pilot.dispose()
      disposeScene(scene)
      renderer.dispose()
      flight.dispose()
    },
  }
}
export default mount
