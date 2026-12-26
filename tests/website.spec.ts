import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { CatalogEntry } from '../packages/module-schema/types'
const catalog: CatalogEntry[] = JSON.parse(readFileSync('dist/registry/index.json', 'utf8'))
const failures = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page, baseURL }) => {
  const problems: string[] = []
  failures.set(page, problems)
  page.on('pageerror', (e) => problems.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(r.url())
  })
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith(baseURL!)) return route.continue()
    problems.push('Blocked request ' + url)
    return route.abort()
  })
})
test.afterEach(async ({ page }) => expect(failures.get(page)).toEqual([]))
async function links(page: Page) {
  const hrefs = await page
    .locator('a[href]')
    .evaluateAll((nodes) => nodes.map((a) => a.getAttribute('href')!))
  for (const href of new Set(hrefs)) {
    if (href.startsWith('https://')) continue
    if (href.startsWith('#')) {
      expect([
        '#main',
        '#/',
        '#/explore',
        '#/playground',
        '#/docs',
        '#/contribute',
        '#/github',
        ...catalog.flatMap((m) => ['#/module/' + m.id, '#/module/' + m.id + '/code']),
      ]).toContain(href)
    } else {
      const result = await page.request.get(href)
      expect(result.ok(), href).toBeTruthy()
    }
  }
}
test('explore filters, keyboard search, no speculative demo loads and valid navigation', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  await page.goto('./')
  const cards = page.locator('.card')
  await expect(cards).toHaveCount(catalog.length)
  await expect(page).toHaveTitle('Explore · SceneBricks')
  await expect(page.locator('header .brand')).toHaveText('SceneBricks')
  await expect(page.locator('.card[href="#/module/motorcycle"] .credit')).toContainText(
    'SceneBricks Contributors',
  )
  await expect(page.locator('iframe')).toHaveCount(0)
  expect(requests.some((r) => r.includes('demo.html') || r.includes('three.module'))).toBeFalsy()
  await links(page)
  await page.getByRole('button', { name: 'Next feature' }).click()
  await expect(page.locator('h1')).toHaveText('Realistic Water')
  await page.getByRole('button', { name: 'Previous feature' }).click()
  await page.getByRole('button', { name: 'Water', exact: true }).click()
  await expect(cards).toHaveCount(catalog.filter((m) => m.category === 'water').length)
  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByLabel('Backend').selectOption('webgpu')
  const webgpuWater = catalog.filter((m) => m.category === 'water' && m.backends.includes('webgpu'))
  await expect(cards).toHaveCount(webgpuWater.length)
  for (const m of webgpuWater) {
    await expect(page.locator('.card[href="#/module/' + m.id + '"]')).toBeVisible()
  }
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await page.keyboard.press('/')
  await page.keyboard.type('pendulum')
  // A shared tag can describe several independent implementations.
  const swing = page.locator('.card[href="#/module/rope-swing"]')
  const climb = page.locator('.card[href="#/module/rope-climb"]')
  await expect(swing).toContainText('Grappling Hook')
  await expect(climb).toContainText('Rope Climb')
  await expect(page.locator('.card[href="#/module/skate-park"]')).toHaveCount(0)
  const matches = await cards.count()
  await page.getByRole('button', { name: 'List view' }).click()
  await expect(page.locator('.list .card')).toHaveCount(matches)
  await page.getByRole('searchbox').fill('pendulum rope-swing')
  await expect(swing).toBeVisible()
  await expect(climb).toHaveCount(0)
  await page.getByRole('link', { name: 'Documentation', exact: true }).click()
  await expect(page.locator('h1')).toHaveText('Documentation')
  await links(page)
  await page.locator('nav').getByText('Contribute').click()
  await expect(page.locator('h1')).toHaveText('Contribute a module')
  await links(page)
})
test('GitHub and contribution links follow the configured repository or stay local', async ({
  page,
}) => {
  const repo = process.env.VITE_REPOSITORY
  await page.goto('./#/github')
  const guide = page.locator('article.guide')
  const link = (name: string) => guide.getByRole('link', { name, exact: true })
  await expect(guide.getByRole('heading', { level: 1 })).toHaveText('GitHub repository')
  await expect(page.locator('header a.github')).toHaveAttribute('href', repo || '#/github')
  if (repo) {
    await expect(link('View repository')).toHaveAttribute('href', repo)
    await expect(guide).not.toContainText('local preview')
  } else {
    await expect(link('Browse modules')).toHaveAttribute('href', '#/')
    await expect(guide.locator('a[href^="https:"]')).toHaveCount(0)
  }
  await link('Contribute a module').click()
  await expect(guide.getByRole('heading', { level: 1 })).toHaveText('Contribute a module')
  if (repo) {
    const issues = new URL((await link('Good first issues').getAttribute('href'))!)
    expect(issues.origin + issues.pathname).toBe(repo + '/issues')
    expect(issues.searchParams.get('q')).toBe('is:issue is:open label:"good first issue"')
    for (const [name, path] of [
      ['Open an issue', '/issues/new/choose'],
      ['Pull requests', '/pulls'],
      ['Contribution guide', '/blob/main/CONTRIBUTING.md'],
      ['AI contribution guide', '/blob/main/docs/ai-contributions.md'],
      ['Fork the repository', '/fork'],
    ]) {
      await expect(link(name)).toHaveAttribute('href', repo + path)
    }
  } else {
    await expect(guide).toContainText('CONTRIBUTING.md')
    await expect(guide).toContainText('docs/ai-contributions.md')
    await expect(guide.locator('a[href^="https:"]')).toHaveCount(0)
  }
  await page.setViewportSize({ width: 320, height: 568 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await links(page)
})
test.describe('Explore on a narrow phone', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 568 } })

  test('category links preserve filters, history and scroll without loading demos', async ({ page }) => {
    await page.goto('./#/explore/vehicles')
    const categories = page.getByRole('group', { name: 'Module categories' })
    const vehicles = categories.getByRole('button', { name: 'Vehicles' })
    const water = categories.getByRole('button', { name: 'Water' })
    await expect(vehicles).toHaveAttribute('aria-pressed', 'true')
    const names = catalog
      .filter((m) => m.category === 'vehicles')
      .map((m) => m.name)
      .sort((a, b) => a.localeCompare(b, 'en'))
    await expect(page.locator('.card h3')).toHaveText(names)
    await expect(page.locator('.card').first()).toBeInViewport()
    for (const button of await categories.getByRole('button').all()) {
      await expect(button).toBeInViewport({ ratio: 1 })
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
    await page.getByRole('searchbox').fill('three')
    await page.getByRole('button', { name: 'Filters' }).tap()
    await page.getByLabel('Backend').selectOption('webgl2')
    const y = await page.evaluate(() => scrollY)
    await water.tap()
    await expect(page).toHaveURL(/#\/explore\/water$/)
    await expect(water).toHaveAttribute('aria-pressed', 'true')
    expect(await page.evaluate(() => scrollY)).toBe(y)
    await page.goBack()
    await expect(vehicles).toHaveAttribute('aria-pressed', 'true')
    await page.goForward()
    await expect(water).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('searchbox')).toHaveValue('three')
    await expect(page.getByLabel('Backend')).toHaveValue('webgl2')
    await categories.getByRole('button', { name: 'All modules' }).tap()
    await expect(page).toHaveURL(/#\/$/)
    await expect(page.locator('iframe')).toHaveCount(0)
  })
})
for (const m of catalog)
  test('interactive sandbox and generated controls · ' + m.id, async ({ page }, info) => {
    await page.goto('./#/module/' + m.id)
    await expect(page.locator('h1')).toHaveText(m.name)
    await expect(page.locator('iframe')).toHaveAttribute('sandbox', 'allow-scripts')
    const canvas = page.frameLocator('iframe').locator('canvas')
    await expect(canvas).toHaveAttribute('data-ready', 'true')
    await expect(canvas).toHaveAttribute('data-stats', /fps/)
    await expect(page.locator('.alert')).toHaveCount(0)
    await expect(page.locator('.param:visible')).toHaveCount(Object.keys(m.parameters).length)
    const slider = page.locator('.param:visible input[type=range]').first()
    if (await slider.count()) {
      const old = await slider.inputValue()
      await slider.press(old === (await slider.getAttribute('max')) ? 'Home' : 'End')
      await expect(slider).not.toHaveValue(old)
      await page.getByText('Reset defaults').click()
      await expect(slider).toHaveValue(old)
    }
    await page.getByLabel('Reset simulation').click()
    if (await page.getByLabel('Debug').count()) {
      await page.getByLabel('Debug').click()
      await expect(page.locator('.stats')).toContainText('fps')
      await page.getByLabel('Debug').click()
    }
    if (m.id === 'stylized-water') {
      const low = page.getByRole('checkbox', { name: 'Low detail' })
      await low.check()
      await expect(low).toBeChecked()
    }
    if (m.id === 'third-person') {
      await page.getByLabel('Character', { exact: true }).selectOption('capsule')
      await expect(canvas).toHaveAttribute('data-stats', /capsule/)
      await page.getByLabel('Character', { exact: true }).selectOption('explorer')
      await expect(canvas).toHaveAttribute('data-stats', /explorer/)
      await page.getByLabel('Fullscreen').click()
      await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBeTruthy()
      await page.getByLabel('Fullscreen').click()
      await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBeFalsy()
    }
    if (m.id === 'rope-swing') {
      await page.getByRole('button', { name: 'History', exact: true }).click()
      await expect(page.locator('details.history')).toHaveAttribute('open', '')
      const snapshots = (await (await page.request.get('./registry/history.json')).json()).revisions[
        m.id
      ]
      if (snapshots.length) {
        await page.getByLabel('Choose a revision').selectOption(String(snapshots.length - 1))
        await expect(page.locator('.history pre').first()).toContainText(
          '--revision ' + snapshots.at(-1).commit,
        )
      }
    }
    await page.getByRole('button', { name: 'Source code' }).click()
    await expect(page.locator('.reference section pre')).toHaveText(
      readFileSync(m.source + '/index.ts', 'utf8'),
    )
    await links(page)
    await page.evaluate(() => scrollTo(0, 0))
    await expect(page.locator('.alert')).toHaveCount(0)
    const shot = await canvas.screenshot({ path: info.outputPath(m.id + '.jpg'), type: 'jpeg' })
    expect(shot.length).toBeGreaterThan(5000)
  })
