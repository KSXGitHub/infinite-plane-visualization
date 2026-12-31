/**
 * Filling the sprite buffer with the sky, one pane at a time.
 *
 * The bodies are drawn farthest first, galaxies then stars then planets, so
 * that a planet's disc covers a star behind it even where the depth buffer
 * cannot tell them apart.
 *
 * A body's brightness is its stored magnitude corrected for how far away it is
 * drawn, dimmed by the air along the sight line, and then turned into an
 * opacity. Zooming in brightens everything, as a spyglass does.
 */

import type { Say } from '../i18n/say.ts'
import { EARTH_RADIUS, LIGHT_YEAR, SCALE_HEIGHT } from '../constants.ts'
import { dot3, type Vec3 } from '../math.ts'
import type { View } from '../camera.ts'
import { L } from '../camera.ts'
import { depthOf } from '../depth.ts'
import { extinction } from '../scales.ts'
import type { Sandbox } from '../state.ts'
import type { Sky } from './catalogue.ts'
import { PLANETS, SATURN_POLE, SUN } from './planets.ts'
import { place, placed, type Placed } from './place.ts'
import { KIND, Sprites } from './sprites.ts'

/** One name the overlay may draw, with where it sits and what it is about. */
export interface Label {
  /** Where the body is on the pane, in CSS pixels from its centre. */
  readonly X: number
  readonly Y: number
  /** Its radius in CSS pixels, which a name is placed clear of. */
  readonly R: number
  readonly m: number
  readonly name: string
  readonly x: number
  readonly y: number
  readonly z: number
  /** Where it is on the frame, so that the sphere of view can re-test it. */
  readonly ox: number
  readonly oy: number
}

/** What the crosshair found in the sky. */
export interface Aim {
  readonly name: string
  readonly m: number
  readonly s: number
  readonly d: number
}

export interface Filled {
  readonly count: number
  readonly labels: Label[]
  readonly aim: Aim | null
}

/**
 * Whether Earth is in the way of a body.
 *
 * Only the round pane can hide one: on the plane every sight line that reaches
 * the sky has already left the ground behind.
 */
const hidden = (view: View, ball: boolean, ox: number, oy: number): boolean => {
  if (!ball) {
    return false
  }
  const f = view.f
  const Q: Vec3 = [
    (view.r[0] * ox + view.u[0] * oy) * view.half,
    (view.r[1] * ox + view.u[1] * oy) * view.half,
    (view.r[2] * ox + view.u[2] * oy) * view.half,
  ]
  const p: Vec3 = [view.F[0] + Q[0], view.F[1] + Q[1], view.F[2] + Q[2]]
  const d: Vec3 = [f[0] + view.k * Q[0], f[1] + view.k * Q[1], f[2] + view.k * Q[2]]
  const a = dot3(d, d)
  const b = dot3(p, d) + EARTH_RADIUS * d[1]
  const c = dot3(p, p) + 2 * EARTH_RADIUS * p[1]
  const s = b * b - a * c
  return s >= 0 && (-b + Math.sqrt(s)) / a > (view.k ? -1 / view.k : -1e30)
}

/**
 * Fill the buffer with the sky of one pane.
 *
 * `height` is the pane's height in canvas pixels and `scale` the canvas pixels
 * per CSS pixel. `first` says whether this pane is the one the crosshair reads,
 * so that a split screen reports what the left pane shows.
 */
