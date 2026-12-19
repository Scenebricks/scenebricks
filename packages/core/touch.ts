/** One pointer per control. Keep long-press protection local to the game HUD. */
export function bindHold(
  target: HTMLElement,
  start: (event: PointerEvent) => void,
  end: () => void,
  move?: (event: PointerEvent) => void,
) {
  const controller = new AbortController()
  const options = { signal: controller.signal }
  const { style } = target
  const previous = ['touch-action', '-webkit-user-select', 'user-select', '-webkit-touch-callout'].map(
    (name) => ({ name, value: style.getPropertyValue(name), priority: style.getPropertyPriority(name) }),
  )
  for (const { name } of previous) style.setProperty(name, 'none')
  // iOS can start selecting a label or show its callout during a sustained press.
  const suppress = (e: Event) => e.preventDefault()
  target.addEventListener('touchstart', suppress, { ...options, passive: false })
  for (const type of ['contextmenu', 'selectstart', 'dragstart'])
    target.addEventListener(type, suppress, options)

  let pointer: number | undefined
  function clear() {
    if (pointer === undefined) return
    const id = pointer
    pointer = undefined
    if (target.hasPointerCapture(id)) target.releasePointerCapture(id)
    target.removeAttribute('data-om-held')
    end()
  }
  target.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || pointer !== undefined) return
      e.preventDefault()
      target.setPointerCapture(e.pointerId)
      pointer = e.pointerId
      target.setAttribute('data-om-held', '')
      start(e)
    },
    options,
  )
  if (move)
    target.addEventListener(
      'pointermove',
      (e) => {
        if (pointer === e.pointerId) move(e)
      },
      options,
    )
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    target.addEventListener(
      type,
      (e) => {
        if (pointer === e.pointerId) clear()
      },
      options,
    )
  return {
    clear,
    dispose() {
      controller.abort()
      clear()
      for (const { name, value, priority } of previous) style.setProperty(name, value, priority)
    },
  }
}
