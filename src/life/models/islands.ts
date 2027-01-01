/**
 * The islands themselves, and the meshes of everything that stands on one.
 *
 * An island is one mesh built in metres and drawn at its own size, rather than
 * one shape drawn larger or smaller, because the splitter's limit is a length
 * in the mesh's own coordinates: a shape scaled up afterwards would carry edges
 * longer than it was split to and would be drawn straight across the curve its
 * vertices are bent along.
 *
 * The surface comes from `heightAt` and `normalAt` in `src/islands.ts`, sampled
 * along rings round the middle, which is the same land the trees, the stones
 * and the animals are placed on. Each ring is a fraction of the way out to the
 * waterline at its own bearing, so the rings follow the outline rather than
 * cutting across it, and they crowd towards the shore, which is where the
 * cliff and the beach are and where rings too far apart would round them off.
 */

import {
  edgeAt,
  heightAt,
  type Island,
  ISLANDS,
  kindOf,
  lipRunOf,
  normalAt,
  type Species,
  splashOn,
  weatherAt,
} from '../../islands.ts'
import { valueNoise } from '../../hash.ts'
import { clamp, smoothStep, unit3 } from '../../math.ts'
import { lerp3, M, type Mesh, type P, VERTEX } from '../mesh.ts'
import { type Define, LONGEST_EDGE } from '../registry.ts'

/** The rock an island is cut from, and the same rock wet. */
const ROCK: P = [0.47, 0.44, 0.43]
const WET_ROCK: P = [0.26, 0.25, 0.26]

/** The weed that grows where the sea washes, and the pale rock of a nesting ledge. */
const WEED: P = [0.21, 0.25, 0.16]
const LEDGE: P = [0.74, 0.72, 0.66]

/** Dry sand above the tide, and the same sand where the water reaches it. */
const SAND: P = [0.87, 0.78, 0.6]
const WET_SAND: P = [0.6, 0.54, 0.45]

/** The turf of the sheltered ground, and the heath of the scoured high ground. */
const TURF: P = [0.33, 0.45, 0.25]
const HEATH: P = [0.42, 0.39, 0.28]

/**
 * What the land is painted at a point: bare rock where it is steep, turf or
 * heath where it is not, sand on the sheltered shore, and weed or wet sand
 * where the sea washes over it.
 *
 * `flat` is the upward part of the normal, which is 1 on level ground and 0 on
 * a wall, and `weather` is how much of the wind that side of the island takes.
 */
const paintAt = (isle: Island, y: number, flat: number, weather: number): P => {
  const splash = splashOn(isle)
  const bare = smoothStep(0.78, 0.52, flat)
  const scoured = smoothStep(0.5 * isle.top, 0.82 * isle.top, y)
  const sand = smoothStep(0.34, 0.06, weather) * smoothStep(3.4 * splash, 1.3 * splash, y) * smoothStep(0.5, 0.84, flat)
  let paint = lerp3(isle.wood === null ? HEATH : TURF, HEATH, scoured)
  paint = lerp3(paint, ROCK, bare)
  paint = lerp3(paint, SAND, sand)
  // A stack is one seabird ledge above another, and a century of nesting
  // leaves the rock they sit on paler than the rock under them.
  if (kindOf(isle) === 'seaStack') {
    paint = lerp3(paint, LEDGE, smoothStep(0.45 * isle.top, 0.8 * isle.top, y) * 0.55)
  }
  return lerp3(paint, lerp3(WET_ROCK, WET_SAND, sand), smoothStep(splash, 0.1 * splash, y))
}

/** The weed band, which sits just above where the rock is washed bare. */
const weedAt = (isle: Island, y: number, sand: number): number =>
  (1 - sand) * smoothStep(2.4 * splashOn(isle), 0.9 * splashOn(isle), y) * smoothStep(0.05, 0.45, y / splashOn(isle))

/**
 * The longest edge an island's mesh keeps, in metres.
 *
 * It is a ninth of the island's own radius, or the limit every other mesh
 * keeps where that is the longer of the two. An edge that short cuts the same
 * corner off a bent light path, seen from the distance an island of that size
 * is taken in from, as the default limit cuts off the harbour seen from across
 * the quay. Halving below it multiplies the triangles of something kilometres
 * out without moving its outline.
 */
export const limitFor = (isle: Island): number => Math.max(LONGEST_EDGE, isle.r / 9)

/**
 * How many sectors the surface is cut into round the middle, and how many
 * rings it is cut into from the middle out.
 *
 * Both are chosen so that the mesh arrives at the limit rather than being
 * split down to it, because the splitter puts a new vertex halfway along an
 * edge rather than back on the surface, so a coarse mesh split finely is still
 * the coarse mesh with flat faces cut up.
 */
const roundFor = (isle: Island, limit: number): number => Math.max(16, Math.ceil((7.54 * isle.r) / limit))
const outFor = (isle: Island, limit: number): number => Math.max(8, Math.ceil((2 * isle.r) / limit))

