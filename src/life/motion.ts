/**
 * Where everything that moves is at a given time.
 *
 * Every motion here is a pure function of the clock, so nothing has to be
 * stepped and the scene can be drawn at any time, forwards or backwards, and
 * from any position without a history.
 *
 * The convoys are endless: `along` visits the member of a convoy for every
 * whole number within reach, so there is a train for every integer and no
 * train is the last.
 */

import type { StateKey } from '../i18n/say.ts'
import { asDegrees, type Degrees } from '../angle.ts'
import { asLong, named, type Thing } from '../thing.ts'
import { hash2 } from '../hash.ts'
import type { Vec3 } from '../math.ts'

/**
 * Visit every member of an endless convoy within `R` of `S`.
 *
 * The convoy moves at `v`, its members are `gap` apart, and at time zero one
 * of them is at `s0`. `fn` is given the member's position and its number.
 */
export const along = (
  T: number,
  v: number,
  gap: number,
  s0: number,
  S: number,
  R: number,
  fn: (at: number, n: number) => void,
): void => {
  const b = v * T + s0 - S
  for (let n = Math.ceil((-R - b) / gap); n <= (R - b) / gap; n++) {
    fn(b + n * gap + S, n)
  }
}

/** The railway: one train every 900 m, running north at 22 m/s. */
export const TRAIN = { v: 22, gap: 900, z0: -180, len: 182 } as const

/** The two lanes of the road, each with its own direction and hash seed. */
export const LANES = [
  { x: 42.1, v: 16, yaw: 0, s: 3 },
  { x: 37.9, v: -15, yaw: Math.PI, s: 4 },
] as const

/** How far apart the road's cells are, each of which may hold one vehicle. */
export const CELL = 70

const PAINT_JOBS: readonly Vec3[] = [
  [0.88, 0.27, 0.25],
  [0.96, 0.95, 0.95],
  [0.24, 0.3, 0.52],
  [0.98, 0.8, 0.36],
  [0.62, 0.62, 0.7],
  [0.16, 0.14, 0.22],
  [0.2, 0.55, 0.58],
]

export interface Vehicle {
  /** How far into its cell it sits, in metres. */
  readonly at: number
  /** Which of the four road meshes it is. */
  readonly kind: number
  readonly col: Vec3
}

/**
 * What stands in road cell `n`, or nothing where the cell is empty.
 *
 * The cell number is reduced to 12 bits, so the road repeats every 4,096
 * cells rather than growing a hash of unbounded numbers.
 */
export const auto = (n: number, s: number): Vehicle | null => {
  const cell = n & 4095
  const p = hash2(cell, s)
  if (p < 0.28) {
    return null
  }
  return {
    at: 8 + 46 * hash2(cell, s + 20),
    kind: p < 0.62 ? 0 : p < 0.86 ? 1 : p < 0.95 ? 2 : 3,
    col: PAINT_JOBS[Math.floor(hash2(cell, s + 40) * 7)],
  }
}

/** How a flock arranges itself. */
export type Formation = 'V' | 'line' | 'cloud' | 'loose' | 'one'

export interface Flight {
  /** Which bird mesh the flock is drawn from. */
  readonly k: string
  /** What the crosshair calls one of them. */
  readonly n: Thing
  readonly num: number
  readonly form: Formation
  /** Which way it flies, clockwise from north. */
  readonly dir: Degrees
  /** How high it flies, in metres. */
  readonly h: number
  readonly v: number
  /** How many seconds between one flock and the next. */
  readonly every: number
  readonly s0: number
  /** How many times a second the wings beat. */
  readonly hz: number
  /** How far the wings beat, in radians. */
  readonly amp: number
}

/** The flocks that cross the area, each on lanes 1.2 km apart. */
export const FLIGHTS: readonly Flight[] = [
  {
    k: 'goose',
    n: named('goose'),
    num: 11,
    form: 'V',
    dir: asDegrees(200),
    h: 320,
    v: 17,
    every: 97,
    s0: 420,
    hz: 4.3,
    amp: 0.5,
  },
  {
    k: 'egret',
    n: named('egret'),
    num: 7,
    form: 'line',
    dir: asDegrees(332),
    h: 34,
    v: 10,
    every: 61,
    s0: -40,
    hz: 2.6,
    amp: 0.62,
  },
  {
    k: 'starling',
    n: named('starling'),
    num: 80,
    form: 'cloud',
    dir: asDegrees(78),
    h: 55,
    v: 13,
    every: 83,
    s0: -260,
    hz: 9,
    amp: 0.6,
  },
  {
    k: 'sparrow',
    n: named('sparrow'),
    num: 22,
    form: 'loose',
    dir: asDegrees(24),
    h: 6,
    v: 10,
    every: 47,
    s0: 60,
    hz: 13,
    amp: 0.8,
  },
  {
    k: 'eagle',
    n: named('eagle'),
    num: 1,
    form: 'one',
    dir: asDegrees(285),
    h: 95,
    v: 12,
    every: 139,
    s0: 300,
    hz: 2.2,
    amp: 0.32,
  },
  {
    k: 'gull',
    n: named('gull'),
    num: 1,
    form: 'one',
    dir: asDegrees(150),
    h: 22,
    v: 9,
    every: 31,
    s0: 90,
    hz: 2.7,
    amp: 0.45,
  },
]

