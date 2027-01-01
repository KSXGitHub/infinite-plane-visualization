/**
 * The named parts of the plane.
 *
 * A region is worked out from the ground itself, by the same `src/terrain.ts`
 * functions the shader paints it with, so a name cannot claim meadow where
 * the ground draws bare plain. A place is a fixed point instead: one thing
 * standing where `src/world.ts`, the dock mesh or `src/islands.ts` puts it.
 *
 * Two of the names carry a direction: the sea the Sun rose over, and the
 * wood it will set behind. Which way each of those is, `src/compass.ts`
 * settles.
 */

import { ISLANDS, type IslandKey } from './islands.ts'
import { forest, meadow } from './terrain.ts'

/** A stretch of the plane wide enough to stand in. */
export type RegionKey = 'sunriseSea' | 'sunsetWood' | 'longShore' | 'greenMeadows' | 'barePlain'

/**
 * Where the water starts, in metres east.
 *
 * `src/shaders/ground.frag.glsl` paints the sea from here out, and the land
 * has already stopped being green by it, which leaves the shore between.
 */
const WATER = 80

/** How much meadow a point needs before it is called meadow. */
const GREEN_ENOUGH = 0.4

/** Which region a point on the ground belongs to. */
export const regionAt = (x: number, z: number): RegionKey => {
  if (x > WATER) {
    return 'sunriseSea'
  }
  if (forest(x, z) > 0) {
    return 'sunsetWood'
  }
  if (x > 64) {
    return 'longShore'
  }
  return meadow(x, z) > GREEN_ENOUGH ? 'greenMeadows' : 'barePlain'
}

/** One named thing standing in one place. */
export type PlaceKey =
  | 'datumPoint'
  | 'paintedSquare'
  | 'northLine'
  | 'coastRoad'
  | 'longshoreDock'
  | 'slipwayShed'
  | 'containerYard'
  | 'quayCranes'
  | 'beaconLine'
  | IslandKey

/** What a place is, which is what the minimap draws it as. */
export type PlaceKind = 'start' | 'building' | 'way' | 'landmark'

/** One place, at the point its name is written. */
export interface Place {
  /** Where it stands, in metres east and north of where the viewer starts. */
  readonly x: number
  readonly z: number
  readonly key: PlaceKey
  readonly kind: PlaceKind
}

/**
 * Every named place, each at the point its name is written.
 *
 * A place sits where the thing it names is built: the square on the ground,
 * the line of poles the railway follows, the road, the quay and its sheds,
 * and the line of towers marching away to the north-north-west. An island is
 * named at its middle.
 */
export const PLACES: readonly Place[] = [
  { x: 0, z: 0, key: 'datumPoint', kind: 'start' },
  { x: 4, z: 18, key: 'paintedSquare', kind: 'landmark' },
  { x: -6, z: 180, key: 'northLine', kind: 'way' },
  { x: 40, z: 210, key: 'coastRoad', kind: 'way' },
  { x: 55, z: 122, key: 'slipwayShed', kind: 'building' },
  { x: 62, z: 159, key: 'containerYard', kind: 'building' },
  { x: 150, z: 140, key: 'longshoreDock', kind: 'landmark' },
  { x: 188, z: 140, key: 'quayCranes', kind: 'building' },
  { x: -160, z: 3000, key: 'beaconLine', kind: 'landmark' },
  ...ISLANDS.map(isle => ({ x: isle.x, z: isle.z, key: isle.key, kind: 'landmark' }) as const),
]
