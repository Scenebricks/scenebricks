import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount, Values } from '../../../apps/playground/types'
import { createRun, tasks } from './demo/run'
import { createMachine } from '../excavator/demo/machine'
import { createSoilArt } from '../excavator/demo/soil-art'
import { createHaulRoad } from './demo/haul-road'
import { createHauler } from './demo/hauler'
import { createPayloadArt } from './demo/payload-art'
import { panel, views } from './demo/panel'

const mount: Mount = async ({ canvas, overlay, config, capture, frame }) => {
  await RAPIER.init()
  const run = createRun()
  const {
    truck: { state: s },
    status: t,
    loader,
  } = run
  const scene = new T.Scene()
  const yard = createHaulRoad(scene)
  const hauler = createHauler(scene)
  const machine = createMachine(scene)
  const mound = createSoilArt(scene, loader.soil)
  const active: RAPIER.RigidBody[] = []
  const rocks = createPayloadArt(scene, active, 76)
  const wire = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.83 }),
  )
  wire.visible = false
  wire.frustumCulled = false
  wire.renderOrder = 10
  scene.add(wire)
  const camera = new T.PerspectiveCamera(49, 1, 0.045, 340)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const resize = fit(canvas, renderer, camera, capture, 2)
  const input = createInput(canvas, {
    reelIn: ['KeyE'],
    reelOut: ['KeyQ'],
    jump: ['KeyL'],
    sprint: ['Space'],
    dive: [],
    grapple: ['KeyG'],
    climb: [],
  })
  const untouch = capture ? undefined : touch(overlay, input, config, {}, { stickOnly: true })
  let mode = 0,
    snap = true,
    direction = 0,
    changed = true,
    last = performance.now(),
    raf = 0,
    held = false
  function recenter(index: number) {
    mode = index
    input.yaw = 0
    input.pitch = 0.26
    changed = true
  }
  function assist() {
    run.assist()
    changed = true
    canvas.focus({ preventScroll: true })
  }
  const hud = capture
    ? undefined
    : panel(
        overlay,
        input,
        run,
        () => {
          recenter((mode + 1) % views.length)
          canvas.focus({ preventScroll: true })
        },
        assist,
      )
  function start(selected: number, play = false) {
    input.clear()
    held = false
    recenter(0)
    snap = true
    direction = 0
    run.reset(selected, play)
  }

  function apply({ task, precisionStops, ...settings }: Values) {
    t.assist = !!precisionStops
    run.configure(settings)
    const selected = tasks.findIndex((item) => item.name === task)
    if (tasks[selected] !== t.task) start(selected)
    changed = true
  }
  apply(config.dumper)
  const focus = new T.Vector3(),
    target = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  let offset = 0,
    elevation = 0,
    radius = 0
  const { clamp, lerp, radToDeg } = T.MathUtils
  function view(dt: number) {
    const loading = ['parked', 'loading', 'clearing'].includes(t.phase)
    const tipping = t.atStop || s.tip > 0.01 || t.complete
    // Keep the last travel direction while braking and point away from each pad's sign.
    if (Math.abs(s.speed) > 0.05) direction = Math.sign(s.speed)
    const compact = !capture && canvas.clientHeight < 450
    target.set(0, 1.65, -1.6)
    let yaw = direction < 0 ? -2.46 : -0.55,
      height = 0.43,
      distance = 14.8
    if (mode === 1) {
      yaw = -Math.PI / 2
      height = 0.24
      distance = 13.7
    } else if (mode === 2) {
      yaw = -0.65
      height = 0.64
      distance = 8.1
      target.set(0, 2.1, 1)
    } else if (mode === 3) {
      yaw = 0
      height = 1.51
      distance = 25
    } else if (loading) {
      yaw = -2.84
      height = 0.34
      distance = 17.5
      target.set(2.95, 1.88, -0.4)
    } else if (tipping) {
      yaw = -1.18
      height = 0.31
      distance = 14.4
      target.set(0, 2.15, 0.3)
    } else if (!direction) {
      yaw = -2.12
      height = 0.3
      distance = 12.9
    }
    if (t.task.zone !== 'south') yaw = -yaw
    // Leave space for both thumbs on a compact embedded phone viewport.
    if (compact && camera.aspect < 1.5 && mode === 0) {
      distance *= 1.11
      target.y -= tipping ? 0.38 : 1.12
    }
    if (capture) {
      yaw = 1.1
      height = 0.31
      distance = 12.5
      target.set(0, 2.52, -0.78)
    }
    const ease = snap ? 1 : 1 - Math.exp(-dt * 2.4)
    snap = false
    offset = lerp(offset, yaw, ease)
    elevation = lerp(elevation, height, ease)
    radius = lerp(radius, distance, ease)
    focus.lerp(target, ease)
    target.copy(focus).applyAxisAngle(up, s.heading).add(s.position)
    const scale = Math.max(1, 1.12 / camera.aspect) * (compact ? 1.16 : 1)
    camera.position
      .setFromSphericalCoords(
        radius * scale,
        Math.PI / 2 - clamp(elevation + input.pitch - 0.26, 0.06, 1.53),
        s.heading + offset + input.yaw,
      )
      .add(target)
    camera.lookAt(target)
  }
  function render(now: number) {
    const dt = clamp((now - last) / 1000, 0, 0.1)
    last = now
    const { phase, replay, delivered, onboard, command } = t
    if (!capture) {
      const a = input.sample(dt)
      if (a.jump && !held) assist()
      held = a.jump
      run.advance(dt, {
        drive: -a.z,
        steer: a.x,
        tip: a.reel,
        brake: a.sprint || a.dive,
        openGate: a.grapple,
      })
    }
    machine.update(loader.machine.state, t.time)
    yard.update(t.time, t.complete ? null : t.task.zone)
    mound.update()
    hauler.update(s, t.time)
    const bodies = run.bodies()
    active.length = bodies.length
    for (let i = 0; i < active.length; i++) active[i] = bodies[i]
    rocks.update()
    if (wire.visible) {
      const data = run.world.debugRender()
      wire.geometry.dispose()
      wire.geometry = new T.BufferGeometry()
      wire.geometry.setAttribute('position', new T.BufferAttribute(data.vertices, 3))
      wire.geometry.setAttribute('color', new T.BufferAttribute(data.colors, 4))
    }
    view(dt)
    hud?.paint(mode)
    renderer.render(scene, camera)

    frame(
      changed ||
        phase !== t.phase ||
        replay !== t.replay ||
        delivered !== t.delivered ||
        onboard !== t.onboard ||
        command !== t.command,
    )
    changed = false
    if (!capture) raf = requestAnimationFrame(render)
  }
  if (capture) {
    start(1, true)
      for (let i = 0; i < 91; i++) run.advance(0.1)
  }
  raf = requestAnimationFrame(render)
  return {
    reset() {
      start(tasks.indexOf(t.task))
    },
    replayPreview: {
      label: 'Play task',
      title: 'Watch the full job. Use a manual control to take over.',
    },
    replay() {
      start(tasks.indexOf(t.task), true)
    },
    configure(next) {
      apply(next.dumper)
    },
    debug(visible) {
      wire.visible = visible
      changed = true
    },
    stats() {
      const round = (x: number) => +x.toFixed(2)
      return {
        task: t.task.name,
        phase: t.phase,

        replay: t.replay,
        assisted: t.assisted,
        assist: t.assist,
        command: t.command,
        onboard: t.onboard,
        total: t.total,
        distance: round(t.distance),
        atStop: t.atStop,
        speed: round(s.speed),
        braking: s.braking,
        tip: round(radToDeg(s.tip)),
        gate: round(radToDeg(s.gate)),
        articulation: round(radToDeg(s.articulation)),
        delivered: t.delivered,
        complete: t.complete,
        view: views[mode],
        time: round(t.time),
        x: round(s.position.x),
        z: round(s.position.z),
        heading: round(s.heading),
        blocked: s.blocked,
        draws: renderer.info.render.calls,
      }
    },
    dispose() {
      cancelAnimationFrame(raf)
      hud?.dispose()
      untouch?.()
      input.dispose()
      overlay.replaceChildren()
      resize()
      run.dispose()
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
export default mount