export interface Airway {
  readonly k: string
  readonly dir: Degrees
  readonly h: number
  readonly v: number
  readonly every: number
  /** How far to the side of the airway's line the aircraft fly, in metres. */
  readonly off: number
  readonly s0: number
  readonly n: Thing
}

/**
 * The airways.
 *
 * Eastbound flights use odd thousands of feet and westbound ones even
 * thousands, and light aircraft add 500 ft, which is the rule real traffic
 * follows.
 */
export const AIR: readonly Airway[] = [
  {
    k: 'jet',
    dir: asDegrees(62),
    h: 11278,
    v: 240,
    every: 85,
    off: 2500,
    s0: -2000,
    n: { airliner: true, feet: 37000, metres: 11278 },
  },
  {
    k: 'jet',
    dir: asDegrees(248),
    h: 10973,
    v: 228,
    every: 120,
    off: -5200,
    s0: 9000,
    n: { airliner: true, feet: 36000, metres: 10973 },
  },
  {
    k: 'jet',
    dir: asDegrees(165),
    h: 10668,
    v: 235,
    every: 160,
    off: 9000,
    s0: 14000,
    n: { airliner: true, feet: 35000, metres: 10668 },
  },
  {
    k: 'cessna',
    dir: asDegrees(12),
    h: 1067,
    v: 55,
    every: 105,
    off: -330,
    s0: 300,
    n: { airliner: false, feet: 3500, metres: 1067 },
  },
  {
    k: 'cessna',
    dir: asDegrees(201),
    h: 1372,
    v: 58,
    every: 170,
    off: 700,
    s0: 2600,
    n: { airliner: false, feet: 4500, metres: 1372 },
  },
]

/** One kind of vessel on a shipping lane: mesh, name, size and length. */
export type Vessel = readonly [mesh: string, name: Thing, scale: number, len: number]

export interface Lane {
  /** How far offshore the lane runs, in metres. */
  readonly x: number
  /** How fast it runs, southbound where negative. */
  readonly v: number
  readonly gap: number
  readonly s0: number
  readonly ks: readonly Vessel[]
}

export const LINES: readonly Lane[] = [
  {
    x: 330,
    v: -3.4,
    gap: 430,
    s0: 260,
    ks: [
      ['fisher', named('fishingBoat'), 1, 14],
      ['sail', named('sailingBoat'), 1, 11],
      ['fisher', named('fishingBoat'), 1.3, 18],
    ],
  },
  { x: 950, v: 9.2, gap: 1500, s0: 420, ks: [['ferry', named('ferry'), 1, 72]] },
  {
    x: 2150,
    v: -7.5,
    gap: 2700,
    s0: 1700,
    ks: [
      ['ship', named('containerShip'), 1, 120],
      ['tanker', named('tanker'), 0.7, 168],
    ],
  },
  {
    x: 6800,
    v: 10.5,
    gap: 6000,
    s0: 2300,
    ks: [
      ['boxship', asLong('containerShip', 300), 1, 300],
      ['tanker', asLong('tanker', 240), 1, 240],
    ],
  },
]

/** Where the school of fish is, which the diving birds follow. */
export const SCHOOL = (T: number): readonly [number, number] => [
  205 + 14 * Math.sin(T * 0.021),
  258 + 15 * Math.sin(T * 0.013 + 1),
]

/** Where a bird hit the water, and how long ago. */
export interface Hit {
  readonly q: Vec3
  readonly age: number
}

/** One hunting bird, as the scene needs it. */
export type Diver =
  | { readonly hidden: true; readonly hit: Hit; readonly p: Vec3 }
  | {
      readonly hidden?: undefined
      readonly p: Vec3
      readonly v: Vec3
      readonly roll: number
      readonly amp: number
      readonly fold: number
      readonly look: number
      readonly st: StateKey
      readonly hit?: Hit
      readonly fish?: boolean
      readonly pop?: number
    }

const smoothStep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Where hunting bird `i` is, and what it is doing.
 *
 * Each bird repeats one cycle: it circles over the school, stoops, plunges
 * under, floats for a few seconds with or without a fish, and climbs back to
 * the circle it left. The cycle's length and its phase come from the bird's
 * number, so the fifteen of them are never in step.
 */
