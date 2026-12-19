import { execFileSync } from 'node:child_process'
import { readFileSync, copyFileSync, mkdirSync, rmSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { capture } from './capture'
import { serve } from './serve.ts'
import { inputHash, record, receipt } from './evidence'
import type { CatalogEntry } from '../packages/module-schema/types'
const run = (task: string) =>
  execFileSync(process.execPath, [process.env.npm_execpath!, 'run', task], { stdio: 'inherit' })
rmSync(receipt, { force: true })
const hash = inputHash()
run('lint')
run('test')
run('build')
const catalog: CatalogEntry[] = JSON.parse(readFileSync('dist/registry/index.json', 'utf8'))
const server = await serve(0)
try {
  await capture(server.base, 'dist/thumbnails', catalog)
} finally {
  server.close()
}
run('e2e')
if (hash !== inputHash())
  throw Error('Inputs changed during verification. Re-run with a clean checkout.')
const browser = await chromium.launch()
const version = browser.version()
await browser.close()
const folder = 'apps/website/public/thumbnails'
mkdirSync(folder, { recursive: true })
for (const id of [...catalog.map((m) => m.id), 'hero'])
  copyFileSync('dist/thumbnails/' + id + '.jpg', folder + '/' + id + '.jpg')
record(catalog, hash, version)
console.log('Verified ' + catalog.length + ' modules in Chromium ' + version + ' with fresh captures.')
