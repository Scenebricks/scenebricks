import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { fit, disposeScene } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import { instrumentFrame } from '../../../apps/playground/instruments'
import type { Mount, Values } from '../../../apps/playground/types'
import { createModel } from './model'
import { createRun, gates } from './demo/run'
import { lagoon } from './demo/lagoon'
import { createWake } from './demo/wake'

const mount: Mount = async ({ canvas, config, frame, capture, overlay }) => {
  await RAPIER.init()
  const run = createRun()
  const { ski, route } = run
  const s = ski.state
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(53, 1, 0.06, 360)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const unfit = fit(canvas, renderer, camera, capture, 2)
  const island = lagoon(scene, ski)
  const wake = createWake(scene, ski)
  const model = createModel(scene)
  const wire = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ vertexColors: true, depthTest: false }),
  )
  wire.renderOrder = 6
  wire.visible = false
  wire.frustumCulled = false
  scene.add(wire)
  let mode = 0,
    waveHeight = 0.32,
    changed = true,
    raf = 0,
    last = performance.now(),
    snap = true
  const input = createInput(canvas, { jump: ['Space'], dive: ['KeyE'], grapple: [] })
  const untouch = capture ? undefined : touch(overlay, input, config, {}, { stickOnly: true })
  const views = ['Chase', 'Side', 'Above']
  function rotate() {
    mode = (mode + 1) % views.length
    input.yaw = 0
    input.pitch = 0.26
    changed = true
    canvas.focus({ preventScroll: true })
  }
  function panel() {
    const { root, button, pad, view, title, hint, update } = instrumentFrame(overlay, rotate)
    pad.className = 'plate'
    pad.style.cssText = 'position:absolute;right:0;bottom:0;display:flex;gap:5px;padding:5px'
    const jump = button(pad, 'Jump', '')
    jump.textContent = 'Jump'
    const eject = button(pad, 'Bail', '')
    for (const b of [jump, eject]) b.style.cssText = 'min-width:clamp(55px,16vw,90px);min-height:48px'
    const unjump = input.bindButton(jump, 'jump')
    const unbail = input.bindButton(eject, 'dive')
    function paint() {
      update(view, views[mode])
      const swim = s.mode === 'swim'
      const passed = route.gates === gates.length
      const dir = route.angle > 0.37 ? '→' : route.angle < -0.37 ? '←' : '↑'
      update(
        title,
        'Gate ' +
          route.gates +
          ' / ' +
          gates.length +
          ' · ' +
          Math.round(Math.abs(s.speed) * 3.6) +
          ' km/h',
      )
      update(
        hint,
        swim
          ? 'Hold Return to board'
          : passed
            ? 'Lagoon complete'
            : dir +
              '  ' +
              Math.round(route.distance) +
              ' m · ' +
              (s.mode === 'air' ? 'Airborne' : s.speed < 1 ? 'Ride to the flags' : 'Orange flags'),
      )
      jump.hidden = swim
      const label = swim ? 'Return' : 'Bail'
      if (eject.textContent !== label) {
        update(eject, label)
        eject.setAttribute('aria-label', label)
      }
    }
    return {
      paint,
      dispose() {
        unjump()
        unbail()
        root.remove()
      },
    }
  }
  const hud = capture ? undefined : panel()
  function configure(values: Values) {
    waveHeight = Number(values.waveHeight)
    run.configure(values)
    changed = true
  }
  configure(config['jet-ski'])
  function start(play = false) {
    input.clear()
    mode = 0
    input.yaw = 0
    input.pitch = 0.26
    run.reset(play)
    wake.reset()
    changed = snap = true
  }
  let heading = 0,
    height = 0,
    angle = 0,
    radius = 0
  const aim = new T.Vector3()
  const { clamp, lerp } = T.MathUtils
  function view(dt: number) {
    const blend = snap ? 1 : 1 - Math.exp(-dt * 6)
    const swim = s.mode === 'swim'
    const offset = capture
      ? 2.54
      : mode === 2
        ? 0
        : mode === 1
          ? 1.28
          : swim
            ? 0.79
            : Math.abs(s.speed) < 0.1 && route.gates === 0
              ? 0.41
              : 0
    const pitch = capture ? 0.149 : mode === 2 ? 1.29 : mode === 1 ? 0.257 : swim ? 0.53 : 0.332
    const distance = capture
      ? 3.82
      : mode === 2
        ? 19
        : mode === 1
          ? 6.1
          : swim
            ? Math.min(16, 7 + s.position.distanceTo(s.rider) * 0.75)
            : 5.83 + Math.min(1, Math.abs(s.speed) / 12) * 0.85
    heading += Math.atan2(Math.sin(s.heading - heading), Math.cos(s.heading - heading)) * blend
    angle = lerp(angle, offset, blend)
    radius = lerp(radius, distance, blend)
    height = lerp(height, pitch, blend)
    aim.copy(s.position)
    if (swim) aim.lerp(s.rider, clamp(1 - 2 / Math.max(1, s.position.distanceTo(s.rider)), 0.7, 1))
    aim.y = (swim ? 0.5 : capture ? 0.73 : 0.78) + aim.y * (capture ? 1 : 0.632)
    const fovScale = Math.max(1, 1.13 / camera.aspect)
    const dist = radius * fovScale
    camera.position
      .setFromSphericalCoords(
        dist,
        Math.PI / 2 - clamp(height + input.pitch - 0.26, 0.085, 1.54),
        heading + angle + input.yaw,
      )
      .add(aim)
    camera.position.y = Math.max(1.08, camera.position.y)
    camera.lookAt(aim)
    snap = false
  }
  function render(now: number) {
    const dt = clamp((now - last) * 0.001, 0, 0.1)
    last = now
    const { gates: oldGates, replay } = route,
      modeBefore = s.mode
    if (!capture) {
      const i = input.sample(dt)
      run.advance(dt, { drive: -i.z, steer: i.x, jump: i.jump, release: i.dive })
      wake.update(dt)
    }
    island.update(s.time, waveHeight, route.gates)
    model.update(s)
    if (wire.visible) {
      const data = run.world.debugRender()
      wire.geometry.dispose()
      wire.geometry = new T.BufferGeometry()
      wire.geometry.setAttribute('position', new T.BufferAttribute(data.vertices, 3))
      wire.geometry.setAttribute('color', new T.BufferAttribute(data.colors, 4))
    }
    view(dt)
    hud?.paint()
    renderer.render(scene, camera)
    frame(changed || oldGates !== route.gates || replay !== route.replay || modeBefore !== s.mode)
    changed = false
    if (!capture) raf = requestAnimationFrame(render)
  }
  if (capture) {
    for (let i = 0; i < 116; i++) {
      run.advance(1 / 60, { drive: 1, steer: i >= 84 ? 0.53 : 0 })
      wake.update(1 / 60)
    }
  }
  raf = requestAnimationFrame(render)
  const round = (n: number) => +n.toFixed(2)
  return {
    configure(next) {
      configure(next['jet-ski'])
    },
    reset() {
      start()
    },
    replayPreview: {
      label: 'Ride course',
      title: 'Jump, recover and pass nine gates. Use any drive control to take over.',
    },
    replay() {
      start(true)
    },
    debug(on) {
      wire.visible = on
      changed = true
    },
    stats() {
      return {
        mode: s.mode,
        view: views[mode],
        speed: round(s.speed),
        x: round(s.position.x),
        z: round(s.position.z),
        height: round(s.clearance),
        heading: round(s.heading),
        jumps: s.jumps,
        falls: s.falls,
        landings: s.landings,
        gates: route.gates,
        total: gates.length,
        replay: route.replay,
        draws: renderer.info.render.calls,
      }
    },
    dispose() {
      cancelAnimationFrame(raf)
      hud?.dispose()
      untouch?.()
      input.dispose()
      overlay.replaceChildren()
      unfit()
      model.dispose()
      disposeScene(scene)
      run.dispose()
      renderer.dispose()
    },
  }
}
export default mount
