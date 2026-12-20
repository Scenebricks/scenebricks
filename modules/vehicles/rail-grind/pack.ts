import type RAPIER from '@dimforge/rapier3d-compat'
import { createActiveRagdoll, type FallSettings } from '../../physics/active-ragdoll'
import { createSkateboard, type SkateSettings, type SpinSettings } from '../skateboard'
import { createRider } from '../skateboard/rider'
import { createRailGrind, type GrindSettings, type Rail } from './index'

export interface SkatePackOptions {
  skateboard?: Partial<SkateSettings>
  spin?: Partial<SpinSettings>
  fall?: Partial<FallSettings>
  grind?: Partial<GrindSettings>
}

/**
 * Add root to the scene and call advance once per frame. The pack owns
 * its rider and controllers. The host owns the dedicated world and terrain.
 */
export function createSkatePack(
  world: RAPIER.World,
  rails: readonly Rail[],
  options: SkatePackOptions = {},
) {
  const owned: { dispose(): void }[] = []
  function own<T extends { dispose(): void }>(resource: T) {
    owned.push(resource)
    return resource
  }
  // Release dependents first, including on a partially constructed pack.
  function dispose() {
    while (owned.length) owned.pop()!.dispose()
  }
  try {
    const board = own(createSkateboard(world, options.skateboard))
    if (options.spin) board.spin.configure(options.spin)
    const rider = own(createRider('stylized'))
    const fall = own(createActiveRagdoll(world, board, rider, options.fall))
    const grind = own(createRailGrind(board, fall, rider, rails, options.grind))
    return {
      board,
      rider,
      fall,
      grind,
      root: rider.root,
      advance: grind.advance,
      reset: grind.reset,
      state: grind.state,
      dispose,
    }
  } catch (error) {
    dispose()
    throw error
  }
}
