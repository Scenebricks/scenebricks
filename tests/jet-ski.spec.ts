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
  await page.goto('./#/module/jet-ski')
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
  return { step, button, issues, canvas }
}

test('lagoon ride jumps a gate, recovers the rider and yields to manual control', async ({ page }) => {
  test.setTimeout(95000)
  const { step, button, issues, canvas } = await open(page)
  const ride = page.getByRole('button', { name: 'Ride course', exact: true })
  await ride.click()
  expect(await step(20)).toMatchObject({ jumps: 1, mode: 'air', replay: 'running' })
  expect(await step(76)).toMatchObject({ landings: 1, mode: 'swim', falls: 1 })
  expect(await step(151)).toMatchObject({ gates: 9, mode: 'ride', replay: 'done' })
  await button('Camera').click()
  expect(await step(2)).toMatchObject({ view: 'Side' })
  await ride.click()
  await step(12)
  await canvas.focus()
  await page.keyboard.down('d')
  const takeover = await step(11)
  await page.keyboard.up('d')
  expect(takeover).toMatchObject({ replay: 'idle', gates: 0 })
  expect(takeover.heading).toBeLessThan(-0.25)
  await page.getByLabel('Reset simulation').click()
  expect(await step(2)).toMatchObject({
    mode: 'ride',
    view: 'Chase',
    jumps: 0,
    gates: 0,
    falls: 0,
    speed: 0,
  })
  expect(issues).toEqual([])
})

test.describe('Jet Ski on a phone', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  test('a spill releases the rider and holding Return swims back', async ({ page }) => {
    const { button, step, issues } = await open(page)
    await button('Bail').tap()
    expect(await step(12)).toMatchObject({ mode: 'swim', falls: 1 })
    const back = button('Return')
    const b = (await back.boundingBox())!
    expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44)
    await expect(back).toHaveCSS('user-select', 'none')
    const session = await page.context().newCDPSession(page)
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 }],
    })
    expect(await step(15)).toMatchObject({ mode: 'ride', falls: 1 })
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(button('Bail')).toBeVisible()
    expect(issues).toEqual([])
  })
})
