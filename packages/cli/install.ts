import { createHash } from 'node:crypto'
import { satisfies, valid } from 'semver'
import { installableFiles, peerPins } from '../module-schema/catalog'
import { defaults, validatePreset } from '../module-schema/config'
import { resolveModules } from '../module-schema/validate'
import type { Manifest, Preset } from '../module-schema/types'
import { existing, json, Plan } from './files'

export const lockName = 'open-mechanics.lock.json'
export const sourcePath = 'src/open-mechanics'

type Pins = Record<string, string>
type Lock = Preset & { peers: Pins; files: Pins; models?: string[] }

function parse(bytes: Buffer, path: string) {
  try {
    const data: unknown = JSON.parse(bytes.toString('utf8'))
    if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>
  } catch {
    /* handled below */
  }
  throw new Error(`Expected valid JSON object in ${path}`)
}

const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

/** The catalog determines the only file paths the lock is allowed to describe. */
function sourceFiles(root: string, selected: Manifest[], models: string[]) {
  return installableFiles(root, selected, models).map((path) => {
    const bytes = existing(root, path)
    if (!bytes) throw new Error(`Missing source file ${path}`)
    return { path: sourcePath + '/' + path, bytes, hash: digest(bytes) }
  })
}

function readLock(root: string, project: string, bytes: Buffer, catalog: Manifest[]): Lock {
  const { peers, files, models = [], ...data } = parse(bytes, lockName)
  const preset = validatePreset(catalog, data)
  if (
    !peers ||
    !files ||
    typeof peers !== 'object' ||
    typeof files !== 'object' ||
    Array.isArray(files) ||
    Array.isArray(peers)
  ) {
    throw new Error(`Malformed ${lockName}`)
  }
  const selected = resolveModules(
    catalog,
    preset.modules.map((m) => m.id),
  )
  if (
    !Array.isArray(models) ||
    models.length !== new Set(models).size ||
    models.some((id) => !selected.some((m) => m.referenceModel && m.id === id))
  ) {
    throw new Error('Unexpected reference models in ' + lockName)
  }
  const expected = sourceFiles(root, selected, models)
  if (Object.keys(files).length !== expected.length)
    throw new Error('File list differs from the locked selection')
  for (const { path, hash } of expected) {
    if ((files as Pins)[path] !== hash)
      throw new Error(`Registry differs from lock for ${path}. Use the original Git revision.`)
    const current = existing(project, path)
    if (!current || digest(current) !== hash) {
      throw new Error(
        `Missing or modified file ${path}. Back up your edits and restore the locked file before continuing.`,
      )
    }
  }
  return { ...preset, peers: peers as Pins, files: files as Pins, models }
}

type Package = {
  dependencies?: Pins
  devDependencies?: Pins
  peerDependencies?: Pins
  optionalDependencies?: Pins
}
type PackageLock = { packages?: Record<string, { version?: string }> }

function resolvePeers(
  root: string,
  project: string,
  selected: Manifest[],
  previous: Pins,
  checking: boolean,
) {
  const packageBytes = existing(project, 'package.json')
  const pkg: Package = packageBytes
    ? parse(packageBytes, 'package.json')
    : ({ private: true, type: 'module' } as Package)
  const lockBytes = existing(project, 'package-lock.json')
  const npmLock: PackageLock = lockBytes ? parse(lockBytes, 'package-lock.json') : {}
  const pins = peerPins(root)
  const peers: Pins = {}
  const pending: string[] = []
  let changed = !packageBytes
  for (const [name, pin] of Object.entries(pins)) {
    const typed = name === '@types/three'
    const ranges = selected.flatMap((m) => (m.peers[name] ? [m.peers[name]] : []))
    if (typed && selected.some((m) => m.peers.three)) ranges.push('^' + pin)
    if (!ranges.length) continue
    const declarations = [
      pkg.dependencies,
      pkg.devDependencies,
      pkg.peerDependencies,
      pkg.optionalDependencies,
    ]
      .filter((set) => set && Object.hasOwn(set, name))
      .map((set) => set![name])
    if (declarations.some((r) => typeof r !== 'string'))
      throw new Error(`Invalid package.json range for ${name}`)
    const installedFile = 'node_modules/' + name + '/package.json'
    const installedBytes = existing(project, installedFile)
    const installed = installedBytes && parse(installedBytes, installedFile).version
    const locked = npmLock.packages?.['node_modules/' + name]?.version
    const version = previous[name] ?? locked ?? installed ?? declarations.find((d) => valid(d)) ?? pin
    if (
      typeof version !== 'string' ||
      !valid(version) ||
      ![...ranges, ...declarations].every((range) => satisfies(version, range)) ||
      (installedBytes && installed !== version) ||
      (locked && locked !== version)
    ) {
      throw new Error(
        `Incompatible ${name}: need ${ranges.join(' and ')}, found declared ${declarations.join(', ') || 'none'}, installed ${installed ?? 'none'}, locked ${locked ?? 'none'}. Reconcile package.json, package-lock.json and node_modules first.`,
      )
    }
    if (!declarations.length) {
      if (checking || previous[name])
        throw new Error(`Missing dependency declaration for ${name} in package.json`)
      const key = typed ? 'devDependencies' : 'dependencies'
      const set = (pkg[key] ??= {})
      if (typeof set !== 'object' || Array.isArray(set)) throw new Error('Invalid package.json ' + key)
      set[name] = version
      changed = true
    }
    if (!installedBytes) pending.push(name + '@' + version)
    peers[name] = version
  }
  for (const name of Object.keys(previous)) {
    if (previous[name] !== peers[name]) throw new Error(`Unexpected peer in ${lockName}: ${name}`)
  }
  return { pkg, packageBytes, changed, peers, pending }
}

