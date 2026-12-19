import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { checkPackage } from '../scripts/lock'
import { inspectAsset, inspectSource, inspectText } from '../scripts/review'

describe('contribution policy', () => {
  const path = 'modules/example/toy/demo.ts'
  it('parses demo imports and ignores names inside comments', () => {
    expect(() =>
      inspectSource(path, "import { Mesh } from 'three'; // fetch assets later\nexport const size = 1"),
    ).not.toThrow()
    expect(() => inspectSource(path, "import { readFileSync } from 'node:fs'")).toThrow(
      /unreviewed import/,
    )
    expect(() => inspectSource(path, "export * from '../../../scripts/policy'")).toThrow(
      /unreviewed import/,
    )
  })
  it.each([
    'fetch(resource)',
    'new WebSocket(endpoint)',
    'navigator.sendBeacon(url, data)',
    'new Worker(blob)',
    'eval(text)',
    'import(source)',
    'document.createElement("iframe")',
    'new Function(body)',
    'window["fetch"](uri)',
    'const uri="https://example.invalid/model.glb"',
  ])('flags %s without running a module', (snippet) => {
    expect(() => inspectSource(path, snippet)).toThrow(/review/)
  })
  it('rejects likely secrets without echoing the matched value', () => {
    const value = 'ghp_' + 'a'.repeat(36)
    expect(() => inspectText('notes.md', value)).toThrow(
      /^notes\.md: possible credential, remove and rotate before sharing$/,
    )
    expect(() => inspectText('notes.md', 'abc\u202etext')).toThrow(/hidden direction/)
  })
  it('rejects disguised assets and external references in GLB metadata', () => {
    expect(() => inspectAsset('banner.png', Buffer.from('text'))).toThrow(/format/)
    const metadata = Buffer.from(JSON.stringify({ images: [{ uri: 'image.png' }] }))
    const glb = Buffer.alloc(20 + metadata.length)
    glb.write('glTF')
    glb.writeUInt32LE(2, 4)
    glb.writeUInt32LE(glb.length, 8)
    glb.writeUInt32LE(metadata.length, 12)
    glb.write('JSON', 16)
    metadata.copy(glb, 20)
    expect(() => inspectAsset('tree.glb', glb)).toThrow(/embed GLB/)
  })
  it('checks resolved tarballs, integrity fields, licenses and lifecycle declarations', () => {
    const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
    const key = 'node_modules/three',
      pkg = lock.packages[key]
    expect(() => checkPackage(key, pkg)).not.toThrow()
    expect(() => checkPackage(key, { ...pkg, resolved: 'file:external.tgz' })).toThrow(/URL/)
    expect(() => checkPackage(key, { ...pkg, integrity: '' })).toThrow(/integrity/)
    expect(() => checkPackage(key, { ...pkg, license: 'UNLICENSED' })).toThrow(/license/)
    expect(() => checkPackage(key, { ...pkg, hasInstallScript: true })).toThrow(/lifecycle/)
  })
})