test.describe('skateboard on a narrow phone', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 568 } })

  test('replays real inputs and hands control back on touch', async ({ page: phone }) => {
    await phone.goto('./#/module/skateboard')
    const demo = phone.frameLocator('iframe')
    const canvas = demo.locator('canvas[data-ready]')
    await expect(canvas).toBeVisible()
    const play = phone.getByRole('button', { name: 'Play ollie', exact: true })
    const stop = phone.getByRole('button', { name: 'Stop preview', exact: true })
    await canvas.evaluate((node) => {
      const phases = new Set<string>()
      new MutationObserver(() => {
        const stats = JSON.parse(node.getAttribute('data-stats')!)
        if (stats.replay === 'running') phases.add(stats.phase)
        node.setAttribute('data-seen', [...phases].join(' '))
      }).observe(node, { attributeFilter: ['data-stats'] })
    })
    await play.tap()
    await expect(stop).toBeVisible()
    expect(await phone.locator('.bar').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await expect(canvas).toHaveAttribute('data-stats', /"replay":"done"/, { timeout: 23000 })
    await expect(canvas).toHaveAttribute('data-seen', /push.*load.*pop.*float.*descend.*land/)
    await expect(canvas).toHaveAttribute('data-stats', /"speed":0,/)
    await play.tap()
    await stop.tap()
    await expect(canvas).toHaveAttribute('data-stats', /"replay":"idle".*"z":0,/)
    await play.tap()
    await expect(stop).toBeVisible()
    await demo.getByRole('button', { name: 'Ollie', exact: true }).tap()
    await expect(canvas).toHaveAttribute('data-stats', /"replay":"idle".*"mode":"air"/)
    await expect(play).toBeVisible()
  })
})

