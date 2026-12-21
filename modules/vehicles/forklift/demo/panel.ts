import type { createInput } from '../../../../packages/core/input'
import type { Depot } from './depot'
import { instruments } from '../../../../apps/playground/instruments'
export const views = ['Follow', 'Side', 'Forks', 'Above']

export function panel(
  overlay: HTMLElement,
  input: ReturnType<typeof createInput>,
  depot: Depot,
  cycle: () => void,
) {
  const panel = instruments(overlay, input, cycle, [
    ['Lift', 'Q E', 'reelOut', 'reelIn'],
    ['Tilt', 'F R', 'walk', 'grapple'],
    ['Forks', 'Z X', 'grind', 'climb'],
    ['Reach', 'G T', 'dive', 'jump'],
  ])
  const { button, root, title, hint, view, phone, update, modes, select } = panel
  const level = button(root, 'Level forks', 'level plate')
  level.textContent = 'Level'
  const unlevel = input.bindButton(level, 'sprint')
  const shortcuts: Record<string, string> = {
    insert: 'W',
    lift: 'E',
    carry: 'W',
    raise: 'E',
    level: 'Space',
    approach: 'W',
    extend: 'T',
    lower: 'Q',
    clear: 'G / S',
    space: 'Z',
    low: 'Q',
  }
  function paint(camera: number) {
    const {
      status: t,
      truck: { state: s },
    } = depot
    const label = t.delivered ? 'Delivered' : t.replay === 'running' ? 'Demo' : t.task.name
    update(title, label + '  ·  #' + t.active.id + (t.load ? '  ·  Loaded' : ''))
    const key =
      t.stage === 'space' && s.spread < 0.36
        ? 'X'
        : t.stage === 'raise' && t.hint.startsWith('Lower')
          ? 'Q'
          : shortcuts[t.stage]
    const help =
      phone.matches || !key || t.replay === 'running' || t.hint.startsWith('Let') ? '' : key + '  ·  '
    update(hint, help + t.hint)
    update(view, views[camera])
    level.hidden = Math.abs(s.tilt) < 0.001 && !level.hasAttribute('data-om-held')
    update(modes[0].value, s.height.toFixed(2) + ' m')
    update(modes[1].value, (Math.round((s.tilt * 1800) / Math.PI) / 10).toFixed(1) + '°')
    update(modes[2].value, s.spread.toFixed(2) + ' m')
    update(modes[3].value, s.reach.toFixed(2) + ' m')
  }
  return {
    paint,
    select,
    dispose() {
      unlevel()
      panel.dispose()
    },
  }
}
