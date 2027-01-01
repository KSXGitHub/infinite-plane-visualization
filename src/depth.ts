/**
 * The depth value a distance is written to the depth buffer as.
 *
 * `depthOf` in `src/shaders/common.glsl` is the other copy. It writes the same
 * value into the buffer's own range, which is this one through `.5 + .5 * z`,
 * the transform a clip-space depth already goes through. The ground writes
 * its depth on the GPU and a sprite carries one from here, so where the two
 * disagree a star sinks into the ground.
 *
 * Distances here run from centimetres to 10²⁷ metres, and the buffer holds a
 * 32-bit float. Reading the bits of `1 + |t|` as an integer gives a value that
 * grows like its logarithm and, unlike `log2`, never puts two nearby distances
 * in the wrong order.
 */

const bits = new Float32Array(1)
const asInteger = new Int32Array(bits.buffer)

/** The exponent and mantissa of 1.0, which is where the scale starts. */
const ONE_BITS = 1065353216

/** The span of the bits used, chosen so that 10²⁷ metres lands just inside 1. */
const SPAN = 754974720

export const depthOf = (t: number): number => {
  bits[0] = 1 + Math.abs(t)
  return Math.sign(t) * Math.min(1, (asInteger[0] - ONE_BITS) / SPAN)
}
