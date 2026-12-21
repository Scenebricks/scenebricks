import { execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { discover } from '../packages/module-schema/catalog'
import { validateImports } from '../scripts/imports'
import { validateManifest } from '../packages/module-schema/validate'
import { install, lockName, sourcePath } from '../packages/cli/install'
import { scaffold } from '../packages/cli/scaffold'
import base from '../modules/movement/third-person/manifest.json'
import jump from '../modules/movement/double-jump/manifest.json'

const root = resolve(import.meta.dirname, '..')
const catalog = [validateManifest(base), validateManifest(jump)]
const controllerPath = sourcePath + '/modules/movement/third-person/index.ts'
const workdirs: string[] = []
function temp() {
  const path = mkdtempSync(join(tmpdir(), 'om-cli-'))
  workdirs.push(path)
  return path
}

afterEach(() => {
  for (const path of workdirs.splice(0)) rmSync(path, { recursive: true, force: true, maxRetries: 3 })
})

function om(...args: string[]) {
  return execFileSync(process.execPath, ['--import', 'tsx', 'packages/cli/index.ts', ...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: 'pipe',
    windowsHide: true,
  })
}
function read(project: string, path: string) {
  return readFileSync(join(project, path), 'utf8')
}
const opts = { log: () => {} }
const checking = { ...opts, checking: true }

it('keeps the rig optional, locks upgrades and rejects changed, missing or coupled models', () => {
  const fork = temp(),
    app = temp()
  const id = 'little-bike',
    dir = 'modules/vehicles/' + id
  for (const file of ['LICENSE', 'package.json']) cpSync(join(root, file), join(fork, file))
  scaffold(root, fork, id, 'vehicles', 'test-builder').apply(opts.log, false)
  const m = JSON.parse(read(fork, dir + '/manifest.json'))
  writeFileSync(join(fork, dir, 'manifest.json'), JSON.stringify({ ...m, referenceModel: true }))
  expect(() => discover(fork)).toThrow(/model.ts/)
  const model = dir + '/model.ts'
  writeFileSync(
    join(fork, model),
    "import {Group} from 'three'\nexport const createModel = () => new Group()",
  )
  const entries = discover(fork)
  validateImports(fork, entries)
  install(fork, app, entries, [id], opts)
  const path = join(app, sourcePath, model)
  expect(existsSync(path)).toBe(false)
  const option = { ...opts, withModel: true }
  install(fork, app, entries, [id], { ...option, dryRun: true })
  expect(existsSync(path)).toBe(false)
  install(fork, app, entries, [id], option)
  expect(readFileSync(path, 'utf8')).toBe(read(fork, model))
  install(fork, app, entries, [id], opts)
  const lock = JSON.parse(read(app, lockName))
  expect(lock.models).toEqual([id])
  expect(lock.files[sourcePath + '/' + model]).toBeTruthy()
  writeFileSync(path, 'personal changes')
  expect(() => install(fork, app, entries, [id], option)).toThrow(/modified/)
  expect(readFileSync(path, 'utf8')).toBe('personal changes')
  writeFileSync(join(app, lockName), JSON.stringify({ ...lock, models: ['../other'] }))
  expect(() => install(fork, app, entries, [], checking)).toThrow(/Unexpected reference models/)
  writeFileSync(join(fork, dir, 'index.ts'), "export {createModel} from './model'")
  expect(() => validateImports(fork, entries)).toThrow(/outside the installed files/)
  expect(() => install(root, temp(), catalog, ['double-jump'], option)).toThrow(/No reference model/)
})

it('installs a pinned controller into a clean external folder and runs it with no catalog or React', () => {
  const app = temp()
  const destination = ['--project', app]
  expect(om('init', ...destination, '--dry-run')).toContain('create package.json')
  expect(existsSync(join(app, 'package.json'))).toBe(false)
  om('init', ...destination)
  const spec = base.id + '@' + base.version
  expect(om('add', spec, ...destination)).toContain('create ' + controllerPath)
  expect(om('add', spec, ...destination)).toContain('Already up to date')
  const lock = JSON.parse(read(app, lockName))
  expect(lock.modules[0]).toMatchObject({ id: base.id, version: base.version })
  expect(Object.keys(lock.peers).sort()).toEqual(['@dimforge/rapier3d-compat', '@types/three', 'three'])
  expect(existsSync(join(app, sourcePath, 'apps'))).toBe(false)
  expect(() => install(root, app, catalog, [], checking)).toThrow(/npm install/)
  // Materialize workspace-pinned packages offline without running any install scripts.
  for (const name of Object.keys(lock.peers)) {
    cpSync(join(root, 'node_modules', name), join(app, 'node_modules', name), { recursive: true })
  }
  expect(om('check', ...destination)).toContain('Verified 1 locked')
  const example = join(app, 'verify.ts')
  writeFileSync(
    example,
    `
    import { createController } from './${controllerPath}'
    const actor = await createController({
      spawn:{x:0,y:0,z:0},
      boxes:[{center:{x:0,y:-0.5,z:0},size:{x:40,y:1,z:40}}]
    })
    let peak = 0
    for (let i=0;i<60;i++) {
      actor.advance(1/60,{jump:i===0,sprint:true,z:-1})
      peak = Math.max(actor.state.position.y,peak)
    }
    if(actor.state.position.z >= -6 || peak < 1.3 || !actor.state.grounded) throw new Error('Motion failed')
    actor.dispose()
  `,
  )
  execFileSync(process.execPath, ['--import', 'tsx', example], { cwd: root, windowsHide: true })
  writeFileSync(join(app, 'node_modules/three/package.json'), JSON.stringify({ version: '0.115.0' }))
  expect(() => install(root, app, catalog, [], checking)).toThrow(/Incompatible three/)
})

it('extends an existing Three.js project with an exported preset and preserves user fields', () => {
  const app = temp()
  const pkg = {
    name: 'existing',
    dependencies: { three: '^0.187.0' },
    scripts: { start: 'vite' },
    private: true,
  }
  writeFileSync(join(app, 'package.json'), JSON.stringify(pkg))
  const config = {
    schemaVersion: 1,
    modules: catalog.map((m) => ({
      id: m.id,
      version: m.version,
      parameters: m.id === 'third-person' ? { runSpeed: 8 } : {},
    })),
  }
  const path = join(app, 'export.json')
  writeFileSync(path, JSON.stringify(config))
  expect(om('add', '--project', app, '--config', path)).toContain('update package.json')
  expect(JSON.parse(read(app, 'package.json'))).toMatchObject(pkg)
  const locked = JSON.parse(read(app, lockName))
  expect(locked.modules[0].parameters.runSpeed).toBe(8)
  expect(locked.modules[1].id).toBe('double-jump')
  expect(existsSync(join(app, sourcePath, 'modules/movement/double-jump/demo.ts'))).toBe(false)
  config.modules[0].parameters.runSpeed = 9
  expect(() => install(root, app, catalog, [], { ...opts, config })).toThrow(/settings/)
  expect(JSON.parse(read(app, lockName))).toEqual(locked)
})

it('reconstructs a five-module preset outside the repo using the consumer template', () => {
  const app = temp()
  const all = discover(root)
  const ids = ['third-person', 'double-jump', 'rope-swing', 'wall-climb', 'swimming']
  const modules = ids.map((id) => ({
    id,
    version: all.find((m) => m.id === id)!.version,
    parameters: id === 'third-person' ? { runSpeed: 7 } : {},
  }))
  install(root, app, all, [], { ...opts, config: { schemaVersion: 1, modules } })
  for (const name of ['three', '@dimforge/rapier3d-compat']) {
    cpSync(join(root, 'node_modules', name), join(app, 'node_modules', name), { recursive: true })
  }
  cpSync(join(root, 'templates/playground.ts'), join(app, 'src/playground.ts'))
  const example = join(app, 'replay.ts')
  writeFileSync(
    example,
    `
    import { createPlayer } from './src/playground.ts'
    import lock from './open-mechanics.lock.json' with {type:'json'}
    const player = await createPlayer({
      spawn:{x:0,y:0,z:0}, boxes:[{center:{x:0,y:-.5,z:0},size:{x:40,y:1,z:40}}]
    },lock.modules)
    for(let i=0;i<60;i++)player.advance(1/60,{z:-1})
    if(Math.abs(player.state.velocity.z+7)>0.1)throw Error('Run speed mismatch')
    const jumps:number[]=[]
    player.on(e=>{if(e.type==='jump')jumps.push(e.count)})
    for(let i=0;i<60;i++)player.advance(1/60,{jump:i===0||i===22})
    if(jumps.join()!=='1,2')throw Error('Extension mismatch')
    player.dispose()
  `,
  )
  execFileSync(process.execPath, ['--import', 'tsx', example], { cwd: root, windowsHide: true })
})

it('resolves transitives automatically and refuses modified, stale or conflicting source before writing', () => {
  const app = temp()
  install(root, app, catalog, ['double-jump'], opts)
  expect(JSON.parse(read(app, lockName)).modules.map((m: { id: string }) => m.id)).toEqual([
    'third-person',
    'double-jump',
  ])
  const before = read(app, lockName)
  writeFileSync(join(app, controllerPath), '// custom code')
  expect(() => install(root, app, catalog, ['double-jump'], opts)).toThrow(/modified/)
  expect(read(app, controllerPath)).toBe('// custom code')
  expect(read(app, lockName)).toBe(before)
  const existing = temp()
  mkdirSync(join(existing, sourcePath, 'modules/movement/third-person'), { recursive: true })
  writeFileSync(join(existing, controllerPath), '// preexisting')
  expect(() => install(root, existing, catalog, ['double-jump'], opts)).toThrow(/different content/)
  expect(existsSync(join(existing, sourcePath, 'LICENSE'))).toBe(false)
  expect(existsSync(join(existing, lockName))).toBe(false)
})

it('rejects incompatible package declarations, npm lock versions and linked destination folders', () => {
  const app = temp()
  writeFileSync(join(app, 'package.json'), JSON.stringify({ dependencies: { three: '0.150.0' } }))
  expect(() => install(root, app, catalog, ['double-jump'], opts)).toThrow(/Incompatible three/)
  writeFileSync(join(app, 'package.json'), '{}')
  writeFileSync(
    join(app, 'package-lock.json'),
    JSON.stringify({ packages: { 'node_modules/three': { version: '0.92.0' } } }),
  )
  expect(() => install(root, app, catalog, ['third-person'], opts)).toThrow(/Incompatible three/)
  writeFileSync(join(app, 'package-lock.json'), '{}')
  const other = temp()
  symlinkSync(other, join(app, 'src'), process.platform === 'win32' ? 'junction' : 'dir')
  expect(() => install(root, app, catalog, ['third-person'], opts)).toThrow(/linked/)
  expect(existsSync(join(other, 'open-mechanics'))).toBe(false)
})

it('scaffolds once, validates the manifest and includes only standalone sources in consumers', () => {
  const fork = temp()
  for (const file of ['LICENSE', 'package.json']) cpSync(join(root, file), join(fork, file))
  const id = 'test-rotation'
  const category = 'utility'
  om('create-module', id, '--category', category, '--project', fork, '--author', 'github-login')
  const generated = discover(fork)
  validateImports(fork, generated)
  expect(generated[0]).toMatchObject({ id, category, author: 'github-login' })
  expect(read(fork, 'modules/utility/test-rotation/demo.ts')).toContain(id)
  expect(() => scaffold(root, fork, id)).toThrow(/already exists/)
  expect(() => scaffold(root, fork, '../outside')).toThrow()
  writeFileSync(join(fork, 'modules/utility/test-rotation/LICENSE'), 'Asset notice')
  const app = temp()
  install(fork, app, generated, [id], opts)
  expect(read(app, sourcePath + '/modules/utility/test-rotation/LICENSE')).toBe('Asset notice')
  const lock = JSON.parse(read(app, lockName))
  expect(lock.peers).not.toHaveProperty('@dimforge/rapier3d-compat')
  expect(existsSync(join(app, sourcePath, 'packages/core'))).toBe(false)
  const source = join(fork, 'modules/utility/test-rotation/index.ts')
  for (const bad of [
    "import type { Component } from 'react'",
    "export * from '../../../apps/website'",
    "void import('./demo')",
    "export {value} from './missing'",
  ]) {
    writeFileSync(source, bad)
    expect(() => validateImports(fork, generated)).toThrow()
  }
  const assets = join(fork, 'modules/utility/test-rotation/assets')
  mkdirSync(assets)
  writeFileSync(join(assets, 'uncredited.png'), '')
  expect(() => discover(fork)).toThrow(/attribution/)
})
