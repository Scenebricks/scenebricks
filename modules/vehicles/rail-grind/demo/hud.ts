import type { createSkateboard } from '../../skateboard'
import type { GrindState } from '../index'
import { takeoff } from './replay'

/** Keep the central drag surface, the stick and the trick button unobstructed. */
export function grindHud(overlay: HTMLElement) {
  const panel = document.createElement('div')
  panel.style.cssText = `
    position:absolute;top:max(12px,env(safe-area-inset-top));left:50%;translate:-50% 0;
    background:rgba(9,25,40,.91);border:1px solid #fff3;box-shadow:0 3px 12px #13233b30;
    padding:7px 13px;border-radius:12px;color:white;white-space:nowrap;pointer-events:none;
    user-select:none;-webkit-user-select:none;font:650 12px/1.4 system-ui;letter-spacing:.02em`
  const row = document.createElement('div')
  row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:14px'
  const title = document.createElement('span')
  const value = document.createElement('span')
  value.style.cssText = 'color:#85ffda;font-variant-numeric:tabular-nums'
  row.append(title, value)
  const meter = document.createElement('div')
  meter.setAttribute('role', 'meter')
  meter.setAttribute('aria-label', 'Balance')
  meter.setAttribute('aria-valuemin', '-100')
  meter.setAttribute('aria-valuemax', '100')
  meter.style.cssText = `
    width:clamp(148px,24vw,230px);height:6px;position:relative;margin:8px 0 5px;border-radius:4px;
    background:linear-gradient(90deg,#ff7445 0 9%,#ffcc67 18%,#32d6b0 38% 49.4%,#083f4f 49.4% 50.6%,#32d6b0 50.6% 62%,#ffcc67 82%,#ff7445 91%)`
  const needle = document.createElement('div')
  needle.style.cssText = `
    position:absolute;top:50%;translate:-50% -50%;width:5px;height:14px;
    background:white;border-radius:4px;border:2px solid #0e2333;box-shadow:0 1px 4px #0008`
  meter.append(needle)
  panel.append(row, meter)
  overlay.append(panel)
  const touch = matchMedia('(any-pointer: coarse)')
  let last = '',
    resultTime = 0
  function show(text: string, detail = '') {
    if (last === text + detail) return
    last = text + detail
    panel.hidden = !text
    title.textContent = text
    value.hidden = !detail
    value.textContent = detail
  }
  return (
    state: GrindState,
    board: ReturnType<typeof createSkateboard>['state'],
    preview: boolean,
    dt: number,
  ) => {
    const z = board.position.z
    if (!state.exit) resultTime = 0
    meter.hidden = state.phase !== 'grind'
    if (state.phase === 'grind') {
      needle.style.left = (state.balance + 1) * 50 + '%'
      meter.setAttribute('aria-valuenow', String(Math.round(state.balance * 100)))
      show('50-50', state.distance.toFixed(2) + ' m')
    } else if (state.phase === 'bail') {
      show(state.exit === 'balance' ? 'Lost balance' : state.exit === 'stall' ? 'Stalled' : 'Bail')
    } else if ((state.exit === 'pop' || state.exit === 'end') && resultTime < 2.5) {
      resultTime += dt
      show(state.exit === 'pop' ? 'Pop out' : 'Rail cleared', state.distance.toFixed(2) + ' m')
    } else if (preview) {
      show(board.grounded ? (board.charge ? 'Load' : 'Approach') : 'Ollie', '0.85×')
    } else if (Math.abs(board.position.x) < 0.7 && z > 11.2 && board.grounded && board.velocity.z <= 0) {
      const action = touch.matches ? 'Ollie' : 'Space'
      if (board.charge) show(z < takeoff + 0.27 ? 'Release now' : 'Release at yellow', action)
      else if (z < 15.8) show('Hold ' + action)
      else show(touch.matches ? 'Push stick up' : 'Hold W to push')
    } else show('')
  }
}
