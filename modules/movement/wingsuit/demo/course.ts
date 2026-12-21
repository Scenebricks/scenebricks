/** Coordinates in world metres, flying toward -Z. */
export const finish = 820
export function center(distance: number) {
  const d = Math.max(0, distance)
  return 35 * Math.sin(d / 102) * Math.min(1, d / 150)
}
export function altitude(distance: number) {
  const d = Math.max(0, distance)
  return Math.max(42, 300 - d / 3.3 - 8 * Math.sin(d / 75) ** 2)
}
