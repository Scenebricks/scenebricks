import type { Controller } from '../../modules/movement/third-person'
import type { Input } from '../../packages/core'

const frames = 496
const step = 1 / 60

/** One-based frames. Every position, transition and contact comes from the controller. */
export function courseInput(frame: number): Partial<Input> {
  return {
    z: -1,
    jump: frame === 19 || frame === 36,
    climb: (frame >= 85 && frame <= 210) || (frame >= 377 && frame <= frames),
    grapple: frame >= 211 && frame <= 260,
  }
}

/** Steering interrupts the replay, but the viewer is free to orbit the camera. */
export function createCourseReplay(actor: Controller) {
  let status: 'idle' | 'running' | 'done' = 'idle'
  let remainder = 0,
    frame = 0
  const events: string[] = []
  function stop() {
    status = 'idle'
    events.length = 0
    remainder = frame = 0
  }
  actor.on((event) => {
    if (event.type === 'reset') return stop()
    if (status !== 'running' || event.type === 'collision' || events.length === 64) return
    if (event.type === 'mode') {
      if (['climb', 'ledge', 'swing', 'swim', 'dive'].includes(event.to)) events.push(event.to)
    } else events.push(event.type)
  })
  return {
    start() {
      actor.reset()
      status = 'running'
    },
    stop,
    stats() {
      return { replay: status, events: events.join(',') }
    },
    update(dt: number, input: Partial<Input>) {
      if (
        status !== 'idle' &&
        (input.x ||
          input.z ||
          input.jump ||
          input.sprint ||
          input.walk ||
          input.climb ||
          input.grapple ||
          input.dive ||
          input.reel)
      )
        stop()
      if (status !== 'running') {
        actor.advance(dt, input)
        return
      }
      remainder += dt
      while (remainder + 1e-10 >= step && frame < frames) {
        actor.advance(step, courseInput(++frame))
        remainder -= step
      }
      if (frame === frames) status = 'done'
    },
  }
}
