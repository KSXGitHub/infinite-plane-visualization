/**
 * Where the plants grow.
 *
 * Plants stand in the cells of an endless grid. Which cells are taken comes
 * from a hash of the cell number, so the same tree always stands in the same
 * place and nothing has to be stored for the ground the viewer has not
 * reached. A chunk of cells is worked out once and kept, because walking
 * forward re-asks for the chunks beside the one just left.
 *
 * Whether a cell is taken at all is decided by the same forest and meadow
 * functions the ground shader paints with, which is what keeps a tree from
 * standing on bare paint.
 */

import type { NameKey } from '../i18n/say.ts'
import { named, type Thing } from '../thing.ts'
import { forest, meadow } from '../terrain.ts'
import { hash2, valueNoise } from '../hash.ts'
import type { Camera } from './scene.ts'

/** How many floats one plant takes in a chunk: position, size, heading, colour. */
const PLANT = 5

/** How many floats one plant takes as an instance. */
export const PLANT_INSTANCE = 8

/** How many chunks to keep before starting again. */
const CHUNKS_KEPT = 9000

const smoothStep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** One mesh and how far out it is drawn, in metres. */
type Detail = readonly [mesh: string, upTo: number]

interface Kind {
  /** How large one cell is, in metres. */
  readonly cell: number
  /** How many cells a chunk is across. */
  readonly n: number
  /** The meshes, nearest first. */
  readonly lod: readonly Detail[]
  /** How far the wind moves this plant. */
  readonly sway: number
  /** Where along its reach it starts shrinking away, as a fraction. */
  readonly fade?: number
  /** What the crosshair calls it, where it is worth reporting at all. */
  readonly name?: NameKey
  /** The rectangle it is confined to, as west, south, east and north. */
  readonly box?: readonly [number, number, number, number]
  /** The range of cell columns it grows in, for a plant that follows a line. */
  readonly col?: readonly [number, number]
  /**
   * How large a plant at this point is, or 0 where none grows.
   *
   * `a` and `b` are two numbers from the cell's hash, so that one cell's
   * answer never depends on another's.
   */
  readonly f: (x: number, z: number, a: number, b: number) => number
}

interface Prepared extends Kind {
  readonly seed: number
  readonly map: Map<string, Float32Array>
  /** How large one chunk is, in metres. */
  readonly size: number
  /** How far out the plant is drawn at all, in metres. */
  readonly r: number
}

const KINDS: readonly Kind[] = [
  {
    cell: 0.36,
    n: 16,
    lod: [['grass', 26]],
    sway: 0.16,
    fade: 0.7,
    f: (x, z, a) => (meadow(x, z) > 0.5 ? 0.55 + 0.75 * a : 0),
  },
  {
    cell: 0.9,
    n: 8,
    lod: [['flower', 24]],
    sway: 0.12,
    fade: 0.8,
    f: (x, z, a, b) =>
      a < 0.55 && valueNoise(x * 0.11 + 31, z * 0.11 + 31) > 0.4 && meadow(x, z) > 0.55 ? 0.7 + 0.6 * b : 0,
  },
  {
    cell: 7.5,
    n: 8,
    lod: [['bush', 230]],
    sway: 0.1,
    name: 'bush',
    f: (x, z, a, b) => (a < 0.3 && meadow(x, z) > 0.35 ? 0.6 + 0.9 * b : 0),
  },
  {
    cell: 27,
    n: 6,
    lod: [
      ['tree', 170],
      ['tree2', 520],
      ['tree3', 1500],
    ],
    sway: 0.55,
    name: 'tree',
    f: (x, z, a, b) =>
      a < 0.62 && x < 30 && Math.abs(x + 6) > 9 && forest(x, z) < -18 && meadow(x, z) > 0.3 ? 0.75 + 0.5 * b : 0,
  },
  {
    cell: 9.5,
    n: 8,
    lod: [
      ['tree', 95],
      ['tree2', 330],
      ['tree3', 1e5],
    ],
    sway: 0.5,
    name: 'tree',
    box: [-1040, -20, -10, 1330],
    f: (x, z, _, b) => {
      const d = forest(x, z)
      return d > 0 ? (0.72 + 0.55 * b) * (0.72 + 0.28 * smoothStep(0, 40, d)) : 0
    },
  },
  {
    cell: 11,
    n: 7,
    lod: [
      ['pine', 95],
      ['pine2', 330],
      ['pine3', 1e5],
    ],
    sway: 0.35,
    name: 'pine',
    box: [-1040, -20, -10, 1330],
    f: (x, z, _, b) => {
      const d = forest(x, z)
      return d > 0 ? (0.72 + 0.55 * b) * (0.72 + 0.28 * smoothStep(0, 40, d)) : 0
    },
  },
  {
    cell: 8.5,
    n: 8,
    lod: [['palm', 900]],
    sway: 0.55,
    name: 'palm',
    col: [6, 8],
    f: (_, z, a, b) => (a < 0.6 && Math.abs(z - 142) > 38 ? 0.8 + 0.4 * b : 0),
  },
  {
    cell: 1.1,
    n: 8,
    lod: [['dune', 60]],
    sway: 0.3,
    fade: 0.8,
    col: [60, 67],
    f: (_, z, a, b) => (a < 0.75 && Math.abs(z - 142) > 36 ? 0.7 + 0.6 * b : 0),
  },
  {
    cell: 1.7,
    n: 8,
    lod: [['fern', 36]],
    sway: 0.06,
    fade: 0.8,
    f: (x, z, a, b) => (a < 0.5 && forest(x, z) > 6 ? 0.7 + 0.6 * b : 0),
  },
]

