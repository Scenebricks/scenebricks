/** Shared validation for the catalog, Playground and offline CLI. No Node or DOM APIs. */
import satisfies from 'semver/functions/satisfies.js'
import type { Manifest, Parameter, Preset, Values } from './types'

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function defaults(manifest: Manifest): Values {
  return Object.fromEntries(
    Object.entries(manifest.parameters).map(([key, param]) => [key, param.default]),
  )
}

/** A read-only view for a single demo's sidebar. Keep full manifests for configuration. */
export function demoParameterGroups<T extends Manifest>(host: Manifest, modules: T[]): T[] {
  if (!host.dependencyParameters) return modules
  return modules.flatMap((m) => {
    const keys = host.dependencyParameters?.[m.id]
    if (!keys) return [m]
    if (!keys.length) return []
    const parameters = Object.fromEntries(keys.map((key) => [key, m.parameters[key]]))
    return [{ ...m, parameters }]
  })
}

/** The complete target parameter list is available only after dependency resolution. */
export function validateDependencyParameters(host: Manifest, byId?: ReadonlyMap<string, Manifest>) {
  for (const [id, keys] of Object.entries(host.dependencyParameters ?? {})) {
    if (!Object.hasOwn(host.dependencies, id))
      throw new Error(`${host.id}.dependencyParameters requires a direct dependency on ${id}`)
    if (byId) {
      const target = byId.get(id)
      for (const key of keys) {
        if (!target || !Object.hasOwn(target.parameters, key))
          throw new Error(`${host.id}.dependencyParameters selects unknown parameter ${id}.${key}`)
      }
    }
  }
}

function accepts(spec: Parameter, value: unknown): value is Values[string] {
  switch (spec.type) {
    case 'number':
      // step drives the slider. Scripts may supply intermediate values within the range.
      return (
        typeof value === 'number' &&
        Number.isFinite(value) &&
        value >= spec.min &&
        value <= spec.max &&
        (!spec.integer || Number.isSafeInteger(value))
      )
    case 'select':
      return typeof value === 'string' && spec.options.includes(value)
    case 'color':
      return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
    case 'boolean':
      return typeof value === 'boolean'
  }
}

export function validateParameters(manifest: Manifest, values: unknown): Values {
  if (!object(values)) throw new Error(`${manifest.id} parameters must be an object`)
  const validated = defaults(manifest)
  for (const [key, value] of Object.entries(values)) {
    if (!Object.hasOwn(manifest.parameters, key))
      throw new Error(`Unknown parameter ${manifest.id}.${key}`)
    const spec = manifest.parameters[key]
    if (!accepts(spec, value)) {
      const choices =
        spec.type === 'number'
          ? ` from ${spec.min} to ${spec.max}`
          : spec.type === 'select'
            ? ' from ' + spec.options.join(', ')
            : ''
      const expected = spec.type === 'number' && spec.integer ? 'an integer' : 'a ' + spec.type
      throw new Error(`${manifest.id}.${key} must be ${expected}${choices}`)
    }
    validated[key] = value
  }
  return validated
}

export function validateCombination(modules: Manifest[]) {
  const byId = new Map(modules.map((m) => [m.id, m]))
  if (byId.size !== modules.length) throw new Error('Duplicate module ID in combination')
  for (const manifest of modules) {
    for (const [id, range] of Object.entries(manifest.dependencies)) {
      const dependency = byId.get(id)
      if (!dependency || !satisfies(dependency.version, range)) {
        throw new Error(`${manifest.id} requires ${id}@${range} (${dependency?.version ?? 'missing'})`)
      }
    }
    validateDependencyParameters(manifest, byId)
    for (const id of manifest.conflicts ?? []) {
      if (byId.has(id)) throw new Error(`${manifest.id} conflicts with ${id}. Remove one of them.`)
    }
  }
  if (modules.length && !modules[0].backends.some((b) => modules.every((m) => m.backends.includes(b)))) {
    throw new Error('No common rendering backend for these modules')
  }
  if (modules.length && !modules[0].devices.some((d) => modules.every((m) => m.devices.includes(d)))) {
    throw new Error('No common supported device for these modules')
  }
}

/** Verify an explicit set, without silently adding modules absent from an exported scene. */
export function validatePreset(catalog: Manifest[], data: unknown): Preset {
  if (
    !object(data) ||
    data.schemaVersion !== 1 ||
    !Array.isArray(data.modules) ||
    Object.keys(data).some((k) => !['schemaVersion', 'revision', 'modules'].includes(k))
  ) {
    throw new Error('Expected a v1 Playground export with a modules array')
  }
  const byId = new Map(catalog.map((m) => [m.id, m]))
  const manifests: Manifest[] = []
  const modules = data.modules.map((item: unknown) => {
    if (
      !object(item) ||
      typeof item.id !== 'string' ||
      Object.keys(item).some((k) => !['id', 'version', 'parameters'].includes(k))
    ) {
      throw new Error('Expected module id, version and parameters')
    }
    const manifest = byId.get(item.id)
    if (!manifest) throw new Error(`Unknown module ${item.id}. Run list to see available modules.`)
    if (manifest.version !== item.version)
      throw new Error(`Unavailable version for ${manifest.id}. This checkout has ${manifest.version}.`)
    manifests.push(manifest)
    return {
      id: manifest.id,
      version: manifest.version,
      parameters: validateParameters(manifest, item.parameters),
    }
  })
  validateCombination(manifests)
  const revision = sourceRevision(data)
  return revision ? { schemaVersion: 1, revision, modules } : { schemaVersion: 1, modules }
}

/** Read only the source pin before resolving a historical catalog. Never accept Git expressions here. */
export function sourceRevision(data: unknown): string | undefined {
  if (!object(data) || !Object.hasOwn(data, 'revision')) return undefined
  if (typeof data.revision !== 'string' || !/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(data.revision)) {
    throw new Error('Expected a full lowercase Git commit hash in revision')
  }
  return data.revision
}
