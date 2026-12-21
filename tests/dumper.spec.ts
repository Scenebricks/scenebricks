import { expect, test, type Page } from '@playwright/test'

async function open(page: Page) {
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') issues.push(msg.text())
  })
  page.on('response', (res) => {
    if (res.status() >= 400) issues.push(res.url())
  })
  await page.clock.install()
  await page.goto('./#/module/dumper')
  const view = page.frameLocator('iframe')
  const canvas = view.locator('canvas[data-ready][data-stats]')
  await expect(canvas).toBeVisible()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1500)))
  const stats = async () => JSON.parse((await canvas.getAttribute('data-stats'))!)
  const button = (name: string) => view.getByRole('button', { name, exact: true })
  const step = async (n: number) => {
    for (let i = 0; i < n; i++) await page.clock.fastForward(100)
    return stats()
  }
  return { step, button, issues, stats }
}

test('the excavator transfers its own load to the moving dumper, which delivers it and resets', async ({
  page,
}) => {
  test.setTimeout(90000)
  const { step, button, issues } = await open(page)
  await page.getByRole('button', { name: 'Play task', exact: true }).click()
  expect(await step(98)).toMatchObject({
    task: 'Load and haul',
    onboard: 12,
    phase: 'drive',
    replay: 'running',
  })
  const result = await step(150)
  expect(result).toMatchObject({ onboard: 0, tip: 0, gate: 0, replay: 'done', complete: true })
  expect(result.delivered).toBeGreaterThanOrEqual(10)
  for (const view of ['Side', 'Bed', 'Above', 'Follow']) {
    await button('Camera').click()
    expect(await step(1)).toMatchObject({ view })
  }
  await page.getByLabel('Reset simulation').click()
  expect(await step(4)).toMatchObject({
    onboard: 0,
    delivered: 0,
    complete: false,
    z: 0,
    view: 'Follow',
  })
  expect(issues).toEqual([])
})
test('reverse to the stop, tip and lower manually, then override guided steering', async ({ page }) => {
  test.setTimeout(90000)
  const { step, issues } = await open(page)
  const route = page.getByLabel('Route', { exact: true }).first()
  const canvas = page.frameLocator('iframe').locator('canvas')
  await route.selectOption('Reverse tip')
  expect(await step(4)).toMatchObject({ onboard: 76 })
  await canvas.click()
  const hold = async (key: string, count: number) => {
    await page.keyboard.down(key)
    const result = await step(count)
    await page.keyboard.up(key)
    return result
  }

  expect(await hold('s', 80)).toMatchObject({ atStop: true, onboard: 76 })
  const tipped = await hold('e', 56)
  expect(tipped.tip).toBe(59)
  expect(tipped.gate).toBeGreaterThan(90)
  const end = await hold('q', 44)
  expect(end).toMatchObject({ complete: true, tip: 0, gate: 0, replay: 'idle' })
  expect(end.delivered).toBeGreaterThanOrEqual(61)
  await route.selectOption('Quarry bend')
  await step(3)
  await page.getByRole('button', { name: 'Play task', exact: true }).click()
  const moving = await step(24)
  expect(moving.speed).toBeGreaterThan(2)
  await canvas.focus()
  expect(await hold('Space', 14)).toMatchObject({ speed: 0, replay: 'idle' })
  expect(issues).toEqual([])
})
test.describe('touch dumper', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })

  test('taps run one operation at a time and touch cancellation stops the lift', async ({ page }) => {
    test.setTimeout(90000)
    const { step, button, issues } = await open(page)
    await button('Load truck').tap()
    expect(await step(107)).toMatchObject({ onboard: 12, command: 'Drive', speed: 0 })
    await button('Drive').tap()
    expect(await step(90)).toMatchObject({ command: 'Tip load', atStop: true, tip: 0 })
    await button('Tip load').tap()
    expect(await step(95)).toMatchObject({ complete: true, assisted: false })
    const plus = button('Raise')
    await expect(plus).toHaveCSS('user-select', 'none')
    const b = (await plus.boundingBox())!
    expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44)
    const session = await page.context().newCDPSession(page)
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 1 }],
    })
    await step(4)
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    const result = await step(7)
    expect(result.tip).toBeGreaterThan(1)
    expect((await step(8)).tip).toBe(result.tip)
    expect(await plus.evaluate(() => window.getSelection()?.toString())).toBe('')
    expect(issues).toEqual([])
  })
})
