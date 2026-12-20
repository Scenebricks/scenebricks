import { expect, test } from '@playwright/test'

test('Air Spin replays the selected combo and respects duration and reset', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.clock.install()
  await page.goto('./#/module/air-spin')
  const demo = page.frameLocator('iframe')
  const canvas = demo.locator('canvas[data-ready][data-stats]')
  await expect(canvas).toBeVisible()
  const tips = page.getByRole('group', { name: 'Controller tips' })
  await expect(page.locator('.pad-tips')).toContainText('L1 / R1')
  await tips.getByRole('button', { name: 'Xbox' }).click()
  await expect(page.locator('.pad-tips')).toContainText('LB / RB')
  const stats = async () => JSON.parse((await canvas.getAttribute('data-stats'))!)
  const frames = async (n: number) => {
    for (let i = 0; i < n; i++) await page.clock.fastForward(100)
  }
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 2000)))
  await demo.getByRole('button', { name: '180° Heelflip' }).click()
  await frames(34)
  const mid = await stats()
  expect(mid).toMatchObject({ spin: -180, flip: 'Heelflip', switched: false, mode: 'air' })
  expect(mid.spinYaw).toBeLessThan(0)
  expect(mid.spinYaw).toBeGreaterThan(-Math.PI)
  await frames(9)
  expect(await stats()).toMatchObject({
    landedSpin: -180,
    landedFlip: 'Heelflip',
    switched: true,
    spins: 1,
  })
  await page.getByLabel('Reset simulation').click()
  await frames(6)
  expect(await stats()).toMatchObject({ mode: 'idle', spins: 0, spinYaw: 0, switched: false })
  const duration = page.getByRole('slider', { name: 'Spin duration' })
  await duration.press('Home')
  await expect(duration).toHaveValue('0.3')
  await page.getByRole('button', { name: 'Play spin', exact: true }).click()
  await frames(36)
  const full = await stats()
  expect(full).toMatchObject({ spin: 360, flip: 'Kickflip', spins: 0 })
  expect(full.spinYaw).toBeCloseTo(2 * Math.PI, 2)
  expect(full.cameraHeading).toBeCloseTo(mid.cameraHeading)
  await frames(7)
  expect(await stats()).toMatchObject({
    landedSpin: 360,
    landedFlip: 'Kickflip',
    spins: 1,
    switched: false,
  })
  expect(errors).toEqual([])
})
