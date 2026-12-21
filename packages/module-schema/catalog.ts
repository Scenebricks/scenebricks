/** Trusted tooling only. The website consumes the generated files, never the filesystem scanner. */
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { satisfies } from 'semver'
import { resolveModules, validateManifest, validateSlug } from './validate'
import type { CatalogEntry, Manifest } from './types'

export const requiredFiles = ['index.ts', 'demo.ts', 'manifest.json', 'index.test.ts', 'example.ts']

export function folder(m: Manifest) {
  return `modules/${m.category}/${m.id}`
}

function entries(directory: string) {
  if (lstatSync(directory).isSymbolicLink()) throw new Error(`Unexpected symlink: ${directory}`)
  const files = readdirSync(directory, { withFileTypes: true })
  for (const file of files) {
    if (!file.isDirectory() && !file.isFile())
      throw new Error(`Unexpected link or device: ${join(directory, file.name)}`)
  }
  return files.sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

function dirs(directory: string) {
  return entries(directory)
    .filter((item) => item.isDirectory())
    .map((item) => validateSlug(item.name))
}

export function readJson(file: string): unknown {
  const stat = lstatSync(file)
  if (!stat.isFile() || stat.size > 2 * 1024 * 1024)
    throw new Error(`Expected regular JSON file under 2 MiB at ${file}`)
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    throw new Error(`Invalid JSON in ${file}`)
  }
}

/** npm packages installed in consumers must first be reviewed and pinned in this repository. */
export function peerPins(root: string) {
  const pkg = readJson(join(root, 'package.json')) as {
    dependencies: Record<string, string>
    devDependencies: Record<string, string>
  }
  return {
    three: pkg.dependencies.three,
    '@types/three': pkg.devDependencies['@types/three'],
    '@dimforge/rapier3d-compat': pkg.dependencies['@dimforge/rapier3d-compat'],
  }
}

function validateFolder(root: string, category: string, id: string) {
  const dir = join(root, 'modules', category, id)
  const files = entries(dir)
  for (const file of requiredFiles) {
    if (
      !files.some((f) => f.isFile() && f.name === file) ||
      !readFileSync(join(dir, file), 'utf8').trim()
    ) {
      throw new Error(`Missing or empty ${file}`)
    }
  }
  const m = validateManifest(readJson(join(dir, 'manifest.json')))
  if (
    m.referenceModel &&
    (!files.some((f) => f.isFile() && f.name === 'model.ts') ||
      !readFileSync(join(dir, 'model.ts'), 'utf8').trim() ||
      !m.peers.three)
  ) {
    throw new Error('A reference model requires model.ts and a Three.js peer')
  }
  if (m.category !== category || m.id !== id)
    throw new Error('Manifest category and ID must match its parent folders')
  const pins = peerPins(root)
  for (const [name, range] of Object.entries(m.peers)) {
    const pin = pins[name as keyof typeof pins]
    if (!pin || !satisfies(pin, range))
      throw new Error(`${name}@${range} is incompatible with workspace pin ${pin}`)
  }
  const subfolders = files.filter((f) => f.isDirectory())
  if (subfolders.some((f) => !['assets', 'demo'].includes(f.name)))
    throw new Error('Only assets/ and demo/ folders are supported')
  if (
    subfolders.some((f) => f.name === 'demo') &&
    entries(join(dir, 'demo')).some((f) => !f.isFile() || !f.name.endsWith('.ts'))
  ) {
    throw new Error('Only TypeScript helper files are allowed in demo/')
  }
  if (
    files.some(
      (f) =>
        f.isFile() &&
        !['manifest.json', 'README.md', 'LICENSE'].includes(f.name) &&
        !f.name.endsWith('.ts'),
    )
  ) {
    throw new Error('Place assets in assets/ with attribution')
  }
  const assets = subfolders.some((f) => f.name === 'assets') ? entries(join(dir, 'assets')) : []
  if (
    m.assets.length !== assets.length ||
    assets.some((f) => !f.isFile() || !m.assets.some((a) => a.file === 'assets/' + f.name))
  ) {
    throw new Error('Every asset in assets/ must match exactly one manifest attribution')
  }
  return m
}

/** Read metadata and example text. No module code is imported or evaluated. */
export function discover(root: string, skipDrafts = false): Manifest[] {
  const modules = join(root, 'modules')
  const catalog: Manifest[] = []
  for (const category of dirs(modules)) {
    for (const id of dirs(join(modules, category))) {
      if (
        skipDrafts &&
        requiredFiles.some(
          (name) => !lstatSync(join(modules, category, id, name), { throwIfNoEntry: false }),
        )
      )
        continue
      try {
        catalog.push(validateFolder(root, category, id))
      } catch (error) {
        throw new Error(`modules/${category}/${id}: ${(error as Error).message}`)
      }
    }
  }
  for (const m of catalog) resolveModules(catalog, [m.id])
  return catalog
}

export function asEntry(root: string, m: Manifest): CatalogEntry {
  const source = folder(m)
  return {
    ...m,
    source,
    demo: source + '/demo.ts',
    tests: source + '/index.test.ts',
    example: readFileSync(join(root, source, 'example.ts'), 'utf8'),
    verification: 'unverified',
  }
}

/** Flat, reviewed TS sources only. Skip the browser host, demos, examples and tests. */
export function installableFiles(root: string, selected: Manifest[], models: readonly string[] = []) {
  const files = new Set<string>()
  function sources(path: string, skipModel = false) {
    for (const entry of entries(join(root, path))) {
      const name = entry.name
      if (
        entry.isFile() &&
        /^[A-Za-z][A-Za-z0-9_-]*\.ts$/.test(name) &&
        name !== 'demo.ts' &&
        !(skipModel && name === 'model.ts') &&
        name !== 'example.ts'
      ) {
        files.add(path + '/' + name)
      }
    }
  }
  if (selected.length) files.add('LICENSE')
  if (selected.some((m) => m.runtime)) sources('packages/core')
  for (const m of selected) {
    const dir = folder(m)
    sources(dir, m.referenceModel && !models.includes(m.id))
    files.add(dir + '/manifest.json')
    if (lstatSync(join(root, dir, 'LICENSE'), { throwIfNoEntry: false })?.isFile()) {
      files.add(dir + '/LICENSE')
    }
    for (const asset of m.assets) files.add(dir + '/' + asset.file)
  }
  return [...files].sort()
}
