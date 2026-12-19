import { clamp, type Input } from './runtime'

const bindings = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  jump: ['Space'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  walk: ['AltLeft', 'AltRight'],
  climb: ['KeyE'],
  grapple: ['KeyQ'],
  reelIn: ['KeyR'],
  reelOut: ['KeyF'],
  dive: ['KeyC'],
}
export type Action = keyof typeof bindings
type Mapping = Partial<Record<Action, readonly string[]>>

/** Call sample once per rendered frame. Virtual controls can call move and press. */
export function createInput(element: HTMLElement, mapping: Mapping = {}) {
  const keys = { ...bindings, ...mapping }
  const bound = new Set(Object.values(keys).flat())
  const down = new Set<string>()
  const virtual = new Set<Action>()
  let touchX = 0,
    touchZ = 0,
    pulse = false
  let padAllowed = true
  let pointer: number | undefined
  let px = 0,
    py = 0
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  const oldTouchAction = element.style.touchAction
  element.style.touchAction = 'none'

  function clear() {
    down.clear()
    virtual.clear()
    pointer = undefined
    pulse = false
    touchX = touchZ = 0
  }
  function held(action: Action) {
    return virtual.has(action) || keys[action].some((k) => down.has(k))
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.ctrlKey || !bound.has(e.code)) return
      if (
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable || e.target.closest('input,textarea,select,button,a'))
      )
        return
      e.preventDefault()
      if (!e.repeat && keys.jump.includes(e.code)) pulse = true
      down.add(e.code)
    },
    options,
  )
  window.addEventListener(
    'keyup',
    (e) => {
      down.delete(e.code)
    },
    options,
  )
  window.addEventListener('blur', clear, options)
  element.addEventListener(
    'pointerdown',
    (e) => {
      if (pointer !== undefined || e.button !== 0) return
      element.focus({ preventScroll: true })
      element.setPointerCapture(e.pointerId)
      pointer = e.pointerId
      px = e.clientX
      py = e.clientY
    },
    options,
  )
  element.addEventListener(
    'pointermove',
    (e) => {
      if (pointer !== e.pointerId) return
      look((px - e.clientX) * 0.005, (e.clientY - py) * 0.005)
      px = e.clientX
      py = e.clientY
    },
    options,
  )
  element.addEventListener(
    'lostpointercapture',
    (e) => {
      if (e.pointerId === pointer) pointer = undefined
    },
    options,
  )
  function look(dx: number, dy: number) {
    controls.yaw += dx
    controls.pitch = clamp(controls.pitch + dy, -0.45, 1.3)
  }
  const controls = {
    yaw: 0,
    pitch: 0.26,
    clear,
    press(action: Action, active: boolean) {
      if (active) {
        virtual.add(action)
        if (action === 'jump') pulse = true
      } else virtual.delete(action)
    },
    move(x: number, z: number) {
      touchX = x
      touchZ = z
    },
    sample(dt = 1 / 60): Input {
      let pad: Gamepad | null | undefined
      if (padAllowed) {
        try {
          pad = navigator.getGamepads?.()?.find((g) => g?.mapping === 'standard')
        } catch {
          padAllowed = false
        } // Restricted contexts may disable this API.
      }
      const axis = (i: number) => {
        const x = pad?.axes[i] ?? 0
        return Math.abs(x) < 0.16 ? 0 : x
      }
      const button = (i: number) => !!pad?.buttons[i]?.pressed
      const direction = (positive: Action, negative: Action) =>
        Number(held(positive)) - Number(held(negative))
      look(-axis(2) * dt * 2.8, axis(3) * dt * 2.8)
      const jump = pulse || held('jump') || button(0)
      pulse = false
      return {
        x: clamp(touchX + direction('right', 'left') + axis(0), -1, 1),
        z: clamp(touchZ + direction('back', 'forward') + axis(1), -1, 1),
        yaw: controls.yaw,
        jump,
        sprint: held('sprint') || button(10),
        walk: held('walk') || button(4),
        climb: held('climb') || button(2),
        grapple: held('grapple') || button(5),
        reel: clamp(direction('reelIn', 'reelOut') + Number(button(7)) - Number(button(6)), -1, 1),
        dive: held('dive') || button(1),
      }
    },
    dispose() {
      listeners.abort()
      clear()
      element.style.touchAction = oldTouchAction
    },
  }
  return controls
}
