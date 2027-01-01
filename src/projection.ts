/**
 * Where a point in the world lands on the frame, worked out on the CPU.
 *
 * The ground is drawn by solving each sight line in the shader, so this exists
 * for everything the shader cannot answer for: the labels on the sky, the
 * outline of the painted square, and what the crosshair is pointing at.
 *
 * Straight light inverts in closed form. Falling light does not, so `bend`
 * asks the opposite question instead, which sight line passes through this
 * point, and bisects for it.
 *
 * `src/shaders/life.vert.glsl` answers the same question for the GPU, and a
 * label parts company with the creature it names where the two disagree.
 */

import { EARTH_RADIUS } from './constants.ts'
import type { Frame, Vec3 } from './math.ts'
import { dot3, horizontal } from './math.ts'
import type { View } from './camera.ts'
import { L } from './camera.ts'
import type { NameKey } from './i18n/say.ts'
import type { Sandbox } from './state.ts'
import type { Fixture } from './world.ts'

/**
 * Which sight line of this camera passes through a point, by bisection.
 *
 * `lim` is how far outside the frame to search, in half-frames. A label only
 * matters near the frame, and the sky placement cuts it to just outside.
 */
export const bend = (view: View, px: number, py: number, pz: number, g: number, lim = 40): Frame | null => {
  const { f, r, u, k, G } = view
  const A = view.start
  const m0 = Math.hypot(f[0], f[2])
  const w: Frame = [f[0] / m0, f[2] / m0]
  const x = px - A[0]
  const z = pz - A[2]
  const Pr = x * r[0] + z * r[2]
  const Pw = x * w[0] + z * w[1]
  const uw = u[0] * w[0] + u[2] * w[1]
  const den = G * m0 + k * Pw
  if (den <= 0) {
    return null
  }
  let X = 0
  let a = 0
  let T = 0
  let qx = 0
  // How far the sight line through frame height `q` passes above or below the
  // point. It rises with `q`, so the crossing is what the bisection looks for.
  const miss = (q: number): number => {
    const mw = m0 + k * q * uw
    qx = (Pr * mw) / den
    const dr = k * qx
    const m = Math.hypot(mw, dr)
    const e = (A[1] + G * q * u[1]) / g
    a = 1 + e
    T = (f[1] + k * q * u[1]) / m
    X = ((Pw - G * q * uw) * mw + (Pr - G * qx) * dr) / m / g
    return e * (e + 2) + 2 * a * T * X - X * X - (py / g) * (py / g + 2)
  }
  let lo = Math.max(
    -lim * view.half,
    // Below this the sight line starts deeper than light can climb from.
    G > 0 && u[1] > 0 ? (-0.999 * (g + A[1])) / (G * u[1]) : -Infinity,
  )
  let hi = lim * view.half
  if (k > 0) {
    // Past this the sight line leaves no horizontal direction to fall along.
    const e = (1e-6 - m0) / (k * uw)
    if (uw > 0) {
      lo = Math.max(lo, e)
    }
    if (uw < 0) {
      hi = Math.min(hi, e)
    }
  }
  if (!(miss(lo) <= 0 && miss(hi) >= 0)) {
    return null
  }
  for (let i = 0; i < 60; i++) {
    const c = (lo + hi) / 2
    if (miss(c) > 0) {
      hi = c
    } else {
      lo = c
    }
  }
  miss(lo)
  // From under the ground the far half of the arc is behind the ceiling.
  return A[1] < 0 && X > a * T ? null : [qx / view.half, lo / view.half]
}

/** Where a point lands on the frame, or nothing where no sight line reaches it. */
export const project = (state: Sandbox, view: View, point: Vec3, ball: boolean): Frame | null => {
  let [x, y, z] = point
  const g = ball ? 0 : L(state)
  const A = view.start
  if (ball) {
    y -= (x * x + z * z) / (2 * EARTH_RADIUS)
  }
  if (g && state.b === 0) {
    // Every falling sight line leaves the eye, so the point is replaced by a
    // proxy one half-frame-metre out along the direction the light arrives
    // from, and the ordinary projection then handles it.
    const r = Math.hypot(x, z)
    const e = A[1] / g
    // The two heights are subtracted before anything is multiplied out. A
    // point near eye height then has its difference taken exactly, where
    // multiplying out first takes it between two large numbers that nearly
    // cancel.
    const C = ((A[1] - y) / g) * ((A[1] + y) / g + 2)
    const X = r / g
    if (A[1] < 0 && X * X > -C) {
      return null
    }
    x /= r
    z /= r
    y = A[1] + (X * X - C) / (2 * X * (1 + e))
  } else if (g && Math.hypot(view.f[0], view.f[2]) > 1e-30) {
    // A centre line pointing straight up or down is bisected like any other,
    // because the frame's own sight lines still lean away from it along the
    // ground. The test is against a length of zero, which would leave `bend`
    // without a direction to measure along.
    return bend(view, x, y, z, g)
  }
  const w: Vec3 = [x - view.F[0], y - view.F[1], z - view.F[2]]
  const l = dot3(w, view.f)
  const q = 1 + l * view.k
  if (q <= 1e-9) {
    return null
  }
  return [dot3(w, view.r) / q / view.half, dot3(w, view.u) / q / view.half]
}

