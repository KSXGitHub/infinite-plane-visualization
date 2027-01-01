/**
 * The islands out in the sea: where each one stands, and the shape of its land.
 *
 * The plane is flat and the ground shader solves every sight line against that
 * one plane, so an island is not a rise in the ground and nothing here asks
 * anything of the ground. An island is a mesh standing on the plane, as a tree
 * is: its own vertices carry the hill, the cliff and the beach, its waterline
 * is where those vertices meet y = 0, and it hides the sea behind it because
 * it is nearer. That is also why nothing here has a twin in GLSL, unlike
 * `src/terrain.ts`: the ground shader never asks where an island is.
 *
 * `heightAt` is the one statement of where an island's land lies.
 * `src/life/models/islands.ts` builds each mesh from it and
 * `src/life/islands.ts` stands the trees, the stones and the animals on it, so
 * nothing can stand where the rock is not.
 */

import { RADIANS } from './constants.ts'
import { hash2, valueNoise } from './hash.ts'
import { mix, smoothStep, unit3, type Vec3 } from './math.ts'
import { PREVAILING } from './wind.ts'

/** The islands, each under the name the map writes beside it. */
export type IslandKey =
  | 'gannetStack'
  | 'cormorantRocks'
  | 'thriftIslet'
  | 'wrackHolm'
  | 'ternIsland'
  | 'kestrelIsland'
  | 'fogIsland'
  | 'cloudbankIsland'

/**
 * What an island is large enough to be, which is what the crosshair calls it.
 *
 * Each is also a name in the catalogues, so the crosshair reports the kind
 * without anything having to turn one of them into the other.
 */
export type IslandKind = 'seaStack' | 'islet' | 'island'

/** A tree that grows on an island, which is both its mesh and its name. */
export type Species = 'stonePine' | 'holmOak' | 'seaBuckthorn'

export interface Island {
  readonly key: IslandKey
  /** Where its middle stands, in metres east and north of where the viewer starts. */
  readonly x: number
  readonly z: number
  /** How far its waterline lies from its middle, averaged round it, in metres. */
  readonly r: number
  /**
   * How high its land is built up to, in metres. Nothing on the island stands
   * above it and its own highest ground comes within a quarter of it.
   */
  readonly top: number
  /** Which tree grows on it, or nothing where it is too small or too bare. */
  readonly wood: Species | null
  /** A number of its own, which every hash of its shape and its life takes. */
  readonly seed: number
}

/** How wide an island has to be to carry anything but cliff, in metres. */
const ISLET = 45

/** How wide it has to be to be an island rather than an islet, in metres. */
const ISLAND = 200

/** What an island of that size is. */
export const kindOf = (isle: Island): IslandKind => (isle.r < ISLET ? 'seaStack' : isle.r < ISLAND ? 'islet' : 'island')

/**
 * How far an island's waterline lies from its middle at a bearing, in metres.
 *
 * The bearing walks the value noise round a circle, so the outline closes on
 * itself exactly rather than meeting a seam where the bearing wraps. Coarse
 * noise gives an island its bays and fine noise its headlands.
 */
export const edgeAt = (isle: Island, way: number): number => {
  const east = Math.sin(way)
  const north = Math.cos(way)
  const wide = valueNoise(3.1 * east + isle.seed * 13, 3.1 * north - isle.seed * 7)
  const narrow = valueNoise(8.7 * east - isle.seed * 5, 8.7 * north + isle.seed * 11)
  return isle.r * (0.72 + 0.36 * wide + 0.12 * narrow)
}

/**
 * How much of the weather the shore at a bearing takes, from 0 in the lee to 1
 * where it faces the wind the coast was cut by.
 *
 * A sea stack takes it everywhere: the swell wraps round something that narrow
 * and cuts every side of it, which is why what is left standing is a stack.
 */
export const weatherAt = (isle: Island, way: number): number =>
  kindOf(isle) === 'seaStack' ? 1 : smoothStep(-0.3, 0.55, Math.cos(way - PREVAILING * RADIANS))

/** How many hills an island's high ground is made of. */
const HILLS = 3

/**
 * How high the hills stand at a point inside an island, from 0 to 1.
 *
 * The first hill sits at the middle, since the middle is the ground the sea
 * has had least chance to cut away, which is what puts an island's highest
 * ground there. The others stand out from it and are lower.
 *
 * They are joined as one minus what each of them leaves, so two that overlap
 * merge into one ridge and neither carries the land above the island's own top.
 */
const hillsAt = (isle: Island, east: number, north: number): number => {
  let left = 1
  for (let k = 0; k < HILLS; k++) {
    const way = 2 * Math.PI * hash2(isle.seed * 131 + k, 17)
    const out = k === 0 ? 0 : (0.22 + 0.4 * hash2(k, isle.seed * 37)) * isle.r
    const wide = (0.26 + 0.2 * hash2(k + 7, isle.seed * 53)) * isle.r
    const high = k === 0 ? 1 : 0.4 + 0.4 * hash2(k + 19, isle.seed * 71)
    const across = (east - out * Math.sin(way)) / wide
    const along = (north - out * Math.cos(way)) / wide
    left *= 1 - high * Math.exp(-(across * across + along * along))
  }
  return 1 - left
}

/**
 * How much of an island's height is left at `rel`, which is how far out a point
 * stands as a fraction of the distance from the middle to the waterline there.
 *
 * Facing the weather the land keeps its height out to the rim and then drops,
 * which is the cliff. In the lee it slopes away from well inside the rim, which
 * is a shore shallow enough for sand to lie on. Both reach nothing at the
 * waterline and nowhere short of it, so no part of an island lies flat at the
 * height of the sea, the same distance off as the painted water under it.
 */
