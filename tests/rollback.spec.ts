import { expect, test } from '@playwright/test'

test('the skate camera turns downhill on rollback and stays there when pushing again', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.setViewportSize({ width: 800, height: 520 })
  await page.clock.install()
  await page.goto('./demo.html?module=skateboard')
  const canvas = page.locator('canvas[data-ready][data-stats]')
  await expect(canvas).toBeVisible()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 2000)))
  const frames = async (count: number) => {
    for (let i = 0; i < count; i++) await page.clock.fastForward(100)
    return JSON.parse((await canvas.getAttribute('data-stats'))!)
  }
  // Two pushes are enough to ride partway up the wooden bank without clearing it.
  await page.keyboard.down('w')
  await frames(10)
  await page.keyboard.up('w')
  const bank = await frames(12)
  expect(bank.y).toBeGreaterThan(0.18)
  expect(Math.abs(bank.cameraHeading)).toBeLessThan(0.6)
  const rollback = await frames(15)
  expect(rollback.z).toBeGreaterThan(bank.z + 0.8)
  expect(rollback.y).toBeCloseTo(0)
  expect(Math.abs(rollback.cameraHeading)).toBeGreaterThan(2.7)
  await page.keyboard.down('w')
  const push = await frames(12)
  await page.keyboard.up('w')
  expect(push.z).toBeGreaterThan(rollback.z + 2)
  expect(push.speed).toBeGreaterThan(rollback.speed)
  expect(Math.abs(push.cameraHeading)).toBeGreaterThan(2.7)
  expect(errors).toEqual([])
})