export const diver = (i: number, T: number): Diver => {
  const h = hash2(i, 501)
  const period = 33 + 9 * hash2(i, 502)
  const at = T + h * period
  const cycle = Math.floor(at / period)
  const u = at - cycle * period
  const t0 = T - u
  const td = 2.25
  const tu = 2.9
  const tf = 3.4
  const tc = 7.5
  const circ = period - td - tu - tf - tc
  const orb = (t: number): Vec3 => {
    const r = 19 + 17 * hash2(i, 503)
    const w = (9.5 / r) * (i % 3 ? 1 : -1)
    const a = w * t + h * 6.283
    const c = SCHOOL(t)
    return [c[0] + r * Math.cos(a), 21 + 9 * hash2(i, 504) + 1.4 * Math.sin(t * 0.5 + i), c[1] + r * Math.sin(a)]
  }
  const vel = (t: number): Vec3 => {
    const a = orb(t - 0.05)
    const b = orb(t + 0.05)
    return [(b[0] - a[0]) / 0.1, (b[1] - a[1]) / 0.1, (b[2] - a[2]) / 0.1]
  }
  if (u < circ) {
    // Circling, with the wings beating for part of each turn and held out for
    // the rest of it.
    const g = (T * 0.45 + h * 7) % 1
    return {
      p: orb(T),
      v: vel(T),
      roll: (i % 3 ? -1 : 1) * 0.38,
      amp: g < 0.45 ? 0.42 : 0.05,
      fold: 0,
      look: -0.12,
      st: 'hunting',
    }
  }
  const a = orb(t0 + circ)
  const va = vel(t0 + circ)
  const hv = Math.hypot(va[0], va[2])
  const dv = [va[0] / hv, va[2] / hv]
  const q: Vec3 = [a[0] + dv[0] * 8.5, 0, a[2] + dv[1] * 8.5]
  const fallAt = (s: number): Vec3 => [
    a[0] + dv[0] * 8.5 * (1 - (1 - s) ** 2),
    a[1] * (1 - s ** 1.95),
    a[2] + dv[1] * 8.5 * (1 - (1 - s) ** 2),
  ]
  let s = u - circ
  if (s < td) {
    const p = fallAt(s / td)
    const n = fallAt(Math.min(1, s / td + 0.02))
    return {
      p,
      v: [(n[0] - p[0]) / (0.02 * td), (n[1] - p[1]) / (0.02 * td), (n[2] - p[2]) / (0.02 * td)],
      roll: 0.9 * Math.sin(Math.PI * Math.min(1, s / 1.1)),
      amp: 0.05,
      fold: smoothStep(0.12, 0.72, s / td),
      look: 0,
      st: 'diving',
    }
  }
  s -= td
  const hit: Hit = { q, age: s }
  if (s < tu) {
    return { hidden: true, hit, p: [q[0], -2, q[2]] }
  }
  s -= tu
  const caught = hash2(i, cycle + 900) < 0.62
  const d = s < tf ? s * 0.25 : tf * 0.25
  const floating: Vec3 = [q[0] + dv[0] * d, 0.02 + 0.05 * Math.sin(T * 2.1 + i), q[2] + dv[1] * d]
  if (s < tf) {
    return {
      p: floating,
      v: [dv[0], 0, dv[1]],
      roll: 0.05 * Math.sin(T * 1.7 + i),
      amp: 0,
      fold: 1,
      look: caught && s < 2.2 ? 0.35 : 0,
      fish: caught && s < 2.3,
      pop: s,
      hit,
      st: caught && s < 2.3 ? 'onWaterWithFish' : 'onWater',
    }
  }
  // Climbing back to the circle, along a curve that leaves the water heading
  // the way the bird drifted and arrives flying the way the circle goes.
  s = (s - tf) / tc
  const e = orb(t0 + period)
  const ve = vel(t0 + period)
  const leaving = [dv[0] * 4, 0.3, dv[1] * 4]
  const climb = (x: number): Vec3 => {
    const b = x * x
    const c = b * x
    const axis = (k: number): number =>
      (2 * c - 3 * b + 1) * floating[k] +
      (c - 2 * b + x) * tc * leaving[k] +
      (3 * b - 2 * c) * e[k] +
      (c - b) * tc * ve[k]
    return [axis(0), axis(1), axis(2)]
  }
  const p = climb(s)
  const n = climb(s + 0.01)
  return {
    p: [p[0], Math.max(0.12, p[1]), p[2]],
    v: [(n[0] - p[0]) / (0.01 * tc), (n[1] - p[1]) / (0.01 * tc), (n[2] - p[2]) / (0.01 * tc)],
    roll: 0,
    amp: 0.68,
    fold: 1 - smoothStep(0, 0.06, s),
    look: 0,
    st: 'climbing',
  }
}
