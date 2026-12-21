import type { createInput } from '../../../../packages/core/input'
import { instrumentFrame } from '../../../../apps/playground/instruments'
import type { Run } from './run'

export const views = ['Follow', 'Side', 'Bed', 'Above']
export function panel(
  overlay: HTMLElement,
  input: ReturnType<typeof createInput>,
  run: Run,
  cycle: () => void,
  assist: () => void,
) {
  const { root, button, task, title, hint, view, pad, update } = instrumentFrame(overlay, cycle)
  const info = document.createElement('div')
  info.append(title, hint)
  task.style.cssText = 'display:flex;align-items:center;gap:8px;padding:5px 5px 5px 10px'
  const step = button(task, 'Load truck', 'step')
  step.title = 'Run one step · L'
  step.style.cssText = 'min-width:64px;color:#09252d;background:#83f5dc;font-size:13px'
  task.prepend(info)
  step.onclick = assist
  pad.className = 'plate dumper-controls'
  pad.style.cssText =
    'position:absolute;right:0;bottom:0;display:grid;grid-template-columns:repeat(2,clamp(58px,18vw,90px));gap:4px;padding:5px'
  const values: HTMLElement[] = []
  const buttons = [
    ['Raise', 'E', 'reelIn'],
    ['Lower', 'Q', 'reelOut'],
    ['Gate', 'G', 'grapple'],
    ['Brake', 'Space', 'sprint'],
  ] as const
  const release = buttons.map(([label, key, action]) => {
    const b = button(pad, label, 'mode')
    const k = document.createElement('span')
    k.textContent = ' · ' + key
    k.className = 'keys'
    const value = document.createElement('b')
    values.push(value)
    b.append(label, k, value)
    return input.bindButton(b, action)
  })
  const narrow = matchMedia('(max-width:560px)')
  const degrees = (a: number) => Math.round((a * 180) / Math.PI) + '°'
  function paint(mode: number) {
    const {
      truck: { state: s },
      status: t,
    } = run
    const tipping = t.complete || t.delivered > 0 || s.tip > 0.1
    const count = (tipping ? 'Pad ' : 'Load ') + (tipping ? t.delivered : t.onboard) + '/' + t.total
    update(title, count + (t.complete ? '' : ' · ' + Math.round(t.distance) + ' m'))
    update(hint, narrow.matches && t.phase === 'parked' ? 'At excavator' : t.hint)
    if (step.textContent !== t.command) {
      update(step, t.command)
      step.setAttribute('aria-label', t.command)
      step.hidden = !t.command
    }
    update(view, views[mode])
    update(values[0], degrees(s.tip))
    update(values[1], s.tip < 0.001 ? 'Down' : '↓')
    update(values[2], s.gate < 0.001 ? 'Shut' : degrees(s.gate))
    update(values[3], Math.abs(s.speed * 3.6).toFixed(0) + ' km/h')
  }
  return {
    paint,
    dispose() {
      release.forEach((fn) => fn())
      root.remove()
    },
  }
}
