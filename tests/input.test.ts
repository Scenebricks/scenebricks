import { afterEach, expect, test, vi } from 'vitest'
import { createInput } from '../packages/core/input'

// EventTarget exercises registration, cancellation and disposal without a DOM emulator.
function setup(getGamepads = () => [] as unknown[]) {
  const page = new EventTarget()
  const canvas = Object.assign(new EventTarget(), {
    style: { touchAction: 'auto' },
    focus: vi.fn(),
    setPointerCapture: vi.fn(),
  })
  vi.stubGlobal('window', page)
  vi.stubGlobal('HTMLElement', class {})
  vi.stubGlobal('navigator', { getGamepads })
  const controls = createInput(canvas as unknown as HTMLElement, { forward: ['KeyI'] })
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
