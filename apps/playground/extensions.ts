import type { Extension } from '../../packages/core'
import { createDoubleJump } from '../../modules/movement/double-jump'
import { createWallClimb } from '../../modules/traversal/wall-climb'
import { createRopeSwing } from '../../modules/traversal/rope-swing'
import { createSwimming } from '../../modules/movement/swimming'
import type { Configuration } from './types'

export { movementIds } from './supported'

export const factories = {
  'double-jump': createDoubleJump,
  'wall-climb': createWallClimb,
  'rope-swing': createRopeSwing,
  swimming: createSwimming,
}

/** One cache per actor. Preserve a grip or tether during unrelated slider edits. */
export function createExtensions() {
  const cache = new Map<string, { key: string; system: Extension }>()
  return (config: Configuration) => {
    const active: Extension[] = []
    for (const [id, create] of Object.entries(factories)) {
      const settings = config[id]
      if (!settings) {
        cache.delete(id)
        continue
      }
      const key = JSON.stringify(settings, Object.keys(settings).sort())
      const previous = cache.get(id)
      const system = previous?.key === key ? previous.system : create(settings)
      cache.set(id, { key, system })
      active.push(system)
    }
    return active
  }
}
