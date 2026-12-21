import { allHistories, resolveRevision } from '../packages/cli/history'
import { existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { useEvidence } from './evidence'
import { mkdirSync, writeFileSync, readFileSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { asEntry, discover } from '../packages/module-schema/catalog'
import type { CatalogEntry } from '../packages/module-schema/types'
import { validateImports } from './imports'

// All community text is encoded as indented Markdown code. Never generate executable markup.
function block(value: string) {
  return value
    .trimEnd()
    .split(/\r?\n/)
    .map((line) => '    ' + line)
    .join('\n')
}
function documentation(m: CatalogEntry) {
  return (
    [
      '# ' + m.id + ' v' + m.version,
      block(m.name + '\n' + m.description),
      '## Local installation',
      block('npm run om -- add ' + m.id + '@' + m.version + ' --project ../my-app'),
      ...(m.referenceModel
        ? [
            '## Optional 3D model',
            block(
              'npm run om -- add ' +
                m.id +
                '@' +
                m.version +
                ' --with-model --project ../my-app\nImport createModel from ./model. Call model.update(controller.state) after each step and model.dispose() during teardown.',
            ),
          ]
        : []),
      '## Integration example',
      block(m.example),
      '## API',
      block(m.api.join('\n')),
      '## Parameters',
      block(JSON.stringify(m.parameters, null, 2)),
      '## Lifecycle',
      block(m.lifecycle),
      '## Controls and events',
      block(
        JSON.stringify(
          { controls: m.controls, inputs: m.inputs, events: m.events, outputs: m.outputs },
          null,
          2,
        ),
      ),
      '## Compatibility',
      block(m.compatibility),
      block(
        JSON.stringify(
          {
            dependencies: m.dependencies,
            peers: m.peers,
            conflicts: m.conflicts ?? [],
            devices: m.devices,
            backends: m.backends,
            runtime: m.runtime,
          },
          null,
          2,
        ),
      ),
      '## Limitations',
      block(m.limitations.join('\n')),
      '## Source and evidence',
      block([m.source, m.demo, m.tests, 'Maturity: ' + m.status].join('\n')),
      '## Attribution',
      block(
        JSON.stringify(
          { author: m.author, contributors: m.contributors, license: m.license, assets: m.assets },
          null,
          2,
        ),
      ),
    ].join('\n\n') + '\n'
  )
}

const root = process.cwd()
const manifests = discover(root)
if (!manifests.length) throw new Error('No modules discovered')
validateImports(root, manifests)
const catalog = manifests.map((m) => asEntry(root, m))

const outDir = 'apps/website/public/registry'
function write(path: string, value: string) {
  const parts = (outDir + '/' + path).split('/')
  const leaf = parts.pop()!
  let dir = root
  for (const part of parts) {
    dir = join(dir, part)
    const stat = lstatSync(dir, { throwIfNoEntry: false })
    if (!stat) mkdirSync(dir)
    else if (!stat.isDirectory()) throw new Error('Unexpected directory link or file at ' + dir)
  }
  const dest = join(dir, leaf)
  const stat = lstatSync(dest, { throwIfNoEntry: false })
  if (stat && (!stat.isFile() || stat.nlink > 1)) throw new Error('Unexpected file link at ' + dest)
  writeFileSync(dest, value)
}
function json(path: string, value: unknown) {
  write(path, JSON.stringify(value, null, 2) + '\n')
}

write('schema.json', readFileSync(join(root, 'packages/module-schema/schema.json'), 'utf8'))
json(
  'dependencies.json',
  Object.fromEntries(
    manifests.map(({ id, version, dependencies, peers, conflicts, runtime, referenceModel }) => [
      id,
      { version, dependencies, peers, conflicts: conflicts ?? [], runtime, referenceModel },
    ]),
  ),
)
for (const [index, m] of catalog.entries()) {
  json(m.id + '/manifest.json', manifests[index])
  write(m.id + '/index.ts', readFileSync(join(root, m.source, 'index.ts'), 'utf8'))
  if (m.referenceModel) write(m.id + '/model.ts', readFileSync(join(root, m.source, 'model.ts'), 'utf8'))
  write(m.id + '/example.ts', m.example)
  write(m.id + '/README.md', documentation(m))
}
const revisions = allHistories(root, manifests)
let head: string | null = null
if (existsSync(join(root, '.git'))) {
  const changes = execFileSync(
    'git',
    [
      '-c',
      'core.fsmonitor=false',
      'status',
      '--porcelain',
      '--',
      'package.json',
      'package-lock.json',
      'modules',
      'packages/core',
      'LICENSE',
    ],
    { encoding: 'utf8' },
  )
  if (!changes.trim()) head = resolveRevision(root, 'HEAD')
}
json('history.json', { head, revisions })
useEvidence(catalog)
json('index.json', catalog)
console.log(`Validated ${catalog.length} manifests and generated registry + docs in ${outDir}`)
