import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount, Values } from '../../../apps/playground/types'
import { createModel } from './model'
import { createLine, routines } from './demo/line'
import { panel, cameras } from './demo/panel'
import { electric } from './demo/electric'
import { createYard } from './demo/yard'
import { createTread } from './demo/tread'

const mount: Mount = async ({ canvas, overlay, config, visualProfile, capture, frame }) => {
  await RAPIER.init()
  const line = createLine(),
    {
      bike: { state: s },
      status: t,
    } = line
  const scene = new T.Scene(),
    yard = createYard(scene),
    tread = createTread(scene)
  const camera = new T.PerspectiveCamera(43, 1, 0.035, 900)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const resize = fit(canvas, renderer, camera, capture, 2)
  const debug = new T.Group()
  for (const point of [s.front, s.rear]) {
    const marker = new T.Mesh(
      new T.SphereGeometry(0.355, 12, 8),
      new T.MeshBasicMaterial({
        color: 0x51ffcf,
        wireframe: true,
        depthTest: false,
        transparent: true,
        opacity: 0.67,
      }),
    )
    marker.renderOrder = 5
    marker.userData.point = point
    debug.add(marker)
  }
  debug.visible = false
  scene.add(debug)
  let profile = visualProfile ?? '3d-stylized',
    color = '',
    model: ReturnType<typeof electric> | undefined
  function rig(paint: string) {
    model?.dispose()
    color = paint
    model = profile === '3d-simple' ? electric(scene, color) : createModel(scene, { color })
    model.update(s)
  }
  const input = createInput(canvas, {
    forward: [],
    back: [],
    sprint: ['KeyW', 'ArrowUp'],
    grapple: ['KeyS', 'ArrowDown'],
    jump: ['KeyE'],
    climb: ['ShiftLeft', 'ShiftRight', 'Space'],
    reelIn: [],
    reelOut: [],
    walk: [],
    dive: [],
  })
  const untouch = capture ? undefined : touch(overlay, input, config, {}, { stickOnly: true })
  let raf = 0,
    last = performance.now(),
    mode = 0,
    changed = true,
    snap = true,
    yaw = 0,
    offset = 0,
    distance = 0,
    high = 0
  const hud = capture
    ? undefined
    : panel(
        overlay,
        input,
        line,
        () => {
          mode = (mode + 1) % cameras.length
          input.yaw = 0
          input.pitch = 0.26
          changed = true
          canvas.focus({ preventScroll: true })
        },
        () => {
          start()
          canvas.focus({ preventScroll: true })
        },
      )
  function start(play = false) {
    input.clear()
    input.yaw = 0
    input.pitch = 0.26
    mode = 0
    changed = snap = true
    line.reset(play)
    tread.clear()
  }
  function apply({ paint, routine, ...settings }: Values) {
    line.bike.configure(settings)
    if (color !== paint) rig(String(paint))
    if (routine !== t.routine) {
      t.routine = routines.find((r) => r === routine) ?? 'Full line'
      start()
    }
    changed = true
  }
  apply(config.motorcycle)
  const target = new T.Vector3()
  const { clamp, lerp, radToDeg } = T.MathUtils
  function view(dt: number) {
    const single = s.contact !== 'both',
      front = s.contact === 'front'
    const compact = canvas.clientHeight < 420 && !capture
    const side = mode === 1,
      above = mode === 2
    // Keep a stationary horizon while the bike turns about the front axle.
    const angle = above ? 0 : s.heading + s.slip * 0.84
    if (snap) yaw = angle
    if (!front || above)
      yaw += Math.atan2(Math.sin(angle - yaw), Math.cos(angle - yaw)) * (1 - Math.exp(-dt * 6.8))
    const ease = snap ? 1 : 1 - Math.exp(-dt * 3.8)
    snap = false
    const outgoing = t.replay === 'running' || s.distance > 0.1
    offset = lerp(
      offset,
      side ? 1.48 : above ? 0 : !outgoing ? 2.15 : single ? 0.91 : s.mode === 'drift' ? 0.5 : 0.18,
      ease,
    )
    high = lerp(high, side ? 0.14 : above ? 1.4 : single ? 0.19 : !outgoing ? 0.22 : 0.31, ease)
    distance = lerp(
      distance,
      side ? 5.7 : above ? 13 : single ? 5.85 : !outgoing ? 4.65 : 5.4 + s.speed * 0.07,
      ease,
    )
    target.lerpVectors(s.front, s.rear, 0.5)
    target.y += single ? 0.42 : 0.55
    if (!side && !above && outgoing && !single) {
      target.x -= Math.sin(yaw) * s.speed * 0.061
      target.z -= Math.cos(yaw) * s.speed * 0.061
    }
    if (capture) target.y += 0.095
    if (compact && !above) target.y -= 0.13
    const scale =
      Math.max(1, 1.17 / camera.aspect) *
      (compact ? (camera.aspect < 1.4 && !outgoing ? 1.34 : 1.12) : 1)
    camera.position
      .setFromSphericalCoords(
        (capture ? 4.18 : distance) * scale,
        Math.PI / 2 - (capture ? 0.15 : clamp(high + input.pitch - 0.26, 0.035, 1.53)),
        capture ? 2.32 : yaw + offset + input.yaw,
      )
      .add(target)
    camera.lookAt(target)
  }
  function render(now: number) {
    const dt = clamp((now - last) / 1000, 0, 0.1)
    last = now
    const { mode: oldMode, blocked } = s,
      { replay } = t
    if (!capture) {
      const a = input.sample(dt)
      line.advance(dt, {
        throttle: Math.max(0, -a.z, a.reel, +a.sprint),
        steer: a.x,
        brake: Math.max(0, a.z, -a.reel, +a.grapple),
        drift: a.climb,
        wheelie: a.jump,
      })
    }
    model?.update(s)
    if (debug.visible) for (const o of debug.children) o.position.copy(o.userData.point)
    yard.update(s.position, s.time)
    tread.paint(s, dt)
    view(dt)
    hud?.paint(mode)
    renderer.render(scene, camera)
    frame(changed || oldMode !== s.mode || blocked !== s.blocked || replay !== t.replay)
    changed = false
    if (!capture) raf = requestAnimationFrame(render)
  }
  if (capture) for (let i = 0; i < 22; i++) line.advance(0.1, { wheelie: true })
  raf = requestAnimationFrame(render)
  return {
    reset() {
      start()
    },
    configure(next) {
      apply(next.motorcycle)
    },
    setVisualProfile(next) {
      if (profile !== next) {
        profile = next
        rig(color)
        changed = true
      }
    },
    replayPreview: { label: 'Play line', title: 'Preview the selected routine. Ride to take over.' },
    replay() {
      start(true)
    },
    debug(on) {
      debug.visible = on
      changed = true
    },
    stats() {
      const round = (x: number) => +x.toFixed(2)
      return {
        mode: s.mode,
        contact: s.contact,
        replay: t.replay,
        routine: t.routine,
        view: cameras[mode],
        visualProfile: profile,
        speed: round(s.speed),
        pitch: round(radToDeg(s.pitch)),
        slip: round(radToDeg(s.slip)),
        balance: round(s.balance),
        spin: round(radToDeg(s.spin)),
        wheelie: round(t.wheelie),
        slide: round(t.drift),
        frontSpin: round(radToDeg(t.front)),
        falls: s.falls,
        blocked: s.blocked,
        time: round(s.time),
        x: round(s.position.x),
        z: round(s.position.z),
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
      line.dispose()
      model?.dispose()
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
export default mount
