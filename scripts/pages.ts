// Read-only checks. Run in the unprivileged build job, never in the Pages deploy job.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, lstatSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { inputHash, receipt } from './evidence.ts'
import type { CatalogEntry } from '../packages/module-schema/types.ts'

export function checkOwners(text: string, repository: string) {
  if (!/^[a-z\d-]+\/[\w.-]+$/i.test(repository)) throw Error('Expected an owner/repository pair')
  const owner = '@' + repository.split('/')[0].toLowerCase() + '/'
  const rules = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('#'))
  if (!rules[0]?.startsWith('* ')) throw Error('Missing default CODEOWNERS team')
  for (const rule of rules) {
    const [, team, ...rest] = rule.toLowerCase().split(/\s+/)
    if (!team?.startsWith(owner) || !/^[a-z\d_-]+$/.test(team.slice(owner.length)) || rest.length)
      throw Error('Bind each CODEOWNERS rule to a team in the approved organization')
  }
}

export function checkSite(root: string, head: string, modules: string[]) {
  const read = (file: string) => readFileSync(join(root, file), 'utf8')
  const catalog: CatalogEntry[] = JSON.parse(read('registry/index.json'))
  const history = JSON.parse(read('registry/history.json'))
  if (!head || history.head !== head) throw Error('Build from a clean checkout of the release commit')
  if (!Array.isArray(catalog) || !catalog.length || catalog.length !== modules.length)
    throw Error('Incomplete catalog')
  const files = new Set([
    'index.html',
    'demo.html',
    'mark.svg',
    'thumbnails/hero.jpg',
    'registry/THIRD_PARTY_NOTICES.txt',
    'registry/schema.json',
    'registry/index.json',
    'registry/history.json',
    'registry/dependencies.json',
  ])
  for (const [i, m] of catalog.entries()) {
    if (
      m.verification !== 'verified' ||
      modules[i] !== m.id + '@' + m.version ||
      !/^[a-z0-9-]+$/.test(m.id)
    )
      throw Error('Catalog differs from verified module list')
    files.add('thumbnails/' + m.id + '.jpg')
    for (const file of [
      'README.md',
      'manifest.json',
      'example.ts',
      'index.ts',
      ...(m.referenceModel ? ['model.ts'] : []),
    ])
      files.add('registry/' + m.id + '/' + file)
  }
  for (const page of ['index.html', 'demo.html']) {
    const html = read(page)
    if (!html.includes('Content-Security-Policy')) throw Error('Missing security policy on ' + page)
    for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (!/^\.\/[\w./-]+$/.test(url) || url.includes('..'))
        throw Error('Unexpected asset URL on ' + page)
      files.add(url.slice(2))
    }
  }
  let bytes = 0
  for (const path of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    const file = path.replaceAll('\\', '/')
    const stat = lstatSync(join(root, file))
    if (stat.isDirectory()) continue
    if (!stat.isFile() || !stat.size) throw Error('Empty file or link in Pages output: ' + file)
    if (!files.delete(file) && !/^assets\/[\w.-]+\.(js|css|woff2|svg|wasm)$/.test(file))
      throw Error('Unexpected Pages file: ' + file)
    bytes += stat.size
  }
  if (files.size) throw Error('Missing Pages file: ' + [...files][0])
  if (bytes > 1_000_000_000) throw Error('Pages artifact exceeds 1 GB')
  // The isolated deploy job streams these same four files in the same order.
  const hash = createHash('sha256')
  for (const file of ['index.html', 'demo.html', 'registry/index.json', 'registry/history.json'])
    hash.update(readFileSync(join(root, file)))
  return { bytes, digest: hash.digest('hex') }
}

if (import.meta.main) {
  const release = process.argv.includes('--release')
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  if (release) {
    if (process.env.GITHUB_SHA !== head) throw Error('The Actions revision differs from HEAD')
    checkOwners(readFileSync('.github/CODEOWNERS', 'utf8'), process.env.GITHUB_REPOSITORY ?? '')
  }
  const evidence = JSON.parse(readFileSync(receipt, 'utf8'))
  if (evidence.inputHash !== inputHash()) throw Error('Inputs changed. Run npm run verify again.')
  const { bytes, digest } = checkSite('dist', head, evidence.modules)
  console.log('Checked ' + evidence.modules.length + ' modules, ' + bytes + ' bytes at ' + head)
  if (release && process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT, 'digest=' + digest + '\n')
  if (!release)
    console.log('Local artifact only. Review ownership, permissions and approvals separately.')
}