export const fill = (
  sprites: Sprites,
  say: Say,
  state: Sandbox,
  view: View,
  sky: Sky,
  ball: boolean,
  asp: number,
  height: number,
  scale: number,
  first: boolean,
): Filled => {
  sprites.reset()
  const labels: Label[] = []
  let aim: Aim | null = null
  const out: Placed = placed()
  const g = ball ? 0 : L(state)
  const f = view.f
  const free = state.b === 0
  const low = view.eye[1] < 0
  const side = ball ? 0 : g ? (view.start[1] < 0 ? -1 : 1) : state.b === 1 ? -Math.sign(f[1]) : low ? -1 : 1
  const px = free ? height / 2 / (view.k * view.half) : height / 2
  // A spyglass gathers light, so zooming in past 60° brightens the sky.
  const zoom = free && state.fov < 60 ? 2 * Math.log10(60 / state.fov) : 0
  const be = low ? 0 : extinction(state)
  const kh = view.k * view.half

  /** How much of a body's light the air leaves, `n` being how much it absorbs. */
  const air = (n: number): number => {
    if (!be) {
      return 1
    }
    const e = (f[1] + kh * out.y * view.u[1]) / Math.hypot(1, kh * out.x, kh * out.y)
    const h = view.eye[1]
    if (state.b === 1 && !g) {
      return Math.exp((-n * be * SCALE_HEIGHT) / Math.max(Math.abs(e), 1e-3))
    }
    if (ball && e < 0) {
      // Looking down past the limb, the sight line crosses the whole air
      // twice, which is the long way round the curve.
      const q = Math.max(0, (EARTH_RADIUS + h) * Math.sqrt(1 - e * e) - EARTH_RADIUS)
      return Math.exp(-n * be * Math.exp(-q / SCALE_HEIGHT) * Math.sqrt(6.283 * EARTH_RADIUS * SCALE_HEIGHT))
    }
    return Math.exp((-n * be * Math.exp(-h / SCALE_HEIGHT) * SCALE_HEIGHT) / Math.max(e, ball ? 0.03 : 1e-4))
  }

  /**
   * Offer a body to the crosshair and to the names.
   *
   * `show` says whether this body is one a name is ever drawn for, and `seen`
   * how much of its light survives the air: a body the haze has swallowed
   * reports nothing.
   */
  const note = (
    name: string,
    m: number,
    rad: number,
    x: number,
    y: number,
    z: number,
    show: boolean,
    seen: number,
  ): void => {
    if (seen < 0.1) {
      return
    }
    const X = (out.x * height) / 2 / scale
    const Y = (out.y * height) / 2 / scale
    const R = rad / scale
    const reach = R + (show ? 9 : 4)
    if (first && X * X + Y * Y < reach * reach && (!aim || m < aim.m) && !hidden(view, ball, out.x, out.y)) {
      aim = {
        name,
        m,
        s: out.shift,
        d: Math.hypot(x - state.x, y - (free ? state.h : 0), z - state.z),
      }
    }
    if (state.names && show && name) {
      labels.push({ X, Y, R, m, name, x, y, z, ox: out.x, oy: out.y })
    }
  }

  const galaxies = state.galaxies ? sky.galaxies : null
  if (galaxies) {
    for (let i = 0; i < galaxies.n; i++) {
      const x = galaxies.x[i]
      const y = galaxies.y[i]
      const z = galaxies.z[i]
      if (!place(out, state, view, x, y, z, g, side)) {
        continue
      }
      let rad = galaxies.r[i] * out.size * px
      const mg = (rad / height) * 2
      if (Math.abs(out.x) > asp + mg + 0.02 || Math.abs(out.y) > 1.02 + mg) {
        continue
      }
      sprites.depth = depthOf(out.t)
      const X = out.x
      const Y = out.y
      const m = galaxies.m[i] + 5 * Math.log10(out.d) - zoom
      const seen = air(5)
      const al = Math.min(0.85, Math.max(0.13, 0.8 - (m - 6) * 0.078)) * seen
      sprites.tint(galaxies.mi[i] / (state.shift ? out.shift : 1))
      let c = 1
      let sn = 0
      let q = 1
      if (galaxies.q[i] && rad > 2 * scale) {
        // Place a second point one radius along the major axis, so that the
        // disc is drawn at the tilt the catalogue gives it.
        const t = galaxies.r[i]
        if (place(out, state, view, x + galaxies.ax[i] * t, y + galaxies.ay[i] * t, z + galaxies.az[i] * t, g, 0)) {
          const u = out.x - X
          const w = out.y - Y
          const l = Math.hypot(u, w)
          if (l > 0) {
            c = u / l
            sn = w / l
            rad = (l * height) / 2
            q = Math.max(0.12, galaxies.q[i])
          }
        }
        out.x = X
        out.y = Y
      }
      rad = Math.max(rad * 1.25, 1.9 * scale)
      sprites.put(X / asp, Y, rad, KIND.galaxy, al, c, sn, q)
      note(galaxies.name[i], m + 4, Math.min(rad, 30 * scale), x, y, z, galaxies.q[i] > 0, seen)
    }
  }

  const stars = state.stars ? sky.stars : null
  if (stars) {
    for (let i = 0; i < stars.n; i++) {
      const x = stars.x[i]
      const y = stars.y[i]
      const z = stars.z[i]
      if (!place(out, state, view, x, y, z, g, side)) {
        continue
      }
      if (Math.abs(out.x) > asp + 0.02 || Math.abs(out.y) > 1.02) {
        continue
      }
      const m = stars.m[i] + 5 * Math.log10(out.d) - zoom
      if (m > 15) {
        continue
      }
      sprites.depth = depthOf(out.t)
      sprites.tint(stars.mi[i] / (state.shift ? out.shift : 1))
      const rad = scale * Math.min(9, Math.max(1.15, 1.2 + (5.6 - m) * 0.62))
      const seen = air(5)
      sprites.put(out.x / asp, out.y, rad, KIND.star, Math.min(1, Math.max(0.12, 0.34 + (6.2 - m) * 0.17)) * seen)
      const name = stars.name[i]
      note(name || 'Star', m, rad, x, y, z, Boolean(name) && (m < 3.4 || out.d < 12 * LIGHT_YEAR), seen)
    }
  }

  if (state.planets) {
    // Farthest first, so that the Moon's disc covers what is behind it and
    // the Sun's glare covers everything.
    for (let p = PLANETS.length - 1; p >= 0; p--) {
      const planet = PLANETS[p]
      const [x, y, z] = planet.at
      if (!place(out, state, view, x, y, z, g, side)) {
        continue
      }
      sprites.depth = depthOf(out.t)
      const X = out.x
      const Y = out.y
      const disc = planet.radius * out.size * px
      const m = planet.magnitude - 55.875 + 5 * Math.log10(out.d) - zoom
      if (Math.abs(X) > asp + 0.05 + (disc * 5) / height || Math.abs(Y) > 1.05 + (disc * 5) / height || m > 15) {
        continue
      }
      sprites.paint(planet.colour)
      if (state.shift && out.shift > 1) {
        // A blueshifted planet keeps its own colour, lightened towards the
        // blue-white a shifted sunlit surface takes.
        const w = 1 - 1 / out.shift
        sprites.colour[0] += (0.62 - sprites.colour[0]) * w
        sprites.colour[1] += (0.74 - sprites.colour[1]) * w
        sprites.colour[2] += (1 - sprites.colour[2]) * w
      }
      const point = scale * Math.min(9, Math.max(1.3, 1.3 + (5.6 - m) * 0.62))
      const al = Math.min(1, Math.max(0.15, 0.34 + (6.2 - m) * 0.17))
      let rad = point
      if (planet.name === 'sun' && m < 2) {
        const glare = Math.max(disc * 3.5, scale * Math.min(26, Math.max(4, 12 - m * 0.55)))
        rad = Math.max(disc, 3 * scale * Math.min(1, glare / (20 * scale)))
        sprites.put(X / asp, Y, glare, KIND.sunWithGlare, air(0.12), rad / glare)
      } else if (planet.name === 'saturn' && disc > 1.6 * scale) {
        place(out, state, view, x + SATURN_POLE[0] * 1e9, y + SATURN_POLE[1] * 1e9, z + SATURN_POLE[2] * 1e9, g, 0)
        const u = out.x - X
        const w = out.y - Y
        const l = Math.hypot(u, w) || 1
        const B =
          (SATURN_POLE[0] * (x - state.x) + SATURN_POLE[1] * y + SATURN_POLE[2] * (z - state.z)) /
          Math.hypot(x - state.x, y, z - state.z)
        out.x = X
        out.y = Y
        rad = disc * 2.4
        sprites.put(X / asp, Y, rad, KIND.saturn, air(2), w / l, -u / l, Math.abs(B), B > 0 ? -1 : 1)
      } else if (disc > 1.6 * scale || (planet.name === 'moon' && m < 0)) {
        rad = Math.max(disc, 3 * scale)
        if (planet.name === 'moon' && disc < 12 * scale) {
          sprites.put(X / asp, Y, scale * 16, KIND.star, 0.22 * air(2))
        }
        const w: Vec3 = [SUN.at[0] - x, SUN.at[1] - y, SUN.at[2] - z]
        const l = Math.hypot(w[0], w[1], w[2])
        sprites.put(X / asp, Y, rad, KIND.litBall, air(2), dot3(w, view.r) / l, dot3(w, view.u) / l, -dot3(w, f) / l)
      } else {
        sprites.put(X / asp, Y, point, KIND.star, al * air(5))
      }
      note(
        say.name[planet.name],
        m - 30,
        rad,
        x,
        y,
        z,
        true,
        planet.name === 'sun' ? 1 : air(planet.name === 'moon' ? 2 : 5),
      )
    }
  }

  return {
    count: sprites.count,
    labels: ball ? labels.filter(l => !hidden(view, ball, l.ox, l.oy)) : labels,
    aim,
  }
}
