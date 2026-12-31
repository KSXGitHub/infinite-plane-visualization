/**
 * The three sentences under the frame: what the crosshair points at, where
 * the horizon is, and what the painted square looks like.
 *
 * Every sentence is worked out from the state and the view alone and handed
 * back as text, so what the page claims can be checked without drawing it.
 */

import { EARTH_RADIUS, RADIANS } from './constants.ts'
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
  readonly name: string
  readonly at: Vec3
  /** How large it is, in metres, which decides how near the crosshair must be. */
  readonly radius: number
}

export interface Scene {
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
const FIXTURE_NAMES = new Set(['person', 'ship', 'pole', 'tower'])

/** The fixtures a living thing in front of them does not hide. */
const SOLID = new Set(['person', 'pole', 'tower'])

/** Below this the shift is reported as true colour rather than as a ratio. */
const TRUE_COLOUR = 5e-4

/** How much the light of a thing is shifted, said in words. */
const hue = (state: Sandbox, g: number, k: number): string => {
  if (!g || !state.shift) {
    return ''
  }
  if (Math.abs(k - 1) < TRUE_COLOUR) {
    return ', true colour'
  }
  const n = k > 1 ? k : 1 / k
  const [a, b] = n.toExponential(1).split('e')
  const size = n < 1.1 ? sig(n, 4) : n < 1e4 ? sig(n) : `${+a} × 10${sup(+b)}`
  return `, light ${size}× ${k > 1 ? 'bluer' : 'redder'}`
}

export const describe = (scene: Scene): Readout => {
  const { state, view, items, fixtures, corners, asp, height } = scene
  const ball = state.world === 1
  const k = pick(state, view, ball, fixtures)
  const par = state.b === 1
  const g = L(state)
  const h = view.eye[1]
  const low = h < 0
  const el =
    state.pitch === 0 ? 'at eye level' : `${deg(state.pitch)}${state.pitch < 0 ? ' below' : ' above'} eye level`
  const look = state.pitch === 0 ? 'looking level' : `looking ${deg(state.pitch)}${state.pitch < 0 ? ' down' : ' up'}`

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

  const aimed =
    near && !thing
      ? `${near.name}${par ? '' : `, ${dist(near.d)} away`}, ${par ? look : el}${hue(state, g, near.s)}`
      : aim && !thing
        ? `${aim.name}, ${dist(aim.d)}${par ? ' from here' : ' away'}, ${par ? look : el}${hue(state, g, aim.s)}`
        : par && state.pitch === 0 && (!g || state.Fy === 0)
          ? 'Looking along the plane, edge-on'
          : `${
              k.what
                ? `${k.what[0].toUpperCase()}${k.what.slice(1)}${par && !g ? '' : `, ${dist(k.t)} away`}`
                : g
                  ? low
                    ? 'Nothing: light from there falls away'
                    : 'Nothing: this sight line stays underground'
                  : 'Sky'
            }, ${par ? look : el}${k.what ? hue(state, g, k.s) : ''}`

  const rr = Math.abs(EARTH_RADIUS + h)
  const dip = rr > EARTH_RADIUS ? Math.acos(EARTH_RADIUS / rr) : 0
  const earth =
    rr <= EARTH_RADIUS
      ? 'Earth: none, you are inside the ball'
      : `Earth: ${deg(dip / RADIANS)}${low ? ' above' : ' below'} eye level, ${dist(EARTH_RADIUS * dip)} away`
  const top = view.k ? -view.f[1] / (view.k * view.u[1] * view.half) : 9
  const out = top > 1 ? ', above the frame' : top < -1 ? ', below the frame' : ''
  const plane = g
    ? low
      ? state.b
        ? 'None: every sight line that reaches the ground hits its underside'
        : `The ceiling ends ${deg(Math.atan(Math.sqrt((-h / g) * (h / g + 2)) / (1 + h / g)) / RADIANS)} above eye level`
      : state.b
        ? 'None: every sight line falls to the ground'
        : 'None: ground everywhere but straight up'
    : par
      ? state.pitch === 0
        ? 'None: the plane is a single line'
        : state.pitch < 0
          ? 'None: every sight line hits the ground'
          : 'None: every sight line hits the underside'
      : `${state.world === 2 ? 'At eye level' : 'Exactly at eye level'}${out}${low ? ', with the ground above it' : ''}`
  const lower = `${plane[0].toLowerCase()}${plane.slice(1)}`
  const horizon =
    par && state.world
      ? `Earth: the edge of the ball${ball ? '' : `. Plane: ${lower}`}`
      : ball
        ? earth
        : state.world === 2
          ? `Plane: ${lower}. ${earth}`
          : plane

  return { aimed, horizon, square: shape(corners, asp, height) }
}
