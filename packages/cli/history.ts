import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { discover, folder } from '../module-schema/catalog'
import type { Manifest } from '../module-schema/types'
import { resolveModules, validateSlug } from '../module-schema/validate'

export interface Revision {
  id: string
  version: string
  commit: string
  date: string
  path: string
  tags: string[]
  changed: string[]
}

const oid = /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/
const cap = 128 * 1024 * 1024

/** Local object database only. No checkout, filters, replacement objects, remote fetches or shell. */
function git(root: string, args: string[], input?: string) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.toUpperCase().startsWith('GIT_')),
  )
  return execFileSync(
    'git',
    [
      '--no-pager',
      '--no-optional-locks',
      '--no-replace-objects',
      '--no-lazy-fetch',
      '-c',
      'core.fsmonitor=false',
      '-c',
      'log.showSignature=false',
      ...args,
    ],
    {
      cwd: root,
      env: { ...env, GIT_ALLOW_PROTOCOL: '', GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1' },
      input,
      stdio: 'pipe',
      maxBuffer: cap,
      windowsHide: true,
    },
  )
}

export function resolveRevision(root: string, revision: string) {
  if (!existsSync(join(root, '.git'))) throw new Error('Use a Git checkout for historical installations')
  if (
    !/^[a-zA-Z0-9][a-zA-Z0-9./_@+-]{0,159}$/.test(revision) ||
    revision.includes('..') ||
    revision.includes('//')
  ) {
    throw new Error('Expected a local commit hash or exact tag for --revision')
  }
  const ref = /^(?:[a-fA-F0-9]{7,64}|HEAD)$/.test(revision) ? revision : 'refs/tags/' + revision
  try {
    const commit = git(root, ['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'])
      .toString()
      .trim()
    if (
      oid.test(commit) &&
      (ref !== revision || revision === 'HEAD' || commit.startsWith(revision.toLowerCase()))
    )
      return commit
  } catch {
    /* Only surface the actionable local error. */
  }
  throw new Error(
    'Unknown or ambiguous local Git revision. Use history or a checkout with the requested commit and tags.',
  )
}

interface BlobEntry {
  path: string
  size: number
  hash: string
}

function tree(root: string, commit: string) {
  const records = git(root, [
    'ls-tree',
    '-r',
    '-z',
    '-l',
    commit,
    '--',
    'LICENSE',
    'package.json',
    'modules',
    'packages/core',
  ])
    .toString()
    .split('\0')
    .filter(Boolean)
  const paths = new Set<string>()
  let total = 0
  const entries: BlobEntry[] = []
  for (const record of records) {
    const match = /^100644 blob ([a-f0-9]+) +(\d+)\t([^\n\r]+)$/.exec(record)
    if (!match || !oid.test(match[1]))
      throw new Error('Only non-executable ordinary files are allowed in a historical source tree')
    const [, hash, raw, path] = match
    const size = Number(raw)
    const parts = path.split('/')
    if (
      parts.some(
        (p) =>
          !/[a-zA-Z0-9]/.test(p) ||
          !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(p) ||
          p.endsWith('.') ||
          /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p),
      ) ||
      paths.has(path.toLowerCase())
    ) {
      throw new Error('Unsafe or colliding path in snapshot')
    }
    if (path.startsWith('modules/')) {
      validateSlug(parts[1])
      validateSlug(parts[2])
      if (
        !/^(?:(?:demo\/)?[a-zA-Z0-9_.-]+\.ts|assets\/[a-zA-Z0-9_-]+\.(?:png|jpg|webp|glb|ogg|wav|ktx2|woff2)|manifest\.json|LICENSE|README\.md)$/.test(
          parts.slice(3).join('/'),
        )
      )
        throw new Error('Unrecognized historical module file')
    } else if (!/^(?:LICENSE|package\.json|packages\/core\/[a-zA-Z0-9_.-]+\.ts)$/.test(path)) {
      if (
        ['packages/core/package.json', 'packages/core/README.md', 'packages/core/LICENSE'].includes(path)
      )
        continue
      throw new Error('Unrecognized historical core file')
    }
    paths.add(path.toLowerCase())
    total += size
    if (size > 2 * 1024 * 1024 || total > cap / 2 || paths.size > 4096)
      throw new Error('Historical source exceeds snapshot budget')
    entries.push({ path, size, hash })
  }
  if (!paths.has('license') || !paths.has('package.json'))
    throw new Error('Missing project metadata in snapshot')
  return entries
}

