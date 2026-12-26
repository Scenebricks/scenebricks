import { afterEach, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkOwners, checkSite } from '../scripts/pages'

const fixtures: string[] = []
afterEach(() => {
  for (const root of fixtures.splice(0)) rmSync(root, { recursive: true, force: true })
})
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'om-pages-'))
  fixtures.push(root)
  for (const sub of ['registry/bike', 'thumbnails', 'assets'])
    mkdirSync(join(root, sub), { recursive: true })
  function write(name: string, value = 'fixture') {
    writeFileSync(join(root, name), value)
  }
  for (const name of [
    'mark.svg',
    'assets/index.js',
    'thumbnails/bike.jpg',
    'thumbnails/hero.jpg',
    'registry/schema.json',
    'registry/dependencies.json',
    'registry/THIRD_PARTY_NOTICES.txt',
    'registry/bike/example.ts',
    'registry/bike/index.ts',
    'registry/bike/manifest.json',
    'registry/bike/README.md',
    'registry/bike/model.ts',
  ])
    write(name)
  const html = '<meta http-equiv="Content-Security-Policy"><script src="./assets/index.js"></script>'
  write('index.html', html)
  write('demo.html', html)
  write('registry/history.json', JSON.stringify({ head: 'current' }))
  write(
    'registry/index.json',
    JSON.stringify([{ id: 'bike', version: '0.1.0', referenceModel: true, verification: 'verified' }]),
  )
  return { root, write, html, check: () => checkSite(root, 'current', ['bike@0.1.0']) }
}

it('ties the publication check to the exact pages, catalog and history', () => {
  const { write, check, html } = fixture()
  const original = check().digest
  expect(original).toMatch(/^[a-f0-9]{64}$/)
  write('index.html', html + '<!-- new build -->')
  expect(check().digest).not.toBe(original)
  write('registry/history.json', JSON.stringify({ head: 'previous' }))
  expect(check).toThrow(/release commit/)
})
it('rejects incomplete or provisional catalogs', () => {
  const { write, check } = fixture()
  write('registry/index.json', '[]')
  expect(check).toThrow(/Incomplete catalog/)
  write('registry/index.json', '[{"id":"bike","version":"0.1.0","verification":"unverified"}]')
  expect(check).toThrow(/verified module/)
})
it('detects stale public files, missing models and root-relative paths', () => {
  const { root, write, check, html } = fixture()
  write('registry/obsolete.ts')
  expect(check).toThrow(/Unexpected Pages file/)
  unlinkSync(join(root, 'registry/obsolete.ts'))
  unlinkSync(join(root, 'registry/bike/model.ts'))
  expect(check).toThrow(/model.ts/)
  write('index.html', html.replace('./assets', '/assets'))
  expect(check).toThrow(/asset URL/)
})
it('requires the approved GitHub organization on default and sensitive paths', () => {
  const check = (rules: string) => checkOwners(rules, 'Example-Org/modules')
  expect(() => check('* @__ORGANIZATION__/maintainers')).toThrow(/CODEOWNERS/)
  expect(() => check('/packages/ @example-org/team')).toThrow(/default/)
  expect(() => check('* @example-org/team\n/.github/ @elsewhere/team')).toThrow(/CODEOWNERS/)
  expect(() =>
    check('# reviewed\n*  @example-org/maintainers\n/modules/ @Example-Org/review'),
  ).not.toThrow()
})
