/**
 * Filling the instance lists for one frame.
 *
 * Nothing here is stepped from the frame before it: every position is worked
 * out from the clock, so the same time always gives the same scene and the
 * viewer can move a light-year without anything having to catch up.
 *
 * Positions are stored relative to the camera, because the plane reaches far
 * enough that a world position in metres would lose its last digits where the
 * scene is drawn.
 */

import { radiansOf } from '../angle.ts'
import type { NameKey } from '../i18n/say.ts'
import { doing, named, type Thing } from '../thing.ts'
import { hash2 } from '../hash.ts'
import type { Vec3 } from '../math.ts'
import type { Sandbox } from '../state.ts'
import type { Fixture } from '../world.ts'
import { ISLANDS, reachOf } from '../islands.ts'
import { C } from './mesh.ts'
import { AIR, along, auto, CELL, type Diver, diver, FLIGHTS, LANES, LINES, SCHOOL, TRAIN } from './motion.ts'
import {
  coconutCrabs,
  elephants,
  foragers,
  herd,
  PALM_STRAND,
  perchers,
  type Placed,
  shoreCrabs,
  WET_SAND,
} from './creatures.ts'
import { type Flier, haulOut, nestingOn, type Standing, stoneOn, wheelingOver, woodOn } from './islands.ts'

/** How many floats one instance takes. */
export const INSTANCE = 16

/** How many floats one droplet takes. */
export const DOT = 8

const WHITE: Vec3 = C.white

const smoothStep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t

/** What the scene needs to know about the camera to fill one frame. */
export interface Camera {
  /** Where the viewer is, which every position is measured from. */
  readonly x: number
  readonly z: number
  /** Whether anything alive would be large enough to see from here. */
  readonly near: boolean
  /** How much the view is magnified past a 60° field of view. */
  readonly zoom: number
  /** The fixed things to place, or nothing where none would be visible. */
  readonly base: readonly Fixture[] | null
  /** How far trains and road vehicles are drawn as solids, in metres. */
  readonly train: number
  readonly cars: number
  /** Whether the camera has not moved since the frame before. */
  readonly same: boolean
  /** The frame's height in metres, or 0 for a camera at the eye. */
  readonly frame: number
  /** How high the camera is above the ground, in metres. */
  readonly h: number
  /** How far the plants reach, in metres. 0 draws none. */
  readonly reach: number
  /** The field of view the plants stay within, as a direction and an angle. */
  readonly cull: readonly [number, number, number] | null
}

/** One living thing the crosshair can report, relative to the camera. */
export type Named = readonly [name: Thing, x: number, y: number, z: number, r: number]

/** What each kind of road vehicle is called, by the kind the traffic gives. */
const CAR_NAMES: readonly NameKey[] = ['car', 'car', 'truck', 'bus']

/** How far out the things standing on an island are placed, in metres. */
const ASHORE = 3500

/** How far out one of them is still worth reporting to the crosshair, in metres. */
const NAMED_WITHIN = 160

export class Scene {
  /**
   * The solid instances, by mesh. The order reaches the viewer, because it is
   * the order the see-through passes draw in.
   */
  readonly list = new Map<string, number[]>()
  /** The see-through instances, by mesh. */
  readonly soft = new Map<string, number[]>()
  /** The droplets, which are drawn as round dots facing the camera. */
  dots: number[] = []
  /** What the crosshair may report. */
  items: Named[] = []
  /** Where the camera is, which every position is measured from. */
  X = 0
  Z = 0

  private put(
    k: string,
    x: number,
    y: number,
    z: number,
    s: number,
    yaw = 0,
    pitch = 0,
    roll = 0,
    an = 0,
    tint: Vec3 | null = null,
    a = 1,
    b = 1,
    c = 1,
    d = 1,
  ): void {
    let into = this.list.get(k)
    if (!into) {
      into = []
      this.list.set(k, into)
    }
    const col = tint ?? WHITE
    into.push(x - this.X, y, z - this.Z, s, yaw, pitch, roll, an, col[0], col[1], col[2], tint ? 1 : 0, a, b, c, d)
  }

  private lay(
    k: string,
    x: number,
    y: number,
    z: number,
    s: number,
    yaw: number,
    al: number,
    sx = 1,
    sy = 1,
    sz = 1,
    pitch = 0,
  ): void {
    let into = this.soft.get(k)
    if (!into) {
      into = []
      this.soft.set(k, into)
    }
    into.push(x - this.X, y, z - this.Z, s, yaw, pitch, 0, 0, 1, 1, 1, 0, sx, sy, sz, al)
  }

  /** Add one droplet, unless it is under the water or too faint to see. */
  private dab(x: number, y: number, z: number, r: number, al: number, c: Vec3 = [0.95, 0.99, 1]): void {
    if (y > -r && al > 0.01) {
      this.dots.push(x - this.X, y, z - this.Z, r, c[0], c[1], c[2], al)
    }
  }

