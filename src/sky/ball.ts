/**
 * The sky as it appears on the sphere of view.
 *
 * The sphere shows every direction the viewer could look, seen from behind and
 * above, with the near half cut away. The bodies are put on it as plain dots,
 * bright ones larger, so that the frame's own outline can be seen against the
 * whole sky rather than against the part the frame happens to hold.
 *
 * The ground shader draws the sphere itself and builds the same basis in its
 * `uMode == 1` branch, so a change to one of them belongs in both.
 */

import { SCALE_HEIGHT } from '../constants.ts'
import { cross3, dot3, unit3, type Vec3 } from '../math.ts'
import type { View } from '../camera.ts'
import { L } from '../camera.ts'
import { extinction } from '../scales.ts'
import type { Sandbox } from '../state.ts'
import type { Sky } from './catalogue.ts'
import { PLANETS } from './planets.ts'
import { KIND, Sprites } from './sprites.ts'

/** How many of the brightest stars the sphere is worth drawing. */
const STARS_SHOWN = 900

/** How many of those are drawn as the larger, brighter dots. */
const BRIGHT = 60

/** How far the dots reach from the middle of the sphere, matching the shader. */
const EDGE = 1.03

export const fillBall = (sprites: Sprites, state: Sandbox, view: View, sky: Sky, scale: number): number => {
  sprites.reset()
  const g = state.world === 1 ? 0 : L(state)
  const A = view.eye
  const be = A[1] < 0 ? 0 : extinction(state) * Math.exp(-A[1] / SCALE_HEIGHT)
  const f = view.f
  const u = view.u
  // The sphere is turned to face the viewer from behind, leaning back as the
  // view tilts up so that neither pole hides what is being looked at.
  const cl = Math.min(1, Math.max(-1, f[1] * 3 - 0.5))
  const Fh = unit3([f[0] - u[0] * f[1], 0, f[2] - u[2] * f[1]])
  const V = unit3([Fh[0] * 0.9, 0.42 * cl, Fh[2] * 0.9])
  const R = view.r
  const crossed = cross3(V, R)
  const W0 = unit3(crossed)
  const W: Vec3 = W0[1] < 0 ? [-W0[0], -W0[1], -W0[2]] : W0
  const side = state.world === 1 ? 0 : A[1] < 0 ? -1 : 1

  const dot = (bx: number, by: number, bz: number, rad: number, opacity: number): void => {
    if (side > 0 ? by <= 0 : side < 0 && by >= 0) {
      return
    }
    const x = bx - (state.x + A[0])
    const z = bz - (state.z + A[2])
    let Y = by - A[1]
    if (g) {
      if (by <= -g) {
        return
      }
      const r = Math.hypot(x, z) || 1e-9
      const e = A[1] / g
      const a = 1 + e
      const X = r / g
      const C = e * (e + 2)
      const t = (X * X - C + (by / g) * (by / g + 2)) / (2 * X * a)
      if (a <= 0) {
        return
      }
      if (e < 0 && t > 0) {
        const q = a * a * t * t + C
        if (q >= 0 && X > -C / (a * t + Math.sqrt(q))) {
          return
        }
      }
      Y = t * r
    }
    const l = Math.hypot(x, Y, z)
    const d: Vec3 = [x / l, Y / l, z / l]
    if (dot3(d, V) < 0) {
      return
    }
    let al = opacity
    if (be) {
      al *= Math.exp((-(rad > 3 ? 0.5 : 5) * be * SCALE_HEIGHT) / Math.max(d[1], 0.002))
    }
    sprites.put(dot3(d, R) / EDGE, dot3(d, W) / EDGE, rad * scale, KIND.star, al)
  }

  sprites.depth = 0
  sprites.paint([1, 1, 1])
  const stars = state.stars ? sky.stars : null
  if (stars) {
    for (let i = 0; i < Math.min(stars.n, STARS_SHOWN); i++) {
      dot(stars.x[i], stars.y[i], stars.z[i], i < BRIGHT ? 1.5 : 1.1, i < BRIGHT ? 1 : 0.6)
    }
  }
  if (state.planets) {
    PLANETS.forEach((planet, i) => {
      sprites.paint(planet.colour)
      dot(planet.at[0], planet.at[1], planet.at[2], i < 1 ? 4 : i < 2 ? 2.6 : 1.8, 1)
    })
  }
  return sprites.count
}
