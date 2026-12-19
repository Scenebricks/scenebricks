import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { discover } from '../packages/module-schema/catalog'
import { validateManifest } from '../packages/module-schema/validate'
import { checkLock, workspaces } from './lock.ts'
import { inspectAsset, inspectSource, inspectText } from './review'
import { validateImports } from './imports'

const root = process.cwd()
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 16 * 1024 * 1024,
})
  .split('\0')
  .filter(Boolean)
const kib = 1024
const totals = new Map<string, number>()
const imagesAndModels = /\.(?:jpg|png|webp|glb|ogg|wav|ktx2|woff2)$/
const protectedMetadata = new Set(['package.json', ...workspaces.map((s) => s + '/package.json')])
const folded = new Set<string>()
for (const path of files) {
  if (folded.has(path.toLowerCase())) throw Error('Case-insensitive path collision at ' + path)
  folded.add(path.toLowerCase())
  const attr = lstatSync(path)
  if (!attr.isFile()) throw Error('Only ordinary files allowed at ' + path)
  if (
    /(?:^|\/)(?:\.npmrc|\.yarnrc.*|\.env(?:\..+)?|npm-shrinkwrap\.json|(?:bun|yarn)\.lockb?|pnpm-lock.yaml)$|\.(?:exe|cmd|bat|msi|dll|ps1|com|pif|vbs|scr|pem|p12|key|node|wasm)$/i.test(
      path,
    )
  )
    throw Error('Unreviewed executable, credential or package manager file at ' + path)
  if (
    (posix.basename(path) === 'package.json' && !protectedMetadata.has(path)) ||
    path.endsWith('/package-lock.json')
  )
    throw Error('Unreviewed package metadata in ' + path)
  const moduleFile = path.startsWith('modules/')
  const asset = imagesAndModels.test(path)
  const limit = asset ? 2048 : moduleFile ? 192 : 1024
  if (attr.size > limit * kib) throw Error(path + ' exceeds ' + limit + ' KiB')
  if (moduleFile) {
    const dir = path.split('/').slice(0, 3).join('/')
    const total = attr.size + (totals.get(dir) ?? 0)
    if (total > 8192 * kib) throw Error(dir + ' exceeds 8 MiB')
    totals.set(dir, total)
  }
  const data = readFileSync(path)
  if (asset) {
    if (!moduleFile && !path.startsWith('apps/website/public/thumbnails/'))
      throw Error('Unreviewed asset location at ' + path)
    inspectAsset(path, data)
    continue
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(data)
  inspectText(path, text)
  if (/^(?:modules|templates\/module|apps\/playground|packages\/core)\/.+\.ts$/.test(path))
    inspectSource(path, text)
}
checkLock(root)
validateManifest(JSON.parse(readFileSync('templates/module/manifest.json', 'utf8')))
const catalog = discover(root)
validateImports(root, catalog)
for (const m of catalog) {
  const notice = posix.join('modules', m.category, m.id, 'LICENSE')
  if (
    m.assets.some((a) => a.license !== 'CC0-1.0') &&
    (!files.includes(notice) || !readFileSync(notice, 'utf8').trim())
  )
    throw Error(m.id + ': include attribution and license text in the module LICENSE file')
  for (const asset of m.assets) {
    const url = new URL(asset.source)
    if (url.protocol !== 'https:' || url.username || url.password)
      throw Error(m.id + ': provide a public HTTPS asset credit without credentials')
  }
}
console.log(
  'Policy checked ' +
    files.length +
    ' files, ' +
    catalog.length +
    ' manifests and npm lock metadata. Maintainer review is still required.',
)