  private name(n: Thing, x: number, y: number, z: number, r: number): void {
    this.items.push([n, x - this.X, y, z - this.Z, r])
  }

  /**
   * Add the water thrown up where something hit it `age` seconds ago.
   *
   * It is droplets thrown up on ballistic arcs, a short plume at the middle,
   * and a ring spreading out from it. `s` is how large the thing was.
   */
  private splash(x: number, z: number, age: number, s: number, seed: number): void {
    if (age < 0 || age > 2.6) {
      return
    }
    const big = s > 2
    const m = s ** 0.72
    if (age < 1.7) {
      const N = big ? 90 : 20
      for (let i = 0; i < N; i++) {
        const a = hash2(i, seed) * 6.283
        const r = (0.25 + hash2(seed, i)) * 0.9 * Math.sqrt(s)
        const v = (2.2 + 3.6 * hash2(i + 40, seed)) * Math.sqrt(s)
        const y = v * age - 4.9 * age * age
        if (y > -0.1) {
          const spread = r * (big ? 0.9 + 1.6 * age : 0.2 + age)
          this.dab(
            x + Math.cos(a) * spread,
            y,
            z + Math.sin(a) * spread,
            Math.min(0.3, s * 0.13) * (0.35 + 0.65 * hash2(i, 3)) * (1 + 0.7 * age),
            0.8 * (1 - age / 1.7),
          )
        }
      }
    }
    if (age < 0.6) {
      for (let i = 0; i < 5; i++) {
        this.dab(
          x + 0.2 * m * (hash2(i, seed + 3) - 0.5),
          m * (0.3 + i * 0.32) * Math.sin((Math.min(1, age / 0.3) * Math.PI) / 2),
          z,
          m * (0.24 - i * 0.028),
          0.34 * (1 - age / 0.6),
        )
      }
    }
    this.lay('ring', x, 0.04, z, s * (0.4 + 1.5 * age), 0, 0.6 * (1 - age / 2.6))
  }

  /** Fill the lists for the scene at time `T`. */
  fill(T: number, cam: Camera, show: Sandbox): void {
    this.X = cam.x
    this.Z = cam.z
    this.list.clear()
    this.soft.clear()
    this.dots = []
    this.items = []
    const { zoom, near } = cam
    if (cam.base) {
      for (const o of cam.base) {
        this.put(o.mesh, o.x, 0, o.z, o.scale)
      }
    }
    this.islands(cam)
    if (!near) {
      return
    }
    if (show.traffic) {
      this.trains(T, cam)
      this.road(T, cam)
    }
    if (show.ships) {
      this.harbour(T)
      this.lanes(T, zoom)
      this.airways(T, zoom)
    }
    if (show.birds) {
      this.flocks(T)
      this.soaring(T)
      this.gulls(T)
      this.hunters(T)
      this.inTheTrees(T)
    }
    if (show.plants) {
      this.onTheSand(T)
      this.grazing(T)
      this.alongTheTreeLine(T)
    }
    if (show.sea) {
      this.school(T)
      this.dolphins(T, zoom)
      this.whales(T)
      this.flyingFish(T)
      this.mullet(T)
      this.turtles(T)
    }
    this.ashore(T, cam, show)
  }

  /**
   * The islands out in the sea.
   *
   * They are placed before anything alive and given up last: an island is land
   * rather than life, and the largest of them is still there to be drawn from a
   * frame too wide for anything alive to show in.
   *
   * Nothing here names one for the crosshair. An island is too large to be
   * reported by how near its middle is, so `src/world.ts` stands a stack of
   * boxes where each one is and the crosshair tests a sight line against those.
   */
  private islands(cam: Camera): void {
    for (const isle of ISLANDS) {
      if (Math.hypot(isle.x - this.X, isle.z - this.Z) > reachOf(isle) * Math.max(1, cam.zoom)) {
        continue
      }
      this.put(isle.key, isle.x, 0, isle.z, 1)
    }
  }

  /**
   * The woods, the stone and the animals of every island near enough for them
   * to show.
   *
   * They reach a fraction of the way the islands themselves do. A tree is a
   * tree whatever it stands on, and a wood a few kilometres out is already
   * there in the green the island's own surface is painted.
   */
  private ashore(T: number, cam: Camera, show: Sandbox): void {
    const reach = ASHORE * Math.min(12, Math.max(1, cam.zoom))
    for (const isle of ISLANDS) {
      // Whether one thing is in reach is settled where it is placed. This is
      // the same question asked of the island, which saves walking its few
      // hundred points only to turn each of them down one at a time.
      if (Math.hypot(isle.x - this.X, isle.z - this.Z) > reach + 1.2 * isle.r) {
        continue
      }
      for (const stone of stoneOn(isle)) {
        this.standing(stone, reach)
      }
      if (show.plants) {
        for (const tree of woodOn(isle)) {
          this.standing(tree, reach)
        }
      }
      if (show.sea) {
        for (const seal of haulOut(isle, T)) {
          this.standing(seal, reach)
        }
      }
      if (show.birds) {
        for (const bird of nestingOn(isle, T)) {
          this.seabird(T, bird, reach)
        }
        for (const bird of wheelingOver(isle, T)) {
          this.seabird(T, bird, reach)
        }
      }
    }
  }

