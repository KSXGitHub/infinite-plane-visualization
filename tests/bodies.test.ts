import { ok, strictEqual } from 'node:assert/strict'
import { EN } from '../src/i18n/en.ts'
import { readFile } from 'node:fs/promises'
import { describe, test } from 'node:test'
import { view } from '../src/camera.ts'
import { fill } from '../src/sky/bodies.ts'
import { parse, Sky } from '../src/sky/catalogue.ts'
import { PLANETS, SATURN_POLE, SUN } from '../src/sky/planets.ts'
import { Sprites, STRIDE } from '../src/sky/sprites.ts'
import { initial, type Sandbox } from '../src/state.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Partial<Sandbox> = {}): Sandbox => Object.assign(initial(), fields)

const sky = new Sky()
sky.stars = parse(await readFile('public/stars.csv', 'utf8'), 'stars')
sky.galaxies = parse(await readFile('public/galaxies.csv', 'utf8'), 'galaxies')

/** Fill one pane of the sky, as the renderer does for a 1,400 by 875 pane. */
const paint = (state: Sandbox, ball = false, first = true): ReturnType<typeof fill> & { sprites: Sprites } => {
  const sprites = new Sprites()
  const filled = fill(sprites, EN, state, view(state), sky, ball, 1.6, 875, 1, first)
  return Object.assign({ sprites }, filled)
}

describe('PLANETS', () => {
  test('gives every body a name, a size and a colour', () => {
    for (const planet of PLANETS) {
      ok(planet.name.length > 0, 'a body has no name')
      ok(planet.radius > 0, `${planet.name} has a radius of ${planet.radius}`)
      ok(planet.at.every(Number.isFinite), `${planet.name} has no position`)
      ok(
        planet.colour.every(c => c >= 0 && c <= 1),
        `${planet.name} has a colour outside the range`,
      )
    }
  })

  /** The Sun is the first body, because the rest are lit by it. */
  test('puts the Sun first', () => {
    strictEqual(SUN, PLANETS[0])
    strictEqual(SUN.name, 'sun')
  })

  /** Saturn's rings lie in its equator, which the pole gives the direction of. */
  test('gives Saturn a pole of unit length', () => {
    ok(Math.abs(Math.hypot(...SATURN_POLE) - 1) < 1e-3, `the pole is ${Math.hypot(...SATURN_POLE)} long`)
  })

  test('names no body twice', () => {
    strictEqual(new Set(PLANETS.map(p => p.name)).size, PLANETS.length)
  })
})