/** Where a falling sight line meets the ground, and where it rose out of it. */
export interface Fall {
  /** The horizontal length of the direction, which lengths are measured in. */
  readonly m: number
  /** The slope of the sight line where it starts. */
  readonly T: number
  /** How far back it left the ground. */
  readonly up: number
  /** How far along it meets the ground, from above or from below. */
  readonly t: number
}

export const fall = (p: Vec3, f: Vec3, g: number, low: boolean): Fall | null => {
  const m = horizontal(f)
  const e = p[1] / g
  const T = f[1] / m
  const X = (1 + e) * T
  const C = e * (e + 2)
  const s = X * X + C
  if (e <= -1 || s < 0) {
    return null
  }
  const q = Math.sqrt(s)
  // Each root is written so that the subtraction of two nearly equal numbers
  // falls on the side that keeps its digits.
  const up = g * (X > 0 ? -C / (X + q) : X - q)
  const dn = g * (X > 0 ? X + q : C / (q - X || 1))
  return { m, T, up, t: low ? up : dn }
}

/** What the crosshair is pointing at. */
export interface Aimed {
  /** What it is, or nothing where it is pointing at the sky. */
  what: NameKey | null
  /** Whether it is the underside, which is what a viewer below the ground sees. */
  under: boolean
  /** How far away it is along the sight line, in metres. */
  readonly t: number
  /** How much the light from it is shifted, as a ratio of wavelengths. */
  readonly s: number
}

export const pick = (state: Sandbox, view: View, ball: boolean, fixtures: readonly Fixture[]): Aimed => {
  const g = ball ? 0 : L(state)
  const f = view.f
  const p = g ? view.start : view.F
  const low = view.eye[1] < 0
  let t = Infinity
  let what: NameKey | null = null
  let un = false
  let hy = 0
  let lm = view.k ? -1 / view.k : -1e30
  let m = 1
  let ground: Fall | null = null
  if (g) {
    ground = fall(p, f, g, p[1] < 0)
    lm = view.lm
    if (ground) {
      m = ground.m
      lm = view.lm * m
      if (ground.t >= lm) {
        t = ground.t
        what = 'ground'
        un = p[1] < 0
      }
    }
  } else if (ball) {
    const b = dot3(p, f) + EARTH_RADIUS * f[1]
    const c = dot3(p, p) + 2 * EARTH_RADIUS * p[1]
    const s = b * b - c
    if (s >= 0) {
      const q = Math.sqrt(s)
      let r = b < 0 ? c / (q - b) : -b - q
      if (r < lm) {
        r = b < 0 ? q - b : c / (-b - q || -1)
        un = true
      }
      if (r >= lm) {
        t = r
        what = 'ground'
      }
    }
  } else if (f[1] !== 0) {
    const r = -p[1] / f[1]
    if (r >= lm) {
      t = r
      what = 'ground'
      un = f[1] > 0
    }
  }
  if (what && state.x + p[0] + (f[0] / m) * t > 80) {
    what = 'sea'
  }
  const lo = ground ? Math.max(lm, ground.up) : lm
  if (!low) {
    for (const o of fixtures) {
      const c: Vec3 = [o.x - state.x, 0, o.z - state.z]
      const by = ball ? -(c[0] ** 2 + c[2] ** 2) / (2 * EARTH_RADIUS) : 0
      let a = -1e30
      let b = 1e30
      // The slab along each axis, intersected. Under falling light only the
      // two horizontal slabs are taken, and the height is then checked against
      // the circle the light follows.
      for (const i of g ? [0, 2] : [0, 1, 2]) {
        const dd = (g ? f[i] / m : f[i]) || 1e-12
        const cc = i === 1 ? by + o.size[1] : c[i]
        const u = (cc - p[i]) / dd
        const k = Math.abs(o.size[i] / dd)
        a = Math.max(a, u - k)
        b = Math.min(b, u + k)
      }
      if (a > b || a < lo || a > t) {
        continue
      }
      if (g) {
        // The loop runs only for an eye above the plane, and from there every
        // falling sight line comes back down to it, so this narrows the type
        // rather than answering a sight line.
        if (!ground) {
          continue
        }
        const x = a / g
        const e = p[1] / g
        const w = e * (e + 2) + 2 * (1 + e) * ground.T * x - x * x
        const y = (g * w) / (Math.sqrt(Math.max(0, 1 + w)) + 1)
        if (y < 0 || y > 2 * o.size[1]) {
          continue
        }
        hy = y
      }
      t = a
      what = o.mesh
      un = false
    }
  }
  return {
    what,
    under: what !== null && un,
    t: g && state.b === 1 ? t : t - lm,
    s: g ? (1 + hy / g) / (1 + p[1] / g) : 1,
  }
}