  /** Put one thing standing on an island into the scene, unless it is out of reach. */
  private standing(standing: Standing, reach: number): void {
    const away = Math.hypot(standing.x - this.X, standing.z - this.Z)
    if (away > reach) {
      return
    }
    // It shrinks away over the last fifth of its reach, since a wood that ended
    // at a line would be a row of trees appearing all at once.
    const size = standing.size * smoothStep(reach, 0.8 * reach, away)
    const [sx, sy, sz] = standing.stretch
    this.put(standing.mesh, standing.x, standing.y, standing.z, size, standing.yaw, 0, 0, 0, standing.tint, sx, sy, sz)
    if (away < NAMED_WITHIN) {
      const tall = standing.tall * size
      this.name(named(standing.name), standing.x, standing.y + 0.6 * tall, standing.z, 0.3 * tall)
    }
  }

  /** Put one seabird of an island into the scene, unless it is out of reach. */
  private seabird(T: number, bird: Flier, reach: number): void {
    const away = Math.hypot(bird.x - this.X, bird.z - this.Z)
    if (away > reach) {
      return
    }
    this.put('gull', bird.x, bird.y, bird.z, 1, bird.yaw, bird.pitch, bird.roll, T * 17, null, bird.beat, bird.fold)
    if (away < NAMED_WITHIN) {
      this.name(bird.resting ? doing('gull', 'nesting') : named('gull'), bird.x, bird.y, bird.z, 1.2)
    }
  }

  /** One train for every whole number, each eight carriages behind a loco. */
  private trains(T: number, cam: Camera): void {
    along(T, TRAIN.v, TRAIN.gap, TRAIN.z0 - TRAIN.len / 2, this.Z, cam.train, zc => {
      const lead = zc + TRAIN.len / 2
      for (let k = 0; k < 8; k++) {
        this.put(k ? 'car' : 'loco', -6, 0.12, lead - 11 - 22.7 * k, 1)
      }
      this.name(named('train'), -6, 2, zc, 3)
      // The whole train answers to the crosshair, not only its middle.
      for (let k = -80; k <= 80; k += 20) {
        this.items.push([named('train'), -6 - this.X, 2, zc + k - this.Z, 6])
      }
    })
  }

  private road(T: number, cam: Camera): void {
    for (const l of LANES) {
      along(T, l.v, CELL, 0, this.Z, cam.cars + CELL, (z, n) => {
        const c = auto(n, l.s)
        if (!c) {
          return
        }
        this.put(`auto${c.kind}`, l.x, 0.02, z + c.at, 1, l.yaw, 0, 0, 0, c.col)
        this.name(named(CAR_NAMES[c.kind]), l.x, 0.9, z + c.at, 2)
      })
    }
  }

  /** The dock and the vessels moored along it, each rocking a little. */
  private harbour(T: number): void {
    this.put('dock', 0, 0, 0, 1)
    const bob = (s: number, a: number): number => Math.sin(T * s + a)
    this.put('ship', 178, 0.1 * bob(0.5, 0), 155.6, 1, Math.PI / 2, 0, 0.006 * bob(0.45, 1))
    this.name(named('mooredContainerShip'), 178, 9, 155.6, 14)
    const moored: readonly (readonly [number, string, number, number])[] = [
      [98, 'fisher', 1, 0.2],
      [118, 'fisher', 1.15, 1.7],
      [139, 'fisher', 0.95, 3.1],
    ]
    for (const [x, k, s, a] of moored) {
      this.put(k, x, 0.1 * bob(1.1, a), 131.2, s, -Math.PI / 2, 0.02 * bob(0.9, a), 0.05 * bob(1.3, a))
      this.name(named('mooredFishingBoat'), x, 2, 131.2, 5)
    }
    this.put('ferry', 196, 0.06 * bob(0.6, 2), 125.4, 1, Math.PI / 2, 0, 0.012 * bob(0.6, 2))
    this.name(named('mooredFerry'), 196, 8, 125.4, 12)
  }

