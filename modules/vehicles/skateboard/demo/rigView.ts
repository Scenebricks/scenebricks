import { Vector3, type Object3D, type PerspectiveCamera, type Skeleton } from 'three'
import { bindHold } from '../../../../packages/core/touch'
import type { RiderTargets } from '../rider'

type Hand = keyof RiderTargets

/** Screen-space inspection of the actual posed joints. Only the two paw rings take input. */
export function inspectRig(
  overlay: HTMLElement,
  camera: PerspectiveCamera,
  root: Object3D,
  skeleton: Skeleton,
) {
  const layer = document.createElement('div')
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;user-select:none'
  overlay.prepend(layer) // Leave the joystick and action buttons above the inspection layer.
  const ink = '#071622'
  function mark(style: string) {
    const el = document.createElement('div')
    el.style.cssText = 'position:absolute;left:0;top:0;' + style
    layer.append(el)
    return el
  }
  const joints = skeleton.bones
    .filter((b) => b.name !== 'eyes')
    .map((bone) => {
      const color = bone.name.endsWith('_front')
        ? '#5effdc'
        : bone.name.endsWith('_rear')
          ? '#ffc355'
          : '#f6fcff'
      const link = mark(
        `width:1px;height:4px;transform-origin:0 50%;background:${color};border-block:1px solid ${ink}c0`,
      )
      const dot = mark(
        `width:7px;height:7px;z-index:1;border-radius:50%;border:1.5px solid ${ink};background:${color}`,
      )
      return { bone, dot, link, color, screen: new Vector3() }
    })
  const segments = joints.map((j) => ({ ...j, parent: joints.find((p) => p.bone === j.bone.parent) }))
  const tip = mark(
    'left:auto;right:12px;top:12px;padding:7px 11px;color:#f2fffd;background:#091720df;border:1px solid #ffffff47;border-radius:9px;font:600 12px system-ui',
  )
  tip.textContent = 'Drag a paw'
  const targets: RiderTargets = {}
  const directions = new Map([
    ['ArrowLeft', [-1, 0]],
    ['ArrowRight', [1, 0]],
    ['ArrowUp', [0, -1]],
    ['ArrowDown', [0, 1]],
  ])
  function hand(name: Hand, joint: string, label: string) {
    const { screen, color } = joints.find((j) => j.bone.name === joint)!
    const button = document.createElement('button')
    button.type = 'button'
    button.title = label + ' paw · Drag or hold an arrow key'
    button.setAttribute('aria-label', label + ' paw')
    button.style.cssText =
      'position:absolute;inset:0 auto auto 0;display:grid;place-items:center;background:none;border:none;border-radius:50%;width:44px;height:44px;cursor:grab;pointer-events:auto;z-index:2'
    const ring = document.createElement('span')
    ring.style.cssText = `width:26px;height:26px;border-radius:50%;border:2px solid ${color};box-shadow:0 0 0 1.5px ${ink},inset 0 0 0 1.5px ${ink},0 0 10px #0b1c2390`
    button.append(ring)
    layer.append(button)
    // Keep the distance from the pointer to the wrist when grabbing the edge.
    const grip = new Vector3()
    const target = new Vector3()
    function aim(x: number, y: number) {
      const { clientWidth, clientHeight } = overlay
      if (!clientWidth || !clientHeight) return
      target.set((2 * x) / clientWidth - 1, 1 - (2 * y) / clientHeight, grip.z).unproject(camera)
      targets[name] = root.worldToLocal(target)
      ring.style.background = color + '77'
      button.style.cursor = 'grabbing'
    }
    function release() {
      delete targets[name]
      ring.style.background = ''
      button.style.cursor = 'grab'
    }
    const hold = bindHold(
      button,
      (event) => {
        grip.set(screen.x - event.clientX, screen.y - event.clientY, screen.z)
        aim(screen.x, screen.y)
      },
      release,
      (event) => aim(event.clientX + grip.x, event.clientY + grip.y),
    )
    button.onkeydown = (e) => {
      const step = directions.get(e.key)
      if (!step || button.hasAttribute('data-om-held')) return
      e.preventDefault()
      grip.z = screen.z
      aim(screen.x + 12 * step[0], screen.y + 12 * step[1])
    }
    button.onkeyup = (e) => {
      if (directions.has(e.key) && !button.hasAttribute('data-om-held')) release()
    }
    button.onblur = () => {
      if (!button.hasAttribute('data-om-held')) release()
    }
    return {
      screen,
      hold,
      clear() {
        hold.clear()
        release()
      },
      place(x: number, y: number) {
        button.style.visibility = Math.abs(screen.z) <= 1 ? 'visible' : 'hidden'
        button.style.transform = `translate(${x - 22}px,${y - 22}px)`
      },
    }
  }
  const front = hand('frontHand', 'hand_front', 'Front')
  const rear = hand('rearHand', 'hand_rear', 'Rear')
  function clear() {
    front.clear()
    rear.clear()
  }
  window.addEventListener('blur', clear)
  document.addEventListener('visibilitychange', clear)

  return {
    targets,
    clear,
    stats() {
      const activeHand = targets.frontHand
        ? targets.rearHand
          ? 'both'
          : 'front'
        : targets.rearHand
          ? 'rear'
          : 'none'
      return { rigBones: skeleton.bones.length, activeHand }
    },
    draw() {
      const w = overlay.clientWidth / 2,
        h = overlay.clientHeight / 2
      for (const { bone, screen } of joints) {
        screen.setFromMatrixPosition(bone.matrixWorld).project(camera)
        screen.x = (screen.x + 1) * w
        screen.y = (1 - screen.y) * h
      }
      for (const { screen: p, dot, link, parent } of segments) {
        const visible = Math.abs(p.z) <= 1
        dot.hidden = !visible
        link.hidden = !visible || !parent || Math.abs(parent.screen.z) > 1
        if (!visible) continue
        dot.style.transform = `translate(${p.x - 3.5}px,${p.y - 3.5}px)`
        if (!parent || link.hidden) continue
        const x = parent.screen.x - p.x,
          y = parent.screen.y - p.y
        link.style.transform = `translate(${p.x}px,${p.y - 2}px) rotate(${Math.atan2(y, x)}rad) scaleX(${Math.hypot(x, y)})`
      }
      // Keep the hit areas separate even with foreshortening in chase view.
      const a = front.screen,
        b = rear.screen
      const dx = a.x - b.x,
        dy = a.y - b.y
      const d = Math.hypot(dx, dy)
      const spread = Math.max(0, 23 - d / 2)
      const x = d ? (dx * spread) / d : spread,
        y = d ? (dy * spread) / d : 0
      front.place(a.x + x, a.y + y)
      rear.place(b.x - x, b.y - y)
    },
    dispose() {
      clear()
      window.removeEventListener('blur', clear)
      document.removeEventListener('visibilitychange', clear)
      front.hold.dispose()
      rear.hold.dispose()
      layer.remove()
    },
  }
}
