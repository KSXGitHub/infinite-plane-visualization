/**
 * The three sentences under the frame: what the crosshair points at, where
 * the horizon is, and what the painted square looks like.
 *
 * Every sentence is worked out from the state and the view alone and handed
 * back as text, so what the page claims can be checked without drawing it.
 */

import { EARTH_RADIUS, RADIANS } from './constants.ts'
import type { NameKey, Say } from './i18n/say.ts'
import type { Frame, Vec3 } from './math.ts'
import type { View } from './camera.ts'
import { L } from './camera.ts'
import { project } from './projection.ts'
import { pick } from './projection.ts'
import type { Sandbox } from './state.ts'
import { deg, dist, shape, sig, sup } from './words.ts'
import type { Aim } from './sky/bodies.ts'
import type { Fixture } from './world.ts'

/** One living thing, as the crosshair sees it. */
export interface Item {
  /** What it is called, already in the language the page is speaking. */
  readonly name: string
  readonly at: Vec3
  /** How large it is, in metres, which decides how near the crosshair must be. */
  readonly radius: number
}

export interface Scene {
  readonly say: Say
  readonly state: Sandbox
  readonly view: View
  /** What the sky reported, if the crosshair is on a body. */
  readonly aim: Aim | null
  readonly items: readonly Item[]
  readonly fixtures: readonly Fixture[]
  /** The painted square's corners on the frame, as the overlay drew them. */
  readonly corners: readonly (Frame | null)[]
  /** The pane's width in half-frames. */
  readonly asp: number
  /** The pane's height in CSS pixels. */
  readonly height: number
}

export interface Readout {
  /** What the crosshair points at. */
  readonly aimed: string
  /** Where the horizon is. */
  readonly horizon: string
  /** What the painted square looks like. */
  readonly square: string
}

/** The things the crosshair reports by name rather than by what is nearest. */
const FIXTURE_NAMES = new Set<NameKey>(['person', 'ship', 'pole', 'tower'])

/** The fixtures a living thing in front of them does not hide. */
const SOLID = new Set<NameKey>(['person', 'pole', 'tower'])

/** Below this the shift is reported as true colour rather than as a ratio. */
const TRUE_COLOUR = 5e-4

/**
 * How much the light of a thing is shifted, said in words, or nothing where
 * there is no shift to report.
 */
const hue = (say: Say, state: Sandbox, g: number, k: number): string | null => {
  if (!g || !state.shift) {
    return null
  }
  if (Math.abs(k - 1) < TRUE_COLOUR) {
    return say.readout.trueColour
  }
  const n = k > 1 ? k : 1 / k
  const [a, b] = n.toExponential(1).split('e')
  const size = n < 1.1 ? sig(say, n, 4) : n < 1e4 ? sig(say, n) : `${sig(say, +a)} × 10${sup(+b)}`
  return k > 1 ? say.readout.bluer(size) : say.readout.redder(size)
}

export const describe = (scene: Scene): Readout => {
  const { say, state, view, items, fixtures, corners, asp, height } = scene
  const ball = state.world === 1
  const k = pick(state, view, ball, fixtures)
  const par = state.b === 1
  const g = L(state)
  const h = view.eye[1]
  const low = h < 0
  const el =
    state.pitch === 0
      ? say.readout.atEyeLevel
      : state.pitch < 0
        ? say.readout.belowEyeLevel(deg(say, state.pitch))
        : say.readout.aboveEyeLevel(deg(say, state.pitch))
  const look =
    state.pitch === 0
      ? say.readout.lookingLevel
      : state.pitch < 0
        ? say.readout.lookingDown(deg(say, state.pitch))
        : say.readout.lookingUp(deg(say, state.pitch))

  // What is alive in front of the crosshair, which hides whatever is behind it.
  let near: { name: string; d: number; s: number } | null = null
  if (!low) {
    for (const item of items) {
      const p = project(state, view, item.at, ball)
      if (!p) {
        continue
      }
      const [x, y, z] = item.at
      const d = state.b ? Math.hypot(x - view.F[0], y - view.F[1], z - view.F[2]) : Math.hypot(x, y - h, z)
      const R = ((item.radius / (state.b ? view.half : d * view.k * view.half)) * height) / 2
      if (
        (Math.hypot(p[0], p[1]) * height) / 2 < R + 7 &&
        (!near || d < near.d) &&
        (state.b || !k.what || d < k.t * 1.04 + 4)
      ) {
        near = { name: item.name, d, s: g ? (1 + y / g) / (1 + view.start[1] / g) : 1 }
      }
    }
  }
  let aim = scene.aim
  if (near && !(k.what !== null && SOLID.has(k.what) && k.t < near.d)) {
    aim = null
    k.what = null
  }
  const thing = k.what !== null && FIXTURE_NAMES.has(k.what)

  /** One sentence: what it is, then each thing worth saying about it. */
  const sentence = (name: string, parts: readonly (string | null)[]): string =>
    say.readout.thing(
      name,
      parts.filter(part => part !== null),
    )

  const aimed =
    near && !thing
      ? sentence(near.name, [
          par ? null : say.readout.away(dist(say, near.d)),
          par ? look : el,
          hue(say, state, g, near.s),
        ])
      : aim && !thing
        ? sentence(aim.name, [
            par ? say.readout.fromHere(dist(say, aim.d)) : say.readout.away(dist(say, aim.d)),
            par ? look : el,
            hue(say, state, g, aim.s),
          ])
        : par && state.pitch === 0 && (!g || state.Fy === 0)
          ? say.readout.edgeOn
          : k.what !== null
            ? sentence(k.under ? say.readout.underside(say.name[k.what]) : say.name[k.what], [
                par && !g ? null : say.readout.away(dist(say, k.t)),
                par ? look : el,
                hue(say, state, g, k.s),
              ])
            : sentence(g ? (low ? say.readout.fallsAway : say.readout.staysUnderground) : say.readout.sky, [
                par ? look : el,
              ])

  const rr = Math.abs(EARTH_RADIUS + h)
  const dip = rr > EARTH_RADIUS ? Math.acos(EARTH_RADIUS / rr) : 0
  const earth =
    rr <= EARTH_RADIUS
      ? say.horizon.insideEarth
      : say.horizon.earth(deg(say, dip / RADIANS), dist(say, EARTH_RADIUS * dip), low)
  const top = view.k ? -view.f[1] / (view.k * view.u[1] * view.half) : 9
  const out = top > 1 ? say.horizon.aboveFrame : top < -1 ? say.horizon.belowFrame : ''
  const plane = g
    ? low
      ? state.b
        ? say.horizon.undersideOnly
        : say.horizon.ceiling(deg(say, Math.atan(Math.sqrt((-h / g) * (h / g + 2)) / (1 + h / g)) / RADIANS))
      : state.b
        ? say.horizon.everyLineFalls
        : say.horizon.noneButUp
    : par
      ? state.pitch === 0
        ? say.horizon.singleLine
        : state.pitch < 0
          ? say.horizon.allGround
          : say.horizon.allUnderside
      : `${state.world === 2 ? say.horizon.atEyeLevelShort : say.horizon.atEyeLevel}${out}${
          low ? say.horizon.groundAbove : ''
        }`
  const horizon =
    par && state.world
      ? ball
        ? say.horizon.earthEdge
        : say.horizon.bothInParallel(say.horizon.earthEdge, say.horizon.plane(plane))
      : ball
        ? earth
        : state.world === 2
          ? say.horizon.bothInPerspective(earth, say.horizon.plane(plane))
          : plane

  return { aimed, horizon, square: shape(say, corners, asp, height) }
}
