/**
 * What stands on the islands: the woods, the fallen stone, the seabird
 * colonies and the seals hauled out.
 *
 * Nothing here draws. Each function answers with where something stands and
 * how it is turned, so that what an island carries can be checked without a
 * graphics context, and every one of them reads the land from `heightAt` and
 * `normalAt` in `src/islands.ts`, which is the surface the mesh is built from.
 * Nothing is placed where the rock is not.
 *
 * Where a thing stands never changes, so each island's points are worked out
 * once and kept. What the birds and the seals are doing at a given moment is a
 * function of the clock, as everything alive here is, so the same moment always
 * gives the same scene however the viewer arrived at it.
 */

import { asDegrees, radiansOf } from '../angle.ts'
import { hash2 } from '../hash.ts'
import type { NameKey } from '../i18n/say.ts'
import {
  edgeAt,
  heightAt,
  type Island,
  type IslandKey,
  kindOf,
  normalAt,
  type Species,
  splashOn,
  weatherAt,
} from '../islands.ts'
import { clamp, type Vec3 } from '../math.ts'
import { PREVAILING } from '../wind.ts'

/** One thing standing in one place on an island. */
export interface Standing {
  readonly mesh: string
  /** Where it stands, in metres east and north of where the viewer starts. */
  readonly x: number
  readonly z: number
  /** How high up the island it stands, in metres above the water. */
  readonly y: number
  /** Which way it is turned, in radians clockwise from north. */
  readonly yaw: number
  readonly size: number
  /** How far its three axes are stretched, which gives one mesh many shapes. */
  readonly stretch: Vec3
  /** The colour it takes, where one mesh stands for things of many colours. */
  readonly tint: Vec3 | null
  /** How high it reaches at its own size, in metres, which the crosshair aims at. */
  readonly tall: number
  readonly name: NameKey
}

/** Which way the wind blows towards, in radians clockwise from north. */
const DOWNWIND = radiansOf(asDegrees(PREVAILING + 180))

/**
 * How far round from its own heading a tree is turned so that it leans downwind.
 *
 * Each tree is built leaning towards its own +x, and a mesh's +x points a
 * quarter turn clockwise of the heading it is placed at, so a tree placed a
 * quarter turn anticlockwise of the way the wind blows leans that way.
 */
const LEAN = Math.PI / 2

/**
 * How each species grows: how far apart its cells are, how many of them hold
 * a tree, and how high one of size 1 reaches.
 *
 * The heights are what `src/life/models/islands.ts` builds each species to,
 * and they are here because the crosshair aims at the crown of a tree rather
 * than at its foot.
 */
const WOODS: Readonly<Record<Species, { readonly cell: number; readonly chance: number; readonly tall: number }>> = {
  stonePine: { cell: 21, chance: 0.44, tall: 8 },
  holmOak: { cell: 19, chance: 0.46, tall: 6 },
  seaBuckthorn: { cell: 7, chance: 0.34, tall: 1.6 },
}

/** Which of an island's own numbers a hash is taken against. */
const seedOf = (isle: Island, what: number): number => isle.seed * 9173 + what

/**
 * Work something out for an island the first time it is asked for, and keep it.
 *
 * An island stands in one place and nothing standing on it moves, so its
 * points are worked out once. One point of land costs more than a dozen noise
 * lookups and an island carries a few hundred of them, which is a cost to pay
 * once rather than sixty times a second.
 */
const onceFor = <T>(work: (isle: Island) => readonly T[]): ((isle: Island) => readonly T[]) => {
  const kept = new Map<IslandKey, readonly T[]>()
  return isle => {
    let held = kept.get(isle.key)
    if (!held) {
      held = work(isle)
      kept.set(isle.key, held)
    }
    return held
  }
}

/**
 * The wood of one island, tree by tree.
 *
 * A tree stands where there is soil to root in and shelter to grow in: off the
 * ground the spray washes, off a slope too steep to hold soil, below the high
 * ground the wind scours bare, and thicker in the lee than facing the weather.
 * The trees of a wood all lean the same way, each a little off it, because what
 * bends them is one wind rather than each tree's own.
 */
export const woodOn = onceFor((isle: Island): readonly Standing[] => {
  const out: Standing[] = []
  if (isle.wood === null) {
    return out
  }
  const { cell, chance, tall } = WOODS[isle.wood]
  const splash = splashOn(isle)
  const reach = Math.ceil((1.1 * isle.r) / cell)
  for (let i = -reach; i <= reach; i++) {
    for (let j = -reach; j <= reach; j++) {
      const mine = hash2(i + seedOf(isle, 11), j * 31 + seedOf(isle, 13))
      if (mine > chance) {
        continue
      }
      const east = (i + 0.15 + 0.7 * hash2(i + seedOf(isle, 17), j)) * cell
      const north = (j + 0.15 + 0.7 * hash2(j + seedOf(isle, 19), i)) * cell
      const y = heightAt(isle, east, north)
      if (y < 1.7 * splash || y > 0.82 * isle.top) {
        continue
      }
      const shelter = 1 - weatherAt(isle, Math.atan2(east, north))
      if (normalAt(isle, east, north)[1] < 0.84 || mine > chance * (0.18 + 0.82 * shelter)) {
        continue
      }
      out.push({
        mesh: isle.wood,
        x: isle.x + east,
        z: isle.z + north,
        y,
        yaw: DOWNWIND - LEAN + 0.8 * (hash2(i, j + seedOf(isle, 23)) - 0.5),
        size: 0.72 + 0.5 * hash2(j, i + seedOf(isle, 29)) + 0.4 * shelter,
        stretch: [1, 1, 1],
        tint: null,
        tall,
        name: isle.wood,
      })
    }
  }
  return out
})

