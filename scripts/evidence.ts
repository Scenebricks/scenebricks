import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import type { CatalogEntry } from '../packages/module-schema/types'
import { join } from 'node:path'
export const receipt = '.tmp/verification.json'
export function inputHash() {
  const hash = createHash('sha256')
  for (const file of [
    'package.json',
    'package-lock.json',
    'vite.config.ts',
    'playwright.config.ts',
    'vitest.config.ts',
    'tsconfig.json',
    'apps',
    'modules',
    'packages',
    'scripts',
    'templates',
    'tests',
  ]) {
    function add(path: string) {
      const items = readdirSync(path, { withFileTypes: true }).sort((a, b) =>
        a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
      )
      for (const entry of items) {
        if (['node_modules', 'public', 'dist'].includes(entry.name)) continue
        const key = join(path, entry.name)
        if (entry.isDirectory()) add(key)
        else if (entry.isFile()) hash.update(key).update(readFileSync(key))
      }
    }
    if (file.includes('.')) hash.update(readFileSync(file))
    else add(file)
  }
  return hash.digest('hex')
}
export function useEvidence(catalog: CatalogEntry[]) {
  if (existsSync(receipt) && JSON.parse(readFileSync(receipt, 'utf8')).inputHash === inputHash()) {
    for (const m of catalog) m.verification = 'verified'
  }
}
export function record(catalog: CatalogEntry[], inputHash: string, chromium: string) {
  const detail = {
    inputHash,
    chromium,
    checks: ['policy', 'vitest', 'tsc', 'production build', 'demo capture', 'playwright'],
    modules: catalog.map((m) => m.id + '@' + m.version),
  }
  mkdirSync('.tmp', { recursive: true })
  writeFileSync(receipt, JSON.stringify(detail, null, 2) + '\n')
  for (const m of catalog) m.verification = 'verified'
  for (const dir of ['dist', 'apps/website/public']) {
    writeFileSync(dir + '/registry/index.json', JSON.stringify(catalog, null, 2) + '\n')
  }
}
