import { Vector3 } from 'three'
import type { Rail } from '../../vehicles/rail-grind'

export const lines = ['Twin curves', 'Stairs', 'Big air', 'Bowl', 'Halfpipe', 'Pier'] as const
export type Line = (typeof lines)[number]
export const pipeCenter = { x: -26, y: 0, z: 12 }
export const starts = {
  'Twin curves': { x: 7.7, y: 0, z: 27.5, heading: 0 },
  Stairs: { x: -8, y: 3.2, z: -32.5, heading: Math.PI },
  'Big air': { x: -40.5, y: 9.4, z: -38, heading: Math.PI / 2 },
  Bowl: { x: 16, y: 0, z: 1, heading: 0 },
  Halfpipe: { ...pipeCenter, heading: 0 },
  Pier: { x: 0, y: 0, z: 17.5, heading: 0 },
} satisfies Record<Line, object>

export function parkRails(): Rail[] {
  const point = (x: number, z: number, y = 0.57) => new Vector3(x, y, z)
  function lane(x: number, id: string): Rail {
    return {
      id,
      start: point(x, 21),
      via: [point(x, 17), point(x + 1, 12), point(x + 4, 7), point(x + 5, 2)],
      end: point(x + 5, -3),
    }
  }
  const stair = (x: number, id: string): Rail => ({
    id,
    start: point(x, -26, 4.04),
    end: point(x, -14, 0.55),
  })
  return [
    { id: 'pier', start: point(0, 11), end: point(0, -7) },
    lane(7.7, 'coral'),
    lane(9.5, 'lagoon'),
    stair(-8, 'steps'),
    stair(-10.1, 'steps-east'),
    stair(-5.9, 'steps-west'),
    { id: 'pool', start: point(21, -13.1, -2.56), end: point(21, -24.9, -2.56) },
    { id: 'bank', start: point(29, 20, 1.48), end: point(29, 11, 1.48) },
  ]
}
