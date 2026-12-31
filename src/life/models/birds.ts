/**
 * The birds, all built from one shape with different measurements.
 *
 * Each wing vertex carries its distance from the body as its weight, which is
 * what the vertex shader beats: the inner wing turns about the shoulder and
 * the outer wing follows it a moment later, so the beat reads as a wing rather
 * than as a hinge.
 */

import { C, M, type Mesh, type P } from '../mesh.ts'
import type { Define } from '../registry.ts'

/** The colours one bird is painted with. Each falls back to `back`. */
interface Plumage {
  readonly back: P
  readonly belly: P
  readonly wing: P
  readonly beak: P
  readonly head?: P
  readonly tail?: P
  readonly tip?: P
  readonly edge?: P
  readonly legs?: P
}

interface Species {
  /** The wingspan in metres. */
  readonly span: number
  /** How deep the wing is at the shoulder, in metres. */
  readonly chord: number
  /** The body's length in metres. */
  readonly len: number
  /** The body's radius in metres. */
  readonly rad: number
  readonly c: Plumage
  /** How far the neck reaches ahead of the body, in metres. */
  readonly neck?: number
  /** How far the legs trail behind, in metres. */
  readonly legs?: number
  /** How much the wing narrows towards the tip. */
  readonly point?: number
  /** How far the wing sweeps back. */
  readonly sweep?: number
  /** How long the tail is, as a fraction of the body. */
  readonly tail?: number
  /** How long the beak is, in metres. */
  readonly beak?: number
  /** The head's radius, as a fraction of the body's. */
  readonly head?: number
  /** Whether the beak hooks downwards. */
  readonly hook?: number
  /** Whether the wing tip is split into separate feathers. */
  readonly fingers?: number
}

/** Where each section of the wing starts, from shoulder to tip. */
const SECTIONS = [0.02, 0.26, 0.5, 0.74, 0.9, 1]

const bird = (o: Species): Mesh => {
  const m = M()
  const { span, chord, len, rad, c, neck = 0, legs = 0, point = 0.8, sweep = 0.3, tail = 0.28, beak = 0.1, hook } = o
  const h = span / 2
  const plumage = (_: P, n: P): P => (n[1] < -0.15 ? c.belly : c.back)
  const body = (
    [
      [-0.5, 0.12, 0.02],
      [-0.34, 0.55, 0.01],
      [-0.08, 1, 0],
      [0.16, 0.95, 0],
      [0.34, 0.55, 0.04],
      [0.42, 0.42, 0.07],
    ] as const
  ).map(([z, r, y]) =>
    Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * 2 * Math.PI
      return [rad * r * Math.cos(a), y * len + rad * r * Math.sin(a), z * len] as P
    }),
  )
  m.loft(body, plumage, { smooth: true })
  const hz = len * 0.46 + neck
  const hy = len * 0.08 + neck * 0.12
  const hr = rad * (o.head ?? 0.62)
  if (neck) {
    m.tube([0, len * 0.06, len * 0.38], [0, hy, hz], rad * 0.42, rad * 0.34, 6, c.head ?? c.back)
  }
  m.oval([0, hy, hz], [hr, hr, hr * 1.25], c.head ?? c.back, 7, 4).tube(
    [0, hy - hr * 0.1, hz + hr * 0.9],
    [0, hy - hr * (hook ? 0.7 : 0.3), hz + hr * 0.9 + beak],
    hr * 0.42,
    hr * 0.06,
    5,
    c.beak,
  )
  m.tri(
    [0, 0.01, -len * 0.36],
    [-len * tail * 0.62, 0.01, -len * (0.5 + tail)],
    [len * tail * 0.62, 0.01, -len * (0.5 + tail)],
    c.tail ?? c.back,
  )
  if (legs) {
    m.box([0, -rad * 0.5, -len * 0.5 - legs * 0.5], [rad * 0.16, rad * 0.08, legs * 0.5], c.legs ?? C.ink)
  }
  // The wing narrows and sweeps back along its length. Each vertex's weight is
  // how far out it sits, which is what the shader beats about the shoulder.
  const ch = (s: number): number => chord * (s < 0.3 ? 1 : 1 - point * ((s - 0.3) / 0.7) ** 1.5)
  const le = (s: number): number =>
    chord * 0.55 + chord * 0.35 * Math.sin(Math.PI * Math.min(1, s * 1.15)) - sweep * chord * 3 * s * s
  for (const g of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const s = SECTIONS[i]
      const t = SECTIONS[i + 1]
      const p = (u: number, k: number): P => [g * u * h, rad * 0.35, le(u) - k * ch(u)]
      const w = (q: P): number => q[0] || g * 1e-3
      const k = i > 3 && c.tip ? c.tip : c.wing
      const e = c.edge ?? k
      m.quad(p(s, 0), p(t, 0), p(t, 0.55), p(s, 0.55), k, null, w).quad(
        p(s, 0.55),
        p(t, 0.55),
        p(t, 1),
        p(s, 1),
        e,
        null,
        w,
      )
      if (o.fingers && i === 4) {
        for (let j = 0; j < 4; j++) {
          const a = p(1, j * 0.28)
          const z = le(1) - j * 0.28 * ch(1)
          m.tri(a, [g * h * 1.16, rad * 0.35, z - 0.06 - j * 0.07], p(1, j * 0.28 + 0.2), k, null, w)
        }
      }
    }
  }
  return m
}

