/**
 * The hash and the value noise, written here as they are written in GLSL.
 *
 * `src/shaders/common.glsl` holds the other copy, and the two must agree: the
 * ground paint is noise evaluated on the GPU, and the plants are placed by the
 * same noise on the CPU, so a drift between them puts grass on the road.
 *
 * The hash is 32-bit unsigned arithmetic, which in TypeScript means `imul` for
 * every multiply and `>>> 0` after it. A plain `*` would lose the low bits to
 * the 53-bit float the number is held in, and the two sides would disagree
 * everywhere.
 */

/** A number in [0, 1) from a pair of integers. */
export const hash2 = (x: number, y: number): number => {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0
  return ((n ^ (n >>> 16)) >>> 0) * 2.3283064e-10
}

/** Value noise on the unit grid, smoothed along both axes. */
export const valueNoise = (x: number, y: number): number => {
  const i = Math.floor(x)
  const j = Math.floor(y)
  let f = x - i
  let g = y - j
  f = f * f * (3 - 2 * f)
  g = g * g * (3 - 2 * g)
  const a = hash2(i, j) + (hash2(i + 1, j) - hash2(i, j)) * f
  const b = hash2(i, j + 1) + (hash2(i + 1, j + 1) - hash2(i, j + 1)) * f
  return a + (b - a) * g
}
