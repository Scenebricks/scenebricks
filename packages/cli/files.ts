import { randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export function json(value: unknown) {
  return JSON.stringify(value, null, 2) + '\n'
}

/** Resolve only paths computed from reviewed filenames, never paths read out of the project lock. */
export function checkedPath(root: string, relative: string) {
  let dest = root
  for (const part of relative.split('/')) {
    if (!part || part === '.' || part === '..' || /[\\:]/.test(part))
      throw new Error('Invalid path: ' + relative)
    dest = join(dest, part)
    const stat = lstatSync(dest, { throwIfNoEntry: false })
    if (stat && (stat.isSymbolicLink() || (!stat.isDirectory() && (!stat.isFile() || stat.nlink > 1)))) {
      throw new Error('Refusing linked or special file: ' + dest)
    }
  }
  return dest
}

export function existing(root: string, relative: string) {
  const path = checkedPath(root, relative)
  return lstatSync(path, { throwIfNoEntry: false }) ? readFileSync(path) : undefined
}

/** Preflight the full change set before writing. Source files are create-only. */
export class Plan {
  private changes = new Map<string, { before?: Buffer; after: Buffer }>()
  readonly root: string
  constructor(root: string) {
    this.root = root
  }

  file(relative: string, after: Buffer | string, before?: Buffer) {
    const bytes = Buffer.from(after)
    const current = existing(this.root, relative)
    if (current?.equals(bytes)) return
    if (current && (!before || !current.equals(before))) {
      throw new Error(
        `${relative} already exists with different content. Back up or move it before adding this module.`,
      )
    }
    this.changes.set(relative, { before, after: bytes })
  }

  apply(log: (message: string) => void, dryRun: boolean) {
    if (!this.changes.size) return log('Already up to date.')
    for (const [path, change] of this.changes) log(`${change.before ? 'update' : 'create'} ${path}`)
    if (dryRun) return log('Dry run only. No changes written.')
    for (const [path, { before, after }] of this.changes) {
      const dest = checkedPath(this.root, path)
      mkdirSync(dirname(dest), { recursive: true })
      if (!before) {
        writeFileSync(dest, after, { flag: 'wx' })
      } else {
        const temp = dest + '.' + randomUUID() + '.tmp'
        writeFileSync(temp, after, { flag: 'wx', mode: lstatSync(dest).mode })
        if (!existing(this.root, path)?.equals(before)) {
          throw new Error(`Concurrent edit to ${path}. Kept your version. Review ${temp}.`)
        }
        renameSync(temp, dest)
      }
    }
  }
}
