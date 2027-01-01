/**
 * Where one body of the sky lands on the frame.
 *
 * This answers the same question as `project`, for the bodies rather than for
 * the ground, and it answers more of it: how far away the body is for its
 * brightness, how large it is drawn, and how much its light is shifted.
 *
 * The answer is written into a record the caller owns rather than returned.
 * Every body in both catalogues is placed on every frame the camera moves, so
 * a returned object would be fifteen thousand allocations a frame.
 */

import type { View } from '../camera.ts'
import type { Sandbox } from '../state.ts'
import { bend } from '../projection.ts'

/**
 * Half the frame height of the field of view a retreated camera's brightness
 * is measured against, which is 60°.
 */
const REFERENCE_HALF_FRAME = 0.577

/** Where `place` leaves its answer. */
export interface Placed {
  /** Where the body is on the frame, in half-frames from its centre. */
  x: number
  y: number
  /** How far away it is for its brightness, in metres. */
  d: number
  /** How large it is drawn, as a multiplier on its radius in metres. */
  size: number
  /** The ratio of the wavelength it is seen at to the one it left at. */
  shift: number
  /** How far along the sight line it is, which its depth is written from. */
  t: number
}

export const placed = (): Placed => ({ x: 0, y: 0, d: 1, size: 1, shift: 1, t: 0 })

/**
 * Place one body, or report that no sight line of this camera reaches it.
 *
 * `side` says which half of the sky this camera can see at all: 1 for above
 * the ground, -1 for below it, and 0 for a camera that sees both. Testing it
 * first is what keeps the whole catalogue from being projected twice.
 */
export const place = (
  out: Placed,
  state: Sandbox,
  view: View,
  bx: number,
  by: number,
  bz: number,
  g: number,
  side: number,
): boolean => {
  if (side > 0 ? by <= 0 : side < 0 && by >= 0) {
    return false
  }
  if (g && by <= -g) {
    return false
  }
  const A = view.start
  const f = view.f
  const F = view.F
  const k = view.k
  const free = state.b === 0
  let x = bx - state.x
  let y = by
  let z = bz - state.z
  out.shift = 1
  if (free) {
    if (g) {
      const rr = Math.hypot(x, z) || 1e-9
      const e = A[1] / g
      const a = 1 + e
      const X = rr / g
      const C = e * (e + 2)
      const t = (X * X - C + (y / g) * (y / g + 2)) / (2 * X * a)
      if (e < 0 && t > 0) {
        // From under the ground, the ground itself is a ceiling the sight
        // line would have to pass through.
        const q = a * a * t * t + C
        if (q >= 0 && X > -C / (a * t + Math.sqrt(q))) {
          return false
        }
      }
      out.shift = (1 + y / g) / a
      out.d = Math.hypot(rr, y - A[1])
      out.t = rr
      out.size = 1 / (rr * Math.hypot(1, t))
      // A proxy point one metre out along the direction the light arrives
      // from, which the ordinary projection below then handles.
      x /= rr
      z /= rr
      y = A[1] + t
    } else {
      out.d = Math.hypot(x, y - A[1], z)
      out.size = 1 / out.d
    }
  }
  const wx = x - F[0]
  const wy = y - F[1]
  const wz = z - F[2]
  const l = wx * f[0] + wy * f[1] + wz * f[2]
  const q = 1 + k * l
  if (q <= 1e-9) {
    return false
  }
  if (!g || !free) {
    out.t = l + view.D
  }
  if (!free) {
    // A retreated camera has no single eye point, so brightness is measured
    // from the frame instead: a body is as bright as it would be to an eye
    // seeing that frame at a 60° field of view.
    out.d = (q * view.half) / REFERENCE_HALF_FRAME
    out.size = 1 / (q * view.half)
    const m0 = Math.hypot(f[0], f[2])
    if (g && m0 > 1e-4) {
      const e = A[1] / g
      const a0 = 1 + e
      if (a0 <= 0) {
        return false
      }
      out.shift = (1 + y / g) / a0
      if (k) {
        out.t = Math.hypot(x - A[0], z - A[2])
        const p = bend(view, x, y, z, g, 1.2)
        if (!p) {
          return false
        }
        out.x = p[0]
        out.y = p[1]
        return true
      }
      // In parallel projection every sight line has the same slope, so the
      // one through this body can be solved for rather than searched for.
      const dx = x - A[0]
      const dz = z - A[2]
      const w0 = f[0] / m0
      const w1 = f[2] / m0
      const Pw = (dx * w0 + dz * w1) / g
      const t = f[1] / m0
      const c = e * (e + 2) + 2 * t * a0 * Pw - Pw * Pw - (y / g) * (y / g + 2)
      const B = a0 / m0
      const s = B * B - c
      // Written out, this is (a0 * t - Pw)^2 + (1 + y / g)^2, a sum of two
      // squares, so only a rounding error can bring it under zero.
      if (s < 0) {
        return false
      }
      const h = -c / (B + Math.sqrt(s))
      const a = a0 + h * view.u[1]
      // The basis carries no roll, so `view.u[1]` is `m0`, which makes this
      // `m0` times the square root of `s`. Only a rounding error can bring it
      // under zero.
      if (a <= 0) {
        return false
      }
      if (e < 0 && t > 0) {
        const s2 = a * a * (t * t + 1) - 1
        if (s2 >= 0 && Pw - h * (view.u[0] * w0 + view.u[2] * w1) > a * t - Math.sqrt(s2)) {
          return false
        }
      }
      out.x = (dx * view.r[0] + dz * view.r[2]) / view.half
      out.y = (h * g) / view.half
      out.t = (Pw - h * (view.u[0] * w0 + view.u[2] * w1)) * g
      return true
    }
  }
  out.x = (wx * view.r[0] + wy * view.r[1] + wz * view.r[2]) / q / view.half
  out.y = (wx * view.u[0] + wy * view.u[1] + wz * view.u[2]) / q / view.half
  return true
}
