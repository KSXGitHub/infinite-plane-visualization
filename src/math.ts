/** The scalar and vector helpers the rest of the scene is written with. */

/** A point or a direction in world space: x east, y up, z north. */
export type Vec3 = readonly [number, number, number]

/** A position on the frame, in half-frames from its centre. */
export type Frame = readonly [x: number, y: number]

export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x))

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t

/**
 * The same smooth step the shaders use, clamped and then eased.
 *
 * GLSL leaves `smoothstep` undefined where the first edge is above the second,
 * so the CPU twin takes the two edges in either order and this one is written
 * to match.
 */
export const smoothStep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** The remainder, always of the sign of `b`, which is what a tiling needs. */
export const wrap = (a: number, b: number): number => ((a % b) + b) % b

export const dot3 = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

export const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

/** `a` scaled to unit length, or unchanged where it has no length to scale. */
export const unit3 = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** The horizontal length of a direction, never zero, so it can be divided by. */
export const horizontal = (a: Vec3): number => Math.max(Math.hypot(a[0], a[2]), 1e-4)
