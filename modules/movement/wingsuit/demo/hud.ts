import { bullseye, gates, type Run } from './run'

export function flightPanel(
  overlay: HTMLElement,
  run: Run,
  action: (name: 'start' | 'practice' | 'open') => void,
) {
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
  fly.style.cssText +=
    ';user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation'
  fly.oncontextmenu = () => false
  fly.onclick = () => action(run.result.phase === 'flight' ? 'open' : 'start')
  const practice = fly.cloneNode(false) as HTMLButtonElement
  practice.textContent = 'Practice landing'
  practice.style.color = '#f6fdff'
  practice.style.background = '#ffffff20'
  practice.oncontextmenu = () => false
  practice.onclick = () => action('practice')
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
  bar.append(speed, vertical, count, tip, fly, practice)
  hud.append(bar, dots, note)
  overlay.append(hud)
  let previous = 0
  const phone = matchMedia('(any-pointer:coarse)')
  const update = (el: HTMLElement, message: string) => {
    if (el.textContent !== message) el.textContent = message
  }

  return () => {
    const s = run.current(),
      r = run.result
    const flying = r.phase === 'flight',
      ready = r.phase === 'ready',
      terminal = run.terminal()
    const score = run.score()
    fly.hidden = !flying && !ready && !terminal
    practice.hidden = !ready && !terminal
    speed.hidden = ready || terminal
    vertical.hidden = ready || terminal || (flying && innerWidth < 355)
    count.hidden = ready || terminal || r.practice || s.under
    tip.hidden = !terminal
    dots.style.display = ready || r.practice || s.under ? 'none' : 'flex'
    if (r.next !== previous) {
      if (r.next === 0) sections.forEach((s) => (s.style.background = '#ffffff99'))
      else sections[r.next - 1].style.background = r.last === 1 ? '#40ffbe' : '#fa7949'
      previous = r.next
    }
    update(fly, ready ? 'Fly' : flying ? 'Open chute' : 'Fly again')
    update(speed, Math.round(s.speed * 3.6) + ' km/h')
    update(vertical, s.under ? s.clearance.toFixed(1) + ' m AGL' : Math.round(s.position.y) + ' m')
    update(count, '◉ ' + r.hits + ' / ' + gates.length)
    update(
      tip,
      r.phase === 'landed'
        ? score
          ? score.points + ' pts'
          : 'Landed'
        : r.phase === 'outside'
          ? 'Off route'
          : s.position.y < 1.05
            ? 'Splash'
            : 'Crash',
    )
    let status = ''
    if (ready) status = phone.matches || innerHeight < 395 ? '' : 'A/D bank · W dive · S flare'
    else if (terminal) {
      status =
        (score ? 'Landed ' + score.distance.toFixed(1) + ' m from center' : r.time.toFixed(1) + ' s') +
        (r.practice ? '' : '  ·  ' + r.hits + '/' + gates.length + ' rings')
    } else if (s.under) {
      const to = Math.hypot(s.position.x - bullseye.x, s.position.z - bullseye.z)
      if (r.phase === 'opening') status = 'Opening parachute'
      else if (s.clearance < 5) status = (phone.matches ? 'Hold Flare' : 'Hold S') + ' to brake'
      else
        status =
          (run.options.scoreLanding ? Math.round(to) + ' m to target  ·  ' : '') +
          (phone.matches ? 'Steer with stick' : 'A/D steer · S brake')
    } else if (flying) {
      if (!run.options.autoDeploy && r.replay !== 'running' && r.next >= 9)
        status = phone.matches ? 'Open chute now' : 'E · Open chute now'
      else if (r.time - r.stamp < 0.72) status = r.last === 1 ? '✓ Ring ' + r.next : 'Missed ring'
      else if (r.replay === 'running' && r.time < 5) status = 'Steer to take over'
      else if (r.time < 4) status = 'Aim for the orange ring'
      else if (s.dive > 0.5) status = 'Dive'
      else if (s.dive < -0.5) status = 'Flare'
    }
    note.hidden = !status
    update(note, status)
  }
}
