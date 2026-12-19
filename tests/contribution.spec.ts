import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, test } from '@playwright/test'

const root = resolve(import.meta.dirname, '..')
const id = 'rotation-fixture'
const site = 'https://example.invalid/fixture-project/'

/** Build the real site with a single CLI-generated module in a temporary repository.
 * The fixture inherits tooling from its parent workspace, with no package downloads. */
function buildFixture(fork: string) {
  for (const source of [
    'package.json',
    'tsconfig.json',
    'vite.config.ts',
    'vitest.config.ts',
    'packages/module-schema',
    'packages/cli/history.ts',
    'apps/playground/host.ts',
    'apps/playground/types.ts',
    'apps/playground/supported.ts',
    'apps/website/public/mark.svg',
  ])
    cpSync(join(root, source), join(fork, source), { recursive: true })
  for (const file of readdirSync(join(root, 'apps/website'), { withFileTypes: true })) {
    if (!file.isFile() || !/\.(tsx?|css|html)$/.test(file.name)) continue
    const path = join('apps/website', file.name)
    cpSync(join(root, path), join(fork, path))
  }
  function node(...args: string[]) {
    execFileSync(process.execPath, args, { cwd: fork, stdio: 'pipe', windowsHide: true })
  }
  node(
    '--import',
    'tsx',
    join(root, 'packages/cli/index.ts'),
    'create-module',
    id,
    '--author',
    'fixture-user',
  )
  node('--import', 'tsx', join(root, 'scripts/registry.ts'))
  node(join(root, 'node_modules/typescript/bin/tsc'), '--noEmit')
  node(join(root, 'node_modules/vitest/vitest.mjs'), 'run', 'modules/utility/' + id)
  node(join(root, 'node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'error')
}

test('an isolated generated contribution is discoverable, playable and configurable', async ({
  page,
}, testInfo) => {
  test.setTimeout(60000)
  const temp = join(root, '.tmp')
  mkdirSync(temp, { recursive: true })
  const fork = mkdtempSync(join(temp, 'contribution-'))
  try {
    buildFixture(fork)
    const dist = join(fork, 'dist')
    const catalog = JSON.parse(readFileSync(join(dist, 'registry/index.json'), 'utf8'))
    expect(catalog).toHaveLength(1)
    expect(JSON.parse(readFileSync(join(dist, 'registry/history.json'), 'utf8'))).toEqual({
      head: null,
      revisions: { [id]: [] },
    })
    expect(catalog[0]).toMatchObject({ id, author: 'fixture-user', verification: 'unverified' })
    expect(readFileSync(join(dist, 'registry', id, 'README.md'), 'utf8')).toContain('Rotation speed')

    const issues: string[] = []
    page.on('pageerror', (e) => issues.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') issues.push(m.text())
    })
    // Serve only these build products, including modules loaded by the sandboxed frame.
    const files = new Map(
      readdirSync(dist, { recursive: true, encoding: 'utf8' }).map((path) => [
        site + path.replaceAll('\\', '/'),
        join(dist, path),
      ]),
    )
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      url.search = ''
      const path = files.get(url.href)
      if (!path) {
        issues.push('Unexpected request ' + url.href)
        return route.abort()
      }
      return route.fulfill({ path, headers: { 'Access-Control-Allow-Origin': '*' } })
    })
    await page.goto(site + 'demo.html?module=' + id + '&capture=1')
    await expect(page.locator('canvas')).toHaveAttribute('data-ready', 'true')
    const thumbnail = testInfo.outputPath('template.jpg')
    const image = await page.screenshot({ type: 'jpeg', path: thumbnail })
    expect(image.length).toBeGreaterThan(5000)
    files.set(site + 'thumbnails/' + id + '.jpg', thumbnail)

    await page.goto(site + 'index.html')
    await page.getByRole('link', { name: /Rotation Fixture/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Rotation Fixture' })).toBeVisible()
    const canvas = page.frameLocator('iframe').locator('canvas')
    await expect(canvas).toHaveAttribute('data-ready', 'true')
    async function state() {
      return JSON.parse((await canvas.getAttribute('data-stats')) ?? '{}')
    }
    await expect.poll(async () => (await state()).angle).toBeGreaterThan(0)
    await canvas.click()
    await expect.poll(async () => (await state()).paused).toBe(true)
    const angle = (await state()).angle
    await page.getByRole('slider', { name: 'Rotation speed' }).press('Home')
    await expect.poll(async () => (await state()).speed).toBe(-6)
    expect((await state()).angle).toBe(angle)
    await canvas.press('Space')
    await expect.poll(async () => (await state()).angle).toBeLessThan(angle)
    await canvas.click()
    await expect.poll(async () => (await state()).paused).toBe(true)
    await page.getByRole('button', { name: 'Reset defaults' }).click()
    await expect.poll(async () => (await state()).speed).toBe(1)
    await page.getByRole('button', { name: 'Reset simulation' }).click()
    await expect.poll(async () => (await state()).paused).toBe(false)
    expect((await state()).angle).toBeGreaterThanOrEqual(0)
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(issues).toEqual([])
  } finally {
    rmSync(fork, { recursive: true, force: true, maxRetries: 3 })
  }
})
