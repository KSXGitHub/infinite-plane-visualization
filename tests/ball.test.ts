import { ok, strictEqual } from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { describe, test } from 'node:test'
import { L, view } from '../src/camera.ts'
import { fillBall } from '../src/sky/ball.ts'
import { parse, Sky } from '../src/sky/catalogue.ts'
import { Sprites, STRIDE } from '../src/sky/sprites.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Setup = {}): Sandbox => Object.assign(initial(), fields)

const sky = new Sky()
sky.stars = parse(await readFile('public/stars.csv', 'utf8'), 'stars')

/** Put the sky on the sphere of view and hand back what was filled. */
const paint = (state: Sandbox): { count: number; buffer: Float32Array } => {
  const sprites = new Sprites()
  const count = fillBall(sprites, state, view(state), sky, 1)
  return { count, buffer: sprites.filled() }
}

/** How faint the faintest dot the sphere drew is. */
const faintest = (state: Sandbox): number => {
  const out = paint(state)
  let least = 1
  for (let i = 0; i < out.count; i++) {
    least = Math.min(least, out.buffer[i * STRIDE + 7])
  }
  return least
}

describe('fillBall', () => {
  /**
   * Under very weak falling light the turn is longer than the camera can be
   * taken out, so a camera pulled far enough back sits a whole turn below the
   * plane. No light path reaches it from anywhere, so the sphere stays empty.
   */
  test('draws nothing for a camera a whole turn below the plane', () => {
    const state = sandbox({ g: 1e-7, b: 0.3, pitch: 30, D: 1e24, h: -3e7, Fy: 0, yaw: 0, stars: 1, planets: 1 })
    const v = view(state)
    ok(v.eye[1] <= -L(state), `the camera is not below the turn: ${v.eye[1]}`)
    strictEqual(fillBall(new Sprites(), state, v, sky, 1), 0)
  })

  /**
   * The sphere shows every direction the viewer could look, with the near half
   * cut away, so the dots on it are the sky seen from behind and above.
   */
  test('puts the sky on the sphere', () => {
    const out = paint(sandbox({ b: 0, h: 1.7, pitch: 0 }))
    ok(out.count > 100, `only ${out.count} dots were drawn`)
    strictEqual(out.buffer.length, out.count * STRIDE)
  })

  /** Every dot lands inside the sphere the ground shader draws. */
  test('keeps every dot inside the sphere', () => {
    const out = paint(sandbox({ b: 0, h: 1.7, pitch: 20 }))
    for (let i = 0; i < out.count; i++) {
      const x = out.buffer[i * STRIDE]
      const y = out.buffer[i * STRIDE + 1]
      ok(Math.hypot(x, y) <= 1, `a dot sits ${Math.hypot(x, y)} out`)
    }
  })

  /**
   * On the plane two halves are cut away at once: the half of the sky below
   * the ground, and the half of the sphere facing away, so about a quarter of
   * the 900 brightest stars is left.
   */
  test('draws the quarter of the sky the viewer can see from the plane', () => {
    const shown = paint(sandbox({ b: 0, h: 1.7, pitch: 0, planets: 0 })).count
    ok(shown > 150 && shown < 300, `${shown} dots were drawn`)
  })

  test('draws nothing with the stars and the planets turned off', () => {
    strictEqual(paint(sandbox({ stars: 0, planets: 0 })).count, 0)
  })

  test('draws the planets with the stars turned off', () => {
    const out = paint(sandbox({ b: 0, h: 1.7, pitch: 0, stars: 0, planets: 1 }))
    ok(out.count > 0 && out.count < 20, `${out.count} dots were drawn`)
  })

  /** The brightest stars are the larger dots, which is what the sphere reads. */
  test('draws the brightest stars larger', () => {
    const out = paint(sandbox({ b: 0, h: 1.7, pitch: 0, planets: 0 }))
    const radii = new Set<number>()
    for (let i = 0; i < out.count; i++) {
      radii.add(out.buffer[i * STRIDE + 2])
    }
    ok(radii.size > 1, `every dot has a radius of ${[...radii].join()}`)
  })

  /** From under the plane the sky is on the other side of the ground. */
  test('draws a different half from under the plane', () => {
    const above = paint(sandbox({ b: 0, h: 1.7, pitch: 0 })).count
    const below = paint(sandbox({ b: 0, h: -6, pitch: 0 })).count
    ok(above > 0 && below > 0, `${above} above and ${below} below`)
    ok(above !== below, 'both sides drew the same half')
  })

  /** On Earth the sky is not cut in half, since no plane divides it. */
  test('draws the whole sky on Earth', () => {
    const plane = paint(sandbox({ b: 0, h: 1.7, pitch: 0, world: 0 })).count
    const round = paint(sandbox({ b: 0, h: 1.7, pitch: 0, world: 1 })).count
    ok(round > plane, `${round} on Earth against ${plane} on the plane`)
  })

  /** Thick air swallows the dots near the horizon, which fade rather than vanish. */
  test('fades the dots near the horizon in thick air', () => {
    ok(faintest(sandbox({ b: 0, h: 1.7, pitch: 0, air: 1 })) < faintest(sandbox({ b: 0, h: 1.7, pitch: 0, air: 0 })))
  })

  /** Under the plane there is no air between the viewer and the sky. */
  test('leaves the dots alone under the plane however thick the air', () => {
    const least = faintest(sandbox({ b: 0, h: -6, pitch: 0, air: 1, planets: 0 }))
    ok(least > 0.5, `the faintest dot is at ${least}`)
  })

  /** Under falling light the sky arrives along the bent sight lines. */
  test('draws the sky under falling light', () => {
    const out = paint(sandbox({ b: 0, h: 1.7, pitch: 0, g: 1 }))
    ok(out.count > 0, 'nothing was drawn')
  })

  /**
   * From under the plane the falling light curves back up and reaches no
   * further than the ceiling it turns at. Under one standard gravity every
   * star is past that ceiling or below the middle of the light circles, and
   * only the planets of this solar system are near enough to arrive.
   */
  test('draws the sky under falling light from below the plane', () => {
    strictEqual(paint(sandbox({ b: 0, h: -6, pitch: 0, g: 1, stars: 1, planets: 0 })).count, 0)
    const near = paint(sandbox({ b: 0, h: -6, pitch: 0, g: 1, stars: 0, planets: 1 }))
    ok(near.count > 0, 'the planets were cut away as well')
  })

  /** On Earth the falling-light paths have no meaning, so they are not used. */
  test('draws the sky on Earth however strong gravity is', () => {
    const out = paint(sandbox({ b: 0, h: 1.7, pitch: 0, world: 1, g: 1 }))
    ok(out.count > 100, `only ${out.count} dots were drawn`)
  })

  test('starts the buffer again on each fill', () => {
    const sprites = new Sprites()
    const state = sandbox({ b: 0, h: 1.7, pitch: 0 })
    const first = fillBall(sprites, state, view(state), sky, 1)
    const second = fillBall(sprites, state, view(state), sky, 1)
    strictEqual(second, first)
    strictEqual(sprites.count, second)
  })

  /** The dots are scaled by the canvas pixels per CSS pixel. */
  test('scales the dots with the canvas', () => {
    const one = paint(sandbox({ b: 0, h: 1.7, pitch: 0 }))
    const sprites = new Sprites()
    const state = sandbox({ b: 0, h: 1.7, pitch: 0 })
    fillBall(sprites, state, view(state), sky, 2)
    strictEqual(sprites.filled()[2], one.buffer[2] * 2)
  })

  test('draws nothing before the catalogue arrives', () => {
    const sprites = new Sprites()
    const state = sandbox({ b: 0, h: 1.7, pitch: 0, planets: 0 })
    strictEqual(fillBall(sprites, state, view(state), new Sky(), 1), 0)
  })
})
