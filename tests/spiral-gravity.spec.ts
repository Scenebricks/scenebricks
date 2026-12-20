import { expect, test, type Page } from '@playwright/test'

async function openSpiral(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.clock.install()
  await page.goto('./demo.html?module=spiral-gravity')
  const canvas = page.locator('canvas[data-ready][data-stats]')
  await expect(canvas).toBeVisible()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 2000)))
  const stats = async () => JSON.parse((await canvas.getAttribute('data-stats'))!)
  const frames = async (n: number) => {
    for (let i = 0; i < n; i++) await page.clock.fastForward(100)
  }
  return { stats, errors, frames }
}

test('Spiral Gravity rolls through two turns with ceiling jumps and hands over to a runner going back', async ({
  page,
}) => {
  test.setTimeout(65_000)
  await page.setViewportSize({ width: 680, height: 400 })
  const { stats, errors, frames } = await openSpiral(page)
  await page.getByRole('button', { name: 'Run spiral' }).click()
  await frames(35)
  const first = await stats()
  expect(first).toMatchObject({
    view: 'follow',
    inverted: true,
    replay: 'running',
    jumps: 1,
    grounded: false,
  })
  expect(first.gravityY).toBeGreaterThan(18)
  expect(first.orientation).toBeLessThan(-0.8)
  await page.getByRole('button', { name: 'Side view' }).click()
  await frames(49)
  expect(await stats()).toMatchObject({
    view: 'side',
    orientation: 1,
    inverted: true,
    jumps: 2,
    landings: 1,
  })
  await frames(43)
  const end = await stats()
  expect(end).toMatchObject({
    replay: 'done',
    angle: 720,
    grounded: true,
    inverted: false,
    jumps: 2,
    landings: 2,
  })
  await page.keyboard.down('s')
  await frames(9)
  await page.keyboard.up('s')
  expect(await stats()).toMatchObject({ replay: 'idle' })
  expect((await stats()).distance).toBeLessThan(end.distance - 2)
  expect(errors).toEqual([])
})

test.describe('Spiral Gravity touch and reduced motion', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 354, height: 318 },
    reducedMotion: 'reduce',
  })
  test('keeps a fixed horizon by default and lets a tap take over for a manual inverted jump', async ({
    page,
  }) => {
    const { stats, frames, errors } = await openSpiral(page)
    expect(await stats()).toMatchObject({ view: 'side', orientation: 1 })
    await page.getByRole('button', { name: 'Run spiral' }).tap()
    await frames(30)
    await page.getByRole('button', { name: 'Jump', exact: true }).tap()
    await frames(1)
    expect(await stats()).toMatchObject({
      view: 'side',
      orientation: 1,
      inverted: true,
      replay: 'idle',
      jumps: 1,
      grounded: false,
    })
    await frames(11)
    expect(await stats()).toMatchObject({ inverted: true, landings: 1, grounded: true })
    expect(errors).toEqual([])
  })
})
