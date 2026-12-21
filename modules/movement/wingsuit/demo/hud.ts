import type { Wingsuit } from '../index'
import { gates, type Run } from './run'

export function flightPanel(overlay: HTMLElement, start: () => void) {
  const hud = document.createElement('div')
  hud.style.cssText =
    'position:absolute;top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);pointer-events:none;text-align:center;color:#effbff;font:650 13px/1.2 system-ui,sans-serif;white-space:nowrap;font-variant-numeric:tabular-nums;user-select:none;-webkit-user-select:none'
  const bar = document.createElement('div')
  const panel =
    'background:#071e31e8;box-shadow:0 2px 10px #12355220;border:1px solid #d4f4ff45;border-radius:14px;'
  bar.style.cssText =
    panel +
    'display:flex;align-items:center;justify-content:center;gap:clamp(8px,2vw,16px);min-height:46px;padding:5px 10px'
  const fly = document.createElement('button')
  fly.style.cssText =
    'pointer-events:auto;min-height:44px;min-width:68px;border:none;border-radius:9px;color:#092b30;background:#72f0d4;font:750 14px system-ui,sans-serif;padding:0 11px'
  fly.type = 'button'
  fly.onclick = start
  const speed = document.createElement('span')
  const vertical = document.createElement('span')
  const count = document.createElement('span')
  speed.style.color = '#86ffe6'
  count.style.color = '#ffcf75'
  const tip = document.createElement('span')
  tip.style.cssText = 'color:#e8f6ff;font-size:12px'
  const note = document.createElement('div')
  note.style.cssText = panel + 'margin:6px auto 0;width:max-content;padding:6px 11px;font-size:12px'
  const dots = document.createElement('div')
  dots.style.cssText = 'display:flex;justify-content:center;gap:4px;margin:6px auto'
  const sections = gates.map(() => {
    const segment = document.createElement('i')
    segment.style.cssText =
      'width:14px;height:4px;border-radius:5px;background:#ffffff99;box-shadow:0 1px 3px #102e4266'
    dots.append(segment)
    return segment
  })
  bar.append(speed, vertical, count, tip, fly)
  hud.append(bar, dots, note)
  overlay.append(hud)
  let previous = 0
  const phone = matchMedia('(any-pointer:coarse)')
  const update = (el: HTMLElement, message: string) => {
    if (el.textContent !== message) el.textContent = message
  }
  return (s: Wingsuit['state'], r: Run['result']) => {
    const flying = r.phase === 'flight',
      ready = r.phase === 'ready'
    const compact = innerWidth < 480
    fly.hidden = flying
    speed.hidden = !flying
    vertical.hidden = !flying || (compact && innerWidth < 315)
    count.hidden = ready
    tip.hidden = flying
    dots.style.display = ready ? 'none' : 'flex'
    if (r.next !== previous) {
      if (r.next === 0) sections.forEach((s) => (s.style.background = '#ffffff99'))
      else sections[r.next - 1].style.background = r.last === 1 ? '#40ffbe' : '#fa7949'
      previous = r.next
    }
    update(fly, ready ? 'Fly' : 'Fly again')
    update(speed, Math.round(s.speed * 3.6) + ' km/h')
    update(vertical, Math.round(s.position.y) + ' m')
    update(count, '◉ ' + r.hits + ' / ' + gates.length)
    update(
      tip,
      ready
        ? phone.matches
          ? 'Steer · Dive · Flare'
          : 'A/D bank · W dive · S flare'
        : r.phase === 'finish'
          ? 'Finish'
          : r.phase === 'outside'
            ? 'Off route'
            : s.position.y < 1
              ? 'Splash'
              : 'Cliff',
    )
    let status = ''
    if (flying) {
      if (s.time - r.stamp < 0.72) status = r.last === 1 ? '✓ Ring ' + r.next : 'Missed ring'
      else if (r.replay === 'running' && s.time < 4) status = 'Steer to take over'
      else if (s.time < 2) status = 'Aim for the orange ring'
      else if (s.dive > 0.5) status = 'Dive'
      else if (s.dive < -0.5) status = 'Flare'
    } else if (!ready) status = s.time.toFixed(1) + ' s  ·  ' + Math.round(r.peak * 3.6) + ' km/h peak'
    note.hidden = !status
    update(note, status)
  }
}
