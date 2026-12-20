import { clamp, type Input } from './runtime'
import { bindHold } from './touch'

const bindings = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  jump: ['Space'],
  grind: [] as string[],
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

/**
 * Sample once per frame. Use bindButton and bindStick for on-screen controls.
 * Supply a grind mapping to enable the rail controls, including D-pad steering.
 */
export function createInput(element: HTMLElement, mapping: Mapping = {}) {
  const keys = { ...bindings, ...mapping }
  const rails = mapping.grind !== undefined
  const bound = new Set(Object.values(keys).flat())
  const down = new Set<string>()
  const virtual = new Set<Action>()
  const targets = new Set<ReturnType<typeof bindHold>>()
  function own(binding: ReturnType<typeof bindHold>) {
    targets.add(binding)
    return () => {
      if (targets.delete(binding)) binding.dispose()
    }
  }
  let touchX = 0,
    touchZ = 0,
    pulse = false
  // A quick chord can be released before the next sample. Keep its direction
  // separate from the live steering axis used to balance after contact.
  let grindPulse: number | undefined
  let padAllowed = true
  let pointer: number | undefined
  let px = 0,
    py = 0
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  const oldTouchAction = element.style.touchAction
  element.style.touchAction = 'none'

  function clear() {
    for (const target of targets) target.clear()
    down.clear()
    virtual.clear()
    pointer = undefined
    pulse = false
    grindPulse = undefined
    touchX = touchZ = 0
  }
  function held(action: Action) {
    return virtual.has(action) || keys[action].some((k) => down.has(k))
  }
  function direction(positive: Action, negative: Action) {
    return Number(held(positive)) - Number(held(negative))
  }
  function horizontal() {
    return touchX + direction('right', 'left')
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
      if (rails && !e.repeat && keys.grind.includes(e.code)) grindPulse = horizontal()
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
    /** Bind a dedicated hold button. Call the returned function before replacing it. */
    bindButton(target: HTMLElement, action: Action) {
      return own(
        bindHold(
          target,
          () => controls.press(action, true),
          () => controls.press(action, false),
        ),
      )
    },
    /** Movement is normalized to the base size. Paint the thumb from the same axes. */
    bindStick(target: HTMLElement, paint?: (x: number, z: number) => void) {
      function set(x: number, z: number) {
        controls.move(x, z)
        paint?.(x, z)
      }
      function drag(e: PointerEvent) {
        const rect = target.getBoundingClientRect()
        const x = e.clientX - rect.left - rect.width / 2
        const z = e.clientY - rect.top - rect.height / 2
        const distance = Math.hypot(x, z)
        const radius = Math.min(rect.width, rect.height) / 3
        if (!radius || distance <= radius * 0.1) return set(0, 0)
        const scale = Math.min(1, (distance / radius - 0.1) / 0.9) / distance
        set(x * scale, z * scale)
      }
      return own(bindHold(target, drag, () => set(0, 0), drag))
    },
    press(action: Action, active: boolean) {
      if (active) {
        virtual.add(action)
        if (action === 'jump') pulse = true
        if (action === 'grind' && rails) grindPulse = horizontal()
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
      const dpad = rails ? Number(button(15)) - Number(button(14)) : 0
      const padX = dpad || axis(0)
      look(-axis(2) * dt * 2.8, axis(3) * dt * 2.8)
      const jump = pulse || held('jump') || button(0)
      pulse = false
      const input: Input = {
        x: clamp(horizontal() + padX, -1, 1),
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
      if (rails) {
        input.grind = grindPulse !== undefined || held('grind') || button(3)
        if (input.grind)
          input.grindX = grindPulse === undefined ? input.x : clamp(grindPulse + padX, -1, 1)
        grindPulse = undefined
      }
      return input
    },
    dispose() {
      listeners.abort()
      clear()
      for (const target of targets) target.dispose()
      targets.clear()
      element.style.touchAction = oldTouchAction
    },
  }
  return controls
}