  private lanes(T: number, zoom: number): void {
    const bob = (s: number, a: number): number => Math.sin(T * s + a)
    LINES.forEach((l, j) => {
      const reach = Math.min(60000, Math.max(l.gap * 1.6, 1800) * Math.max(1, zoom))
      along(T, l.v, l.gap, l.s0, this.Z, reach, (z, n) => {
        const [k, nm, s, len] = l.ks[((n % l.ks.length) + l.ks.length) % l.ks.length]
        const x = l.x + 40 * (hash2(n, 60 + j) - 0.5)
        const yaw = l.v > 0 ? 0 : Math.PI
        const a = n * 1.7 + j
        const small = len < 30
        const sail = k === 'sail'
        this.put(
          k,
          x,
          (small ? 0.16 : 0.15) * bob(small ? 1.2 : 0.4, a),
          z,
          s,
          yaw,
          (small ? 0.035 : 0.004) * bob(small ? 1.0 : 0.35, a),
          (sail ? 0.2 : 0) + (small ? 0.06 : 0.008) * bob(small ? 1.3 : 0.4, a + 1),
        )
        this.lay('wake', x, 0.05, z, 1, yaw, sail ? 0.5 : 0.9, len * 1.1, 1, len * (small ? 1.2 : 1))
        this.name(nm, x, len * 0.06, z, len * 0.12)
      })
    })
  }

  private airways(T: number, zoom: number): void {
    for (const a of AIR) {
      const d = radiansOf(a.dir)
      const ux = Math.sin(d)
      const uz = Math.cos(d)
      const s = this.X * ux + this.Z * uz
      const reach = a.k === 'jet' ? Math.min(4e5, 9e4 * Math.max(1, zoom)) : 9000
      along(T, a.v, a.v * a.every, a.s0, s, reach, p => {
        const x = ux * p + uz * a.off
        const z = uz * p - ux * a.off
        this.put(a.k, x, a.h, z, 1, d)
        this.name(a.n, x, a.h, z, 15)
        if (a.k === 'jet') {
          this.lay('trail', x, a.h, z, 1, d, 1)
        }
      })
    }
  }

  private flocks(T: number): void {
    FLIGHTS.forEach((f, j) => {
      const d = radiansOf(f.dir)
      const ux = Math.sin(d)
      const uz = Math.cos(d)
      const s = this.X * ux + this.Z * uz
      const l0 = Math.round((this.X * uz - this.Z * ux) / 1200)
      for (let m = l0 - 1; m <= l0 + 1; m++) {
        along(T, f.v, f.v * f.every, f.s0 + 311 * m, s, 1500, (p, n) => {
          const r = hash2(n * 7 + m, 80 + j)
          const off = m * 1200 + (r - 0.5) * (f.form === 'loose' ? 90 : 260)
          const hh = f.h * (0.85 + 0.3 * hash2(n, 90 + j + m))
          for (let i = 0; i < f.num; i++) {
            const a = hash2(i, 100 + j)
            const b = hash2(i, 200 + j)
            const c = hash2(i, 300 + j)
            let bk = 0
            let sd = 0
            let y = 0
            let ph = T * f.hz * 6.283 + a * 6.283
            let amp = f.amp
            let roll = 0
            let yaw: number = d
            if (f.form === 'V') {
              const k = Math.ceil(i / 2)
              const g = i % 2 ? 1 : -1
              bk = k * 1.9 + 0.3 * Math.sin(T * 0.5 + i)
              sd = g * k * 1.75 + 0.2 * Math.sin(T * 0.4 + 2 * i)
              y = 0.3 * Math.sin(T * 0.6 + i)
              ph = T * f.hz * 6.283 - k * 0.7
            } else if (f.form === 'line') {
              bk = i * 2.6
              sd = i * 0.9 + 0.5 * Math.sin(T * 0.3 + i)
              y = 0.5 * Math.sin(T * 0.5 - i * 0.6)
              ph = T * f.hz * 6.283 - i * 0.8
              if (Math.sin(T * 0.7 - i * 0.5) > 0.55) {
                amp = 0.06
              }
            } else if (f.form === 'cloud') {
              const q = a * 6.283
              const rr = 15 * Math.sqrt(c)
              const e = T * 0.35
              const st = 1 + 0.55 * Math.sin(e * 1.3)
              const y0 = (b - 0.5) * 14
              bk = rr * Math.cos(q) * st + 5 * Math.sin(e + y0 * 0.25)
              sd = rr * Math.sin(q) * (2 - st) + 5 * Math.cos(e * 0.8 + y0 * 0.2)
              y = y0 * (0.7 + 0.4 * Math.cos(e)) + 3 * Math.sin(e + bk * 0.12)
              roll = 0.5 * Math.cos(e + y0 * 0.2)
              yaw = d + 0.25 * Math.cos(e + bk * 0.08)
              if (Math.sin(T * 1.9 + a * 40) > 0.6) {
                amp = 0.04
              }
            } else if (f.form === 'loose') {
              // Bounding flight: a burst of beats, then a fall with the wings
              // closed.
              bk = (a - 0.5) * 16 + 1.2 * Math.sin(T * 0.9 + b * 9)
              sd = (b - 0.5) * 11 + 1.2 * Math.sin(T * 0.7 + c * 9)
              const g = (T * 1.1 + c * 5) % 1
              y = (c - 0.5) * 3.4 + 0.55 * Math.sin(g * 6.283)
              if (g > 0.3 && g < 0.72) {
                amp = 0
              }
            } else {
              const g = Math.sin(T * 0.45 + r * 9)
              y = 2 * Math.sin(T * 0.3 + r * 5)
              amp = g > 0.1 ? f.amp : 0.04
              roll = 0.18 * Math.sin(T * 0.4 + r * 3)
            }
            const x = ux * (p - bk) + uz * (off + sd)
            const z = uz * (p - bk) - ux * (off + sd)
            this.put(
              f.k,
              x,
              Math.max(1.2, hh + y),
              z,
              0.92 + 0.16 * b,
              yaw,
              0,
              roll,
              ph,
              null,
              amp,
              f.form === 'loose' && amp === 0 ? 0.85 : 0,
            )
            if (i % 4 === 0) {
              this.name(f.n, x, Math.max(1.2, hh + y), z, f.num > 1 ? 1.6 : 1)
            }
          }
        })
      }
    })
  }

