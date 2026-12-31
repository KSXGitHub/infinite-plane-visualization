/**
 * The guided tour: the stops, and how the camera travels between them.
 *
 * A stop is a setup and a note about what it shows. Every field a stop does
 * not name falls back to the sandbox's own starting value, except the four
 * that would otherwise carry over from the stop before it, which are reset.
 *
 * Between two stops on the plane the camera eases across rather than jumping,
 * so that what changed is visible. Height eases through `asinh` and the field
 * of view through its logarithm, which are the scales their sliders use, so a
 * stop's travel matches dragging the slider by hand.
 */

import { ONE_GRAVITY_TURN } from './constants.ts'
import { offGround } from './scales.ts'
import type { Sandbox } from './state.ts'
import { ships, SQUARE_VIEW } from './world.ts'

/** A step of a travelling camera. It is called once a frame until it is done. */
export type Travel = (t: number) => boolean

export interface Stop {
  /** The stop's title. */
  readonly t: string
  /** What the stop shows, in the viewer's own words. */
  readonly p: string
  /** The setup it puts the sandbox into. */
  readonly s: Partial<Sandbox>
  /** How far the camera retreats over the stop, as a position on the slider. */
  readonly dolly?: number
  /** How high the viewer climbs over the stop, in metres. */
  readonly rise?: number
}

/** The ship the spyglass stop looks at, 20 km out. */
const ship = ships[5]

export const STOPS: readonly Stop[] = [
  {
    t: 'Stand on the plane',
    p: 'The horizon is exactly at eye level. Everyone here is 1.7 m tall, like you, so it touches the top of every head, near or far.',
    s: { x: 0, z: 0, h: 1.7, yaw: 0, pitch: -5, fov: 60 },
  },
  {
    t: 'Climb to 10 km',
    p: 'On the plane, the horizon has not moved from eye level. On Earth it has dropped by 3.2°.',
    s: { x: 0, z: 0, h: 1e4, yaw: 20, pitch: -5, fov: 38, world: 2 },
  },
  {
    t: 'Watch a ship 20 km away',
    p: 'This is a spyglass view from the shore. The plane shows the whole ship, only small. On Earth its lowest 18 m have sunk behind the horizon.',
    s: { x: 0, z: 0, h: 1.7, yaw: ship[1], pitch: 0.02, fov: 0.7, world: 2 },
  },
  {
    t: 'Follow the railway',
    p: 'Parallel rails share one endpoint on the horizon. Turn around and they meet again at the opposite point. Mind the train.',
    s: { x: -1.8, z: 0, h: 1.7, yaw: -4, pitch: -5, fov: 62 },
  },
  {
    t: 'Add air',
    p: 'Haze blurs the horizon into a band. You need some height to see it: from 1.7 m up, the blurred part is thinner than a pixel.',
    s: { x: -60, z: -300, h: 600, yaw: 25, pitch: -9, fov: 55, air: 0.5 },
  },
  {
    t: 'Let light fall',
    p: 'At 1 g, light curves back down over light-years. The far ground climbs up the sky and leaves only the point straight overhead. Raise Falling light to shrink the bowl. Below 1 g the picture keeps its shape and only the distances grow.',
    s: { x: 0, z: 0, h: 1.7, yaw: 62, pitch: 24, fov: 95, g: 1 },
  },
  {
    t: 'Back away while zooming in',
    p: 'The square keeps its size while the camera retreats. Its sides turn parallel, and the horizon slides up and out of the frame.',
    s: { ...SQUARE_VIEW, yaw: 14, pitch: -14, fov: 50, D: 46, b: 0.02 },
    dolly: 1,
  },
  {
    t: 'Parallel projection',
    p: 'Distance no longer changes size. The square is a rhombus, everyone is the same height, and no horizon exists however far you zoom out.',
    s: { ...SQUARE_VIEW, yaw: 45, pitch: -35.264, fov: 50, D: 70, b: 1 },
  },
  {
    t: 'Look edge-on',
    p: 'The one exception. The whole plane collapses into a single line, with near and far things stacked on it at their true sizes.',
    s: { x: 4, z: 30, Fy: 0, yaw: 0, pitch: 0, fov: 50, D: 46, b: 1 },
  },
  {
    t: 'Sink below the ground',
    p: 'The ground is now a ceiling, with its paint showing through. The horizon has not moved: it is still at eye level, with ground above and sky below.',
    s: { x: 0, z: 0, h: -6, yaw: 0, pitch: 7, fov: 75 },
  },
  {
    t: 'Crowd the stars overhead',
    p: 'Real stars at real distances, at 1 g. The Moon and planets stay where they belong, but light from distant stars bends so far that they gather overhead, in front of the ground. Lower Falling light to spread them out again.',
    s: { x: 0, z: 0, h: 1.7, yaw: 120, pitch: 74, fov: 110, g: 1, stars: 1, planets: 1, galaxies: 1 },
  },
  {
    t: 'Step back from the solar system',
    p: 'Parallel projection, 9 AU tall. The real Sun lights a pool on the plane and the planets hang above it. Widen the frame to reach the stars, then the galaxies.',
    s: {
      x: 2.4e11,
      z: 0,
      Fy: 0,
      yaw: 20,
      pitch: -38,
      fov: 50,
      D: 1.45e12,
      b: 1,
      stars: 1,
      planets: 1,
      galaxies: 1,
      names: 1,
    },
  },
  {
    t: 'Climb and watch the ground redden',
    p: 'Gravity here bends light back within 1 km. Ground light must climb to reach you, so it loses energy: as you rise, colours slide towards red and fade to a dim brown. Hold Q to sink below the ground, where its light falls to you and turns blue-white.',
    s: { x: 0, z: 0, h: 2, yaw: -20, pitch: -8, fov: 85, g: ONE_GRAVITY_TURN / 1000, shift: 1 },
    rise: 1600,
  },
  {
    t: 'Read an infinite timetable',
    p: 'There is one train for every whole number, 900 m apart, so no train is the last. Strong gravity bends the view upwards, and you can follow the endless line of them up the sky.',
    s: { x: 0, z: 0, h: 7, yaw: -1, pitch: 31, fov: 66, g: ONE_GRAVITY_TURN / 900, traffic: 1, move: 1 },
  },
  {
    t: 'Visit the harbour',
    p: 'Brown boobies circle over a school of fish, fold their wings and dive. Dolphins, whales and flying fish pass farther out. Point the crosshair at anything to see what it is.',
    s: { x: 238, z: 312, h: 9, yaw: 211, pitch: 5, fov: 62, ships: 1, birds: 1, sea: 1, move: 1 },
  },
]

