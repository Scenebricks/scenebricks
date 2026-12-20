import * as T from 'three'
import { scenery, seeded } from '../../../../apps/playground/art'
import { coast } from '../../../vehicles/skateboard/demo/coast'

export function promenade(scene: T.Scene, capture: boolean) {
  scene.fog = new T.FogExp2('#bce3ee', 0.0095)
  const sun = new T.DirectionalLight('#ffe7c4', 2.34)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(capture ? 2048 : 1024)
  Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, near: 1, far: 104 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.017
  const sky = new T.HemisphereLight('#fff7ee', '#acbce2', 1.68)
  const rim = new T.DirectionalLight('#dbf4ff', 0.76)
  rim.position.set(12, 8, 19)
  scene.add(sun, sun.target, sky, rim)
  const { box, add, rock, bake } = scenery(scene)
  const navy = '#183749',
    teal = '#078882',
    coral = '#ff5624',
    white = '#fff5d5',
    gold = '#ffae2d'
  const random = seeded(198)
  // The promenade and rocks frame the sea behind the rideable slab.
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 24; i++) {
      rock('#736855', sign * 44.3, -3.5, i * 3.55 - 44, 2.2 + random(), 3.2, 3.46, random())
      rock('#91806b', i * 3.8 - 44, -3.5, sign > 0 ? 38 : -44, 3.8, 3, 2.2 + random(), random())
    }
    for (let i = 0; i < 32; i++) {
      const x = i * 2.8 - 43
      const y = 0.84,
        z = sign > 0 ? 38 : -44
      box(navy, x, y + 0.35, z, 0.068, 0.76, 0.068)
      box(navy, 44 * sign, 1.16, -43 + i * 2.56, 0.067, 0.73, 0.067)
    }
    for (const h of [0, 0.37, 0.76]) {
      box(h ? navy : gold, 0, 0.84 + h, sign > 0 ? 38 : -44, 88, 0.08, 0.1)
      box(h ? navy : gold, 44 * sign, 0.84 + h, -3, 0.11, 0.08, 82)
    }
  }
  // Painted lane markers and a rail approach that matches the tutorial.
  box(navy, 0, 0.011, 13.05, 2.43, 0.015, 0.27)
  box(gold, 0, 0.023, 13.05, 2.31, 0.008, 0.14)
  for (const [x, y, z, dir] of [
    [0, 0, 13.05, 1],
    [-8, 3.2, -28.05, -1],
    [7.7, 0, 23.05, 1],
    [16, 0, -3, 1],
  ]) {
    for (const s of [-1, 1])
      for (const gap of [1, 1.58, 2.16]) {
        box(white, x + s * 0.24, y + 0.015, z + dir * gap, 0.65, 0.01, 0.13, 0, -dir * s * 0.61)
      }
  }
  for (const [x, z] of [
    [20, 7],
    [39, 29],
    [-38, 30],
    [-38, -10],
    [35, -40],
    [-1, -21],
  ]) {
    const h = 8.5
    box(navy, x, h / 2, z, 0.143, h, 0.144)
    box(coral, x, 1.06, z, 0.17, 1.34, 0.17)
    for (let j = 0; j < 5; j++) {
      box(navy, x, h, z + 0.59 * (j - 2), 0.34, 0.73, 0.57, 0, 0, -0.22)
      box(white, x, h - 0.02, z + 0.59 * (j - 2), 0.38, 0.56, 0.48, 0, 0, -0.22)
    }
  }
  for (const [x, y, z] of [
    [4, 0, 29],
    [5, 0, 29],
    [16, 0, 28],
    [17, 0, 28],
    [-12, 3.2, -26],
    [-4, 3.2, -26],
    [10, 0, -2],
    [33, 0, -2],
    [-14, 0, 20],
    [-14, 0, 4],
  ]) {
    box(navy, x, y + 1.72, z, 0.05, 3.44, 0.05)
    const col = x % 2 ? teal : coral
    for (let i = 0; i < 16; i++) {
      const r = i / 16
      box(
        i === 4 || i === 6 ? white : col,
        x + 0.17 + 0.09 * Math.sin(r * 5),
        y + 3.34 - i * 0.115,
        z + 0.066 * Math.sin(r * 6),
        0.45 + 0.18 * r,
        0.124,
        0.026,
        0,
        0.18 * r,
      )
    }
  }
  bake()
  // Colourful low-poly pines and sunlit crowns outside the riding lanes.
  for (let i = 0; i < 57; i++) {
    const x = i < 20 ? 44.8 : i < 40 ? -45 : random() * 80 - 40
    const z = i < 40 ? random() * 79 - 42 : 39
    const h = 4.5 + random() * 6
    add(new T.CylinderGeometry(0.16, 0.23, h * 0.75, 7), '#72412e', x, h * 0.28, z, 1, 1, 1)
    for (let j = 0; j < 3; j++) {
      rock(
        ['#126055', '#158467', '#5caf5a'][j],
        x + random() * 0.54,
        h * (0.62 + j * 0.14),
        z,
        2.22 - j * 0.24,
        1.88,
        2.04 - j * 0.25,
        random(),
      )
    }
  }
  bake()
  const tide = coast(scene, capture)
  return (seconds: number, p: T.Vector3) => {
    const x = Math.round(p.x / 3) * 3,
      z = Math.round(p.z / 3) * 3
    sun.position.set(x - 23, 38, z - 18)
    sun.target.position.set(x, 0, z)
    tide(seconds)
  }
}
