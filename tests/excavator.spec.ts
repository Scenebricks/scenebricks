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
  await page.goto('./#/module/excavator')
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

test('manual boom and bucket control cut the mound and drop physical loads in the dumper', async ({
  page,
}) => {
  test.setTimeout(90000)
  const { step, button, stats, issues } = await open(page)
  const canvas = page.frameLocator('iframe').locator('canvas')
  await canvas.click()
  const start = await stats()
  const hold = async (key: string, count: number) => {
    await page.keyboard.down(key)
    const result = await step(count)
    await page.keyboard.up(key)
    return result
  }
  expect(await hold('f', 14)).toMatchObject({ boom: 0.47, load: 0 })
  expect(await hold('z', 14)).toMatchObject({ remaining: start.remaining - 12, load: 12 })
  await hold('r', 9)
  await hold('e', 14)
  await hold('x', 15)
  const end = await step(32)
  expect(end).toMatchObject({ load: 0, released: 12, complete: true, replay: 'idle' })
  expect(end.delivered).toBeGreaterThanOrEqual(10)
  for (const view of ['Site', 'Bucket', 'Above', 'Follow']) {
    await button('Camera').click()
    expect(await step(1)).toMatchObject({ view })
  }
  await page.getByLabel('Reset simulation').click()
  expect(await step(4)).toMatchObject({
    released: 0,
    dug: 0,
    remaining: start.remaining,
    complete: false,
  })
  await page.getByRole('checkbox', { name: 'Dig depth stop' }).uncheck()
  await step(2)
  await canvas.click()
  expect((await hold('f', 12)).boom).toBeLessThan(0.46)
  expect(issues).toEqual([])
})

test('loads two buckets, then switches targets and cancels replay on manual input', async ({ page }) => {
  test.setTimeout(90000)
  const { step, issues } = await open(page)
  const select = page.getByLabel('Task', { exact: true }).first()
  const play = page.getByRole('button', { name: 'Play task', exact: true })
  await select.selectOption('Two loads')
  await step(2)
  await play.click()
  expect(await step(80)).toMatchObject({
    task: 'Two loads',
    released: 12,
    complete: false,
    replay: 'running',
  })
  expect(await step(110)).toMatchObject({ released: 24, complete: true, replay: 'done' })
  await select.selectOption('Fill bin')
  await step(2)
  await play.click()
  expect(await step(36)).toMatchObject({ task: 'Fill bin', load: 12, replay: 'running' })
  await page.frameLocator('iframe').locator('canvas').focus()
  await page.keyboard.down('w')
  const result = await step(10)
  await page.keyboard.up('w')
  expect(result).toMatchObject({ replay: 'idle', active: false })
  expect(result.z).toBeLessThan(-0.5)
  expect(issues).toEqual([])
})

test.describe('touch excavator', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  test('queues individual steps, waits for each tap, and cancels a hydraulic hold', async ({ page }) => {
    test.setTimeout(90000)
    const { step, button, issues } = await open(page)
    for (const [name, n] of [
      ['Scoop', 34],
      ['To truck', 20],
      ['Dump', 52],
    ] as const) {
      await button(name).tap()
      expect((await step(2)).active).toBe(true)
      const result = await step(n)
      expect(result.active).toBe(false)
      if (name === 'Scoop') expect(result).toMatchObject({ load: 12, slew: 0 })
      if (name === 'To truck') expect(result).toMatchObject({ load: 12, slew: -1.57 })
      if (name === 'Dump') expect(result).toMatchObject({ load: 0, complete: true })
    }
    await button('Stick').tap()
    const plus = button('Increase')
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
    expect(result.stick).toBeGreaterThan(-1.2)
    expect((await step(8)).stick).toBe(result.stick)
    expect(await plus.evaluate(() => window.getSelection()?.toString())).toBe('')
    expect(issues).toEqual([])
  })
})