/** What the note says once the setup no longer matches any stop. */
export const FREE = {
  t: 'Exploring on your own',
  p: 'You have changed the setup, so the tour note is hidden. Press Next or Back to return to the tour.',
}

/** How long the camera takes to ease from one stop to the next, in milliseconds. */
const EASE = 1100

const smooth = (e: number): number => e * e * (3 - 2 * e)

/**
 * Go to a stop, and give back the travel it starts, if any.
 *
 * `reduced` is whether the viewer asked for reduced motion, in which case
 * every travel jumps to its end rather than being drawn.
 */
export const go = (state: Sandbox, index: number, reduced: boolean): Travel | null => {
  state.stop = (index + STOPS.length) % STOPS.length
  const q = STOPS[state.stop]
  let travel: Travel | null = null
  // A stop that switches the names on leaves them on only for itself.
  if (state.auto) {
    state.names = 0
    state.auto = 0
  }
  if (q.s.names && !state.names) {
    state.auto = 1
  }
  // Every field the stop does not name keeps the value it has, except these
  // four, which would otherwise carry over from the stop before it.
  const to: Sandbox = { ...state, world: 0, g: 0, air: 0, b: 0, ...q.s }
  if (state.b === 0 && to.b === 0 && !reduced && state.g === 0 && to.g === 0) {
    state.world = to.world
    const a = { ...state }
    // Turn the short way round, however the two yaws are written.
    to.yaw = a.yaw + ((((to.yaw - a.yaw) % 360) + 540) % 360) - 180
    let t0 = 0
    travel = t => {
      t0 ||= t
      const e = smooth(Math.min(1, (t - t0) / EASE))
      for (const k of ['x', 'z', 'yaw', 'pitch', 'air'] as const) {
        state[k] = a[k] + (to[k] - a[k]) * e
      }
      state.h = offGround(0.5 * Math.sinh(Math.asinh(a.h / 0.5) * (1 - e) + Math.asinh(to.h / 0.5) * e))
      state.fov = Math.exp(Math.log(a.fov) * (1 - e) + Math.log(to.fov) * e)
      if (e === 1) {
        Object.assign(state, to)
        return false
      }
      return true
    }
  } else {
    Object.assign(state, to)
  }
  if (reduced) {
    state.move = 0
  }
  if (q.dolly) {
    if (reduced) {
      state.b = 1
    } else {
      let t0 = 0
      travel = t => {
        t0 ||= t
        const e = Math.min(1, Math.max(0, (t - t0 - 700) / 7000))
        state.b = 0.02 + 0.98 * smooth(e)
        if (e === 1) {
          state.b = 1
        }
        return e < 1
      }
    }
  }
  if (q.rise) {
    const top = q.rise
    if (reduced) {
      state.h = top
    } else {
      const from = q.s.h ?? state.h
      let t0 = 0
      travel = t => {
        t0 ||= t
        const e = Math.min(1, Math.max(0, (t - t0 - 900) / 9000))
        state.h = from * (top / from) ** smooth(e)
        return e < 1
      }
    }
  }
  return travel
}