  /** The eagles riding warm air over the land, each on its own circle. */
  private soaring(T: number): void {
    const circles: readonly (readonly [number, number, number, number, number])[] = [
      [-150, 300, 44, 128, 11],
      [-420, 860, 60, 170, 12],
      [-70, -330, 38, 105, 10],
    ]
    circles.forEach(([x, z, r, h, v], i) => {
      const a = (v / r) * T + i * 2
      const px = x + r * Math.cos(a)
      const pz = z + r * Math.sin(a)
      const y = h + 9 * Math.sin(T * 0.05 + i)
      this.put(
        'eagle',
        px,
        y,
        pz,
        1,
        -a,
        0.02,
        -Math.atan2(v * v, 9.8 * r),
        T * 9,
        null,
        Math.sin(T * 0.23 + i) > 0.93 ? 0.3 : 0.02,
        0,
      )
      this.name(doing('eagle', 'soaring'), px, y, pz, 1.4)
    })
  }

  /**
   * Put one creature the placement worked out into the scene.
   *
   * Everything the placement answers with is turned the same way, so the one
   * thing each kind has to say for itself is what it is called. `lift` is how
   * far up the animal the crosshair finds it, in the mesh's own size, which
   * matters for one that stands taller than the reach it is given.
   */
  private creature(placed: Placed, name: NameKey, reach: number, animate = 0, lift = 0): void {
    this.put(placed.mesh, placed.x, placed.y, placed.z, placed.size, placed.yaw, 0, 0, animate)
    this.name(
      placed.doing === null ? named(name) : doing(name, placed.doing),
      placed.x,
      placed.y + lift * placed.size,
      placed.z,
      reach,
    )
  }

  /**
   * The crabs on the wet sand, the hermit crabs above them and the coconut
   * crabs among the palms.
   *
   * They are small enough that they are only placed where the viewer is near
   * the shore at all, which is what keeps a walk across the plain from asking
   * for crabs nobody could see.
   */
  private onTheSand(T: number): void {
    if (this.X < PALM_STRAND[0] - 120 || this.X > WET_SAND[1] + 90) {
      return
    }
    for (const placed of shoreCrabs(T, this.Z, 140)) {
      this.creature(placed, placed.mesh === 'crab' ? 'crab' : 'hermitCrab', 0.2)
    }
    for (const placed of coconutCrabs(T, this.Z, 260)) {
      this.creature(placed, 'coconutCrab', 0.5)
    }
  }

  /** The deer on the open grass beside the wood. */
  private grazing(T: number): void {
    for (const placed of herd(T, this.X, this.Z, 900)) {
      this.creature(placed, placed.mesh === 'stag' ? 'stag' : 'deer', 1.1)
    }
  }

  /**
   * The elephant families along the tree line, and the bulls that keep their
   * own company.
   *
   * They reach a third further than the deer do, for an animal over twice a
   * deer's height, so one at the edge of that reach still covers more of the
   * frame than a deer at the edge of theirs.
   */
  private alongTheTreeLine(T: number): void {
    for (const placed of elephants(T, this.X, this.Z, 1200)) {
      const calf = placed.mesh === 'elephantCalf'
      // A grown elephant is too tall to be found from its feet, so the
      // crosshair is given how far up it the middle of it sits.
      this.creature(
        placed,
        calf ? 'elephantCalf' : placed.mesh === 'elephantBull' ? 'elephantBull' : 'elephant',
        calf ? 0.8 : 2,
        0,
        calf ? 0.6 : 1.3,
      )
    }
  }