describe('fill', () => {
  test('fills the sky a standing eye sees', () => {
    const out = paint(sandbox({ b: 0, h: 1.7, pitch: 60, yaw: 200 }))
    ok(out.count > 100, `only ${out.count} bodies were filled`)
    strictEqual(out.sprites.filled().length, out.count * STRIDE)
  })

  /**
   * Each switch the panel offers leaves its own part of the sky out. Looking
   * up at 60 degrees on a bearing of 200 is where the planets are, which is
   * what makes turning them off change the count.
   */
  test('leaves out each part of the sky the panel turns off', () => {
    const up = { b: 0, h: 1.7, pitch: 60, yaw: 200 } as const
    const everything = paint(sandbox(up)).count
    for (const off of ['stars', 'planets', 'galaxies'] as const) {
      const fewer = paint(sandbox({ ...up, [off]: 0 })).count
      ok(fewer < everything, `turning ${off} off changed nothing`)
    }
  })

  test('fills nothing with the whole sky turned off', () => {
    strictEqual(paint(sandbox({ b: 0, h: 1.7, pitch: 30, stars: 0, planets: 0, galaxies: 0 })).count, 0)
  })

  /**
   * Below the plane the sky is on the other side of the ground, so the half
   * of it a camera can see changes with which side of the plane it is on.
   */
  test('fills a different sky from under the plane', () => {
    const above = paint(sandbox({ b: 0, h: 1.7, pitch: 30 })).count
    const below = paint(sandbox({ b: 0, h: -6, pitch: -30 })).count
    ok(above > 0 && below > 0, `${above} above and ${below} below`)
    ok(above !== below, 'the two sides filled the same sky')
  })

  /** A name is drawn only where the viewer asked for the names. */
  test('names nothing until the names are switched on', () => {
    strictEqual(paint(sandbox({ b: 0, h: 1.7, pitch: 30, names: 0 })).labels.length, 0)
    ok(paint(sandbox({ b: 0, h: 1.7, pitch: 30, names: 1 })).labels.length > 0)
  })

  test('gives every name a place and a radius to stand clear of', () => {
    for (const label of paint(sandbox({ b: 0, h: 1.7, pitch: 30, names: 1 })).labels) {
      ok(label.name.length > 0, 'a name is empty')
      ok(Number.isFinite(label.X) && Number.isFinite(label.Y), `${label.name} has no place`)
      ok(label.R >= 0, `${label.name} has a radius of ${label.R}`)
    }
  })

  /**
   * A split screen reports what the left pane shows, so only the pane the
   * crosshair reads offers the sky to it.
   */
  test('offers the sky to the crosshair from one pane only', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: 0 })
    state.x = SUN.at[0]
    state.z = SUN.at[2]
    state.pitch = 90
    ok(paint(state, false, true).aim !== null, 'the first pane found nothing')
    strictEqual(paint(state, false, false).aim, null)
  })

  /** The air swallows a body near the horizon, which then reports nothing. */
  test('loses a body to thick air', () => {
    const clear = paint(sandbox({ b: 0, h: 1.7, pitch: 1, air: 0, names: 1 }))
    const thick = paint(sandbox({ b: 0, h: 1.7, pitch: 1, air: 1, names: 1 }))
    ok(thick.labels.length < clear.labels.length, `${thick.labels.length} against ${clear.labels.length}`)
  })

  /**
   * On the round pane the Earth itself hides a body below the limb, which the
   * plane never does: there every sight line that reaches the sky has already
   * left the ground behind.
   */
  test('hides a body behind the round Earth', () => {
    const down = { b: 0, h: 1e6, yaw: 0, pitch: -30, names: 1 } as const
    const round = paint(sandbox({ ...down, world: 1 }), true)
    const flat = paint(sandbox(down))
    ok(round.count > flat.count, `${round.count} round against ${flat.count} flat`)
  })

  /**
   * A retreated camera sees the sky only once its frame is as wide as the sky
   * itself, since a frame measured in metres covers a narrower and narrower
   * patch of it the smaller it is. 10 light-years across is where the nearer
   * stars start to land on it.
   */
  test('fills the sky a retreated camera sees', () => {
    ok(paint(sandbox({ b: 0.5, D: 1e19, Fy: 0, pitch: 30, fov: 50 })).count > 0)
  })

  test('fills the sky in parallel projection', () => {
    ok(paint(sandbox({ b: 1, D: 1e19, Fy: 0, pitch: 30, fov: 50 })).count > 0)
  })

  /**
   * Under falling light every sight line comes down to the ground except the
   * ones near straight up, so that is where what sky is left can be seen.
   */
  test('fills the sky under falling light', () => {
    ok(paint(sandbox({ b: 0, h: 1.7, pitch: 89, g: 1 })).count > 0)
  })

  test('starts the buffer again on each fill', () => {
    const sprites = new Sprites()
    const state = sandbox({ b: 0, h: 1.7, pitch: 30 })
    const first = fill(sprites, EN, state, view(state), sky, false, 1.6, 875, 1, true)
    const second = fill(sprites, EN, state, view(state), sky, false, 1.6, 875, 1, true)
    strictEqual(second.count, first.count)
    strictEqual(sprites.count, second.count)
  })

  /** A catalogue that has not arrived leaves its own bodies out and no more. */
  test('fills the planets alone before the catalogues arrive', () => {
    const empty = new Sprites()
    const state = sandbox({ b: 0, h: 1.7, pitch: 60, yaw: 200 })
    const out = fill(empty, EN, state, view(state), new Sky(), false, 1.6, 875, 1, true)
    ok(out.count > 0 && out.count < 20, `${out.count} bodies were filled`)
  })
})
