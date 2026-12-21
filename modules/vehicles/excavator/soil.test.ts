import { describe, expect, it } from 'vitest'
import { type BufferAttribute, type Mesh, Scene, Vector3 } from 'three'
import { clodVolume, createSoil, soilGrid, type Soil } from './soil'
import { createSoilArt } from './demo/soil-art'

const center = new Vector3(0, 0, -5.85)
const { width, depth, columns, rows } = soilGrid
const dx = width / columns,
  dz = depth / rows

function sweep(soil: Soil) {
  let removed = 0
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const tip = new Vector3((i + 0.5) * dx - width / 2, 0, (j + 0.5) * dz - depth / 2)
      removed += soil.take(tip.add(soil.center), Math.PI / 5, 100)
    }
  return removed
}

describe('Excavator soil', () => {
  it('maps world coordinates to a raised plateau and meters volume in whole clods', () => {
    const origin = new Vector3(12, 4, 9)
    const soil = createSoil(origin)
    origin.set(0, 0, 0)
    const peak = soil.heightAt(12, 9)
    expect(peak).toBeCloseTo(5.41)
    expect(soil.heightAt(12.6, 8.4)).toBe(peak)
    expect(soil.heightAt(14, 9)).toBeLessThan(peak)
    expect(soil.heightAt(14.5, 9)).toBe(4)
    let volume = 0
    for (let i = 0; i < columns; i++)
      for (let j = 0; j < rows; j++) volume += soil.column(i, j) * dx * dz
    expect(volume).toBeCloseTo(soil.initial * clodVolume, 9)
    const tip = new Vector3(12, peak, 9)
    expect(soil.take(tip, 0, 5)).toBe(5)
    expect(soil.take(tip, 0, 99)).toBe(3)
    expect(soil.take(tip, 0, 1)).toBe(0)
    expect(soil.heightAt(12, 9)).toBeCloseTo(peak - clodVolume / (dx * dz))
    expect(soil.remaining).toBe(soil.initial - 8)
    expect(soil.revision).toBe(2)
  })

  it('rotates the tooth line around Y and avoids the empty corners of a diagonal cut', () => {
    const soil = createSoil(center)
    soil.take(center, 0, 100)
    expect(soil.heightAt(0.55, center.z)).toBe(0)
    expect(soil.heightAt(0, center.z + 0.55)).toBeGreaterThan(1)
    soil.reset()
    soil.take(center, Math.PI / 2, 100)
    expect(soil.heightAt(0.55, center.z)).toBeGreaterThan(1)
    expect(soil.heightAt(0, center.z + 0.55)).toBe(0)
    soil.reset()
    soil.take(center, Math.PI / 4, 100)
    expect(soil.heightAt(0.55, center.z - 0.55)).toBe(0)
    expect(soil.heightAt(0.55, center.z + 0.55)).toBeGreaterThan(1)
  })

  it('ignores misses, rejects invalid samples and never mutates the borrowed tip', () => {
    const soil = createSoil(center)
    const tip = center.clone()
    for (const delta of [
      [0, 2, 0],
      [0, -1, 0],
      [3.2, 0, 0],
      [0, 0, -2.5],
    ]) {
      const sample = tip.clone().add(new Vector3(...delta))
      expect(soil.take(sample, 0, 4)).toBe(0)
    }
    expect(soil.take(tip, 0, 0)).toBe(0)
    expect(() => soil.take(tip, 0, 0.1)).toThrow(RangeError)
    expect(() => soil.take(tip, NaN, 2)).toThrow(RangeError)
    expect(() => soil.heightAt(Infinity, 0)).toThrow(RangeError)
    expect(soil.revision).toBe(0)
    expect(soil.take(tip, 0, 14)).toBe(14)
    expect(tip).toEqual(center)
    expect(sweep(soil) + 14).toBe(soil.initial)
    expect(sweep(soil)).toBe(0)
    expect(soil.remaining).toBe(0)
    soil.reset()
    expect(soil.remaining).toBe(soil.initial)
  })

  it('reuses buffers and rebuilds only after a change, including depletion and reset', () => {
    const soil = createSoil(center)
    const scene = new Scene()
    const art = createSoilArt(scene, soil)
    const mesh = scene.children[0] as Mesh
    const positions = mesh.geometry.getAttribute('position') as BufferAttribute
    const snapshot = () => positions.array.slice(0, mesh.geometry.drawRange.count * 3)
    const initial = snapshot()
    const version = positions.version
    art.update()
    expect(positions.version).toBe(version)
    soil.take(center, 0, 15)
    art.update()
    expect(snapshot()).not.toEqual(initial)
    sweep(soil)
    art.update()
    expect(mesh.visible).toBe(false)
    soil.reset()
    art.update()
    expect(scene.children).toHaveLength(1)
    expect(mesh.geometry.getAttribute('position')).toBe(positions)
    expect(mesh.visible).toBe(true)
    expect(snapshot()).toEqual(initial)
  })
})
