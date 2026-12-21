import type { createInput } from '../../../../packages/core/input'
import { instruments } from '../../../../apps/playground/instruments'
import type { Site } from './site'
import { capacity } from '../index'

export const views = ['Follow', 'Site', 'Bucket', 'Above']
export function panel(
  overlay: HTMLElement,
  input: ReturnType<typeof createInput>,
  site: Site,
  cycle: () => void,
  assist: () => void,
) {
  const controls = instruments(overlay, input, cycle, [
    ['Boom', 'F R', 'reelOut', 'reelIn'],
    ['Stick', 'G T', 'grind', 'climb'],
    ['Curl', 'X Z', 'dive', 'jump'],
    ['Swing', 'Q E', 'walk', 'grapple'],
  ])
  const { task, title, hint, view, modes, button, update } = controls
  const info = document.createElement('div')
  info.append(title, hint)
  task.style.cssText = 'display:flex;align-items:center;gap:10px;padding:5px 5px 5px 10px'
  const step = button(task, 'Scoop', 'step')
  step.title = 'Run one step · Space'
  step.style.cssText = 'min-width:64px;color:#09252d;background:#83f5dc;font-size:13px'
  task.prepend(info)
  step.onclick = assist
  const narrow = matchMedia('(max-width:560px)')
  const degrees = (v: number) => Math.round((v * 180) / Math.PI) + '°'
  function paint(mode: number) {
    const {
      status: t,
      machine: { state: s },
    } = site
    const name = t.task.goal === 'truck' ? 'Truck' : 'Bin'
    const count = name + ' ' + t.delivered + '/' + t.task.required
    const load = 'Bucket ' + s.load + '/' + capacity
    update(title, narrow.matches ? count : count + '  ·  ' + load)
    update(hint, narrow.matches && !t.complete && !t.away ? load : t.hint)
    const command = t.action === 'Swing' ? 'To ' + name.toLowerCase() : t.action
    if (step.textContent !== command) {
      update(step, command)
      step.setAttribute('aria-label', command)
      step.hidden = !t.action
    }
    update(view, views[mode])
    update(modes[0].value, degrees(s.boom))
    update(modes[1].value, degrees(s.stick))
    update(modes[2].value, degrees(-s.bucket))
    update(modes[3].value, degrees(-Math.atan2(Math.sin(s.slew), Math.cos(s.slew))))
  }
  return { paint, dispose: controls.dispose, select: controls.select }
}