const W = C.white

export const SPECIES: Record<string, Species> = {
  gull: {
    span: 1.35,
    chord: 0.21,
    len: 0.58,
    rad: 0.085,
    sweep: 0.35,
    c: { back: W, belly: W, wing: [0.66, 0.69, 0.76], tip: C.ink, beak: C.gold, tail: W },
  },
  booby: {
    span: 1.5,
    chord: 0.18,
    len: 0.74,
    rad: 0.085,
    sweep: 0.42,
    point: 0.86,
    beak: 0.12,
    tail: 0.3,
    c: {
      back: [0.36, 0.25, 0.24],
      belly: W,
      wing: [0.36, 0.25, 0.24],
      head: [0.32, 0.22, 0.22],
      beak: [0.9, 0.84, 0.62],
      edge: [0.42, 0.3, 0.28],
    },
  },
  goose: {
    span: 1.6,
    chord: 0.27,
    len: 0.8,
    rad: 0.13,
    neck: 0.3,
    sweep: 0.16,
    point: 0.62,
    head: 0.42,
    c: {
      back: [0.52, 0.45, 0.46],
      belly: [0.82, 0.78, 0.76],
      wing: [0.5, 0.44, 0.46],
      tip: C.ink,
      head: C.ink,
      beak: C.ink,
      tail: W,
    },
  },
  egret: {
    span: 1.45,
    chord: 0.3,
    len: 0.56,
    rad: 0.08,
    neck: 0.1,
    legs: 0.28,
    sweep: 0.04,
    point: 0.45,
    beak: 0.14,
    c: { back: W, belly: W, wing: W, beak: C.gold, legs: C.ink },
  },
  starling: {
    span: 0.38,
    chord: 0.085,
    len: 0.21,
    rad: 0.034,
    sweep: 0.22,
    point: 0.85,
    beak: 0.03,
    c: { back: [0.2, 0.17, 0.3], belly: [0.24, 0.2, 0.34], wing: [0.22, 0.18, 0.32], beak: C.gold },
  },
  sparrow: {
    span: 0.24,
    chord: 0.07,
    len: 0.15,
    rad: 0.028,
    sweep: 0.1,
    point: 0.6,
    beak: 0.015,
    c: { back: [0.62, 0.44, 0.34], belly: [0.92, 0.84, 0.76], wing: [0.55, 0.38, 0.3], beak: C.ink },
  },
  eagle: {
    span: 2.0,
    chord: 0.46,
    len: 0.82,
    rad: 0.12,
    sweep: 0.03,
    point: 0.3,
    tail: 0.34,
    fingers: 1,
    hook: 1,
    c: {
      back: [0.4, 0.27, 0.24],
      belly: [0.46, 0.32, 0.28],
      wing: [0.38, 0.25, 0.23],
      head: [0.96, 0.93, 0.9],
      beak: C.gold,
      tail: [0.8, 0.74, 0.7],
    },
  },
}

export const register = (def: Define): void => {
  for (const [k, s] of Object.entries(SPECIES)) {
    def(k, bird(s), { kind: 1, thin: 1, span: s.span / 2, shadow: 1 })
  }
}