/** How high a block of stone of size 1 reaches, as its mesh is built. */
const BLOCK = 0.9

/** A grey of the rock, lighter or darker, since one block is never the next's. */
const grey = (shade: number): Vec3 => [0.3 * shade, 0.29 * shade, 0.29 * shade]

/** One block of stone at a point on an island, of about `across` metres. */
const block = (isle: Island, east: number, north: number, one: number, across: number): Standing => ({
  mesh: 'boulder',
  x: isle.x + east,
  z: isle.z + north,
  y: heightAt(isle, east, north),
  yaw: 2 * Math.PI * hash2(one, seedOf(isle, 53)),
  size: across * (0.5 + hash2(one + seedOf(isle, 59), 7)),
  stretch: [
    0.7 + 0.6 * hash2(one, seedOf(isle, 61)),
    0.5 + 0.5 * hash2(one, seedOf(isle, 67)),
    0.7 + 0.6 * hash2(one, seedOf(isle, 71)),
  ],
  tint: grey(0.72 + 0.75 * hash2(one, seedOf(isle, 127))),
  tall: BLOCK,
  name: 'boulder',
})

/**
 * The stone lying about on one island.
 *
 * Blocks gather at the foot of a cliff, where they fell off it, and lie half
 * in the water: the shore that takes the weather is the shore the sea is
 * cutting, so it is the shore the stone comes off. A few more lie as scree on
 * the steep ground higher up, which is where the frost breaks them loose, and
 * none on the turf below it. Each is one mesh stretched along three axes, so
 * that one block of rock stands for blocks of any shape.
 */
export const stoneOn = onceFor((isle: Island): readonly Standing[] => {
  const out: Standing[] = []
  const fallen = clamp(Math.round(isle.r / 5), 10, 90)
  for (let one = 0; one < fallen; one++) {
    const way = (2 * Math.PI * one) / fallen + 0.1 * hash2(one, seedOf(isle, 31))
    if (hash2(one + seedOf(isle, 37), 3) > 0.12 + 0.75 * weatherAt(isle, way)) {
      continue
    }
    const reach = (0.955 + 0.11 * hash2(one, seedOf(isle, 41))) * edgeAt(isle, way)
    out.push(block(isle, reach * Math.sin(way), reach * Math.cos(way), one, 1.4 + 0.035 * isle.top))
  }
  const scree = clamp(Math.round(isle.r / 14), 4, 40)
  for (let one = 0; one < scree; one++) {
    const way = 2 * Math.PI * hash2(one + seedOf(isle, 43), 5)
    const reach = (0.3 + 0.65 * hash2(one, seedOf(isle, 47))) * edgeAt(isle, way)
    const east = reach * Math.sin(way)
    const north = reach * Math.cos(way)
    if (normalAt(isle, east, north)[1] > 0.88) {
      continue
    }
    out.push(block(isle, east, north, one + 500, 0.7 + 0.02 * isle.top))
  }
  return out
})

/** One bird on an island, which the scene animates as a bird. */
export interface Flier {
  readonly x: number
  readonly z: number
  readonly y: number
  readonly yaw: number
  readonly pitch: number
  readonly roll: number
  /** How far the wings beat, which is nothing for a bird sitting on rock. */
  readonly beat: number
  /** Whether the wings are folded back, as a sitting bird's are. */
  readonly fold: number
  /** Whether it is sitting rather than flying, which the crosshair reports. */
  readonly resting: boolean
}

/** One place on a cliff where a bird nests, and which way it looks out from it. */
interface Ledge {
  readonly x: number
  readonly z: number
  readonly y: number
  readonly way: number
  /** A number of its own, which stands in for everything about that bird. */
  readonly mine: number
}

/** How many colonies an island's cliffs may hold. */
const COLONIES = 3

/** How many birds nest in one colony. */
const NESTS = 14

/**
 * Where the seabirds of one island nest.
 *
 * They nest in colonies rather than spread evenly round a coast: a few
 * stretches of cliff hold all of them and the rest of the coast holds none.
 * A colony sits where there is cliff to sit on, which is the shore that takes
 * the weather, so a bearing with no cliff on it holds no colony. Each nest is
 * on the rock itself, at whatever height the rock stands at there.
 */
