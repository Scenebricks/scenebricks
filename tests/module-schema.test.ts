import { describe, it, expect } from 'vitest'
import {
  defaults,
  demoParameterGroups,
  validateParameters,
  validatePreset,
} from '../packages/module-schema/config'
import { resolveModules, validateManifest, validateSlug } from '../packages/module-schema/validate'
import { visualProfileLabels } from '../packages/module-schema/types'
import template from '../templates/module/manifest.json'

const base = validateManifest(template)
const dependent = validateManifest({ ...base, id: 'orbiter', dependencies: { 'sample-spin': '^0.1.0' } })
const pair = [base, dependent]

describe('module contract', () => {
  it('accepts the five visual profiles in preview order and leaves older manifests unclassified', () => {
    expect(base.visualProfiles).toBeUndefined()
    const profiles = ['3d-stylized', '3d-simple', '2d', 'realism-2', 'realism-1']
    const variants = validateManifest({ ...base, visualProfiles: profiles })
    expect(variants.visualProfiles).toEqual(profiles)
    expect(variants.visualProfiles?.map((id) => visualProfileLabels[id])).toEqual([
      '3D Stylized',
      '3D Simple',
      '2D',
      'Realism 2',
      'Realism 1',
    ])
    const single = validateManifest({ ...base, visualProfiles: ['3d-simple'] })
    expect(single.visualProfiles).toEqual(['3d-simple'])
    expect(defaults(single)).toEqual(defaults(base))
    expect(() => validateParameters(single, { visualProfiles: '3d-simple' })).toThrow(
      /Unknown parameter/,
    )
  })

  it('rejects empty, duplicate and unsupported visual profile declarations', () => {
    for (const visualProfiles of [[], ['2d', '2d'], ['4d'], ['3d-simple', '3D Stylized'], '2d', null]) {
      expect(() => validateManifest({ ...base, visualProfiles })).toThrow(/visualProfiles/)
    }
  })

  it('reserves the shared demo routes and checks public attribution syntax', () => {
    for (const id of ['hero', 'playground']) expect(() => validateManifest({ ...base, id })).toThrow()
    expect(() => validateManifest({ ...base, author: 'user@example.org' })).toThrow()
    expect(() => validateManifest({ ...base, author: 'demo', contributors: ['@Demo'] })).toThrow(
      /Duplicate/,
    )
    expect(() =>
      validateManifest({ ...base, author: '@sample-login', contributors: ['second'] }),
    ).not.toThrow()
  })
  it('validates plain JSON, excludes arbitrary fields and restricts npm peers', () => {
    expect(() => validateManifest({ ...base, install: 'node injected.js' })).toThrow(
      /additional properties/,
    )
    expect(() => validateManifest({ ...base, peers: { injected: '^1.0.0' } })).toThrow()
    expect(() => validateManifest({ ...base, peers: { three: 'https://example.invalid/' } })).toThrow()
    expect(() => validateManifest({ ...base, peers: { three: '*' } })).toThrow()
    expect(() => validateManifest({ ...base, assets: [{ file: 'assets/foo.glb' }] })).toThrow()
    expect(() =>
      validateManifest({
        ...base,
        assets: [{ file: '../foo.glb', author: 'demo', license: 'MIT', source: 'https://example.org/' }],
      }),
    ).toThrow()
    expect(() => validateManifest({ ...base, version: '1.02.0' })).toThrow()
    expect(() => validateManifest({ ...base, version: '1.0.0-rc.1' })).not.toThrow()
  })

  it.each([
    '..',
    '../foo',
    'a/b',
    'a\\b',
    'a:stream',
    'CON',
    'aux',
    'com1',
    '__proto__',
    'constructor',
    'x-',
    'abc\n',
  ])('rejects unsafe slug %s', (slug) => {
    expect(() => validateSlug(slug)).toThrow()
  })

  it('enforces parameter schema and bounds when importing a configuration', () => {
    const m = validateManifest({
      ...base,
      parameters: {
        ...base.parameters,
        tint: { type: 'color', default: '#a1B2c3', label: 'Tint' },
        show: { type: 'boolean', default: false, label: 'Show' },
        mode: { type: 'select', default: 'one', label: 'Mode', options: ['one', 'two'] },
      },
    })
    expect(validateParameters(m, { mode: 'two', speed: 6 })).toEqual({
      ...defaults(m),
      mode: 'two',
      speed: 6,
    })
    for (const values of [
      { tint: 'red' },
      { show: 1 },
      { speed: NaN },
      { speed: Infinity },
      { speed: -7 },
      { mode: 'other' },
      { unknown: 0 },
      null,
      [],
    ]) {
      expect(() => validateParameters(m, values)).toThrow()
    }
    for (const invalid of [{ min: 6 }, { max: -7 }, { default: 30 }, { step: 0 }]) {
      expect(() =>
        validateManifest({ ...base, parameters: { speed: { ...base.parameters.speed, ...invalid } } }),
      ).toThrow()
    }
    expect(() => validateParameters(m, JSON.parse('{"__proto__":true}'))).toThrow(/Unknown parameter/)
  })

  it('distinguishes UI increments from mandatory whole counts', () => {
    expect(validateParameters(base, { speed: 1.123 })).toEqual({ speed: 1.123 })
    const counts = validateManifest({
      ...base,
      parameters: { count: { ...base.parameters.speed, integer: true, step: 1 } },
    })
    expect(() => validateParameters(counts, { count: 1.5 })).toThrow(/integer/)
    expect(() =>
      validateManifest({ ...base, parameters: { count: { ...base.parameters.speed, integer: true } } }),
    ).toThrow(/whole numbers/)
  })
})