/**
 * Where a ring sits between the middle and the waterline, as a fraction of the
 * way out.
 *
 * The steps shorten towards the waterline, so that the cliff and the beach,
 * which are both within the last few hundredths of it, are each built from
 * several rings rather than from one.
 */
const ringAt = (step: number, steps: number): number => 1 - (1 - step / steps) ** 1.6

/** One point of the surface: where it is, which way it faces, and its colour. */
interface Point {
  readonly at: P
  readonly normal: P
  readonly paint: P
}

/**
 * How much lighter or darker the rock, the turf and the sand are at a point.
 *
 * One face of a cliff is never the colour of the next, and a surface painted
 * one flat colour over a hundred metres reads as paint rather than as ground.
 * Coarse noise mottles it and a finer one breaks that up.
 *
 * Both are coarser than they look as numbers. A colour is carried by the
 * vertices, which on the largest island stand tens of metres apart, and noise
 * of a wavelength near that spacing is sampled once a cycle and comes back
 * flat.
 */
const shadeAt = (east: number, north: number): number =>
  0.72 + 0.38 * valueNoise(east * 0.0065 + 19, north * 0.0065 - 23) + 0.18 * valueNoise(east * 0.021, north * 0.021)

/** What the surface is at a point, in metres east and north of the middle. */
const surfaceAt = (isle: Island, east: number, north: number): Point => {
  const y = heightAt(isle, east, north)
  const normal = normalAt(isle, east, north)
  const weather = weatherAt(isle, Math.atan2(east, north))
  const sand = smoothStep(0.34, 0.06, weather)
  const paint = lerp3(paintAt(isle, y, normal[1], weather), WEED, weedAt(isle, y, sand))
  const shade = shadeAt(east, north)
  // The shading can carry a pale sand past white, and a channel above 1 is how
  // a mesh asks the vertex shader for a colour of its own.
  const lit = (channel: number): number => clamp(channel * shade)
  return { at: [east, y, north], normal, paint: [lit(paint[0]), lit(paint[1]), lit(paint[2])] }
}

/** Add one triangle of the surface, each corner carrying its own normal and colour. */
const face = (m: Mesh, a: Point, b: Point, c: Point): void => {
  for (const corner of [a, b, c]) {
    m.v(corner.at, corner.normal, corner.paint, 0)
  }
}

/**
 * One island, from its middle out to the lip of rock under the water.
 *
 * Every point of the grid is worked out once and handed to each of the six
 * triangles that meet at it: a point costs more than a dozen noise lookups,
 * most of them for the slope alone, and a mesh built corner by corner would
 * ask for each of them three times over.
 *
 * Nothing closes the underside. A viewer below the plane sees the ground as a
 * ceiling, which hides everything standing on it, so the only part of an island
 * that reaches them is the lip, and a floor under it would cost a triangle for
 * every one the land above it is built from.
 */
const islandMesh = (isle: Island, limit: number): Mesh => {
  const m = M()
  const round = roundFor(isle, limit)
  const out = outFor(isle, limit)
  const lip = lipRunOf(isle) + 0.5
  // The middle is one point rather than a ring of them, so the rings start at
  // the first one out and the row for the middle is left empty.
  const rows: Point[][] = [[]]
  for (let ring = 1; ring <= out + 1; ring++) {
    const row: Point[] = []
    for (let sector = 0; sector < round; sector++) {
      const way = (2 * Math.PI * sector) / round
      const edge = edgeAt(isle, way)
      // The ring past the last is the lip, which stands a length out from the
      // waterline rather than a fraction of the way to it.
      const reach = ring <= out ? ringAt(ring, out) * edge : edge + lip
      row.push(surfaceAt(isle, reach * Math.sin(way), reach * Math.cos(way)))
    }
    rows.push(row)
  }
  const middle = surfaceAt(isle, 0, 0)
  for (let sector = 0; sector < round; sector++) {
    const next = (sector + 1) % round
    face(m, middle, rows[1][sector], rows[1][next])
    for (let ring = 1; ring <= out; ring++) {
      face(m, rows[ring][sector], rows[ring][next], rows[ring + 1][next])
      face(m, rows[ring][sector], rows[ring + 1][next], rows[ring + 1][sector])
    }
  }
  return m
}

/**
 * A stone pine: a bare leaning trunk under a broad flat crown, 8 m tall.
 *
 * Every tree here is built leaning towards its own +x and carries its crown
 * that way, because `src/life/islands.ts` places a tree turned so that its +x
 * points downwind. A tree on an exposed coast grows away from the wind: the
 * buds on the windward side are killed by salt and only the sheltered side
 * puts on wood.
 */