/**
 * Where the plant of one cell of one kind stands, and how large it is, or
 * nothing where that cell holds none.
 *
 * `chunk` works the same thing out for a whole chunk at once and packs it for
 * the GPU. This answers for one cell, so that something which has to stand on
 * a particular plant, such as a bird in a tree, reads the plant that is drawn
 * rather than a second copy of these formulas.
 */
export const plantAt = (p: Prepared, i: number, j: number): Plant | null => {
  const s = p.seed
  const a = hash2(i + 5003, j + s * 71)
  const b = hash2(j + s * 53, i + 7001)
  const x = (i + 0.08 + 0.84 * hash2(i + s * 131, j + s * 17)) * p.cell
  const z = (j + 0.08 + 0.84 * hash2(j + s * 37, i + s * 911)) * p.cell
  const size = p.f(x, z, a, b)
  return size > 0 ? { x, z, size, yaw: b * 6.283 } : null
}

/** Where one plant stands, how large it is drawn, and which way it is turned. */
export interface Plant {
  readonly x: number
  readonly z: number
  readonly size: number
  readonly yaw: number
}

const prepare = (p: Kind, i: number): Prepared =>
  Object.assign({}, p, {
    seed: i + 1,
    map: new Map<string, Float32Array>(),
    size: p.cell * p.n,
    r: p.lod[p.lod.length - 1][1],
  })

const PLANTS: readonly Prepared[] = KINDS.map(prepare)

/**
 * The broadleaves of the wood, which are the trees a bird perches in.
 *
 * It is found by the cell size and the box it grows in rather than by its
 * place in the list, so that adding a kind above it does not silently hand
 * the birds a different plant.
 */
export const WOOD_TREES: Prepared = (() => {
  const found = PLANTS.filter(p => p.cell === 9.5 && p.box !== undefined)
  if (found.length !== 1) {
    throw new Error(`the wood's broadleaves are not one kind but ${found.length}`)
  }
  return found[0]
})()

/**
 * The plants of one chunk: the position, size, heading and colour number of
 * each.
 *
 * A chunk is worked out once and kept, since walking forward keeps asking for
 * the chunks beside the one just left.
 */
export const chunk = (p: Prepared, cx: number, cz: number): Float32Array => {
  const key = `${cx},${cz}`
  const held = p.map.get(key)
  if (held) {
    return held
  }
  const o: number[] = []
  const s = p.seed
  const [x0, x1] = p.col ?? [cx * p.n, (cx + 1) * p.n]
  for (let j = cz * p.n; j < (cz + 1) * p.n; j++) {
    for (let i = x0; i < x1; i++) {
      const a = hash2(i + 5003, j + s * 71)
      const b = hash2(j + s * 53, i + 7001)
      const x = (i + 0.08 + 0.84 * hash2(i + s * 131, j + s * 17)) * p.cell
      const z = (j + 0.08 + 0.84 * hash2(j + s * 37, i + s * 911)) * p.cell
      const q = p.f(x, z, a, b)
      if (q > 0) {
        o.push(x, z, q, b * 6.283, a)
      }
    }
  }
  if (p.map.size > CHUNKS_KEPT) {
    p.map.clear()
  }
  const packed = new Float32Array(o)
  p.map.set(key, packed)
  return packed
}

/** Where one mesh's plants sit in the buffer, and how the wind moves them. */
export interface Bin {
  /** The byte the mesh's instances start at. */
  readonly offset: number
  readonly count: number
  readonly sway: number
}

