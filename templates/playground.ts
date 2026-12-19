// Copy to a consumer's src/playground.ts after installing all five movement modules.
// Remove both the import and registration for any extension you did not install.
import { createController } from './open-mechanics/modules/movement/third-person'
import { createDoubleJump } from './open-mechanics/modules/movement/double-jump'
import { createSwimming } from './open-mechanics/modules/movement/swimming'
import { createWallClimb } from './open-mechanics/modules/traversal/wall-climb'
import { createRopeSwing } from './open-mechanics/modules/traversal/rope-swing'
import type { Extension, Level } from './open-mechanics/packages/core'

type Selection = { id: string; parameters: Record<string, unknown> }

export function createPlayer(level: Level, modules: Selection[]) {
  const factories: Record<string, (settings: Record<string, number>) => Extension> = {
    'double-jump': createDoubleJump,
    'wall-climb': createWallClimb,
    'rope-swing': createRopeSwing,
    swimming: createSwimming,
  }
  let controller: Record<string, number> | undefined
  const extensions: Extension[] = []
  for (const { id, parameters } of modules) {
    const settings: Record<string, number> = {}
    for (const [key, value] of Object.entries(parameters)) {
      if (typeof value !== 'number' || !Number.isFinite(value))
        throw new Error('Invalid ' + id + '.' + key)
      settings[key] = value
    }
    if (id === 'third-person') {
      if (controller) throw new Error('Duplicate controller')
      controller = settings
    } else if (Object.hasOwn(factories, id)) {
      extensions.push(factories[id](settings))
    } else {
      throw new Error('Unsupported module in movement template: ' + id)
    }
  }
  if (!controller) throw new Error('The third-person controller is required')
  return createController(level, controller, extensions)
}
