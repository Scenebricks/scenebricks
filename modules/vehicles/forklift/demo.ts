import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount, Values } from '../../../apps/playground/types'
import { createDepot, fixtures, tasks } from './demo/depot'
import { createCargoArt } from './demo/cargo-art'
import { createTruck } from './demo/truck'
import { createWarehouse } from './demo/warehouse'
import { panel, views } from './demo/panel'

const mount: Mount = async ({ canvas, overlay, config, capture, frame }) => {
  await RAPIER.init()
  const depot = createDepot()
  const {
    status: t,
    truck: { state: s },
  } = depot
  const scene = new T.Scene()
  const warehouse = createWarehouse(scene, fixtures)
  const truck = createTruck(scene)
  const items = depot.cases.map((item) => createCargoArt(scene, item.id, item.color))
  const camera = new T.PerspectiveCamera(52, 1, 0.035, 90)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const resize = fit(canvas, renderer, camera, capture, 2)
  const input = createInput(canvas, {
    reelIn: ['KeyE'],
    reelOut: ['KeyQ'],
    grapple: ['KeyR'],
    walk: ['KeyF'],
    jump: ['KeyT'],
    dive: ['KeyG'],
    climb: ['KeyX'],
    grind: ['KeyZ'],
    sprint: ['Space'],
  })
  const untouch = capture ? undefined : touch(overlay, input, config, {}, { stickOnly: true })
  const wire = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.8 }),
  )
  wire.visible = false
  wire.frustumCulled = false
  wire.renderOrder = 10
  scene.add(wire)
  let mode = 0,
    changed = true,
    last = performance.now(),
    raf = 0
  function recenter(index: number) {
    mode = index
    input.yaw = 0
    input.pitch = 0.26
    changed = true
  }
  const hud = capture
    ? undefined
    : panel(overlay, input, depot, () => {
        recenter((mode + 1) % views.length)
        canvas.focus({ preventScroll: true })
      })
  function start(selected: number, play = false) {
    input.clear()
    recenter(0)
    hud?.select(selected === 2 ? 2 : 0)
    depot.reset(selected, play)
  }
  function apply({ task, precisionStops, ...tuning }: Values) {
    depot.configure(tuning)
    t.assist = !!precisionStops
    const selected = tasks.findIndex((item) => item.name === task)
    if (selected !== t.selected) start(selected)
    changed = true
  }
  apply(config.forklift)
  const focus = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  const { clamp, smoothstep } = T.MathUtils
  function zoom(factor: number) {
    if (Math.abs(camera.zoom - factor) < 0.0001) return
    camera.zoom = factor
    camera.updateProjectionMatrix()
  }
  function view() {
    const high = smoothstep(s.height, 0.6, 4.9)
    const approach = smoothstep(-s.position.z, 1.5, 6.3)
    const pitch = input.pitch - 0.26
    const aspect = camera.aspect
    const compact = !capture && canvas.clientWidth < 530 && canvas.clientHeight < 480
    const portrait = Math.max(1, 1.25 / aspect) * (compact ? 1.09 : 1)
    if (mode === 2) {
      // Look down the outside of the right tine so the lens stays clear of the load.
      zoom(0.82)
      camera.position.copy(s.forkCenter).add(focus.set(0.93, 0.42, 0.72).applyAxisAngle(up, s.heading))
      camera.rotation.set(-0.3 - pitch, s.heading + 0.45 + input.yaw, 0, 'YXZ')
      return
    }
    const side = mode === 1,
      top = mode === 3
    const angle =
      s.heading + input.yaw + (side ? 1.52 : top ? 0.01 : capture ? 1.95 : 1.02 + approach * 0.31)
    const elevation = clamp(
      (top ? 1.485 - 0.6 * high : side ? 0.11 : capture ? 0.31 : 0.45 - 0.24 * high) + pitch,
      -0.15,
      1.53,
    )
    const radius = (top ? 6.5 : side ? 5.35 : capture ? 4.25 : 5.95) + high * 2.3
    focus
      .set(
        0,
        (capture ? 1.19 : compact ? 0.47 : 0.92) + high * (compact ? 1.84 : 2.1),
        -(capture ? 0.14 : compact ? 0.27 : 0.68) - s.reach * 0.55,
      )
      .applyAxisAngle(up, s.heading)
      .add(s.position)
    camera.position.setFromSphericalCoords(radius, Math.PI / 2 - elevation, angle).add(focus)
    camera.position.x = clamp(camera.position.x, -11.7, 11.7)
    camera.position.z = clamp(camera.position.z, -7.47, 11.7)
    camera.position.y = clamp(camera.position.y, 0.25, 6.92)
    zoom(
      clamp(
        camera.position.distanceTo(focus) / (radius * portrait * (1 + high * (compact ? 0.26 : 0.12))),
        0.38,
        1,
      ),
    )
    camera.lookAt(focus)
  }
  function render(now: number) {
    const dt = clamp((now - last) / 1000, 0, 0.1)
    last = now
    const { stage, replay, load } = t
    if (!capture) {
      const a = input.sample(dt)
      depot.advance(dt, {
        drive: -a.z,
        steer: a.x,
        lift: a.reel,
        tilt: +a.grapple - +a.walk,
        reach: +a.jump - +a.dive,
        spread: +a.climb - Number(a.grind),
        level: a.sprint,
        brake: a.sprint,
      })
    }
    truck.update(s, t.time)
    warehouse.update(t.time, t.delivered ? null : t.task.goal)
    depot.cases.forEach(({ body }, i) => {
      items[i].position.copy(body.translation())
      items[i].quaternion.copy(body.rotation())
    })
    if (wire.visible) {
      const data = depot.world.debugRender()
      wire.geometry.dispose()
      wire.geometry = new T.BufferGeometry()
      wire.geometry.setAttribute('position', new T.BufferAttribute(data.vertices, 3))
      wire.geometry.setAttribute('color', new T.BufferAttribute(data.colors, 4))
    }
    view()
    hud?.paint(mode)
    renderer.render(scene, camera)
    frame(changed || stage !== t.stage || replay !== t.replay || load !== t.load)
    changed = false
    if (!capture) raf = requestAnimationFrame(render)
  }
  if (capture) {
    start(0, true)
    for (let i = 0; i < 51; i++) depot.advance(0.1)
  }
  raf = requestAnimationFrame(render)
  return {
    reset() {
      start(t.selected)
    },
    replayPreview: {
      label: 'Play task',
      title: 'Watch this delivery. Drive or move the forks to take over.',
    },
    replay() {
      start(t.selected, true)
    },
    configure(next) {
      apply(next.forklift)
    },
    debug(on) {
      wire.visible = on
      changed = true
    },
    stats() {
      const p = t.active.body.translation()
      const round = (v: number) => +v.toFixed(2)
      return {
        task: t.task.name,
        replay: t.replay,
        stage: t.stage,
        load: t.load,
        delivered: t.delivered,
        time: round(t.time),
        assist: t.assist,
        view: views[mode],
        height: round(s.height),
        spread: round(s.spread),
        reach: round(s.reach),
        tilt: round(T.MathUtils.radToDeg(s.tilt)),
        speed: round(s.speed),
        heading: round(s.heading),
        x: round(s.position.x),
        z: round(s.position.z),
        caseY: round(p.y),
        caseZ: round(p.z),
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
      depot.dispose()
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
export default mount
