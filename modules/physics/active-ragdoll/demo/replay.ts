import type { createActiveRagdoll } from '../index'

const step = 1 / 120
const launch = 132
const spawn = { x: 0, y: 0, z: 11.5 }

/** One input sequence for the stage, thumbnail and offline animation. */
export function createFallReplay(fall: ReturnType<typeof createActiveRagdoll>) {
  let status: 'idle' | 'running' | 'done' = 'idle'
  let tick = 0,
    remainder = 0

  function next() {
    const state = fall.advance(step, { push: tick < 114 ? 1 : 0, fall: tick === launch })
    if (tick > launch && state.phase === 'ride') status = 'done'
    tick++
  }
  function reset() {
    tick = remainder = 0
    status = 'idle'
    fall.reset(spawn)
  }
  return {
    get status() {
      return status
    },
    get approach() {
      return tick / launch
    },
    reset,
    start() {
      reset()
      status = 'running'
    },
    stop() {
      status = 'idle'
    },
    thumbnail() {
      reset()
      while (tick < launch + 34) next()
    },
    advance(dt: number) {
      if (status !== 'running') return
      remainder += dt * 0.65
      while (remainder + 1e-12 >= step && status === 'running') {
        next()
        remainder -= step
      }
    },
  }
}
