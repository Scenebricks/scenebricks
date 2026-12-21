import type { createInput } from '../../../../packages/core/input'
import { instrumentFrame } from '../../../../apps/playground/instruments'
import type { Line } from './line'

export const cameras = ['Follow', 'Side', 'Above']
export function panel(
  overlay: HTMLElement,
  input: ReturnType<typeof createInput>,
  line: Line,
  cycle: () => void,
  restart: () => void,
) {
  const { root, task, title, hint, pad, button, update, view } = instrumentFrame(overlay, cycle)
  const {
    bike: { state: s },
    status: t,
  } = line
  const narrow = matchMedia('(max-width:520px)')
  // On wide stages the host overlays its style picker in the upper left.
  task.classList.add('bike-meter')
  const rescue = button(root, 'Back to start', 'plate level')
  rescue.textContent = 'Restart'
  rescue.onclick = restart
  rescue.hidden = true
  pad.className = 'plate'
  pad.style.cssText =
    'position:absolute;bottom:0;right:0;display:grid;grid-template-columns:repeat(2, clamp(58px,18vw,100px));gap:4px;padding:5px'
  const actions = [
    ['Wheelie', 'E', 'jump'],
    ['Drift', 'Shift', 'climb'],
    ['Gas', 'W', 'sprint'],
    ['Brake', 'S', 'grapple'],
  ] as const
  const release = actions.map(([name, k, action]) => {
    const b = button(pad, name, 'mode')
    const label = document.createElement('b')
    label.textContent = name
    const key = document.createElement('span')
    key.className = 'keys'
    key.textContent = k
    b.append(label, key)
    return input.bindButton(b, action)
  })
  const bar = document.createElement('div')
  bar.style.cssText =
    'position:relative;height:6px;border-radius:3px;margin:8px 1px 3px;background:linear-gradient(to right,#8aa5c7 0 30%,#78efd0 30% 70%,#f8b05a 70% 90%,#ff6547 90%)'
  const needle = document.createElement('i')
  needle.style.cssText =
    'position:absolute;top:-4px;bottom:-4px;width:4px;border-radius:2px;background:white;box-shadow:0 0 0 1px #14213d;transform:translateX(-50%)'
  bar.append(needle)
  task.append(bar)
  task.style.minWidth = 'min(182px,calc(100% - 102px))'
  function paint(mode: number) {
    if (s.blocked) rescue.hidden = false
    else if (s.distance === 0 || s.speed > 1) rescue.hidden = true
    const single = s.contact !== 'both' && s.mode !== 'recovery'
    const name = s.blocked ? 'Barrier' : s.mode === 'ride' ? 'Free ride' : s.mode
    const speed = Math.round(s.speed * 3.6) + ' km/h'
    const spin = Math.round((Math.abs(s.spin) * 180) / Math.PI) + '°'
    update(title, (s.contact === 'front' ? spin : speed) + '  ·  ' + name)
    bar.hidden = !single
    if (single) needle.style.left = 50 + Math.max(-1, Math.min(1, s.balance)) * 50 + '%'
    const note = s.blocked
      ? 'Restart to ride again'
      : s.mode === 'recovery'
        ? 'Overbalanced'
        : s.mode === 'drift'
          ? Math.round((Math.abs(s.slip) * 180) / Math.PI) + '° slide'
          : single
            ? s.balance > 0.65
              ? 'Ease off'
              : s.balance < -0.55
                ? 'Hold ' + (s.contact === 'rear' ? 'wheelie' : 'brake')
                : s.contact === 'front'
                  ? 'Steer to spin'
                  : s.stuntTime.toFixed(1) + ' s · Balanced'
            : t.replay === 'done'
              ? Math.round((t.front * 180) / Math.PI) +
                '° · ' +
                t.wheelie.toFixed(1) +
                ' s · ' +
                t.drift.toFixed(1) +
                ' m'
              : s.speed >= 5.2
                ? 'Brake + steer to spin'
                : narrow.matches
                  ? 'Hold Wheelie'
                  : 'Hold Wheelie to lift'
    update(hint, note)
    update(view, cameras[mode])
  }
  return {
    paint,
    dispose() {
      for (const unbind of release) unbind()
      root.remove()
    },
  }
}