  /** The birds in the trees, and the ones that fly out of the wood and back. */
  private inTheTrees(T: number): void {
    for (const placed of perchers(T, this.X, this.Z, 180)) {
      this.creature(placed, placed.mesh === 'sparrow' ? 'sparrow' : 'starling', 0.3, T * 14)
    }
    for (const placed of foragers(T, this.X, this.Z, 700)) {
      this.creature(placed, placed.mesh === 'sparrow' ? 'sparrow' : 'starling', 0.3, T * 19)
    }
  }

  private gulls(T: number): void {
    along(T, 9, 210, 40, this.Z, 1100, (z, n) => {
      const a = hash2(n, 71)
      const g = Math.sin(T * 0.5 + a * 20)
      const x = 86 + 22 * a + 3 * Math.sin(T * 0.21 + n)
      const y = 8 + 12 * hash2(n, 72) + 1.6 * Math.sin(T * 0.37 + n)
      this.put(
        'gull',
        x,
        y,
        z,
        1,
        0.12 * Math.cos(T * 0.21 + n),
        0.05 * Math.cos(T * 0.37 + n),
        0.22 * Math.sin(T * 0.31 + n),
        T * 17 + n,
        null,
        g > 0.15 ? 0.45 : 0.05,
        0,
      )
      this.name(named('gull'), x, y, z, 1.2)
    })
    for (const [x, z] of [
      [80, 134.6],
      [94, 145.4],
      [122, 134.6],
      [150, 145.4],
      [164, 134.6],
      [234, 134.6],
    ]) {
      this.put('gull', x, 3.13, z, 1, 1.2 + x, 0.12, 0, 0, null, 0, 1)
      this.name(doing('gull', 'resting'), x, 3.1, z, 0.6)
    }
  }

  private hunters(T: number): void {
    for (let i = 0; i < 15; i++) {
      const b: Diver = diver(i, T)
      if (b.hit) {
        this.splash(b.hit.q[0], b.hit.q[2], b.hit.age, 1.5, i * 13 + 5)
      }
      if (b.hidden) {
        continue
      }
      const v = b.v
      const hv = Math.hypot(v[0], v[2])
      const yaw = Math.atan2(v[0], v[2])
      const pitch = Math.atan2(v[1], hv) + b.look * 0.5
      const p = b.p
      this.put('booby', p[0], p[1], p[2], 1, yaw, pitch, b.roll, T * 21 + i, null, b.amp, b.fold)
      this.name(doing('booby', b.st), p[0], p[1], p[2], 1.3)
      if (b.fish) {
        this.put(
          'fish',
          p[0] + Math.sin(yaw) * 0.5,
          p[1] + 0.13,
          p[2] + Math.cos(yaw) * 0.5,
          0.34,
          yaw + 1.5 + 0.3 * Math.sin(T * 14),
          0,
          0.4,
          T * 22,
          null,
          0,
          0.1,
        )
      }
    }
  }

  /** The school the boobies hunt, whose fish break the surface in turn. */
  private school(T: number): void {
    const [sx, sz] = SCHOOL(T)
    for (let i = 0; i < 16; i++) {
      const pd = 1.7 + 1.5 * hash2(i, 601)
      const at = T / pd + hash2(i, 602)
      const n = Math.floor(at)
      const u = at - n
      if (hash2(i, n + 610) > 0.55) {
        continue
      }
      const a = hash2(n, i + 620) * 6.283
      const r = 13 * Math.sqrt(hash2(n, i + 640))
      const d = u * pd
      const x = sx + r * Math.cos(a) + d * 1.2
      const z = sz + r * Math.sin(a)
      if (d < 0.55) {
        this.put(
          'fish',
          x,
          2.6 * d - 4.9 * d * d,
          z,
          0.3,
          1.57,
          Math.atan2(2.6 - 9.8 * d, 1.2),
          0,
          T * 30,
          null,
          0,
          0.12,
        )
      }
      this.splash(x, z, d - 0.02, 0.28, n + i)
    }
    this.name(named('school'), sx, 0, sz, 9)
  }

