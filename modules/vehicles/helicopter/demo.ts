import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit, scenery } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount } from '../../../apps/playground/types'
import { createModel } from './model'
import { createRun } from './demo/run'
import { panel, views } from './demo/panel'
import { harbor } from './demo/harbor'

function crate(scene: T.Scene) {
  const batch = new T.Scene()
  const { box, bake } = scenery(batch)
  box('#d98632', 0, 0, 0, 1.73, 1.42, 1.73)
  for (const k of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const y = (i - 2) * 0.26
      const c = i % 2 ? '#eea940' : '#ffbe53'
      box(c, k * 0.865, y, 0, 0.04, 0.228, 1.7)
      box(c, 0, y, k * 0.865, 1.7, 0.228, 0.04)
    }
    for (const f of [-1, 1]) {
      box('#263956', k * 0.546, 0, f * 0.882, 0.127, 1.45, 0.032)
      box('#263956', f * 0.882, 0, k * 0.546, 0.032, 1.45, 0.127)
      box('#263956', 0, f * 0.714, k * 0.546, 1.775, 0.036, 0.127)
      box('#263956', k * 0.546, f * 0.714, 0, 0.127, 0.036, 1.775)
    }
  }
  box('#243451', 0, 0.822, 0, 0.154, 0.242, 0.152)
  bake()
  const boxRoot = batch.children[0]
  scene.add(boxRoot)
  return boxRoot
}
const mount: Mount = async ({ canvas, overlay, config, capture, frame }) => {
  await RAPIER.init()
  const run = createRun()
  const {
    helicopter: { state: s },
    status: t,
  } = run
  const scene = new T.Scene()
  const ambient = harbor(scene)
  const model = createModel(scene)
  const cargo = crate(scene)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const camera = new T.PerspectiveCamera(47, 1, 0.05, 325)
  const resize = fit(canvas, renderer, camera, capture, 2)
  const input = createInput(canvas, {
    reelIn: ['KeyR'],
    reelOut: ['KeyF'],
    walk: ['KeyQ'],
    grapple: ['KeyE'],
    climb: ['KeyT'],
    dive: ['KeyG'],
    sprint: ['KeyH'],
  })
  const untouch = capture ? undefined : touch(overlay, input, config, {}, { stickOnly: true })
  let mode = 0,
    dirty = true,
    last = performance.now(),
    pressed = false,
    manual = false,
    raf = 0
  function center(index: number) {
    mode = index
    input.pitch = 0.26
    input.yaw = 0
    dirty = true
  }
  const hud = capture
    ? undefined
    : panel(
        overlay,
        input,
        run,
        () => {
          center((mode + 1) % views.length)
          canvas.focus({ preventScroll: true })
        },
        () => {
          run.assist()
          dirty = true
          canvas.focus({ preventScroll: true })
        },
      )
  const wire = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.82 }),
  )
  wire.visible = false
  wire.renderOrder = 10
  wire.frustumCulled = false
  scene.add(wire)
  let yaw = 2.25,
    alt = 0.28,
    radius = 15.25
  function start(play = false) {
    center(0)
    pressed = manual = false
    input.clear()
    run.reset(play)
    yaw = 2.25
    alt = 0.28
    radius = 15.25
  }
  const { clamp, lerp } = T.MathUtils
  const focus = new T.Vector3()
  function view(dt: number) {
    const side = mode === 1,
      above = mode === 2
    const idle = t.phase === 'pickup' && Math.hypot(s.position.x, s.position.z) < 2
    const k = capture ? 1 : 1 - Math.exp(-dt * 2.6)
    yaw = lerp(yaw, capture ? 2.23 : above ? 0 : side ? 1.58 : idle ? 2.25 : 0.64, k)
    alt = lerp(alt, capture ? 0.286 : above ? 1.48 : side ? 0.19 : idle ? 0.28 : 0.45, k)
    const length = s.anchor.distanceTo(s.hook)
    const compact = !capture && canvas.clientHeight < 445
    radius = lerp(radius, capture ? 12.5 : above ? 22 : 13.75 + Math.max(0, length - 3), k)
    focus.copy(s.position)
    focus.y += 1.54 - length * 0.43 - (compact ? 0.78 : 0)
    const scale = Math.max(1, 1.21 / camera.aspect) * (compact ? 1.08 : 1)
    camera.position
      .setFromSphericalCoords(
        radius * scale,
        Math.PI / 2 - clamp(alt + input.pitch - 0.26, 0.04, 1.52),
        s.heading + yaw + input.yaw,
      )
      .add(focus)
    camera.position.y = Math.max(camera.position.y, 2.8)
    camera.lookAt(focus)
  }
  function paint(now: number) {
    const dt = clamp((now - last) / 1000, 0, 0.1)
    last = now
    const { phase, replay, command } = t
    const attached = s.attached
    if (!capture) {
      const a = input.sample(dt)
      if (a.jump && !pressed) run.assist()
      if (a.sprint && !manual) run.hook()
      pressed = a.jump
      manual = a.sprint
      run.advance(dt, {
        forward: -a.z,
        right: a.x,
        lift: a.reel,
        turn: +a.grapple - +a.walk,
        winch: +a.climb - +a.dive,
      })
    }
    model.update(s)
    cargo.position.copy(run.cargo.translation())
    cargo.quaternion.copy(run.cargo.rotation())
    ambient(t.time, s.position, t.deck, t.complete)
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
      dirty ||
        phase !== t.phase ||
        replay !== t.replay ||
        attached !== s.attached ||
        command !== t.command,
    )
    dirty = false
    if (!capture) raf = requestAnimationFrame(paint)
  }
  run.configure(config.helicopter)
  if (capture) {
    start(true)
    for (let i = 0; i < 39; i++) run.advance(0.1)
  }
  raf = requestAnimationFrame(paint)
  return {
    reset() {
      start()
    },
    replayPreview: {
      label: 'Play task',
      title: 'Lift the supply crate, deliver it to the dock and land on the roof.',
    },
    replay() {
      start(true)
    },
    configure(next) {
      run.configure(next.helicopter)
      dirty = true
    },
    debug(visible) {
      wire.visible = visible
      dirty = true
    },
    stats() {
      const round = (n: number) => +n.toFixed(2)
      return {
        view: views[mode],
        phase: t.phase,
        replay: t.replay,
        command: t.command,
        attached: s.attached,
        delivered: t.delivered,
        complete: t.complete,
        grounded: s.grounded,
        blocked: s.blocked,
        x: round(s.position.x),
        y: round(s.position.y),
        z: round(s.position.z),
        speed: round(s.velocity.length()),
        heading: round(s.heading),
        altitude: round(s.altitude),
        line: round(s.line),
        tension: round(s.tension),
        cargoY: round(cargo.position.y),
        cargoZ: round(cargo.position.z),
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
      model.dispose()
      run.dispose()
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
export default mount