test('playground toggles, preset round trip, conflict reporting and live movement configuration', async ({
  page,
}) => {
  await page.goto('./#/playground')
  const canvas = page.frameLocator('iframe').locator('canvas')
  await expect(canvas).toHaveAttribute('data-stats', /idle/)
  const checkbox = page.getByRole('checkbox', { name: 'Enable Double Jump' })
  await checkbox.uncheck()
  await page.locator('summary').first().click()
  const run = page.getByRole('slider', { name: 'Run speed', exact: true })
  await run.press('Home')
  await canvas.click()
  await page.keyboard.down('w')
  await expect(canvas).toHaveAttribute('data-stats', /"speed":1[,}]/)
  await page.keyboard.up('w')
  const download = page.waitForEvent('download')
  await page.getByText('Export preset').click()
  const data = JSON.parse(readFileSync(await (await download).path(), 'utf8'))
  expect(data.modules).toHaveLength(4)
  const history = await (await page.request.get('./registry/history.json')).json()
  if (history.head) expect(data.revision).toBe(history.head)
  expect(data.modules[0]).toMatchObject({
    version: catalog.find((m) => m.id === 'third-person')!.version,
    parameters: { runSpeed: 1 },
  })
  await checkbox.check()
  await page.getByText('Reset defaults').click()
  const load = async (value: unknown) =>
    page.locator('input[type=file]').setInputFiles({
      name: 'demo.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(value)),
    })
  await load(data)
  await expect(checkbox).not.toBeChecked()
  await expect(run).toHaveValue('1')
  data.modules.shift()
  await load(data)
  await expect(page.getByRole('alert')).toContainText('requires third-person')
})
test('mobile layout keeps controls accessible and contained', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await page.getByRole('button', { name: 'Navigation menu' }).click()
  await expect(page.getByRole('link', { name: 'Documentation' })).toBeVisible()
  await page.getByRole('button', { name: 'Navigation menu' }).click()
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  expect(await fits()).toBeTruthy()
  await page.getByRole('link', { name: 'Play demo' }).click()
  await expect(page.frameLocator('iframe').locator('canvas')).toHaveAttribute('data-ready', 'true')
  expect(await fits()).toBeTruthy()
})
