/** This preflight uses only Node built-ins. Run before npm ci. */
import { readFileSync, lstatSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

type Entry = {
  name?: string
  version?: string
  license?: string
  resolved?: string
  integrity?: string
  link?: boolean
  dev?: boolean
  hasInstallScript?: boolean
  private?: boolean
  scripts?: Record<string, string>
  dependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  workspaces?: string[]
}
type Lock = { lockfileVersion: number; packages: Record<string, Entry> }

export const workspaces = [
  'apps/playground',
  'apps/website',
  'packages/cli',
  'packages/core',
  'packages/module-schema',
]
const production = [
  '@dimforge/rapier3d-compat',
  '@fontsource-variable/inter',
  '@fontsource-variable/space-grotesk',
  'ajv',
  'lucide-react',
  'react',
  'react-dom',
  'semver',
  'three',
]
const development = [
  '@playwright/test',
  '@types/node',
  '@types/react',
  '@types/react-dom',
  '@types/semver',
  '@types/three',
  '@vitejs/plugin-react',
  'prettier',
  'tsx',
  'typescript',
  'vite',
  'vitest',
]
const licenses = new Set(['MIT', 'Apache-2.0', 'ISC', 'OFL-1.1', 'BSD-3-Clause'])
const version = /^\d+\.\d+\.\d+$/
const pathPattern =
  /^(?:node_modules\/(?:@[a-z0-9_.-]+\/)?[a-z0-9][a-z0-9_.-]*\/)*node_modules\/(?:@[a-z0-9_.-]+\/)?[a-z0-9][a-z0-9_.-]*$/

function json(file: string) {
  const attr = lstatSync(file)
  if (!attr.isFile() || attr.size > 2 * 1024 * 1024)
    throw Error('Expected regular metadata file under 2 MiB at ' + file)
  return JSON.parse(readFileSync(file, 'utf8'))
}

export function checkPackage(path: string, entry: Entry) {
  if (!pathPattern.test(path) || !entry.version || !version.test(entry.version))
    throw Error('Invalid lockfile path or version for ' + path)
  const name = path.split('node_modules/').at(-1)!
  const tar = name.split('/').at(-1) + '-' + entry.version + '.tgz'
  if (entry.resolved !== 'https://registry.npmjs.org/' + name + '/-/' + tar)
    throw Error('Unexpected package URL for ' + path)
  if (!/^sha512-[a-zA-Z0-9+/]{86}==$/.test(entry.integrity ?? ''))
    throw Error('Missing SHA-512 integrity for ' + path)
  if (entry.hasInstallScript && !['esbuild', 'fsevents'].includes(name))
    throw Error('Unreviewed lifecycle script in ' + path)
  const devCss = entry.dev && entry.license === 'MPL-2.0' && /^lightningcss(?:-|$)/.test(name)
  if (!devCss && !licenses.has(entry.license ?? '')) throw Error('Review license for ' + path)
}

export function checkLock(root = process.cwd()) {
  for (const name of ['.npmrc', 'npm-shrinkwrap.json']) {
    if (lstatSync(join(root, name), { throwIfNoEntry: false }))
      throw Error('Unexpected npm configuration at ' + name)
  }
  for (const parent of ['packages', 'apps']) {
    if (!lstatSync(join(root, parent)).isDirectory())
      throw Error('Unexpected directory link at ' + parent)
    for (const entry of readdirSync(join(root, parent), { withFileTypes: true })) {
      const name = parent + '/' + entry.name
      if (
        entry.isSymbolicLink() ||
        (entry.isDirectory() &&
          !workspaces.includes(name) &&
          lstatSync(join(root, name, 'package.json'), { throwIfNoEntry: false }))
      )
        throw Error('Review additional workspace or link ' + name)
    }
  }
  const lock: Lock = json(join(root, 'package-lock.json'))
  if (lock.lockfileVersion !== 3) throw Error('Commit an npm v3 lockfile')
  const pkg: Entry = json(join(root, 'package.json'))
  if (
    pkg.license !== 'MIT' ||
    !pkg.private ||
    !isDeepStrictEqual(pkg.workspaces, ['packages/*', 'apps/*'])
  )
    throw Error('Unexpected workspace configuration')
  const links = new Map<string, string>()
  for (const folder of ['', ...workspaces]) {
    if (folder && !lstatSync(join(root, folder)).isDirectory())
      throw Error('Unexpected workspace link at ' + folder)
    const manifest: Entry = folder ? json(join(root, folder, 'package.json')) : pkg
    const record = lock.packages[folder]
    const expectedName = folder ? '@open-mechanics/' + folder.split('/')[1] : 'open-mechanics-workspace'
    if (
      !manifest.private ||
      !record ||
      record.name !== manifest.name ||
      manifest.name !== expectedName ||
      manifest.version !== record.version ||
      (manifest.license ?? 'MIT') !== 'MIT'
    )
      throw Error('Review workspace metadata for ' + (folder || 'root'))
    if (
      Object.keys(manifest.scripts ?? {}).some((name) =>
        /^(?:preinstall|install|postinstall|prepublish|preprepare|prepare|postprepare)$/.test(name),
      )
    )
      throw Error('Installation hooks require review')
    if (folder) links.set('node_modules/' + manifest.name, folder)
    for (const key of [
      'dependencies',
      'devDependencies',
      'optionalDependencies',
      'peerDependencies',
    ] as const) {
      const entries = manifest[key] ?? {}
      if (!isDeepStrictEqual(entries, record[key] ?? {}))
        throw Error('Lockfile mismatch for ' + folder + ' ' + key)
      for (const [name, pin] of Object.entries(entries)) {
        if (
          folder === 'packages/core' &&
          key === 'peerDependencies' &&
          ['three', '@dimforge/rapier3d-compat'].includes(name)
        )
          continue
        const allowed =
          key === 'dependencies' ? production : key === 'devDependencies' ? development : []
        if (
          folder ||
          !allowed.includes(name) ||
          !version.test(pin) ||
          lock.packages['node_modules/' + name]?.version !== pin
        )
          throw Error('Manual review and an exact root pin required for ' + name)
      }
    }
  }
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (!path || workspaces.includes(path)) continue
    if (entry.link && links.has(path) && entry.resolved === links.get(path)) {
      links.delete(path)
      continue
    }
    if (entry.link) throw Error('Unexpected lockfile link at ' + path)
    checkPackage(path, entry)
  }
  if (links.size) throw Error('Lockfile missing workspace links')
  return lock.packages
}

if (import.meta.main) {
  const entries = checkLock()
  console.log(
    'Checked npm registry URLs, integrity fields, root pins, links and license metadata for ' +
      Object.keys(entries).length +
      ' lock entries.',
  )
}