/** Extract only bounded inert files from raw Git blobs. The caller always runs current tooling. */
export function withSnapshot<T>(root: string, commit: string, read: (dir: string) => T): T {
  if (!oid.test(commit)) throw new Error('An immutable Git commit is required')
  const files = tree(root, commit)
  const batch = git(root, ['cat-file', '--batch'], files.map((f) => f.hash + '\n').join(''))
  const dir = mkdtempSync(join(tmpdir(), 'open-mechanics-source-'))
  try {
    mkdirSync(join(dir, 'modules'))
    let offset = 0
    for (const { path, size, hash } of files) {
      const nl = batch.indexOf(10, offset)
      if (
        nl === -1 ||
        batch.toString('ascii', offset, nl) !== hash + ' blob ' + size ||
        batch[nl + 1 + size] !== 10
      ) {
        throw new Error(
          'Git blob unavailable or incomplete. Check local history and object availability.',
        )
      }
      const dest = join(dir, path)
      mkdirSync(dirname(dest), { recursive: true })
      writeFileSync(dest, batch.subarray(nl + 1, nl + 1 + size), { flag: 'wx' })
      offset = nl + 2 + size
    }
    return read(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  }
}

// Public metadata excludes branch names, freeform tag names, people, messages and paths outside modules/core.
function releases(root: string) {
  const tags = new Map<string, string[]>()
  const format = '%(refname:strip=2) %(objectname) %(*objectname) %(objecttype) %(*objecttype)'
  for (const line of git(root, ['for-each-ref', '--format=' + format, 'refs/tags'])
    .toString()
    .split('\n')) {
    const [tag, target, peeled, type, peeledType] = line.split(' ')
    if ((peeledType || type) !== 'commit') continue
    if (
      !/^(?:(?:modules\/)?[a-z][a-z0-9-]*[@/])?v?\d+\.\d+\.\d+(?:-(?:alpha|beta|rc)\.?\d*)?$/.test(tag)
    )
      continue
    const commit = peeled || target
    if (oid.test(commit)) tags.set(commit, [...(tags.get(commit) ?? []), tag])
  }
  return tags
}

function revisions(root: string, ids: string[]) {
  const result: Record<string, Revision[]> = Object.fromEntries(ids.map((id) => [id, []]))
  if (!existsSync(join(root, '.git'))) return result
  let commits: string[], tags: Map<string, string[]>
  try {
    tags = releases(root)
    const format = ['log', '--no-show-signature', '--format=%H %ct']
    commits = git(root, [...format, '--first-parent', 'HEAD', '--', 'modules', 'packages/core'])
      .toString()
      .trim()
      .split('\n')
    if (tags.size)
      commits.push(
        ...git(root, [...format, '--no-walk', '--stdin'], [...tags.keys()].join('\n') + '\n')
          .toString()
          .trim()
          .split('\n'),
      )
  } catch {
    return result
  }
  for (const line of new Set(commits)) {
    const [commit, time] = line.split(' ')
    if (!oid.test(commit)) continue
    try {
      const date = new Date(Number(time) * 1000).toISOString()
      const changed = git(root, [
        'diff-tree',
        '--root',
        '--no-commit-id',
        '--no-renames',
        '--diff-merges=first-parent',
        '--name-only',
        '-r',
        '-z',
        commit,
        '--',
        'modules',
        'packages/core',
      ])
        .toString()
        .split('\0')
        .filter((path) => /^[a-zA-Z0-9_./-]+$/.test(path))
      const catalog = withSnapshot(root, commit, (dir) => discover(dir, true))
      for (const m of catalog) {
        if (!Object.hasOwn(result, m.id)) continue
        const path = folder(m)
        const selection = resolveModules(catalog, [m.id])
        const prefixes = selection.map((dep) => folder(dep) + '/')
        if (selection.some((dep) => dep.runtime)) prefixes.push('packages/core/')
        const files = changed
          .filter((f) => prefixes.some((p) => f.startsWith(p)))
          .map((f) => (f.startsWith(path + '/') ? f.slice(path.length + 1) : f))
        const matching = (tags.get(commit) ?? []).filter((tag) => {
          if (!/[/@]/.test(tag)) return true
          const [id, version] = tag.replace(/^modules\//, '').split(/[@/]/)
          return id === m.id && version.replace(/^v/, '') === m.version
        })
        if (files.length || matching.length)
          result[m.id].push({
            id: m.id,
            version: m.version,
            commit,
            date,
            path,
            tags: matching,
            changed: files,
          })
      }
    } catch {
      /* Incomplete early trees and unsupported manifests are not install candidates. */
    }
  }
  for (const list of Object.values(result)) list.sort((a, b) => b.date.localeCompare(a.date))
  return result
}

export function moduleHistory(root: string, id: string): Revision[] {
  return revisions(root, [validateSlug(id)])[id]
}
export function allHistories(root: string, catalog: Manifest[]): Record<string, Revision[]> {
  return revisions(
    root,
    catalog.map((m) => m.id),
  )
}