const fallAt = (rel: number, weather: number): number =>
  mix(1 - smoothStep(0.5, 1, rel), 1 - smoothStep(0.975, 1, rel), weather)

/**
 * How far an island's rock reaches under the water before it stops, in metres.
 *
 * It stops a few metres down rather than going on to a sea floor. What the lip
 * is for is the waterline: the land reaches nothing at the waterline exactly,
 * and a surface that stopped there would lie along the painted water for the
 * last few metres of its width, the same distance off as the water. Carrying
 * the rock under the plane puts that seam where the plane hides it.
 */
const lipOf = (isle: Island): number => 1.5 + 0.01 * isle.r

/**
 * The dip of the ground at a point, as a fraction of an island's height, which
 * is what keeps a hillside from reading as a smooth dome.
 *
 * It is taken off the land rather than added to it, so that `top` stays the
 * height nothing on an island stands above.
 */
const gullyAt = (isle: Island, east: number, north: number): number =>
  0.22 * valueNoise(east * 0.016 + isle.seed * 3, north * 0.016 - isle.seed * 5)

/**
 * How high an island's land stands above the plane at a point, in metres, with
 * the point given in metres east and north of the island's middle.
 *
 * Outside the waterline it is negative: the rock carries on a few metres under
 * the sea, where the plane hides it, rather than ending in a wall at the water.
 */
export const heightAt = (isle: Island, east: number, north: number): number => {
  const out = Math.hypot(east, north)
  const edge = edgeAt(isle, Math.atan2(east, north))
  if (out > edge) {
    return -Math.min(lipOf(isle), 1.2 * (out - edge))
  }
  const rel = out / edge
  const land = 0.4 * (1 - 0.3 * rel * rel) + 0.6 * hillsAt(isle, east, north) - gullyAt(isle, east, north)
  return isle.top * Math.max(0, land) * fallAt(rel, weatherAt(isle, Math.atan2(east, north)))
}

/**
 * How far the spray reaches up an island's shore, in metres.
 *
 * It climbs with the height of the land, because a high coast is a steep one
 * and a wave that meets a steep coast runs up it instead of spreading out.
 * Nothing roots in the ground the spray washes and nothing is painted as dry
 * rock there, so the mesh and the placement both read it from here.
 */
export const splashOn = (isle: Island): number => 1.6 + 0.02 * isle.top

/** How far apart the two points a slope is read between stand, in metres. */
const stepFor = (isle: Island): number => Math.max(0.25, 0.004 * isle.r)

/** How far out past the waterline the rock reaches before the lip ends, in metres. */
export const lipRunOf = (isle: Island): number => lipOf(isle) / 1.2

/**
 * Which way the land faces at a point on an island, as a unit vector.
 *
 * It is read from `heightAt` either side of the point rather than solved, so
 * that the mesh is lit by the surface it is actually built from. Its `y` is
 * how flat the ground is there: 1 is level and 0 is a wall.
 */
export const normalAt = (isle: Island, east: number, north: number): Vec3 => {
  const step = stepFor(isle)
  return unit3([
    heightAt(isle, east - step, north) - heightAt(isle, east + step, north),
    2 * step,
    heightAt(isle, east, north - step) - heightAt(isle, east, north + step),
  ])
}

/**
 * How far out an island is still worth drawing, in metres.
 *
 * It is drawn while its highest ground stands about a thousandth of a radian
 * high, which is a pixel or so of a frame 60° tall on a screen 1,000 pixels
 * tall. Everything else alive has been given up long before that, which is
 * why the islands are placed ahead of the rest of the scene.
 */
export const reachOf = (isle: Island): number => 1000 * isle.top

/**
 * Every island, each standing out in the sea the ground shader paints.
 *
 * What an island carries follows its size, as it does at sea: a stack holds
 * nothing but seabirds and weed, an islet holds scrub and a few trees bent
 * away from the wind, and only a larger island holds a wood. Each wood is of
 * one species, and no island grows a species the mainland's wood grows.
 *
 * The furthest of them is past Earth's horizon from a standing eye, which is
 * what they are worth the most for: an island that far is whole on the plane,
 * cut off at the shore on Earth, and bent with everything else under falling
 * light.
 */
export const ISLANDS: readonly Island[] = [
  { key: 'cormorantRocks', x: 1100, z: -128, r: 34, top: 15, wood: null, seed: 1 },
  { key: 'gannetStack', x: 1284, z: 417, r: 20, top: 44, wood: null, seed: 2 },
  { key: 'thriftIslet', x: 2460, z: 1378, r: 88, top: 32, wood: 'seaBuckthorn', seed: 3 },
  { key: 'wrackHolm', x: 2874, z: -1161, r: 155, top: 48, wood: 'seaBuckthorn', seed: 4 },
  { key: 'ternIsland', x: 5318, z: 938, r: 250, top: 86, wood: 'stonePine', seed: 5 },
  { key: 'kestrelIsland', x: 11236, z: 5480, r: 400, top: 165, wood: 'holmOak', seed: 6 },
  { key: 'fogIsland', x: 25984, z: -908, r: 380, top: 210, wood: 'stonePine', seed: 7 },
  { key: 'cloudbankIsland', x: 46580, z: 11610, r: 520, top: 300, wood: 'holmOak', seed: 8 },
]
