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
  await page.goto('./#/module/forklift')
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

test('places a pallet manually and requires withdrawal before awarding delivery', async ({ page }) => {
  test.setTimeout(100000)
  const { step, issues, button } = await open(page)
  const canvas = page.frameLocator('iframe').locator('canvas')
  await canvas.click()
  const hold = async (key: string, n: number) => {
    await page.keyboard.down(key)
    const result = await step(n)
    await page.keyboard.up(key)
    return result
  }
  expect(await hold('w', 30)).toMatchObject({ task: 'Shelf A3', stage: 'lift', load: '' })
  await hold('e', 3)
  expect(await step(6)).toMatchObject({ load: '01' })
  expect(await hold('w', 50)).toMatchObject({ stage: 'raise' })
  expect(await hold('e', 26)).toMatchObject({ height: 1.79, stage: 'approach' })
  await hold('w', 30)
  expect(await hold('t', 16)).toMatchObject({ stage: 'lower', reach: 0.78 })
  expect(await hold('q', 19)).toMatchObject({ stage: 'clear', load: '', delivered: false, caseY: 1.47 })
  await hold('g', 16)
  await hold('s', 15)
  expect(await step(7)).toMatchObject({ delivered: true, caseY: 1.47, replay: 'idle' })
  for (const view of ['Side', 'Forks', 'Above', 'Follow']) {
    await button('Camera').click()
    expect(await step(2)).toMatchObject({ view })
  }
  await page.getByLabel('Reset simulation').click()
  expect(await step(4)).toMatchObject({ delivered: false, height: 0.15, caseZ: 0.35 })
  expect(issues).toEqual([])
})

test('switches jobs, stacks a crate, and takes over a top rack delivery', async ({ page }) => {
  test.setTimeout(100000)
  const { step, issues } = await open(page)
  const play = page.getByRole('button', { name: 'Play task', exact: true })
  const task = page.getByLabel('Task', { exact: true }).first()
  await task.selectOption('Stack crates')
  await step(3)
  await play.click()
  expect(await step(185)).toMatchObject({
    task: 'Stack crates',
    delivered: true,
    caseY: 1.1,
    replay: 'done',
  })
  await task.selectOption('Top shelf A4')
  expect(await step(3)).toMatchObject({ stage: 'space', spread: 1.08, delivered: false })
  await play.click()
  expect(await step(45)).toMatchObject({ spread: 0.66, load: '03', replay: 'running' })
  await page.frameLocator('iframe').locator('canvas').focus()
  await page.keyboard.down('r')
  const manual = await step(6)
  await page.keyboard.up('r')
  expect(manual.replay).toBe('idle')
  expect(manual.tilt).toBeGreaterThan(3)
  await page.getByRole('checkbox', { name: 'Precision stops' }).uncheck()
  expect(await step(2)).toMatchObject({ assist: false })
  expect(issues).toEqual([])
})

test.describe('mobile truck', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  test('holds two independent controls, cancels and remaps the hydraulic buttons', async ({ page }) => {
    const { step, button, issues } = await open(page)
    const view = page.frameLocator('iframe')
    await view.locator('canvas').scrollIntoViewIfNeeded()
    const plus = button('Increase')
    await expect(plus).toHaveCSS('user-select', 'none')
    const stick = (await view.locator('#stick').boundingBox())!
    const pad = (await plus.boundingBox())!
    expect(Math.min(pad.width, pad.height)).toBeGreaterThanOrEqual(44)
    expect(stick.x + stick.width).toBeLessThan(pad.x)
    const session = await page.context().newCDPSession(page)
    const drive = { x: stick.x + stick.width / 2, y: stick.y + 8, id: 1 }
    const lift = { x: pad.x + pad.width / 2, y: pad.y + pad.height / 2, id: 2 }
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [drive, lift] })
    const moving = await step(8)
    expect(moving.z).toBeLessThan(3.4)
    expect(moving.height).toBeGreaterThan(0.42)
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    const stopped = await step(12)
    expect(stopped.speed).toBe(0)
    await button('Reach').tap()
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [lift] })
    const extended = await step(8)
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    expect(extended.height).toBe(stopped.height)
    expect(extended.reach).toBeGreaterThan(0.14)
    expect(await plus.evaluate(() => window.getSelection()?.toString())).toBe('')
    expect(issues).toEqual([])
  })
})
