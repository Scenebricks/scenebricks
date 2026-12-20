import { afterEach, expect, test, vi } from 'vitest'
import { createInput } from '../packages/core/input'

// EventTarget exercises registration, cancellation and disposal without a DOM emulator.
function setup(getGamepads = () => [] as unknown[], mapping: Parameters<typeof createInput>[1] = {}) {
  const page = new EventTarget()
  const canvas = Object.assign(new EventTarget(), {
    style: { touchAction: 'auto' },
    focus: vi.fn(),
    setPointerCapture: vi.fn(),
  })
  vi.stubGlobal('window', page)
  vi.stubGlobal('HTMLElement', class {})
  vi.stubGlobal('navigator', { getGamepads })
  const controls = createInput(canvas as unknown as HTMLElement, { forward: ['KeyI'], ...mapping })
  return {
    controls,
    canvas,
    key(type: string, code: string) {
      const event = new Event(type, { cancelable: true })
      page.dispatchEvent(Object.assign(event, { code }))
      return event.defaultPrevented
    },
    pointer(type: string, pointerId: number, clientX: number, clientY: number) {
      canvas.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY, button: 0 }))
    },
    blur() {
      page.dispatchEvent(new Event('blur'))
    },
  }
}
afterEach(() => vi.unstubAllGlobals())

test('a mobile hold belongs to one pointer and leaves the host element reusable', () => {
  const { controls, blur } = setup()
  const css = new Map([['user-select', 'text']])
  const target = Object.assign(new EventTarget(), {
    style: {
      getPropertyValue: (key: string) => css.get(key) ?? '',
      getPropertyPriority: () => '',
      setProperty: (key: string, value: string) => css.set(key, value),
    },
    setPointerCapture: vi.fn(),
    hasPointerCapture: () => true,
    releasePointerCapture: vi.fn(),
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
  })
  const send = (type: string, pointerId = 1) =>
    target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { pointerId, button: 0 }))
  const unbind = controls.bindButton(target as unknown as HTMLElement, 'grapple')
  for (const key of ['-webkit-touch-callout', '-webkit-user-select', 'user-select', 'touch-action'])
    expect(css.get(key)).toBe('none')
  expect(send('selectstart')).toBe(false)
  send('pointerdown')
  send('pointerdown', 2)
  send('pointerup', 2)
  expect(controls.sample().grapple).toBe(true)
  send('lostpointercapture')
  expect(controls.sample().grapple).toBe(false)
  send('pointerdown', 3)
  blur()
  expect(controls.sample().grapple).toBe(false)
  send('pointerdown', 4)
  expect(controls.sample().grapple).toBe(true)
  unbind()
  expect(target.releasePointerCapture).toHaveBeenLastCalledWith(4)
  expect(css.get('user-select')).toBe('text')
  expect(css.get('-webkit-touch-callout')).toBe('')
  expect(send('selectstart')).toBe(true)
  send('pointerdown')
  expect(controls.sample().grapple).toBe(false)
  controls.dispose()
})

test('key remap, short virtual tap and analog touch share one input snapshot', () => {
  const { controls, canvas, key, blur } = setup()
  expect(key('keydown', 'KeyW')).toBe(false)
  expect(key('keydown', 'KeyI')).toBe(true)
  controls.press('jump', true)
  controls.press('jump', false)
  controls.move(0.7, 0)
  expect(controls.sample()).toMatchObject({ z: -1, x: 0.7, jump: true })
  expect(controls.sample().jump).toBe(false)
  key('keyup', 'KeyI')
  controls.press('grapple', true)
  expect(controls.sample()).toMatchObject({ z: 0, grapple: true })
  blur()
  expect(controls.sample()).toMatchObject({ x: 0, grapple: false })
  controls.dispose()
  expect(key('keydown', 'KeyI')).toBe(false)
  expect(canvas.style.touchAction).toBe('auto')
})

test('camera drag ignores secondary pointer input and stops at capture loss', () => {
  const { controls, pointer } = setup()
  pointer('pointerdown', 1, 100, 100)
  pointer('pointermove', 2, 120, 0)
  expect(controls.yaw).toBe(0)
  pointer('pointermove', 1, 150, 500)
  expect(controls.yaw).toBeCloseTo(-0.25)
  expect(controls.pitch).toBe(1.3)
  pointer('lostpointercapture', 1, 150, 500)
  pointer('pointermove', 1, 0, 0)
  expect(controls.yaw).toBeCloseTo(-0.25)
  controls.dispose()
})

test('standard gamepad axes, dead zone, actions and reel triggers', () => {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: [0, 2, 5, 7].includes(i) }))
  const { controls } = setup(() => [null, { mapping: 'standard', axes: [0.12, -0.92, 0.4, 0], buttons }])
  const input = controls.sample(0.1)
  expect(input).toMatchObject({ x: 0, z: -0.92, jump: true, climb: true, grapple: true, reel: 1 })
  expect(input.yaw).toBeCloseTo(-0.112)
  controls.dispose()
})

test('a short grind chord remembers its direction without steering on release', () => {
  const { controls, key, blur } = setup(undefined, { grind: ['KeyG'] })
  key('keydown', 'ArrowLeft')
  expect(key('keydown', 'KeyG')).toBe(true)
  key('keyup', 'ArrowLeft')
  key('keyup', 'KeyG')
  expect(controls.sample()).toMatchObject({ x: 0, grind: true, grindX: -1 })
  expect(controls.sample()).toMatchObject({ x: 0, grind: false })
  controls.move(0.82, 0)
  controls.press('grind', true)
  controls.move(0, 0)
  controls.press('grind', false)
  expect(controls.sample()).toMatchObject({ x: 0, grind: true, grindX: 0.82 })
  controls.press('grind', true)
  blur()
  expect(controls.sample()).toMatchObject({ x: 0, grind: false })
  controls.dispose()
})

test('north face button and D-pad only join the stick when rail controls are enabled', () => {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: i === 3 || i === 14 }))
  const getGamepads = () => [{ mapping: 'standard', axes: [0.6, 0], buttons }]
  const ordinary = setup(getGamepads)
  expect(ordinary.key('keydown', 'KeyG')).toBe(false)
  expect(ordinary.controls.sample().x).toBe(0.6)
  expect(ordinary.controls.sample().grind).toBeUndefined()
  ordinary.controls.dispose()

  const { controls } = setup(getGamepads, { grind: ['KeyG'] })
  expect(controls.sample()).toMatchObject({ x: -1, grind: true, grindX: -1 })
  buttons[14].pressed = false
  buttons[15].pressed = true
  expect(controls.sample()).toMatchObject({ x: 1, grind: true, grindX: 1 })
  buttons[15].pressed = false
  expect(controls.sample()).toMatchObject({ x: 0.6, grind: true, grindX: 0.6 })
  buttons[3].pressed = false
  expect(controls.sample()).toMatchObject({ x: 0.6, grind: false })
  controls.dispose()
})

test('browser permissions policy can block a gamepad without disabling the keyboard', () => {
  const denied = vi.fn(() => {
    throw new DOMException('Denied', 'SecurityError')
  })
  const { controls, key } = setup(denied)
  key('keydown', 'Space')
  expect(controls.sample().jump).toBe(true)
  controls.sample()
  expect(denied).toHaveBeenCalledTimes(1)
  controls.dispose()
})
