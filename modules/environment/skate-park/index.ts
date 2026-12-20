import type RAPIER from '@dimforge/rapier3d-compat'
import { Group } from 'three'
import { createSkatePack, type SkatePackOptions } from '../../vehicles/rail-grind/pack'
import type { GrindInput } from '../../vehicles/rail-grind'
import { createHalfpipe } from '../../vehicles/halfpipe'
import { createPipeMesh } from '../../vehicles/halfpipe/mesh'
import { parkRails, pipeCenter, starts, lines, type Line } from './layout'
import { buildPark } from './terrain'

export { lines, starts, parkRails, type Line }
export const defaults = {
  difficulty: 'Easy' as 'Easy' | 'Normal' | 'Expert' | 'Ridiculous',
  transferReach: 2.6,
  pump: 9.5,
  pushSpeed: 9,
}
export type ParkSettings = typeof defaults

/** One board, one world, one update. Flat pipe entrances are the only
 * street-to-vert handoff. The host keeps its renderer, input and camera. */
export function createSkatePark(
  world: RAPIER.World,
  options: Partial<ParkSettings> = {},
  controllers: SkatePackOptions = {},
) {
  const rails = parkRails()
  const park = buildPark(world, rails)
  const root = new Group()
  root.add(park.root)
  function assemble() {
    try {
      return createSkatePack(world, rails, {
        ...controllers,
        grind: { difficulty: 'Easy', ...controllers.grind },
      })
    } catch (error) {
      park.dispose()
      throw error
    }
  }
  const pack = assemble()
  const { board, rider, state } = pack
  const pipe = createHalfpipe(board, pipeCenter)
  const shell = createPipeMesh(pipe.profile)
  root.add(pack.root, shell)
  let disposed = false,
    line: Line = 'Twin curves'
  const check = () => {
    if (disposed) throw Error('Skate park disposed')
  }
  function configure(patch: Partial<ParkSettings>) {
    check()
    for (const name of Object.keys(patch))
      if (!Object.hasOwn(defaults, name)) throw RangeError('Unknown park parameter ' + name)
    if (patch.difficulty !== undefined) pack.grind.configure({ difficulty: patch.difficulty })
    if (patch.transferReach !== undefined) pack.grind.configure({ transferReach: patch.transferReach })
    if (patch.pump !== undefined) pipe.configure({ pump: patch.pump })
    if (patch.pushSpeed !== undefined) board.configure({ pushSpeed: patch.pushSpeed })
  }
  function reset(next: Line = line) {
    check()
    if (!lines.includes(next)) throw RangeError('Unknown line ' + next)
    line = next
    // Clear the previous run's launch counters, even after a natural exit.
    if (line !== 'Halfpipe') {
      pipe.reset(0)
      pipe.release()
    }
    pack.reset(starts[line])
    if (line === 'Halfpipe') pipe.reset()
    rider.pose(board.state)
  }
  function advance(seconds: number, input: GrindInput = {}) {
    check()
    if (pipe.state.phase !== 'exit') {
      pipe.advance(seconds, input)
      rider.pose(board.state)
    } else {
      pack.advance(seconds, input)
      if (state.phase === 'ride' && pipe.canEnter()) pipe.enter()
    }
    const { x, y, z } = board.state.position
    if (y < -6 || Math.abs(x) > 45 || z > 39 || z < -45) reset()
    return state
  }
  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    pipe.dispose()
    pack.dispose()
    shell.geometry.dispose()
    shell.material.dispose()
    park.dispose()
  }
  try {
    configure(options)
    reset()
  } catch (error) {
    dispose()
    throw error
  }
  return {
    root,
    pack,
    pipe,
    rails,
    state,
    advance,
    configure,
    reset,
    dispose,
    get line() {
      return line
    },
  }
}
export type SkatePark = ReturnType<typeof createSkatePark>