const ledgesOn = onceFor((isle: Island): readonly Ledge[] => {
  const out: Ledge[] = []
  for (let colony = 0; colony < COLONIES; colony++) {
    const middle = 2 * Math.PI * hash2(colony + seedOf(isle, 73), 11)
    if (weatherAt(isle, middle) < 0.6) {
      continue
    }
    for (let one = 0; one < NESTS; one++) {
      const way = middle + 0.14 * (hash2(one, colony + seedOf(isle, 83)) - 0.5)
      const reach = (0.957 + 0.04 * hash2(one + 13, colony + seedOf(isle, 89))) * edgeAt(isle, way)
      const east = reach * Math.sin(way)
      const north = reach * Math.cos(way)
      out.push({
        x: isle.x + east,
        z: isle.z + north,
        y: heightAt(isle, east, north) + 0.2,
        way,
        mine: hash2(one + colony * 97, seedOf(isle, 79)),
      })
    }
  }
  return out
})

/** The seabirds on one island's cliffs, each shifting about on its ledge. */
export const nestingOn = (isle: Island, clock: number): readonly Flier[] =>
  ledgesOn(isle).map(ledge => ({
    x: ledge.x,
    z: ledge.z,
    y: ledge.y,
    // A nesting bird faces out from the cliff it sits on and turns on the spot.
    yaw: ledge.way + 0.5 * Math.sin(clock * 0.3 + ledge.mine * 27),
    pitch: 0.1,
    roll: 0,
    beat: 0,
    fold: 1,
    resting: true,
  }))

/** How many birds wheel over an island at once. */
const WHEELING = 6

/**
 * The seabirds wheeling over one island.
 *
 * Each rides its own circle at its own height, banked into the turn, which is
 * what a bird riding the air that rises over a ridge does.
 */
export const wheelingOver = (isle: Island, clock: number): readonly Flier[] =>
  Array.from({ length: WHEELING }, (_, one) => {
    const mine = hash2(one + seedOf(isle, 97), 17)
    const over = (1.05 + 0.55 * mine) * isle.r
    const turning = (one % 2 ? -1 : 1) * (11 + 5 * mine)
    const round = (turning / over) * clock + mine * 2 * Math.PI
    return {
      x: isle.x + over * Math.sin(round),
      z: isle.z + over * Math.cos(round),
      y: isle.top * (0.5 + 0.8 * hash2(one, seedOf(isle, 101))) + 14 + 6 * Math.sin(clock * 0.21 + mine * 9),
      // It faces along its circle, a quarter turn round from where it stands
      // on it, and banks the way it turns.
      yaw: round + (turning > 0 ? Math.PI / 2 : -Math.PI / 2),
      pitch: 0.03,
      roll: turning > 0 ? 0.34 : -0.34,
      beat: Math.sin(clock * 0.27 + mine * 13) > 0.5 ? 0.42 : 0.05,
      fold: 0,
      resting: false,
    }
  })

/** How many seals may haul out on one island at once. */
const SEALS = 7

/** How high a seal of size 1 reaches, as its mesh is built. */
const SEAL = 0.65

/**
 * Where the seals of one island come out of the water.
 *
 * They haul out together on the shore in the lee, which is the one an animal
 * that cannot walk can get up, and lie near enough to the water to be back in
 * it in a moment. A sea stack has no such shore, and holds none.
 */
const beachOn = onceFor((isle: Island): readonly Ledge[] => {
  if (kindOf(isle) === 'seaStack') {
    return []
  }
  const out: Ledge[] = []
  const shore = DOWNWIND + 0.9 * (hash2(seedOf(isle, 103), 19) - 0.5)
  for (let one = 0; one < SEALS; one++) {
    const mine = hash2(one + seedOf(isle, 107), 23)
    if (mine > 0.74) {
      continue
    }
    const way = shore + 0.3 * (hash2(one, seedOf(isle, 109)) - 0.5)
    const reach = (0.975 + 0.022 * hash2(one + 7, seedOf(isle, 113))) * edgeAt(isle, way)
    const east = reach * Math.sin(way)
    const north = reach * Math.cos(way)
    out.push({
      x: isle.x + east,
      z: isle.z + north,
      y: Math.max(0, heightAt(isle, east, north)),
      way,
      mine,
    })
  }
  return out
})

/** The seals hauled out on one island, each turning about where it lies. */
export const haulOut = (isle: Island, clock: number): readonly Standing[] =>
  beachOn(isle).map(spot => ({
    mesh: 'seal',
    x: spot.x,
    z: spot.z,
    y: spot.y,
    // Turning about on the spot now and again is most of what a hauled-out
    // seal does.
    yaw: spot.mine * 2 * Math.PI + 0.6 * Math.sin(clock * 0.04 + spot.mine * 31),
    size: 0.85 + 0.4 * spot.mine,
    stretch: [1, 1, 1],
    tint: null,
    tall: SEAL,
    name: 'seal',
  }))
