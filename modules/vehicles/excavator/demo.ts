import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount, Values } from '../../../apps/playground/types'
import { createSite, tasks } from './demo/site'
import { createMachine } from './demo/machine'
import { createQuarry } from './demo/quarry'
import { createSoilArt } from './demo/soil-art'
import { panel, views } from './demo/panel'

const mount: Mount = async ({ canvas, overlay, config, capture, frame }) => {
  await RAPIER.init()
  const site = createSite()
  const {
    machine: { state: s, clods },
    status: t,
  } = site
  const scene = new T.Scene()
  const yard = createQuarry(scene)
  const machine = createMachine(scene)
  const mound = createSoilArt(scene, site.soil)
  const rubble = new T.InstancedMesh(
    new T.DodecahedronGeometry(0.244),
    new T.MeshStandardMaterial({ flatShading: true }),
    site.soil.initial,
  )
  rubble.castShadow = rubble.receiveShadow = true
  rubble.frustumCulled = false
  const shades = ['#955331', '#b36a39', '#8c4a2d', '#a15a2f', '#783e29']
  for (let i = 0; i < site.soil.initial; i++)
    rubble.setColorAt(i, new T.Color(shades[i % shades.length]))
  scene.add(rubble)
  const stone = new T.Object3D()
  stone.scale.set(1, 0.84, 0.97)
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
    reelIn: ['KeyR'],
    reelOut: ['KeyF'],
    grapple: ['KeyE'],
    walk: ['KeyQ'],
    jump: ['KeyZ'],
    dive: ['KeyX'],
    climb: ['KeyT'],
    grind: ['KeyG'],
    sprint: ['Space'],
  })
  const untouch = capture ? undefined : touch(overlay, input, config, {}, { stickOnly: true })
  let mode = 0,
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
    site.assist()
    changed = true
    canvas.focus({ preventScroll: true })
  }
  const hud = capture
    ? undefined
    : panel(
        overlay,
        input,
        site,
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
    hud?.select(0)
    site.reset(selected, play)
  }
  function apply({ task, depthStop, ...settings }: Values) {
    t.depthStop = !!depthStop
    site.configure(settings)
    const selected = tasks.findIndex((item) => item.name === task)
    if (tasks[selected] !== t.task) start(selected)
    changed = true
  }
  apply(config.excavator)
  const focus = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  const { clamp } = T.MathUtils
  function view() {
    const compact = !capture && canvas.clientHeight < 450
    const scale = Math.max(1, 1.49 / camera.aspect)
    const pitch = input.pitch - 0.26
    const side = mode === 1,
      close = mode === 2,
      top = mode === 3
    let distance = capture ? 7.55 : close ? 4.9 : side || top ? 17.8 : 10.1
    const angle = input.yaw + (side ? -0.2 : top ? 0 : s.yaw - (capture ? 1.92 : close ? 1.2 : 1.28))
    const elevation = clamp(
      (top ? 1.48 : capture ? 0.255 : close ? 0.31 : side ? 0.68 : 0.34) + pitch,
      0.06,
      1.53,
    )
    if (close) focus.lerpVectors(s.tip, s.wrist, 0.46)
    else if (side || top) focus.set(0, 1.2, -0.75)
    else
      focus
        .set(0, capture ? 2.1 : compact ? 1.48 : 1.85, -(capture ? 1.95 : 2.3))
        .applyAxisAngle(up, s.yaw)
        .add(s.position)
    distance *= scale * (compact ? 1.08 : 1)
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 - elevation, angle).add(focus)
    camera.position.y = Math.max(camera.position.y, 0.5)
    camera.lookAt(focus)
  }
  function render(now: number) {
    const dt = clamp((now - last) / 1000, 0, 0.1)
    last = now
    const { phase, replay, active, delivered } = t
    const load = s.load
    if (!capture) {
      const a = input.sample(dt)
      if (a.sprint && !held) assist()
      held = a.sprint
      site.advance(dt, {
        drive: -a.z,
        steer: a.x,
        swing: +a.grapple - +a.walk,
        boom: a.reel,
        stick: +a.climb - Number(a.grind),
        curl: +a.jump - +a.dive,
      })
    }
    machine.update(s, t.time)
    yard.update(t.time, t.complete ? null : t.task.goal)
    mound.update()
    rubble.count = clods.length
    clods.forEach((body, i) => {
      stone.position.copy(body.translation())
      stone.quaternion.copy(body.rotation())
      stone.updateMatrix()
      rubble.setMatrixAt(i, stone.matrix)
    })
    if (clods.length) rubble.instanceMatrix.needsUpdate = true
    if (wire.visible) {
      const data = site.world.debugRender()
      wire.geometry.dispose()
      wire.geometry = new T.BufferGeometry()
      wire.geometry.setAttribute('position', new T.BufferAttribute(data.vertices, 3))
      wire.geometry.setAttribute('color', new T.BufferAttribute(data.colors, 4))
    }
    view()
    hud?.paint(mode)
    renderer.render(scene, camera)
    frame(
      changed ||
        phase !== t.phase ||
        replay !== t.replay ||
        load !== s.load ||
        delivered !== t.delivered ||
        active !== t.active,
    )
    changed = false
    if (!capture) raf = requestAnimationFrame(render)
  }
  if (capture) {
    start(0, true)
    for (let i = 0; i < 25; i++) site.advance(0.1)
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
      apply(next.excavator)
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
        active: t.active,
        replay: t.replay,
        load: s.load,
        dug: s.dug,
        released: s.released,
        remaining: site.soil.remaining,
        delivered: t.delivered,
        complete: t.complete,
        view: views[mode],
        time: round(t.time),
        x: round(s.position.x),
        z: round(s.position.z),
        heading: round(s.heading),
        slew: round(s.slew),
        boom: round(s.boom),
        stick: round(s.stick),
        bucket: round(s.bucket),
        tipY: round(s.tip.y),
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
      site.dispose()
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
export default mount