  /** The pods of dolphins, which show for half a minute and then dive. */
  private dolphins(T: number, zoom: number): void {
    const reach = 1500 * Math.max(1, Math.min(6, zoom))
    along(T, 5.2, 640, 180, this.Z, reach, (z0, m) => {
      const pod = (T + hash2(m, 700) * 44) % 44
      if (pod > 30) {
        return
      }
      const deep = 3 * (1 - smoothStep(0, 2, pod) * (1 - smoothStep(28, 30, pod)))
      for (let i = 0; i < 6; i++) {
        const pd = 2.7 + 0.5 * hash2(i, 701)
        const at = T / pd + hash2(i, m + 710)
        const n = Math.floor(at)
        const leap = hash2(n, i + 720 + m) < 0.26
        const hh = 1.4 + 1.1 * hash2(n, i + 740)
        const arc = (t: number): number => {
          const s = Math.sin(Math.PI * (((t % 1) + 1) % 1))
          return (leap ? -1.25 + (hh + 1.25) * s ** 4 : -1.15 + 1.22 * s * s) - deep
        }
        const u = at - n
        const y = arc(u)
        const dy = (arc(Math.min(0.999, u + 0.01)) - arc(Math.max(0, u - 0.01))) / (0.02 * pd)
        const x = 262 + 14 * Math.sin(m * 2.1) + (hash2(i, 705) - 0.5) * 17
        const z = z0 - i * 3.1 - 2 * hash2(i, 706)
        this.put(
          'dolphin',
          x,
          y,
          z,
          0.92 + 0.16 * hash2(i, 707),
          0.06 * Math.sin(T * 0.3 + i),
          Math.atan2(dy, 5.2),
          0,
          T * 9 + i,
          null,
          y > -0.5 ? 0.3 : 0,
          0.1,
        )
        if (y > -0.5) {
          this.name(named('dolphin'), x, y, z, 1.6)
        }
        if (deep < 0.5) {
          if (leap) {
            this.splash(x, z0 - i * 3.1 - 2 * hash2(i, 706) - (u - 0.3) * pd * 5.2, (u - 0.3) * pd, 0.45, n + i)
            this.splash(x, z - (u - 0.705) * pd * 5.2, (u - 0.705) * pd, 0.95, n + i + 50)
          } else if (y > -0.45) {
            this.lay('ring', x, 0.04, z, 0.9, 0, 0.35)
          }
        }
      }
    })
  }

  /** The humpbacks, which blow three times and then breach or sound. */
  private whales(T: number): void {
    for (let c = Math.floor(this.Z / 1100) - 2; c <= Math.floor(this.Z / 1100) + 2; c++) {
      const pd = 74
      const at = T / pd + hash2(c, 800)
      const n = Math.floor(at)
      const u = (at - n) * pd
      const x = 415 + 110 * hash2(c, n + 801)
      const z = c * 1100 + 200 + 380 * hash2(n, c + 802) + 1.6 * u
      const s = 0.92 + 0.2 * hash2(c, 803)
      const jump = hash2(c, n + 804) < 0.4
      let y = -7
      let pitch = 0
      let bend = 0.04
      let roll = 0
      let zz = z
      for (const b of [4, 18, 31]) {
        const d = u - b
        if (Math.abs(d) < 5) {
          const k = Math.cos(((d / 5) * Math.PI) / 2) ** 2
          y = Math.max(y, -4.4 + 4.1 * k)
          pitch = -0.16 * Math.sin((d / 5) * Math.PI) * (d < 0 ? 1.1 : 1)
          bend = 0.05 + 0.05 * k
        }
        const g = u - b + 0.6
        if (g > 0 && g < 4) {
          for (let i = 0; i < 14; i++) {
            const q = hash2(i, c + n)
            const r = g * (0.35 + 0.5 * hash2(i, 9))
            const high = 4.6 * (1 - Math.exp(-g * (2 + q))) * (0.3 + (0.7 * i) / 14)
            this.dab(
              x + (q - 0.5) * r * 1.5 + g * 0.4,
              1.1 + high - 0.22 * g * g,
              z + 4.4 * s + (hash2(i, 11) - 0.5) * r - g * 0.8,
              0.28 + 0.55 * g * (0.4 + q * 0.5),
              0.42 * (1 - g / 4) * Math.min(1, g * 5),
              [0.93, 0.97, 1],
            )
          }
        }
      }
      if (u > 40 && u < 52) {
        const d = u - 40
        if (jump) {
          const t = d - 1.2
          const yy = -8.5 + 15.2 * t - 4.9 * t * t
          if (d < 5) {
            y = Math.max(-9, yy)
            pitch = mix(1.25, 0.05, smoothStep(0.7, 2.7, t))
            roll = 1.9 * smoothStep(0.6, 2.3, t)
            bend = -0.04
          }
          this.splash(x, z + 4, u - 41.7, 3, n)
          this.splash(x, z + 3, u - 43.75, 8, n + 9)
          this.splash(x + 2, z + 7, u - 43.9, 6, n + 19)
        } else {
          const k = smoothStep(0, 3.4, d)
          pitch = -1.15 * k
          bend = 0.05 + 0.13 * Math.sin(Math.PI * Math.min(1, Math.max(0, d / 5)))
          y = -1.1 - 3.6 * k - 1.9 * Math.max(0, d - 3.6)
          zz = z + 2 * k
        }
      }
      if (y > -6.9) {
        this.put('whale', x, y, zz, s, 0.05, pitch, roll, T * 1.2, null, bend, 0.35)
        if (y > -3.5 || u > 40) {
          this.name(named('whale'), x, Math.max(0, y), zz, 6)
        }
        if (y > -1.6 && u < 40) {
          this.lay('ring', x, 0.05, z, 7, 0, 0.35)
        }
      }
    }
  }

