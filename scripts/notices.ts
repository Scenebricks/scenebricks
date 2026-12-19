import { join } from 'node:path'
import { lstatSync, readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { checkLock } from './lock.ts'
import { discover } from '../packages/module-schema/catalog'

const root = process.cwd()
const packages = checkLock(root)
function directory(name: string, create = false) {
  let path = root
  for (const part of name.split('/')) {
    path = join(path, part)
    if (create && !lstatSync(path, { throwIfNoEntry: false })) mkdirSync(path)
    if (!lstatSync(path).isDirectory()) throw Error('Unexpected file or link in ' + name)
  }
  return path
}

function read(path: string) {
  const stat = lstatSync(path)
  if (!stat.isFile() || stat.size > 1024 * 1024)
    throw Error('Expected regular notice or metadata file under 1 MiB in ' + path)
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n').trim()
}
const notices = [
  'Open Mechanics\n\n' + read(join(root, 'LICENSE')),
  'Production dependencies\n\nThis inventory includes the full non-development npm dependency set. A particular build or module may only use a subset.',
]
for (const [path, entry] of Object.entries(packages).sort(([a], [b]) => a.localeCompare(b, 'en'))) {
  if (!path.startsWith('node_modules/') || entry.link || entry.dev) continue
  const dir = directory(path)
  const name = path.split('node_modules/').at(-1)!
  const installed = JSON.parse(read(join(dir, 'package.json')))
  if (
    installed.name !== name ||
    installed.version !== entry.version ||
    installed.license !== entry.license
  )
    throw Error('Review installed dependency metadata for ' + name + ' and run npm ci --ignore-scripts')
  const files = readdirSync(dir)
    .filter((f) => /^(?:licen[cs]e|copying|notice|copyright|ofl)(?:[.-].*)?$/i.test(f))
    .sort()
  if (!files.some((f) => /^(licen[cs]e|copying|ofl)/i.test(f)))
    throw Error('License text missing for ' + name)
  notices.push(
    name +
      ' ' +
      entry.version +
      ' (' +
      entry.license +
      ')\n' +
      entry.resolved +
      '\n\n' +
      files.map((f) => read(join(dir, f))).join('\n\n'),
  )
}
for (const m of discover(root)) {
  const license = join(root, 'modules', m.category, m.id, 'LICENSE')
  if (lstatSync(license, { throwIfNoEntry: false }))
    notices.push(m.id + ' — additional notices\n\n' + read(license))
  for (const asset of m.assets) {
    notices.push([m.id + ' / ' + asset.file, asset.author, asset.license, asset.source].join('\n'))
  }
}
const dir = directory('apps/website/public/registry', true)
const dest = join(dir, 'THIRD_PARTY_NOTICES.txt')
const stat = lstatSync(dest, { throwIfNoEntry: false })
if (stat && (!stat.isFile() || stat.nlink > 1))
  throw Error('Unexpected file link in notices destination')
writeFileSync(dest, notices.join('\n\n' + '='.repeat(70) + '\n\n') + '\n')
console.log('Generated registry/THIRD_PARTY_NOTICES.txt')
