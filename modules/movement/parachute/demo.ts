import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount } from '../../../apps/playground/types'
import { createAircraft } from './demo/aircraft'
import { createIslands } from './demo/islands'
import { createPilot } from './demo/pilot'
import { createFall } from './demo/fall'
import { contactEffects } from './demo/contact'
import { createJump, door, exitVelocity, radius, target } from './demo/jump'
import { jumpPanel } from './demo/hud'
import { createView } from './demo/view'

const mount: Mount = async ({ canvas, overlay, frame, capture, config }) => {
  await RAPIER.init()
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(45, 1, 0.065, 4200)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  const resize = fit(canvas, renderer, camera, capture, 2)
  const islands = createIslands(scene, target, radius)
  const { floorAt } = islands
  const plane = createAircraft(scene)
  const pilot = createPilot('skydiver')
  scene.add(pilot.root)
  const fall = createFall(pilot, floorAt)
  const contact = contactEffects(scene)
  const run = createJump(floorAt, config.parachute),
    { state: s, demo } = run
  const view = createView(camera, pilot, fall, floorAt, run, capture)
  const input = createInput(canvas, { dive: ['KeyE', 'KeyP'], climb: [] })
  const untouch = capture
    ? undefined
    : touch(overlay, input, config, { jump: 'Open chute', sprint: 'Dive' })
  const arrow = new T.ArrowHelper(new T.Vector3(0, -1, 0), door, 2, 0x72ffdf)
  arrow.visible = false
  scene.add(arrow)
  const direction = new T.Vector3()
  let last = performance.now(),
    clock = 0,
    after = 0,
    raf = 0,
    changed = true,
    pressed = false,
    queued = false
  function reset() {
    view.reset()
    run.reset()
    input.clear()
    input.pitch = 0.26
    input.yaw = 0
    clock = after = 0
    changed = true
    queued = false
  }
  function start(guide = false) {
    reset()
    run.jump(guide)
  }
  const panel = capture
    ? undefined
    : jumpPanel(overlay, run, () => {
        if (s.phase === 'freefall') queued = true
        else if (s.phase === 'packed' || run.done()) start()
        canvas.focus({ preventScroll: true })
      })
  function simulate(dt: number) {
    const { jump, x, z, sprint, dive } = input.sample(dt)
    const tap = jump && !pressed
    pressed = jump
    if (s.phase === 'packed' || run.done()) {
      if (tap) start()
      return
    }
    const open = s.phase === 'freefall' && (tap || dive || queued)
    queued = false
    run.advance(dt, { right: x, dive: sprint ? 1 : jump && s.phase === 'canopy' ? -1 : -z, open })
  }
  function render(now: number) {
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1)
    last = now
    const { phase, time } = s,
      { replay, rate } = demo
    if (!capture) simulate(dt)
    clock += run.done() || s.phase === 'packed' ? dt : s.time - time
    if (run.done()) after += dt
    view.update(clock, dt, input)
    const drift = Math.sin(clock * 1.72) * 0.068 * (1 - T.MathUtils.smootherstep(s.time, 0, 1))
    plane.root.position.set(0, door.y - 1 + drift, exitVelocity.z * (s.time + after))
    pilot.root.position.y += drift
    plane.update(clock)
    plane.root.visible = s.time < 16
    const p = pilot.root.position
    contact(
      p,
      floorAt(p.x, p.z),
      s.position,
      s.phase === 'crash' && floorAt(s.position.x, s.position.z) === 0 ? after : 0,
    )
    if (arrow.visible) {
      arrow.position.copy(p)
      if (s.velocity.lengthSq()) arrow.setDirection(direction.copy(s.velocity).normalize())
      arrow.setLength(Math.max(1, s.velocity.length() / 15), 0.32, 0.18)
    }
    islands.update(clock, demo.scoreLanding)
    panel?.()
    renderer.render(scene, camera)
    frame(changed || s.phase !== phase || demo.replay !== replay || demo.rate !== rate)
    changed = false
    if (!capture) raf = requestAnimationFrame(render)
  }
  if (capture) {
    start(true)
    for (let i = 0; i < 185; i++) run.advance(0.1)
    clock = s.time
  }
  raf = requestAnimationFrame(render)
  const round = (v: number) => +v.toFixed(2)
  return {
    reset,
    replayPreview: {
      label: 'Play jump',
      title: 'Watch a guided exit, deployment and landing. Steer to take over.',
    },
    replay() {
      start(true)
    },
    configure(next) {
      run.configure(next.parachute)
      changed = true
    },
    debug(visible) {
      arrow.visible = visible
      changed = true
    },
    stats() {
      const score = run.score(),
        p = s.phase === 'packed' ? door : s.position
      return {
        phase: s.phase,
        replay: demo.replay,
        time: round(s.time),
        freefall: round(s.freefallTime),
        rate: demo.rate,
        canopy: round(s.inflation),
        pullHeight: round(demo.deployedAt),
        cueHeight: round(demo.windowY),
        x: round(p.x),
        y: round(p.y),
        z: round(p.z),
        clearance: round(s.clearance),
        speed: round(s.velocity.length()),
        vertical: round(s.velocity.y),
        bank: round(s.bank),
        heading: round(s.heading),
        dive: round(s.dive),
        impactSpeed: round(s.impactVelocity.length()),
        ragdollBodies: fall.state.bodyCount,
        floating: fall.state.floating,
        points: score?.points ?? null,
        miss: score ? round(score.distance) : null,
        draws: renderer.info.render.calls,
      }
    },
    dispose() {
      cancelAnimationFrame(raf)
      untouch?.()
      input.dispose()
      overlay.replaceChildren()
      resize()
      fall.dispose()
      pilot.dispose()
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
export default mount