  private flyingFish(T: number): void {
    for (let c = Math.floor(this.Z / 170) - 3; c <= Math.floor(this.Z / 170) + 3; c++) {
      const pd = 19
      const at = T / pd + hash2(c, 850)
      const n = Math.floor(at)
      const u = (at - n) * pd
      const x0 = 118 + 90 * hash2(c, n + 851)
      const z0 = c * 170 + 120 * hash2(n, c + 852)
      const yaw = 6.283 * hash2(n + 3, c)
      for (let i = 0; i < 9; i++) {
        const d = u - 0.9 * hash2(i, n + 853)
        const dur = 2.3 + 1.6 * hash2(i, 854)
        if (d < 0 || d > dur + 2) {
          continue
        }
        const k = Math.min(1, d / dur)
        const go = 11.5 * d
        const a = yaw + 0.3 * (hash2(i, 855) - 0.5)
        const X0 = x0 + 5 * (hash2(i, 856) - 0.5)
        const Z0 = z0 + 5 * (hash2(i, 857) - 0.5)
        const x = X0 + Math.sin(a) * go
        const z = Z0 + Math.cos(a) * go
        if (d < dur && x > 84) {
          const y = 0.25 + 0.85 * Math.sin(Math.PI * k) ** 0.7 + 0.06 * Math.sin(d * 9)
          this.put(
            'flyfish',
            x,
            y,
            z,
            0.55,
            a,
            0.1 * Math.cos(Math.PI * k),
            0.1 * Math.sin(d * 3 + i),
            T * 26,
            null,
            0,
            k < 0.12 ? 0.14 : 0.02,
          )
          if (i % 3 === 0) {
            this.name(named('flyingFish'), x, y, z, 1)
          }
        }
        this.splash(X0, Z0, d, 0.22, i + n)
        if (x > 84) {
          this.splash(X0 + Math.sin(a) * 11.5 * dur, Z0 + Math.cos(a) * 11.5 * dur, d - dur, 0.3, i + n + 9)
        }
      }
    }
  }

  private mullet(T: number): void {
    for (let c = Math.floor(this.Z / 36) - 6; c <= Math.floor(this.Z / 36) + 6; c++) {
      const pd = 5 + 6 * hash2(c, 870)
      const at = T / pd + hash2(c, 871)
      const n = Math.floor(at)
      const u = (at - n) * pd
      const x = 90 + 36 * hash2(n, c + 872) + 1.5 * u
      const z = c * 36 + 30 * hash2(c, n + 873)
      // None of them jumps where the dock stands.
      if (Math.abs(z - 141) < 24 && x > 70) {
        continue
      }
      if (u < 0.86) {
        this.put(
          'fish',
          x,
          4.2 * u - 4.9 * u * u,
          z,
          0.62,
          1.57,
          Math.atan2(4.2 - 9.8 * u, 1.5),
          0,
          T * 24,
          null,
          0,
          0.13,
        )
        this.name(doing('mullet', 'jumping'), x, 0.5, z, 0.7)
      }
      this.splash(x - 1.5 * u, z, u, 0.3, n)
      this.splash(x - 1.5 * u + 1.3, z, u - 0.86, 0.42, n + 5)
    }
  }

  private turtles(T: number): void {
    for (let c = Math.floor(this.Z / 310) - 2; c <= Math.floor(this.Z / 310) + 2; c++) {
      const at = T / 46 + hash2(c, 880)
      const n = Math.floor(at)
      const u = (at - n) * 46
      const x = 104 + 60 * hash2(c, n + 881)
      const z = c * 310 + 240 * hash2(n, c + 882) + 0.5 * u
      const k = smoothStep(6, 8, u) * (1 - smoothStep(19, 22, u))
      if (k > 0.02 && Math.abs(z - 141) > 26) {
        this.put(
          'turtle',
          x,
          -0.55 + 0.53 * k + 0.03 * Math.sin(T * 1.6 + c),
          z,
          1.05,
          0.2 * Math.sin(T * 0.2 + c),
          0.12 * k,
          0,
          T * 2,
          null,
          0,
          0.02,
        )
        this.name(doing('turtle', 'takingABreath'), x, 0.1, z, 0.9)
        this.lay('ring', x, 0.04, z, 1.1, 0, 0.3 * k)
      }
    }
  }
}