export function install(
  root: string,
  project: string,
  catalog: Manifest[],
  specs: string[],
  options: {
    checking?: boolean
    withModel?: boolean
    config?: unknown
    revision?: string
    dryRun?: boolean
    log: (text: string) => void
  },
) {
  const { checking = false, dryRun = false, log } = options
  const locked = existing(project, lockName)
  if (checking && !locked)
    throw new Error('No installation found. Run init or add in this project first.')
  const prior: Lock = locked
    ? readLock(root, project, locked, catalog)
    : { schemaVersion: 1, modules: [], peers: {}, files: {} }
  if (prior.revision && prior.revision !== options.revision)
    throw new Error('Cannot mix source revisions in one installation')
  const updated = new Map(prior.modules.map((m) => [m.id, m]))
  const requested = new Set(specs.map((spec) => spec.split('@')[0]))
  if (options.config !== undefined) {
    const imported = validatePreset(catalog, options.config)
    if (imported.revision && imported.revision !== options.revision)
      throw new Error('Preset revision does not match source')
    if (!imported.modules.length) throw new Error('Select at least one module in the Playground export')
    for (const module of imported.modules) {
      requested.add(module.id)
      if (updated.has(module.id) && json(updated.get(module.id)) !== json(module)) {
        throw new Error(
          `Existing settings for ${module.id} differ from the export. Reconcile them in ${lockName} first.`,
        )
      }
      updated.set(module.id, module)
    }
  }
  const selected = resolveModules(catalog, [...updated.keys(), ...specs])
  const models = new Set(prior.models)
  if (options.withModel) {
    const available = selected.filter((m) => requested.has(m.id) && m.referenceModel)
    if (!available.length)
      throw new Error('No reference model available for the requested modules. Omit --with-model.')
    for (const m of available) models.add(m.id)
  }
  const modelIds = [...models].sort()
  const modules = selected.map(
    (m) => updated.get(m.id) ?? { id: m.id, version: m.version, parameters: defaults(m) },
  )
  const { peers, changed, pkg, packageBytes, pending } = resolvePeers(
    root,
    project,
    selected,
    prior.peers,
    checking,
  )
  if (checking && (changed || Object.keys(prior.peers).length !== Object.keys(peers).length)) {
    throw new Error('Package or dependency pins missing. Review your lock and package.json.')
  }
  if (checking) {
    if (pending.length)
      throw new Error(
        'Missing ' + pending.join(', ') + '. Run npm install --ignore-scripts in the project.',
      )
    return log(`Verified ${modules.length} locked modules, source digests and installed dependencies.`)
  }
  const plan = new Plan(project)
  const files: Pins = {}
  for (const { path, bytes, hash } of sourceFiles(root, selected, modelIds)) {
    plan.file(path, bytes)
    files[path] = hash
  }
  if (changed) plan.file('package.json', json(pkg), packageBytes)
  const next: Lock = { schemaVersion: 1, revision: options.revision, modules, peers, files }
  if (modelIds.length) next.models = modelIds
  if (options.revision) log('source ' + options.revision)
  plan.file(lockName, json(next), locked)
  for (const m of modules) log(`${m.id}@${m.version}` + (models.has(m.id) ? ' + reference model' : ''))
  for (const [name, version] of Object.entries(peers)) log(`peer ${name}@${version}`)
  plan.apply(log, dryRun)
  if (pending.length || (changed && modules.length)) {
    log('In the target project run npm install --ignore-scripts, then run check. Commit both lockfiles.')
  }
}
