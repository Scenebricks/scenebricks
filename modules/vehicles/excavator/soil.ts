import type { Vector3 } from 'three'

/** Loose volume in m³ represented by one transferable clod. */
export const clodVolume = 0.025
export const soilGrid = { width: 4.6, depth: 3.7, columns: 12, rows: 10 } as const
const { width, depth, columns, rows } = soilGrid
const dx = width / columns,
  dz = depth / rows
const layer = clodVolume / (dx * dz)
const edge = 1.18 / 2,
  bite = 0.22

/** Discrete height field. The host owns the bucket, transported soil and deposits. */
export function createSoil(origin: Vector3) {
  if (![origin.x, origin.y, origin.z].every(Number.isFinite)) throw RangeError('Invalid soil origin')
  const center = origin.clone()
  const cells = Array.from({ length: columns * rows }, (_, i) => {
    const x = ((i % columns) + 0.5) * dx - width / 2
    const z = (Math.floor(i / columns) + 0.5) * dz - depth / 2
    const apron = Math.hypot(
      Math.max(0, Math.abs(x) - 0.75) / (width / 2 - 0.75),
      Math.max(0, Math.abs(z) - 0.8) / (depth / 2 - 0.8),
    )
    const radius = Math.hypot(x / (width / 2), z / (depth / 2))
    const slope = Math.max(apron, (radius - 0.54) / 0.46)
    const full = Math.round(8 * Math.max(0, 1 - slope))
    return { x, z, full, units: full, distanceSq: 0 }
  })
  const initial = cells.reduce((n, c) => n + c.units, 0)
  let remaining = initial,
    revision = 0

  /** Local column height in metres, zero beyond the grid. */
  function column(i: number, j: number, original = false) {
    if (!Number.isInteger(i) || !Number.isInteger(j)) throw RangeError('Expected integer column indices')
    if (i < 0 || i >= columns || j < 0 || j >= rows) return 0
    const cell = cells[i + j * columns]
    return (original ? cell.full : cell.units) * layer
  }
  function heightAt(x: number, z: number) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) throw RangeError('Invalid soil coordinates')
    const i = Math.floor((x - center.x + width / 2) / dx)
    const j = Math.floor((z - center.z + depth / 2) / dz)
    return center.y + column(i, j)
  }

  // The cutting edge is a rotated rectangle. Test both its axes and both
  // grid axes so a diagonal cut cannot clear its whole bounding box.
  const hits: typeof cells = []
  function take(tip: Vector3, yaw: number, count: number) {
    if (![tip.x, tip.y, tip.z, yaw].every(Number.isFinite) || !Number.isSafeInteger(count) || count < 0)
      throw RangeError('Expected a finite bucket pose and a nonnegative integer clod count')
    if (!remaining || !count || tip.y < center.y - bite) return 0
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      absCos = Math.abs(c),
      absSin = Math.abs(s)
    const x = tip.x - center.x,
      z = tip.z - center.z
    const wide = edge * absCos + bite * absSin + dx / 2
    const deep = edge * absSin + bite * absCos + dz / 2
    const along = edge + (dx * absCos + dz * absSin) / 2
    const across = bite + (dx * absSin + dz * absCos) / 2
    hits.length = 0
    for (const cell of cells) {
      const u = cell.x - x,
        v = cell.z - z
      if (!cell.units || Math.abs(u) >= wide || Math.abs(v) >= deep) continue
      if (Math.abs(u * c - v * s) < along && Math.abs(u * s + v * c) < across) {
        cell.distanceSq = u * u + v * v
        hits.push(cell)
      }
    }
    let removed = 0
    while (removed < count) {
      let top: (typeof cells)[number] | undefined
      for (const cell of hits) {
        if (!cell.units) continue
        if (
          !top ||
          cell.units > top.units ||
          (cell.units === top.units && cell.distanceSq < top.distanceSq)
        )
          top = cell
      }
      if (!top || center.y + top.units * layer < tip.y) break
      top.units--
      removed++
    }
    if (removed) {
      remaining -= removed
      revision++
    }
    return removed
  }
  function reset() {
    if (remaining === initial) return
    for (const cell of cells) cell.units = cell.full
    remaining = initial
    revision++
  }
  return {
    center,
    initial,
    get remaining() {
      return remaining
    },
    get revision() {
      return revision
    },
    column,
    heightAt,
    take,
    reset,
  }
}
export type Soil = ReturnType<typeof createSoil>