export interface Flora {
  /** Which mesh is drawn from where, in the order the plants were binned. */
  readonly bins: Map<string, Bin>
  /** The plants near enough for the crosshair to report. */
  readonly named: readonly (readonly [Thing, number, number, number, number])[]
  /** How many floats the buffer holds. */
  readonly used: number
}

/**
 * Collect the plants within reach into one buffer.
 *
 * This runs only when the camera moves, since the plants themselves do not:
 * what the wind does to them happens in the vertex shader.
 */
export class Planter {
  private readonly bins = new Map<string, { a: Float32Array; n: number; sway: number }>()
  private buffer = new Float32Array(PLANT_INSTANCE * 4096)

  /** The buffer the plants were collected into. */
  get data(): Float32Array {
    return this.buffer
  }

  collect(cam: Camera): Flora {
    for (const b of this.bins.values()) {
      b.n = 0
    }
    const found: (readonly [Thing, number, number, number, number])[] = []
    const X = cam.x
    const Z = cam.z
    const h = cam.h
    const up = cam.cull
    for (const p of PLANTS) {
      const R = Math.min(p.r, cam.reach)
      const S = p.size
      // Too high to see this plant, out of its reach, or looking through a
      // frame too wide for the small ones to be worth drawing.
      if (h >= p.r || R <= 0 || (p.fade && cam.frame > 90)) {
        continue
      }
      let x0 = X - R
      let x1 = X + R
      let z0 = Z - R
      let z1 = Z + R
      if (p.box) {
        x0 = Math.max(x0, p.box[0])
        z0 = Math.max(z0, p.box[1])
        x1 = Math.min(x1, p.box[2])
        z1 = Math.min(z1, p.box[3])
      }
      if (p.col) {
        x0 = 0
        x1 = 0
      }
      for (let cz = Math.floor(z0 / S); cz <= Math.floor(z1 / S); cz++) {
        for (let cx = Math.floor(x0 / S); cx <= Math.floor(x1 / S); cx++) {
          const mx = p.col ? ((p.col[0] + p.col[1]) / 2) * p.cell - X : (cx + 0.5) * S - X
          const mz = (cz + 0.5) * S - Z
          const d = Math.hypot(mx, mz)
          const rr = S * 0.75 + 16
          if (d - rr > R) {
            continue
          }
          if (up && d > rr) {
            // The chunk's middle, widened by its own size, against the cone
            // the camera can see.
            const c = (mx * up[0] + mz * up[1]) / d
            if (c < -1 || Math.acos(Math.min(1, Math.max(-1, c))) > up[2] + Math.asin(rr / d)) {
              continue
            }
          }
          const c = chunk(p, cx, cz)
          for (let i = 0; i < c.length; i += PLANT) {
            const dx = c[i] - X
            const dz = c[i + 1] - Z
            const e = Math.hypot(dx, dz, h)
            if (e > R) {
              continue
            }
            let l = 0
            while (e > p.lod[l][1]) {
              l++
            }
            const key = p.lod[l][0]
            let b = this.bins.get(key)
            if (!b) {
              b = { a: new Float32Array(PLANT_INSTANCE * 256), n: 0, sway: p.sway }
              this.bins.set(key, b)
            }
            if (PLANT_INSTANCE * (b.n + 1) > b.a.length) {
              const grown = new Float32Array(b.a.length * 2)
              grown.set(b.a)
              b.a = grown
            }
            const o = PLANT_INSTANCE * b.n++
            const a = b.a
            a[o] = c[i]
            a[o + 1] = c[i + 1]
            a[o + 2] = c[i + 2] * (p.fade ? smoothStep(R, R * p.fade, e) : 1)
            a[o + 3] = c[i + 3]
            a[o + 4] = c[i + 4]
            if (p.name && e < 160) {
              const low = p.name === 'bush'
              found.push([named(p.name), dx, low ? 0.6 : 6 * c[i + 2], dz, low ? 1 : 2.6])
            }
          }
        }
      }
    }
    let n = 0
    for (const b of this.bins.values()) {
      n += b.n * PLANT_INSTANCE
    }
    if (this.buffer.length < n) {
      this.buffer = new Float32Array(Math.trunc(n * 1.5))
    }
    let o = 0
    const bins = new Map<string, Bin>()
    for (const [k, b] of this.bins) {
      if (!b.n) {
        continue
      }
      this.buffer.set(b.a.subarray(0, PLANT_INSTANCE * b.n), o)
      bins.set(k, { offset: o * 4, count: b.n, sway: b.sway })
      o += PLANT_INSTANCE * b.n
    }
    return { bins, named: found, used: o }
  }
}
