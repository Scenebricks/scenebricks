import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import type { Mount } from '../../../apps/playground/types'
import { touch } from '../../../apps/playground/touch'
import { explorer, fit, disposeScene } from '../../../apps/playground/art'
import { createSpiralGravity, createSpiralTrack } from './index'
import { orbit } from './demo/orbit'
import { ribbon } from './demo/ribbon'

const mount: Mount = async ({ canvas, overlay, capture, config, frame }) => {
  await RAPIER.init()
  const track = createSpiralTrack()
  const runner = createSpiralGravity(track, config['spiral-gravity'])
  const { state } = runner
  const { surface } = state
  const scene = new T.Scene()
  const animate = orbit(scene)
  ribbon(scene, track)
  const suit = explorer()
  scene.add(suit.root)
  const camera = new T.PerspectiveCamera(57, 1, 0.04, 260)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  const unobserve = fit(canvas, renderer, camera, capture, 1.6)
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.46, 32).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: '#070a23', transparent: true, opacity: 0.6, depthWrite: false }),
  )
  scene.add(shadow)
  const input = createInput(canvas)
  const untouch = capture ? undefined : touch(overlay, input, config, { jump: 'Jump', sprint: 'Sprint' })
  const axis = new T.ArrowHelper(
    state.gravity.clone().normalize(),
    state.position,
    2,
    0xffba45,
    0.36,
    0.17,
  )
  axis.visible = false
  scene.add(axis)
  const v = new T.Vector3()
  const worldUp = new T.Vector3(0, 1, 0)
  const aim = new T.Vector3()
  const eye = new T.Vector3()
  let side = matchMedia('(prefers-reduced-motion: reduce)').matches
  let replay: 'idle' | 'running' | 'done' = 'idle'
  let targetTurn = 0
  let last = performance.now(),
    raf = 0,
    changed = true
  const switcher = document.createElement('button')
  const start = document.createElement('button')
  const angle = document.createElement('span')
  const arrow = document.createElement('span')
  const gauge = document.createElement('div')
  const panel = document.createElement('div')
  if (!capture) {
    panel.style.cssText =
      'position:absolute;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);display:flex;align-items:center;gap:5px;white-space:nowrap;user-select:none;-webkit-user-select:none;pointer-events:none'
    const skin =
      'border-radius:12px;padding:0 12px;min-height:44px;background:rgba(7,16,38,.9);border:1px solid #94c1df5c;color:#d0edf7;font:650 12px system-ui;pointer-events:auto'
    switcher.type = start.type = 'button'
    switcher.style.cssText = skin
    switcher.title = 'Switch between the rolling follow camera and fixed world up'
    start.style.cssText = skin + ';background:#71f3d4;color:#031e35'
    start.textContent = 'Run spiral'
    gauge.style.cssText =
      skin +
      ';display:flex;align-items:center;gap:6px;pointer-events:none;font-variant-numeric:tabular-nums'
    arrow.style.cssText =
      'color:#80ffeb;display:grid;place-items:center;border:1px solid #478292;width:24px;height:24px;border-radius:50%;font:700 18px/1 system-ui'
    arrow.textContent = '↓'
    gauge.append(arrow, angle)
    panel.append(gauge, start, switcher)
    overlay.append(panel)
    switcher.onclick = () => {
      side = !side
      changed = true
      canvas.focus({ preventScroll: true })
    }
    start.onclick = () => {
      replayRun()
      canvas.focus({ preventScroll: true })
    }
  }
  function reset() {
    runner.reset()
    replay = 'idle'
    input.clear()
    input.yaw = 0
    input.pitch = 0.26
    changed = true
  }
  function replayRun() {
    reset()
    targetTurn = 0
    replay = 'running'
  }
  function auto(dt: number) {
    // Approach each crown fast enough to show a jump through inversion.
    const crown = track.lead + (targetTurn + 0.5) * track.perTurn
    const jump = targetTurn < track.turns && state.distance >= crown - state.speed * 0.34
    if (jump) targetTurn++
    runner.advance(dt, { forward: 1, sprint: true, jump })
    if (state.distance >= track.length - 1e-4 && state.grounded) replay = 'done'
  }
  function look() {
    const { position, up, right, forward } = surface
    if (capture) {
      eye
        .copy(state.position)
        .addScaledVector(right, -0.41)
        .addScaledVector(forward, 3.12)
        .addScaledVector(up, 1.25)
      aim.copy(state.position).addScaledVector(up, 0.9)
      camera.up.copy(worldUp)
    } else if (side) {
      // The camera sits between turns. Keep the horizon level to reveal
      // that the feet really meet the ceiling at the top of each loop.
      aim.copy(position).addScaledVector(up, 1.04 + state.height * 0.48)
      eye.copy(aim).addScaledVector(up, 2.15)
      eye.x += 6.65
      camera.up.copy(worldUp)
    } else {
      const orbit = input.yaw + 0.44
      const pitch = T.MathUtils.clamp(input.pitch, 0.24, 1.17)
      const near = Math.max(4.25, Math.min(5.65, 3.9 / camera.aspect))
      // Keep the lens inside the cylindrical wall, even in portrait at
      // max sprint speed with the stick pitching the camera all the way down.
      const distance = Math.min(5.75, near + 0.035 * state.speed)
      const height = 1.1 + state.height * 0.57
      aim.copy(position).addScaledVector(up, height).addScaledVector(forward, 0.92)
      eye
        .copy(position)
        .addScaledVector(up, height + distance * Math.sin(pitch))
        .addScaledVector(right, distance * Math.sin(orbit) * Math.cos(pitch))
        .addScaledVector(forward, -distance * Math.cos(orbit) * Math.cos(pitch))
      camera.up.copy(up)
    }
    camera.position.copy(eye)
    camera.lookAt(aim)
  }
  function render(now: number) {
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1)
    last = now
    const before = state.grounded,
      inverted = state.inverted,
      previous = replay
    if (!capture) {
      const controls = input.sample(dt)
      if (controls.z || controls.x || controls.jump || controls.sprint) replay = 'idle'
      if (replay === 'running') auto(dt)
      else
        runner.advance(dt, {
          forward: -controls.z,
          right: controls.x,
          jump: controls.jump,
          sprint: controls.sprint,
        })
      const slope = Math.round((Math.acos(T.MathUtils.clamp(surface.up.y, -1, 1)) * 180) / Math.PI)
      const measurement = slope + '°'
      if (angle.textContent !== measurement) angle.textContent = measurement
      arrow.style.transform = 'rotate(' + -surface.angle + 'rad)'
      arrow.style.color = state.inverted ? '#ffb171' : '#80ffeb'
      start.hidden =
        (state.distance > 0.03 && state.distance < track.length - 0.01) || replay === 'running'
      const next = side ? 'Follow view' : 'Side view'
      if (switcher.textContent !== next) switcher.textContent = next
    }
    animate(state.time)
    suit.root.position.copy(state.position)
    suit.root.quaternion.copy(state.rotation)
    const mode = state.grounded
      ? state.speed > 0.01
        ? 'run'
        : 'idle'
      : state.lift > 0
        ? 'jump'
        : 'fall'
    if (!capture) suit.pose(mode, Math.min(7.3, state.speed), state.time, dt)
    shadow.position.copy(surface.position).addScaledVector(surface.up, 0.031)
    shadow.quaternion.copy(surface.rotation)
    shadow.scale.set(0.83, 1, 1.04)
    shadow.material.opacity = 0.56 / (1 + state.height)
    if (axis.visible) {
      axis.position
        .copy(state.position)
        .addScaledVector(surface.up, 1.5)
        .addScaledVector(surface.right, 0.7)
      axis.setDirection(v.copy(state.gravity).normalize())
      axis.setLength(1.52 + state.height, 0.36, 0.17)
    }
    look()
    renderer.render(scene, camera)
    frame(changed || before !== state.grounded || inverted !== state.inverted || previous !== replay)
    changed = false
    if (!capture) raf = requestAnimationFrame(render)
  }
  if (capture) {
    for (let i = 0; i < 425; i++) {
      auto(1 / 120)
      suit.pose(state.grounded ? 'run' : 'jump', Math.min(7.3, state.speed), state.time, 1 / 120)
    }
  }
  raf = requestAnimationFrame(render)
  return {
    configure(c) {
      runner.configure(c['spiral-gravity'])
      changed = true
    },
    replayPreview: {
      label: 'Play loop',
      title: 'Sprint through both loops and jump upside down. Move to take over.',
    },
    replay: replayRun,
    reset,
    debug(visible) {
      axis.visible = visible
      changed = true
    },
    stats: () => ({
      mode: !state.grounded ? 'air' : state.inverted ? 'inverted' : state.speed > 0.01 ? 'run' : 'idle',
      view: side ? 'side' : 'follow',
      replay,
      speed: +state.speed.toFixed(2),
      distance: +state.distance.toFixed(2),
      angle: Math.round((surface.angle * 180) / Math.PI),
      gravityY: +state.gravity.y.toFixed(2),
      inverted: state.inverted,
      grounded: state.grounded,
      height: +state.height.toFixed(2),
      lane: +state.lane.toFixed(2),
      jumps: state.jumps,
      landings: state.landings,
      orientation: +camera.up.y.toFixed(3),
      draws: renderer.info.render.calls,
    }),
    dispose() {
      cancelAnimationFrame(raf)
      unobserve()
      untouch?.()
      input.dispose()
      overlay.replaceChildren()
      runner.dispose()
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
export default mount
