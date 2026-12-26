import { expect, test, type Page } from '@playwright/test'

async function openFall(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('./#/module/active-ragdoll')
  const demo = page.frameLocator('iframe')
  const canvas = demo.locator('canvas[data-ready][data-stats]')
  await expect(canvas).toBeVisible()
  const stats = async () => JSON.parse((await canvas.getAttribute('data-stats'))!)
  const initial = await stats()
  expect(initial).toMatchObject({ fallPhase: 'ride', replay: 'idle', bodyCount: 0 })
  return { demo, canvas, stats, initial, errors }
}

test('replays a moving fall, recovers and returns control to the rider', async ({ page }) => {
  const { canvas, stats, initial, errors } = await openFall(page)
  // A short brace or ground contact can fit between two Playwright polls.
  const trace = await canvas.evaluateHandle((node) => {
    const samples: Array<{
      fallPhase: string
      handContact: boolean
      bodyCount: number
      peakImpact: number
      speed: number
    }> = []
    const observer = new MutationObserver(() => {
      const sample = JSON.parse(node.getAttribute('data-stats')!)
      if (sample.replay === 'idle') return
      samples.push(sample)
      if (sample.replay === 'done') observer.disconnect()
    })
    observer.observe(node, { attributeFilter: ['data-stats'] })
    return samples
  })
  await page.getByRole('button', { name: 'Play fall', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Stop preview' })).toBeVisible()
  await expect.poll(stats, { timeout: 30000 }).toMatchObject({
    replay: 'done',
    fallPhase: 'ride',
    bodyCount: 0,
    colliders: initial.colliders,
  })
  const samples = await trace.jsonValue()
  await trace.dispose()
  const phases = samples.map((s) => s.fallPhase)
  expect(phases.filter((phase, i) => phase !== phases[i - 1])).toEqual([
    'ride',
    'brace',
    'fall',
    'down',
    'rise',
    'ride',
  ])
  expect(samples.some((s) => s.fallPhase === 'ride' && s.speed > 0)).toBe(true)
  expect(samples.some((s) => s.bodyCount > 1 && s.handContact && s.peakImpact > 0)).toBe(true)

  const recoveredX = (await stats()).x
  await canvas.click()
  await page.keyboard.down('w')
  await page.keyboard.down('d')
  await expect.poll(async () => Math.abs((await stats()).x - recoveredX)).toBeGreaterThan(0.01)
  expect((await stats()).replay).toBe('idle')
  expect((await stats()).speed).toBeGreaterThan(0)
  await page.keyboard.up('d')
  await page.keyboard.up('w')
  await page.keyboard.press('Space')
  await expect.poll(async () => (await stats()).bodyCount).toBeGreaterThan(1)
  await page.getByLabel('Reset simulation').click()
  await expect.poll(stats).toMatchObject({
    replay: 'idle',
    fallPhase: 'ride',
    bodyCount: 0,
    colliders: initial.colliders,
    speed: 0,
    x: initial.x,
    z: initial.z,
    peakImpact: 0,
    handContact: false,
  })
  expect(errors).toEqual([])
})

test.describe('active ragdoll on a phone', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
  test('tapping Fall interrupts the preview and starts a manual fall', async ({ page }) => {
    await page.clock.install()
    const { demo, stats, initial, errors } = await openFall(page)
    const fall = demo.getByRole('button', { name: 'Fall', exact: true })
    for (const button of [fall, demo.getByRole('button', { name: 'Tuck', exact: true })]) {
      await expect(button).toHaveCSS('user-select', 'none')
      await expect(button).toHaveCSS('touch-action', 'none')
      const { width, height } = (await button.boundingBox())!
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(44)
    }
    // Tap during the approach, before the preview itself triggers a fall. Real
    // time spent scrolling the button into view varies with GPU throughput.
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 2000)))
    const sample = async () => {
      await page.clock.fastForward(100)
      return stats()
    }
    await page.getByRole('button', { name: 'Play fall', exact: true }).tap()
    await expect.poll(sample).toMatchObject({ replay: 'running', fallPhase: 'ride' })
    await fall.tap()
    await expect.poll(sample).toMatchObject({
      replay: 'idle',
      fallPhase: expect.stringMatching(/^(brace|fall|down)$/),
    })
    await page.getByLabel('Reset simulation').tap()
    await expect.poll(sample).toMatchObject({
      fallPhase: 'ride',
      bodyCount: 0,
      colliders: initial.colliders,
    })
    expect(errors).toEqual([])
  })
})
