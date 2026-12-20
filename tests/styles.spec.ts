import { expect, test } from '@playwright/test'
import type { CatalogEntry } from '../packages/module-schema/types'

test('Visual style offers only implemented profiles and includes multi-style modules', async ({
  page,
}) => {
  const catalog: CatalogEntry[] = await (await page.request.get('./registry/index.json')).json()
  await page.goto('./')
  await page.getByRole('button', { name: 'Filters' }).click()
  const filter = page.getByRole('combobox', { name: 'Visual style' })
  await expect(filter).toBeVisible()
  const options = await filter
    .locator('option')
    .evaluateAll((nodes) => nodes.map((o) => o.getAttribute('value')))
  expect(options.sort()).toEqual(['', ...new Set(catalog.flatMap((m) => m.visualProfiles ?? []))].sort())
  const skateboard = page.locator('.card[href="#/module/skateboard"]')
  for (const id of ['3d-simple', '3d-stylized', 'realism-1'] as const) {
    await filter.selectOption(id)
    const matches = catalog.filter((m) => m.visualProfiles?.includes(id))
    await expect(page.locator('.card')).toHaveCount(matches.length)
    await expect(skateboard).toHaveCount(id === 'realism-1' ? 0 : 1)
  }
})

test('skateboard switches style in place during an ollie and rejects unsupported profiles', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./#/module/skateboard')
  const group = page.getByRole('group', { name: 'Visual style' })
  const simple = group.getByRole('button', { name: '3D Simple' })
  const stylized = group.getByRole('button', { name: '3D Stylized' })
  const canvas = page.frameLocator('iframe').locator('canvas[data-ready]')
  const stats = async () => JSON.parse((await canvas.getAttribute('data-stats')) ?? '{}')
  await expect.poll(stats).toMatchObject({ visualProfile: '3d-stylized', replay: 'idle' })
  await expect(stylized).toHaveAttribute('aria-pressed', 'true')
  const { colliders } = await stats()
  expect(colliders).toBeGreaterThan(0)
  await canvas.evaluate((node) => node.setAttribute('data-original', 'yes'))

  await page.getByRole('button', { name: 'Play ollie' }).click()
  await expect.poll(async () => (await stats()).speed).toBeGreaterThan(0)
  const start = (await stats()).z
  await simple.click()
  await expect(simple).toHaveAttribute('aria-pressed', 'true')
  await expect(stylized).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(stats).toMatchObject({ visualProfile: '3d-simple', colliders, replay: 'running' })
  await expect.poll(async () => (await stats()).z).toBeLessThan(start)
  expect((await stats()).z).toBeGreaterThan(0)
  await stylized.click()
  await expect(simple).toHaveAttribute('aria-pressed', 'false')
  await expect(stylized).toHaveAttribute('aria-pressed', 'true')
  await expect
    .poll(stats, { timeout: 30_000 })
    .toMatchObject({ visualProfile: '3d-stylized', colliders, replay: 'done' })
  await expect(canvas).toHaveAttribute('data-original', 'yes')
  await expect(page.getByRole('alert')).toHaveCount(0)

  await page.evaluate(() => {
    document
      .querySelector('iframe')!
      .contentWindow!.postMessage({ om: 1, visualProfile: 'realism-1' }, '*')
  })
  await expect(page.getByRole('alert')).toContainText('Unsupported visual style')
  await expect(stylized).toHaveAttribute('aria-pressed', 'true')
  expect(await stats()).toMatchObject({ visualProfile: '3d-stylized', colliders, replay: 'done' })
  expect(errors).toEqual([])
})
