import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount, Values } from '../../../apps/playground/types'
import { createWingsuit } from './index'
import { createPilot } from '../parachute/demo/pilot'
import { createFjord } from './demo/fjord'
import { siteHeight, createSites } from './demo/sites'
import { bullseye, radius, createRun } from './demo/run'
import { contactEffects } from '../parachute/demo/contact'
import { hoops, slipstream } from './demo/effects'
import { flightPanel } from './demo/hud'
import { createFall } from '../parachute/demo/fall'
import { flightView } from './demo/view'

const mount: Mount = async ({ canvas, overlay, config, capture, frame }) => {
  await RAPIER.init()
  const flight = createWingsuit({}, siteHeight)
  const run = createRun(flight, siteHeight),
    { result } = run
  function apply(
    { autoDeploy = true, scoreLanding = true, ragdoll = true, ...tuning }: Values,
    canopy: Values,
  ) {
    flight.configure(tuning)
    const { openingTime, canopySpeed, sinkRate, turnRate } = canopy
    run.configureCanopy({
      openingTime: +openingTime,
      canopySpeed: +canopySpeed,
      sinkRate: +sinkRate,
      turnRate: +turnRate,
    })
    Object.assign(run.options, { autoDeploy, scoreLanding, ragdoll })
  }
  apply(config.wingsuit, config.parachute)
  const scene = new T.Scene()
  const animate = createFjord(scene)
  const sites = createSites(scene, bullseye, radius)
  const pilot = createPilot()
  const fall = createFall(pilot, siteHeight)
  scene.add(pilot.root)
  const rings = hoops(scene)
  const stream = slipstream(scene)
  const contact = contactEffects(scene)
  const camera = new T.PerspectiveCamera(55, 1, 0.05, 3600)
  const view = flightView(camera, pilot, fall, run, capture)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  const resize = fit(canvas, renderer, camera, capture, 2)
  const input = createInput(canvas, { dive: ['KeyE', 'KeyP'], climb: [] })
  const untouch = capture ? undefined : touch(overlay, input, config, { jump: 'Flare', sprint: 'Dive' })
  const hud = capture
    ? undefined
    : flightPanel(overlay, run, (action) => {
        if (action === 'open') pending = true
        else start(false, action === 'practice')
        canvas.focus({ preventScroll: true })
      })
  const arrow = new T.ArrowHelper(new T.Vector3(0, 0, -1), flight.state.position, 2, 0x42ffcc)
  arrow.visible = false
  scene.add(arrow)
  const ray = new T.Vector3()
  let last = performance.now(),
    elapsed = 0,
    raf = 0,
    changed = true,
    pending = false,
    held = false
  function recenter() {
    input.clear()
    input.pitch = 0.26
    input.yaw = 0
    view.reset()
    stream.reset()
    elapsed = 0
    pending = false
    changed = true
  }
  function reset() {
    recenter()
    run.reset()
  }
  function start(auto: boolean, practice = false) {
    recenter()
    run.start(auto, practice)
  }
  function advance(dt: number) {
    const { x, z, sprint, jump, dive } = input.sample(dt)
    const pressed = jump && !held
    held = jump
    if (run.terminal() || result.phase === 'ready') {
      if (pressed || (result.phase === 'ready' && (x || z || sprint))) {
        const practice = result.practice
        // Preserve a held touch when the stick itself launches the pilot.
        view.reset()
        stream.reset()
        elapsed = 0
        input.pitch = 0.26
        input.yaw = 0
        run.start(false, practice)
      } else return
    }
    run.advance(dt, {
      launch: pressed,
      right: x,
      dive: sprint ? 1 : jump && !pressed ? -1 : -z,
      open: dive || pending,
    })
    pending = false
  }
  function render(now: number) {
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1)
    last = now
    const { phase, next, replay } = result
    if (!capture) advance(dt)
    elapsed += dt
    view.update(elapsed, dt, input, flight.state.pitch)
    const { position: p } = run.current()
    const here = pilot.root.position
    contact(
      here,
      siteHeight(here.x, here.z),
      p,
      result.phase === 'crash' && siteHeight(p.x, p.z) === 0 ? elapsed - result.time : 0,
    )
    if (result.phase === 'flight' && !capture) stream.update(camera, flight.state, pilot.hands)
    else if (phase === 'flight') stream.reset()
    if (arrow.visible) {
      const s = run.current()
      arrow.position.copy(s.position)
      if (s.speed > 0) arrow.setDirection(ray.copy(s.velocity).normalize())
      arrow.setLength(Math.max(1, s.speed / 9), 0.35, 0.16)
    }
    rings(run)
    animate(elapsed)
    sites.update(elapsed, run.options.scoreLanding)
    hud?.()
    renderer.render(scene, camera)
    frame(changed || phase !== result.phase || next !== result.next || replay !== result.replay)
    changed = false
    if (!capture) raf = requestAnimationFrame(render)
  }
  if (capture) {
    start(true)
    for (let i = 0; i < 202; i++) run.advance(0.1)
    elapsed = result.time
  }
  raf = requestAnimationFrame(render)
  return {
    reset,
    replayPreview: {
      label: 'Play flight',
      title: 'Fly the ten hoops and land under canopy. Steer to take over.',
    },
    replay() {
      start(true)
    },
    configure(next) {
      apply(next.wingsuit, next.parachute)
      changed = true
    },
    debug(visible) {
      arrow.visible = visible
      changed = true
    },
    stats() {
      const s = run.current(),
        p = s.position,
        score = run.score(),
        round = (v: number) => +v.toFixed(2)
      return {
        phase: result.phase,
        replay: result.replay,
        rings: result.hits,
        passed: result.next,
        time: round(result.time),
        speed: round(s.speed),
        clearance: round(s.clearance),
        distance: round(s.distance),
        bank: round(s.bank),
        pitch: round(s.pitch),
        dive: round(s.dive),
        heading: round(s.heading),
        peak: round(result.peak),
        impactSpeed: round(s.impactVelocity.length()),
        x: round(p.x),
        y: round(p.y),
        z: round(p.z),
        canopy: round(s.canopy),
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
      flight.dispose()
    },
  }
}
export default mount
