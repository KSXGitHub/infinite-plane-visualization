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
 *
 * The islands are not among them: each is drawn as a mesh of its own. What
 * stands here for an island is the boxes the crosshair tests it against, as
 * the harbour's parts do, since the crosshair has nothing to aim at otherwise.
 */

import { asDegrees, type Degrees, radiansOf } from './angle.ts'
import type { NameKey } from './i18n/say.ts'
import { heightAt, type Island, ISLANDS, kindOf } from './islands.ts'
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
const at = (distance: number, bearing: Degrees): [x: number, z: number] => [
  distance * Math.sin(radiansOf(bearing)),
  distance * Math.cos(radiansOf(bearing)),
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

/**
 * The dock, part by part, each with the box the crosshair tests against.
 *
 * The harbour is drawn as one mesh, so the crosshair has nothing to aim at
 * there unless its parts stand here too. Every box is measured from what
 * `src/life/models/dock.ts` builds.
 */
const dock: readonly Fixture[] = [
  // The quay, a deck standing above the water along the shore.
  { x: 153, z: 140, scale: 1, size: [83, 1.3, 6], mesh: 'quay' },
  // Each gantry crane, measured over its legs, cab and mast. The boom out
  // over the water is left out, so that a sight line passing under it on its
  // way to the sea is not called a crane.
  { x: 168, z: 137.8, scale: 1, size: [7.5, 18.6, 7.3], mesh: 'gantryCrane' },
  { x: 208, z: 137.8, scale: 1, size: [7.5, 18.6, 7.3], mesh: 'gantryCrane' },
  // The shed at the head of the slipway, up to the ridge of its roof.
  { x: 55, z: 122, scale: 1, size: [5.4, 4.6, 9.4], mesh: 'slipwayShed' },
  // The containers on the apron, stacked three high at the most.
  { x: 62, z: 158.6, scale: 1, size: [5.1, 3.9, 12.5], mesh: 'containerStack' },
]

/** How many boxes stand for the land of one island. */
const STEPS = 5

/** How many bearings the land round a circle is read at, to average them. */
const AROUND = 24

/** How high an island's land stands on average round a circle, in metres. */
const aroundAt = (isle: Island, out: number): number => {
  let total = 0
  for (let step = 0; step < AROUND; step++) {
    const way = (2 * Math.PI * step) / AROUND
    total += heightAt(isle, out * Math.sin(way), out * Math.cos(way))
  }
  return total / AROUND
}

/**
 * The boxes the crosshair tests one island against.
 *
 * `src/projection.ts` solves a sight line against a box, and an island is a
 * dome, so each island is stood for by a stack of boxes, each narrower and
 * taller than the one under it. Every box is as high as the land is on average
 * round the circle it covers, so the stack is read off the island's own
 * surface rather than written out a second time.
 *
 * It is a stepped stand-in, and both ways it is wrong are worth knowing: a
 * sight line that grazes a shore can be reported as the sea behind it, and one
 * that passes a few metres off a narrow headland can be reported as the
 * island. Each is under a pixel at the distance an island is taken in from.
 */
const boxesFor = (isle: Island): Fixture[] =>
  Array.from({ length: STEPS }, (_, step) => {
    const out = (0.88 - 0.18 * step) * isle.r
    return { x: isle.x, z: isle.z, scale: 1, size: [out, aroundAt(isle, out) / 2, out] as Vec3, mesh: kindOf(isle) }
  })

const place = (
  positions: readonly (readonly [number, number])[],
  bearings: boolean,
  size: Vec3,
  mesh: NameKey,
): Fixture[] =>
  positions.map(position => {
    // A position is written as two plain numbers, and `bearings` says whether
    // the second of them is a bearing in degrees rather than a distance north.
    const [x, z] = bearings ? at(position[0], asDegrees(position[1])) : position
    return { x, z, scale: 1, size, mesh }
  })

/** Every fixed thing drawn on the plane. */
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
  ...dock,
]

/**
 * Every box the crosshair tests a sight line against: the fixed things, and
 * the stack of boxes that stands for each island.
 *
 * The islands are not drawn from this list, so they are not in `FIXTURES`.
 */
export const BOXES: readonly Fixture[] = [...FIXTURES, ...ISLANDS.flatMap(boxesFor)]

/**
 * Looking at the painted square from outside it, which the parallel views and
 * three tour stops start from.
 *
 * The square itself is painted by `src/shaders/ground.frag.glsl`, which is
 * where its corners are written.
 */
export const SQUARE_VIEW = { x: 4, z: 18, Fy: 0 } as const
