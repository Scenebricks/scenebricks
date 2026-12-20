import { expect, test, type Page } from '@playwright/test'

async function openGrind(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.url())
  })
  await page.goto('./#/module/rail-grind')
  const demo = page.frameLocator('iframe')
  const canvas = demo.locator('canvas[data-ready][data-stats]')
  await expect(canvas).toBeVisible()
  const stats = async () => JSON.parse((await canvas.getAttribute('data-stats'))!)
  const initial = await stats()
  expect(initial).toMatchObject({ phase: 'ride', replay: 'idle', distance: 0, bodyCount: 0 })
  const play = page.getByRole('button', { name: 'Play grind', exact: true })
  // Catch the beginning of the grind so the player can intervene before the end.
  const onRail = () =>
    expect.poll(stats, { timeout: 30_000, intervals: [75] }).toMatchObject({
      phase: 'grind',
      railId: expect.any(String),
      replay: 'running',
      bodyCount: 0,
    })
  return { demo, play, stats, onRail, initial, errors }
}

test('rides the rail to the end, then hands control to the player for a balance fall', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const { demo, play, stats, onRail, initial, errors } = await openGrind(page)
  const meter = demo.getByRole('meter', { name: 'Balance' })
  await play.click()
  await onRail()
  const entry = await stats()
  expect(entry.y).toBeGreaterThan(initial.y)
  expect(entry.speed).toBeGreaterThan(0)
  await expect(meter).toBeVisible()
  await expect(meter).toHaveAttribute('aria-valuenow', /^-?\d+$/)
  await expect.poll(stats, { timeout: 30_000 }).toMatchObject({
    replay: 'done',
    phase: 'ride',
    exit: 'end',
    bodyCount: 0,
  })
  const end = await stats()
  await expect(meter).toBeHidden()
  expect(end.distance).toBeGreaterThan(entry.distance + 1)
  expect(end.z).toBeLessThan(entry.z - 1)

  await play.click()
  await onRail()
  await page.keyboard.down('d')
  try {
    await expect.poll(stats, { intervals: [75] }).toMatchObject({
      replay: 'idle',
      phase: 'bail',
      exit: 'balance',
      fallPhase: expect.stringMatching(/^(brace|fall|down)$/),
    })
    expect((await stats()).bodyCount).toBeGreaterThan(1)
  } finally {
    await page.keyboard.up('d')
  }
  await expect.poll(stats, { timeout: 25_000 }).toMatchObject({
    phase: 'ride',
    fallPhase: 'ride',
    bodyCount: 0,
    colliders: initial.colliders,
  })
  expect(errors).toEqual([])
})

test.describe('grinding on a phone', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
  test('Ollie takes over mid-grind and pops off the rail without a fall', async ({ page }) => {
    const { demo, play, stats, onRail, initial, errors } = await openGrind(page)
    const ollie = demo.getByRole('button', { name: 'Ollie', exact: true })
    await expect(ollie).toHaveCSS('user-select', 'none')
    await expect(ollie).toHaveCSS('touch-action', 'none')
    const { width, height } = (await ollie.boundingBox())!
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44)
    await play.tap()
    await onRail()
    await ollie.tap()
    await expect.poll(stats).toMatchObject({
      phase: 'ride',
      replay: 'idle',
      exit: 'pop',
      bodyCount: 0,
    })
    await page.getByLabel('Reset simulation').tap()
    await expect.poll(stats).toMatchObject({
      exit: null,
      distance: 0,
      balance: 0,
      x: initial.x,
      z: initial.z,
      speed: 0,
    })
    expect(errors).toEqual([])
  })
})