describe('dependency controls', () => {
  const target = validateManifest({
    ...base,
    parameters: {
      ...base.parameters,
      paused: { type: 'boolean', label: 'Paused', default: false },
      tint: { type: 'color', label: 'Color', default: '#113355' },
    },
  })
  const select = (keys: string[]) =>
    validateManifest({ ...dependent, dependencyParameters: { [base.id]: keys } })

  it('orders visible controls without reducing the settings available to a demo or preset', () => {
    const host = select(['tint', 'speed'])
    const resolved = resolveModules([target, host], [host.id])
    const sidebar = demoParameterGroups(host, resolved)
    expect(Object.keys(sidebar[0].parameters)).toEqual(['tint', 'speed'])
    expect(sidebar[1]).toBe(host)
    expect(defaults(resolved[0])).toEqual({ speed: 1, paused: false, tint: '#113355' })
    const modules = resolved.map(({ id, version }) => ({ id, version, parameters: {} }))
    expect(validatePreset(resolved, { schemaVersion: 1, modules }).modules[0].parameters).toEqual(
      defaults(target),
    )
    expect(demoParameterGroups(select([]), [target])).toEqual([])
    expect(demoParameterGroups(dependent, [target])).toEqual([target])
  })

  it('rejects invalid or undeclared selectors before resolving the dependency', () => {
    for (const keys of [['speed', 'speed'], ['two words'], ['constructor']]) {
      expect(() => select(keys)).toThrow()
    }
    expect(() => validateManifest({ ...dependent, dependencyParameters: { other: [] } })).toThrow(
      /direct dependency on other/,
    )
  })

  it('checks parameter ownership against the exact dependency in a combination', () => {
    for (const key of ['paused', 'toString']) {
      const host = select([key])
      expect(() => resolveModules([base, host], [host.id])).toThrow('sample-spin.' + key)
    }
  })
})

describe('resolution', () => {
  it('orders dependencies once and honors exact versions', () => {
    expect(resolveModules(pair, ['orbiter@0.1.0', 'sample-spin'])).toEqual(pair)
    expect(() => resolveModules(pair, ['orbiter@1.0.0'])).toThrow(/checkout/)
    expect(() => resolveModules(pair, ['orbiter@^0.1.0'])).toThrow(/checkout/)
    expect(() => resolveModules([dependent], ['orbiter'])).toThrow(/required by/)
    expect(() => resolveModules([base, base], [base.id])).toThrow(/Duplicate/)
    expect(() =>
      resolveModules([{ ...base, dependencies: { orbiter: '^0.1.0' } }, dependent], ['orbiter']),
    ).toThrow(/cycle/)
    expect(() => resolveModules([{ ...base, version: '0.2.0' }, dependent], ['orbiter'])).toThrow(
      /requires/,
    )
  })

  it('explains explicit conflicts and incompatible backend or device combinations', () => {
    expect(() => resolveModules([{ ...base, conflicts: ['orbiter'] }, dependent], ['orbiter'])).toThrow(
      /conflicts/,
    )
    expect(() => resolveModules([{ ...base, backends: ['webgpu'] }, dependent], ['orbiter'])).toThrow(
      /backend/,
    )
    expect(() => resolveModules([{ ...base, devices: ['xr'] }, dependent], ['orbiter'])).toThrow(
      /device/,
    )
  })

  it('requires complete exports and merges omitted defaults only within selected modules', () => {
    const modules = pair.map((m) => ({ id: m.id, version: m.version, parameters: {} }))
    const preset = { schemaVersion: 1, modules }
    expect(validatePreset(pair, preset).modules[0].parameters).toEqual({ speed: 1 })
    const revision = 'a'.repeat(40)
    expect(validatePreset(pair, { ...preset, revision }).revision).toBe(revision)
    expect(() => validatePreset(pair, { ...preset, revision: 'HEAD' })).toThrow(/commit/)
    expect(() => validatePreset(pair, { ...preset, modules: modules.slice(1) })).toThrow(/missing/)
    expect(() => validatePreset(pair, { ...preset, modules: modules.concat(modules) })).toThrow(
      /Duplicate/,
    )
    expect(() =>
      validatePreset(pair, { ...preset, modules: [{ ...modules[0], version: 'latest' }] }),
    ).toThrow(/version/)
    expect(() => validatePreset(pair, { ...preset, script: 'not-allowed' })).toThrow()
    expect(() => validatePreset(pair, { ...preset, schemaVersion: 2 })).toThrow()
  })
})
