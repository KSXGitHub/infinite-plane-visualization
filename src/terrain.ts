/**
 * Where the forest and the meadows are, written here as in GLSL.
 *
 * `src/shaders/common.glsl` holds the other copy. The ground shader paints
 * them and the plant placement reads them, so the two must agree or a tree
 * stands on bare paint.
 *
 * Each answers for a point on the ground, in metres east and north of where
 * the viewer starts.
 */

import { smoothStep } from './math.ts'
import { valueNoise } from './hash.ts'

/** How far inside the forest a point is, in metres. Negative is outside it. */
export const forest = (x: number, z: number): number => {
  const a = Math.abs(x + 540) - 320
  const b = Math.abs(z - 640) - 470
  return (
    90 +
    (valueNoise(x * 0.012, z * 0.012) - 0.5) * 110 +
    (valueNoise(x * 0.05, z * 0.05) - 0.5) * 26 -
    Math.hypot(Math.max(a, 0), Math.max(b, 0)) -
    Math.min(Math.max(a, b), 0)
  )
}

/** How much of the land at a point is green at all: inland, out of the salt wind. */
export const green = (x: number, z: number): number =>
  smoothStep(73, 64, x) * smoothStep(-1700, -1200, x) * smoothStep(3000, 2300, Math.abs(z))

/**
 * How far into the open grassland that runs up to the tree line a point is.
 *
 * It rises away from the wood and falls to nothing inside it, so the grass is
 * thickest on the open ground beside the trees rather than under them.
 * `src/shaders/common.glsl` carries the same one for the GPU.
 */
export const besideTheWood = (intoTheWood: number): number =>
  smoothStep(-320, -80, intoTheWood) * smoothStep(60, -20, intoTheWood)

/**
 * How much meadow covers a point, kept off the track, the road, the dock and
 * the painted square.
 */
export const meadow = (x: number, z: number): number => {
  const g = green(x, z)
  if (!g) {
    return 0
  }
  const n =
    valueNoise(x * 0.017 + 7, z * 0.017 + 7) * 0.64 +
    valueNoise(x * 0.063, z * 0.063) * 0.26 +
    valueNoise(x * 0.21, z * 0.21) * 0.1 +
    0.16 * smoothStep(-130, 0, forest(x, z)) +
    0.12 * besideTheWood(forest(x, z))
  return (
    smoothStep(0.49, 0.57, n) *
    g *
    smoothStep(0.6, 2.5, Math.max(Math.abs(x - 4), Math.abs(z - 18)) - 5) *
    smoothStep(3.1, 4.2, Math.abs(x + 6)) *
    smoothStep(4.9, 6, Math.abs(x - 40)) *
    smoothStep(0, 2, Math.max(Math.abs(x - 60) - 14, Math.abs(z - 142) - 32))
  )
}
