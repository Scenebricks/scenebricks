import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'
import { allHistories, moduleHistory, resolveRevision, withSnapshot } from '../packages/cli/history'
import { scaffold } from '../packages/cli/scaffold'
import { discover } from '../packages/module-schema/catalog'

const root = resolve(import.meta.dirname, '..')
const read = (path: string) => readFileSync(path, 'utf8')
const load = (path: string) => JSON.parse(read(path))

/** Local test repository with inert fixtures only. No publication or network. */
it('lists real changes and reuses a pinned dependency tree without executing old code', () => {
  mkdirSync(join(root, '.tmp'), { recursive: true })
  const fixture = mkdtempSync(join(root, '.tmp/history-'))
  try {
    for (const file of ['packages/cli', 'packages/module-schema', 'package.json', 'LICENSE']) {
      cpSync(join(root, file), join(fixture, file), { recursive: true })
    }
    const run = (command: string, args: string[]) =>
      execFileSync(command, args, {
        cwd: fixture,
        windowsHide: true,
        stdio: 'pipe',
        encoding: 'utf8',
        env: {
          ...Object.fromEntries(
            Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('GIT_')),
          ),
          GIT_CONFIG_NOSYSTEM: '1',
          GIT_CONFIG_GLOBAL: join(fixture, 'empty-config'),
          GIT_ALLOW_PROTOCOL: '',
        },
      }).trim()
    const git = (...args: string[]) =>
      run('git', [
        '-c',
        'user.name=Fixture',
        '-c',
        'user.email=fixture@example.invalid',
        '-c',
        'core.hooksPath=empty-hooks',
        '-c',
        'core.autocrlf=false',
        ...args,
      ])
    const om = (...args: string[]) =>
      run(process.execPath, ['--import', 'tsx', 'packages/cli/index.ts', ...args])
    const module = 'test-orbit'
    const path = 'modules/utility/' + module
    const manifest = join(fixture, path, 'manifest.json')
    const source = join(fixture, path, 'index.ts')
    const core = join(fixture, 'packages/core/index.ts')
    const project = join(fixture, 'consumer')
    const installed = join(project, 'src/open-mechanics')
    const lock = join(project, 'open-mechanics.lock.json')
    const out = join(fixture, 'preset.json')
    const original = "throw new Error('Historical implementation executed')\n"
    expect(moduleHistory(fixture, module)).toEqual([])
    git('init', '--quiet', '-b', 'main')
    scaffold(root, fixture, module).apply(() => {}, false)
    scaffold(root, fixture, 'base-orbit').apply(() => {}, false)
    mkdirSync(join(fixture, 'packages/core'))
    writeFileSync(core, 'export const revision=1\n')
    const m = { ...load(manifest), runtime: true, dependencies: { 'base-orbit': '^0.1.0' } }
    writeFileSync(manifest, JSON.stringify(m))
    writeFileSync(source, original)
    git('add', 'modules', 'packages/core', 'package.json', 'LICENSE')
    git('commit', '-qm', 'A private local subject')
    const first = git('rev-parse', 'HEAD')
    git('tag', '-a', module + '@0.1.0', '-m', 'Local release subject')
    git('tag', 'private-notes')
    writeFileSync(core, 'export const revision=2\n')
    git('commit', '-qam', 'Update core')
    const second = git('rev-parse', 'HEAD')
    writeFileSync(source, 'export const current=true\n')
    writeFileSync(manifest, JSON.stringify({ ...m, version: '0.2.0' }))
    git('commit', '-qam', 'Current implementation')
    const head = git('rev-parse', 'HEAD')
    git('tag', 'v0.2.0')
    const current = discover(fixture)
    const history = allHistories(fixture, current)
    expect(history[module].map((item) => item.commit)).toEqual([head, second, first])
    expect(history[module][0]).toMatchObject({ version: '0.2.0', path, tags: ['v0.2.0'] })
    expect(history[module][1].changed).toEqual(['packages/core/index.ts'])
    expect(history[module][2].tags).toEqual(['test-orbit@0.1.0'])
    expect(JSON.stringify(history)).not.toMatch(/subject|private-notes|fixture@example/)
    expect(JSON.parse(om('history', module, '--json'))).toEqual(history[module])
    expect(resolveRevision(fixture, first.slice(0, 9))).toBe(first)
    expect(resolveRevision(fixture, 'test-orbit@0.1.0')).toBe(first)
    for (const invalid of [
      '--help',
      'HEAD:package.json',
      'HEAD~1',
      '../unsafe',
      'refs/heads/main',
      'nonexistent',
    ]) {
      expect(() => resolveRevision(fixture, invalid)).toThrow()
    }
    expect(JSON.parse(om('info', module, '--revision', first))).toMatchObject({
      version: '0.1.0',
      revision: first,
    })
    expect(() => om('add', module + '@0.2.0', '--revision', first, '--project', project)).toThrow(
      /requires/,
    )
    expect(existsSync(project)).toBe(false)
    om('add', module + '@0.1.0', '--revision', module + '@0.1.0', '--project', project)
    expect(load(lock).revision).toBe(first)
    expect(read(join(installed, path, 'index.ts'))).toBe(original)
    expect(read(join(installed, 'packages/core/index.ts'))).toContain('revision=1')
    expect(existsSync(join(installed, 'modules/utility/base-orbit/index.ts'))).toBe(true)
    expect(om('add', module, '--project', project)).toContain('Already up to date')
    expect(() => om('add', module, '--revision', second, '--project', project)).toThrow(/mismatch/)
    const preset = { schemaVersion: 1, revision: first, modules: load(lock).modules }
    writeFileSync(out, JSON.stringify(preset))
    const app = join(fixture, 'other-consumer')
    expect(() => om('add', '--config', out, '--project', app, '--revision', head)).toThrow(/mismatch/)
    om('add', '--config', out, '--project', app)
    expect(load(join(app, 'open-mechanics.lock.json'))).toEqual(load(lock))
    expect(git('rev-parse', 'HEAD')).toBe(head)
    expect(read(source)).toContain('current=true')
    let extracted = ''
    withSnapshot(fixture, first, (dir) => {
      extracted = dir
    })
    expect(existsSync(extracted)).toBe(false)
    // A Git link entry is unsafe even on platforms with symlink creation disabled.
    const object = git('rev-parse', 'HEAD:' + path + '/index.ts')
    git('update-index', '--add', '--cacheinfo', '120000,' + object + ',' + path + '/link.ts')
    git('commit', '-qm', 'Unsafe fixture')
    expect(() => withSnapshot(fixture, git('rev-parse', 'HEAD'), () => {})).toThrow(/ordinary files/)
  } finally {
    rmSync(fixture, { recursive: true, force: true, maxRetries: 3 })
  }
}, 60000)
