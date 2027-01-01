import { ok, strictEqual } from 'node:assert/strict'
import { EN } from '../src/i18n/en.ts'
import { readFile } from 'node:fs/promises'
import { describe, test } from 'node:test'
import { view } from '../src/camera.ts'
import { fill } from '../src/sky/bodies.ts'
import { parse, Sky } from '../src/sky/catalogue.ts'
import { PLANETS, SATURN_POLE, SUN } from '../src/sky/planets.ts'
import { KIND, Sprites, STRIDE } from '../src/sky/sprites.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'
import { asDegrees, asRadians, degreesOf } from '../src/angle.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Setup = {}): Sandbox => Object.assign(initial(), fields)

/** A sandbox aimed at one of the bodies, which is how each is brought into the frame. */
const aimedAt = (name: string, fields: Setup = {}): Sandbox => {
  const body = PLANETS.find(planet => planet.name === name)
  ok(body, `there is no body called ${name}`)
  const [x, y, z] = body.at
  return sandbox({
    b: 0,
    h: 1.7,
    air: 0,
    yaw: degreesOf(asRadians(Math.atan2(x, z))),
    pitch: degreesOf(asRadians(Math.atan2(y, Math.hypot(x, z)))),
    ...fields,
  })
}

/** How many of each kind of sprite a fill wrote. */
const kinds = (sprites: Sprites): Record<number, number> => {
  const data = sprites.filled()
  const out: Record<number, number> = {}
  for (let i = 0; i < data.length; i += STRIDE) {
    const kind = data[i + 3]
    out[kind] = (out[kind] ?? 0) + 1
  }
  return out
}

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
    state.pitch = asDegrees(90)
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

  /**
   * Each body is drawn one of four ways, and which way is decided by how wide
   * it is drawn and how bright it is rather than by what it is. Saturn, Uranus
   * and Neptune sit below the plane, so a standing eye never sees them and the
   * round Earth is where Saturn rises.
   */
  test('draws the Sun with its glare, a near body as a lit ball, and Saturn with its rings', () => {
    strictEqual(kinds(paint(aimedAt('sun', { fov: 0.2 })).sprites)[KIND.sunWithGlare], 1)
    strictEqual(kinds(paint(aimedAt('moon', { fov: 2 })).sprites)[KIND.litBall], 1)
    strictEqual(kinds(paint(aimedAt('saturn', { fov: 0.2, world: 1 }), true).sprites)[KIND.saturn], 1)
  })

  /**
   * A full Moon at a standing eye's own field of view is drawn as a lit ball
   * too small to carry its brightness, so a point of light goes under it to
   * give it the glow a bright Moon has.
   */
  test('puts a glow under a Moon drawn small', () => {
    const only = { planets: 1, stars: 0, galaxies: 0 } as const
    // At 25 degrees the Moon is the only body in the frame, so every sprite
    // the fill writes is one the Moon asked for.
    const small = paint(aimedAt('moon', { fov: 25, ...only }))
    strictEqual(small.count, 2, 'the Moon was not drawn as a lit ball with a glow under it')
    const kindsSmall = kinds(small.sprites)
    strictEqual(kindsSmall[KIND.litBall], 1)
    strictEqual(kindsSmall[KIND.star], 1)
    // Drawn wide enough to carry its own brightness, it is the lit ball alone.
    const big = paint(aimedAt('moon', { fov: 15, ...only }))
    strictEqual(big.count, 1, 'a Moon drawn wide still has a glow under it')
    strictEqual(kinds(big.sprites)[KIND.litBall], 1)
  })

  /** A body too faint and too small for either is a point of light like a star. */
  test('draws a far planet as a point of light', () => {
    strictEqual(kinds(paint(aimedAt('venus', { fov: 2, planets: 1, stars: 0, galaxies: 0 })).sprites)[KIND.star], 1)
  })

  /**
   * Light reaching the eye from higher up arrives with more energy than it
   * left with, and the page draws the body bluer for it. A planet keeps its
   * own colour through that rather than washing out to white, so the shift
   * moves it towards blue-white by how strong the shift is.
   */
  test('lightens a blueshifted planet towards blue-white, keeping its own colour', () => {
    const plain = paint(aimedAt('moon', { fov: 2, g: 1e6, shift: 0 })).sprites.filled()
    const shifted = paint(aimedAt('moon', { fov: 2, g: 1e6, shift: 1 })).sprites.filled()
    ok(shifted[6] > plain[6], `the shifted body is no bluer: ${shifted[6]} against ${plain[6]}`)
    ok(shifted[4] < plain[4], `the shifted body is no less red: ${shifted[4]} against ${plain[4]}`)
    // Every channel moves the same part of the way towards blue-white, which
    // is what keeps the body its own colour rather than washing it out.
    const toward = [0, 1, 2].map(i => (shifted[4 + i] - plain[4 + i]) / ([0.62, 0.74, 1][i] - plain[4 + i]))
    const even = Math.abs(toward[0] - toward[1]) < 1e-5 && Math.abs(toward[1] - toward[2]) < 1e-5
    ok(even, `the channels moved by ${toward.join(', ')}`)
    ok(toward[0] > 0 && toward[0] < 0.1, `moved ${toward[0]} of the way, which is not a slight shift`)
  })

  /**
   * The air a sight line crosses is measured three ways: along the view axis
   * where the camera has pulled back to parallel, the long way round the curve
   * where a round Earth hides the body below the limb, and straight out of the
   * air otherwise. Each leaves the body dimmer than no air at all.
   */
  test('dims a body through the air in each of the three ways it is measured', () => {
    for (const [what, fields, ball] of [
      // The camera pulled back to parallel, looking over the plane's edge from
      // out beyond Jupiter, which is where the page itself draws this case.
      ['parallel', { x: 2.4e11, yaw: 20, pitch: -38, fov: 50, b: 1, D: 1.45e12 }, false],
      ['past the limb of the Earth', { world: 1, h: 2e5, pitch: -40, yaw: 200 }, true],
      ['standing', { pitch: 60, yaw: 200 }, false],
    ] as const) {
      const clear = paint(sandbox({ air: 0, ...fields }), ball).sprites
      const hazy = paint(sandbox({ air: 1, ...fields }), ball).sprites
      ok(hazy.count > 0 && clear.count > 0, `no body was drawn ${what}`)
      const dimmer = hazy.filled()[7] < clear.filled()[7]
      ok(dimmer, `the air did not dim the first body ${what}`)
    }
  })

  /** A catalogue that has not arrived leaves its own bodies out and no more. */
  test('fills the planets alone before the catalogues arrive', () => {
    const empty = new Sprites()
    const state = sandbox({ b: 0, h: 1.7, pitch: 60, yaw: 200 })
    const out = fill(empty, EN, state, view(state), new Sky(), false, 1.6, 875, 1, true)
    ok(out.count > 0 && out.count < 20, `${out.count} bodies were filled`)
  })
})