const stonePine = (): Mesh => {
  const m = M()
  const bark: P = [0.45, 0.3, 0.24]
  const needle: P = [0.2, 0.35, 0.27]
  m.tube([0, 0, 0], [0.5, 3.6, 0.1], 0.3, 0.19, 5, bark)
  m.tube([0.5, 3.6, 0.1], [1.3, 5.4, 0.25], 0.19, 0.11, 5, bark)
  m.blob([1.5, 6.2, 0.25], [2.6, 1, 2.3], needle, 11)
  m.blob([2.6, 5.6, 0.9], [1.5, 0.7, 1.4], needle, 12)
  m.blob([0.5, 5.7, -0.8], [1.3, 0.65, 1.2], needle, 13)
  return m
}

/** A holm oak: a short thick trunk under a dense crown leaning with it, 6 m tall. */
const holmOak = (): Mesh => {
  const m = M()
  const bark: P = [0.34, 0.3, 0.27]
  const leaf: P = [0.23, 0.31, 0.21]
  m.tube([0, 0, 0], [0.45, 2.2, 0.05], 0.38, 0.27, 5, bark)
  m.blob([1, 4, 0.05], [2.2, 1.9, 2.1], leaf, 21)
  m.blob([2.3, 3.2, 0.7], [1.2, 1, 1.2], leaf, 22)
  m.blob([0.2, 3.3, -0.8], [1.1, 0.9, 1.1], leaf, 23)
  return m
}

/** Sea buckthorn: low silvery scrub, 1.6 m over, with no trunk to speak of. */
const seaBuckthorn = (): Mesh => {
  const m = M()
  const twig: P = [0.4, 0.35, 0.31]
  const leaf: P = [0.5, 0.56, 0.45]
  m.tube([0, 0, 0], [0.2, 0.55, 0], 0.11, 0.08, 4, twig)
  m.blob([0.45, 0.95, 0], [1.1, 0.6, 1], leaf, 31)
  m.blob([1.2, 0.6, 0.45], [0.7, 0.4, 0.7], leaf, 32)
  m.blob([-0.25, 0.5, -0.4], [0.6, 0.3, 0.6], leaf, 33)
  return m
}

/**
 * A block of rock fallen off a cliff, 1 m across.
 *
 * Every vertex carries a weight of 1, which hands the whole of the block over
 * to the colour of the instance, and each instance is scaled along its three
 * axes on its own, so one mesh serves for a block of any shade and any shape.
 */
const boulder = (): Mesh => M().blob([0, 0.42, 0], [0.5, 0.45, 0.5], ROCK, 41, 0, 1, 0.28)

/** A grey seal hauled out on a shore, 2 m from nose to tail. */
const seal = (): Mesh => {
  const m = M()
  const hide: P = [0.44, 0.42, 0.4]
  const belly: P = [0.66, 0.64, 0.6]
  m.oval([0, 0.26, 0], [0.28, 0.24, 0.95], hide, 9, 6)
  m.oval([0, 0.14, -0.15], [0.22, 0.12, 0.7], belly, 8, 5)
  // The head, held up off the ground, which is how a hauled-out seal rests.
  m.tube([0, 0.3, 0.72], [0, 0.46, 0.95], 0.16, 0.12, 6, hide)
  m.oval([0, 0.5, 1.07], [0.13, 0.12, 0.18], hide, 8, 5)
  for (const side of [-1, 1]) {
    // The fore flippers, which carry its weight, and the tail flippers behind.
    m.tri([side * 0.2, 0.18, 0.35], [side * 0.42, 0.02, 0.18], [side * 0.22, 0.04, 0.1], hide, [0, 0.3, 0.2])
    m.tri([side * 0.1, 0.2, -0.9], [side * 0.34, 0.03, -1.22], [side * 0.06, 0.03, -1.1], hide, [0, 0.3, -0.9])
  }
  return m
}

/**
 * Split one island's mesh, then make every normal a direction again.
 *
 * An island is the one mesh here whose corners carry a normal each rather than
 * one to a face. The splitter puts a new vertex halfway along an edge and
 * hands it the average of what the two ends carried, and the average of two
 * directions that differ is shorter than either of them, so the lengths are
 * put back after the split rather than before it. Splitting here also leaves
 * the limit the registry splits to with nothing left to do.
 */
const splitIsland = (m: Mesh, limit: number): Mesh => {
  m.split(limit)
  const d = m.d
  for (let i = 0; i < d.length; i += VERTEX) {
    const [x, y, z] = unit3([d[i + 3], d[i + 4], d[i + 5]])
    d[i + 3] = x
    d[i + 4] = y
    d[i + 5] = z
  }
  return m
}

export const register = (def: Define): void => {
  for (const isle of ISLANDS) {
    const limit = limitFor(isle)
    def(isle.key, splitIsland(islandMesh(isle, limit), limit), { max: limit })
  }
  def('boulder', boulder(), { max: 1 })
  const trees: Readonly<Record<Species, () => Mesh>> = {
    stonePine,
    holmOak,
    seaBuckthorn,
  }
  for (const [species, build] of Object.entries(trees)) {
    def(species, build(), { max: 4 })
  }
  def('seal', seal(), { max: 0.6 })
}
