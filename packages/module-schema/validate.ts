import { Ajv } from 'ajv'
import { satisfies, valid, validRange } from 'semver'
import {
  defaults,
  validateCombination,
  validateDependencyParameters,
  validateParameters,
} from './config'
import schema from './schema.json' with { type: 'json' }
import type { Manifest } from './types'

const ajv = new Ajv({ strict: true, allErrors: true, ownProperties: true })
const structurallyValid = ajv.compile<Manifest>(schema)
const slug = ajv.compile<string>(schema.definitions.slug)

export function validateSlug(id: string) {
  if (!slug(id)) throw new Error(`Use a lowercase kebab-case identifier, received ${JSON.stringify(id)}`)
  return id
}

export function validateManifest(value: unknown): Manifest {
  if (!structurallyValid(value)) {
    throw new Error(
      ajv.errorsText(structurallyValid.errors?.slice(0, 12), { dataVar: 'manifest', separator: '\n' }),
    )
  }
  if (!valid(value.version)) throw new Error(`Invalid semantic version ${value.version}`)
  const handles = [value.author, ...value.contributors].map((h) => h.replace(/^@/, '').toLowerCase())
  if (new Set(handles).size !== handles.length) throw new Error('Duplicate GitHub attribution')
  if (value.assets.some((a) => /^assets\/(?:con|prn|aux|nul|com[0-9]|lpt[0-9])\./i.test(a.file))) {
    throw new Error('Use a portable asset filename')
  }
  for (const [id, range] of [...Object.entries(value.dependencies), ...Object.entries(value.peers)]) {
    if (!range.trim() || !validRange(range) || validRange(range) === '*') {
      throw new Error(`Set an explicit compatible version range for ${id}`)
    }
  }
  for (const [key, p] of Object.entries(value.parameters)) {
    if (p.type === 'number' && p.integer && ![p.min, p.max, p.step].every(Number.isSafeInteger)) {
      throw new Error(`Use whole numbers for ${key} range and step`)
    }
    if (p.type === 'number' && (p.min >= p.max || p.step > p.max - p.min)) {
      throw new Error(`Invalid range or step for ${key}`)
    }
  }
  validateDependencyParameters(value)
  validateParameters(value, defaults(value))
  if (new Set(value.assets.map((a) => a.file.toLowerCase())).size !== value.assets.length) {
    throw new Error('Duplicate asset path in attribution')
  }
  return value
}

/** Resolve the single reviewed version of each ID at this Git revision, dependencies first. */
export function resolveModules(catalog: Manifest[], requested: string[]): Manifest[] {
  const byId = new Map(catalog.map((m) => [m.id, m]))
  if (byId.size !== catalog.length) throw new Error('Duplicate module ID in registry')
  const resolved = new Map<string, Manifest>()
  const visiting = new Set<string>()
  function visit(id: string, range?: string, parent?: string) {
    const m = byId.get(id)
    if (!m)
      throw new Error(
        `Unknown module ${id}${parent ? ' required by ' + parent : ''}. Run list to see available modules.`,
      )
    if (range !== undefined && !(parent ? satisfies(m.version, range) : m.version === range)) {
      throw new Error(
        `${parent ?? 'Request'} requires ${id}@${range}. This checkout has ${m.version}. Select a compatible Git revision.`,
      )
    }
    if (resolved.has(id)) return
    if (visiting.has(id)) throw new Error(`Dependency cycle: ${[...visiting, id].join(' -> ')}`)
    visiting.add(id)
    for (const [dep, requirement] of Object.entries(m.dependencies)) visit(dep, requirement, id)
    visiting.delete(id)
    resolved.set(id, m)
  }
  for (const spec of requested) {
    const parts = spec.split('@')
    if (parts.length > 2) throw new Error(`Expected id or id@version, received ${spec}`)
    visit(parts[0], parts[1])
  }
  const result = [...resolved.values()]
  validateCombination(result)
  return result
}
