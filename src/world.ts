/**
 * The things that stand in fixed places on the plane.
 *
 * Each is drawn as one instance of a mesh and is what the crosshair reports
 * when it points at one. Everything that moves is placed by `life.ts` instead,
 * from the clock alone.
 *
 * The people are spread out along one bearing so that the horizon can be seen
 * touching the top of every head, near and far, and the ships along another so
 * that a distant hull can be watched sinking behind Earth's horizon while the
 * plane shows it whole.
 */

import { RADIANS } from './constants.ts'
import type { NameKey } from './i18n/say.ts'
import type { Vec3 } from './math.ts'

/** One thing standing in one place. */
export interface Fixture {
  /** Where it stands, in metres east and north of where the viewer starts. */
  readonly x: number
  readonly z: number
  /** How large the mesh is drawn, as a multiple of its own size. */
  readonly scale: number
  /**
   * Half the width, height and depth of the box the crosshair tests against.
   * The box stands on the ground, so it reaches twice the height.
   */
  readonly size: Vec3
  /** Which mesh is drawn, which is also what the crosshair calls it. */
  readonly mesh: NameKey
}

/** A distance and a bearing in degrees, as a position on the ground. */
const at = (distance: number, bearing: number): [x: number, z: number] => [
  distance * Math.sin(bearing * RADIANS),
  distance * Math.cos(bearing * RADIANS),
]

const PERSON: Vec3 = [0.3, 0.85, 0.2]
const SHIP: Vec3 = [9.2, 16, 60]
const POLE: Vec3 = [1.1, 4, 0.13]
const TOWER: Vec3 = [4, 33, 4]

/** How far out each ship on the viewing bearing lies, with its bearing. */
export const ships: readonly (readonly [distance: number, bearing: number])[] = [
  [700, 62],
  [1400, 103],
  [3000, 71],
  [5000, 95],
  [10000, 78],
  [20000, 84],
  [40000, 89],
]

const people: readonly (readonly [distance: number, bearing: number])[] = [
  [8, -13],
  [15, 26],
  [30, 13],
  [60, 20],
  [120, 3],
  [240, 16],
  [480, 9],
  [960, 12],
]

const towers: readonly (readonly [x: number, z: number])[] = [
  [-60, 700],
  [-160, 3000],
  [-420, 10000],
  [-900, 30000],
]

const place = (
  positions: readonly (readonly [number, number])[],
  bearings: boolean,
  size: Vec3,
  mesh: NameKey,
): Fixture[] =>
  positions.map(position => {
    const [x, z] = bearings ? at(position[0], position[1]) : position
    return { x, z, scale: 1, size, mesh }
  })

/** Every fixed thing on the plane. */
export const FIXTURES: readonly Fixture[] = [
  ...place(people, true, PERSON, 'person'),
  ...place(ships, true, SHIP, 'ship'),
  // A line of poles beside the track, 34 m apart, which the railway follows.
  ...place(
    Array.from({ length: 10 }, (_, i) => [-9.5, 14 + 34 * i] as const),
    false,
    POLE,
    'pole',
  ),
  ...place(towers, false, TOWER, 'tower'),
]

/**
 * The corners of the painted square, in metres east and north.
 *
 * It is a square 10 m on a side on the ground, 13 m in front of where the
 * viewer starts, and what the frame makes of it is the claim the whole sandbox
 * is about.
 */
export const SQUARE_CORNERS: readonly (readonly [x: number, z: number])[] = [
  [-1, 13],
  [9, 13],
  [9, 23],
  [-1, 23],
]

/**
 * Looking at the painted square from outside it, which the parallel views and
 * three tour stops start from.
 */
export const SQUARE_VIEW = { x: 4, z: 18, Fy: 0 } as const
