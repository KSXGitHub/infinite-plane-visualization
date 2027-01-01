import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { GROUND_FRAGMENT } from '../src/shaders/index.ts'
import {
  forceOf,
  FRESH_BREEZE,
  GENTLE_BREEZE,
  STORM,
  STRONG_GALE,
  WIND_TOP,
  windShow,
  windVector,
} from '../src/wind.ts'
import { asDegrees } from '../src/angle.ts'

/** How near two numbers have to be to count as the same here. */
const CLOSE = 1e-12

/** The middle of a force's span, rounded to the tenth the page shows. */
const middle = (low: number, high: number): number => Math.round((low + high) * 5) / 10

describe('which way the wind blows', () => {
  /**
   * A wind is named for where it comes from, so a northerly blows towards the
   * south, which on this plane is towards falling z.
   */
  test('blows away from the bearing it is named for', () => {
    for (const [from, east, north] of [
      [0, 0, -1],
      [90, -1, 0],
      [180, 0, 1],
      [270, 1, 0],
    ] as const) {
      const [x, z] = windVector(1, asDegrees(from))
      ok(Math.abs(x - east) < 1e-9 && Math.abs(z - north) < 1e-9, `from ${from}: ${x}, ${z}`)
    }
  })

  test('blows as hard as it is given', () => {
    for (const speed of [0, 1, GENTLE_BREEZE, STORM, WIND_TOP]) {
      const [x, z] = windVector(speed, asDegrees(37))
      ok(Math.abs(Math.hypot(x, z) - speed) < CLOSE, `${speed}: ${Math.hypot(x, z)}`)
    }
  })

  /**
   * Each mark is the middle of its force on the Beaufort scale, rounded to
   * the tenth the page shows. Force 3 runs from 3.4 to 5.4 m/s, force 5
   * from 8.0 to 10.7, force 9 from 20.8 to 24.4, force 10 from 24.5 to 28.4,
   * and force 11 ends at 32.6, above which is hurricane force.
   */
  test('marks the middle of each force it names', () => {
    strictEqual(GENTLE_BREEZE, middle(3.4, 5.4))
    strictEqual(FRESH_BREEZE, middle(8, 10.7))
    strictEqual(STRONG_GALE, middle(20.8, 24.4))
    strictEqual(STORM, middle(24.5, 28.4))
    strictEqual(WIND_TOP, 32.6)
  })

  test('reads a bearing outside one turn as the bearing inside it', () => {
    const [x, z] = windVector(3, asDegrees(400))
    const [x2, z2] = windVector(3, asDegrees(40))
    ok(Math.abs(x - x2) < 1e-9 && Math.abs(z - z2) < 1e-9, `${x}, ${z} against ${x2}, ${z2}`)
  })

  test('stands still where it blows at nothing', () => {
    const [x, z] = windVector(0, asDegrees(241))
    strictEqual(Math.abs(x), 0)
    strictEqual(Math.abs(z), 0)
  })
})

describe('how strongly the wind shows', () => {
  test('shows nothing where there is no wind', () => {
    strictEqual(windShow(0), 0)
  })

  /** The curve is written so that a gentle breeze is what the page draws at. */
  test('shows a gentle breeze as the strength the page draws at', () => {
    ok(Math.abs(windShow(GENTLE_BREEZE) - 1) < 0.03, `${windShow(GENTLE_BREEZE)}`)
  })

  test('shows a harder wind more strongly', () => {
    let was = 0
    for (const speed of [1, GENTLE_BREEZE, FRESH_BREEZE, STRONG_GALE, STORM, WIND_TOP]) {
      const show = windShow(speed)
      ok(show > was, `${speed} showed ${show}, under the ${was} before it`)
      was = show
    }
  })

  /** A plant already flat cannot bend further, so the curve runs out. */
  test('runs out rather than growing without end', () => {
    ok(windShow(1e6) < 2.2, `${windShow(1e6)}`)
    ok(windShow(WIND_TOP) < 2, `${windShow(WIND_TOP)}`)
  })
})

describe('what a wind of each speed is called', () => {
  test('names each speed its slider is marked at', () => {
    strictEqual(forceOf(0), 'calm')
    strictEqual(forceOf(GENTLE_BREEZE), 'gentleBreeze')
    strictEqual(forceOf(FRESH_BREEZE), 'freshBreeze')
    strictEqual(forceOf(STRONG_GALE), 'strongGale')
    strictEqual(forceOf(STORM), 'storm')
    strictEqual(forceOf(WIND_TOP), 'violentStorm')
  })

  /** The speeds the Beaufort scale puts each force between. */
  test('names each force from the speed the scale puts it at', () => {
    strictEqual(forceOf(0.49), 'calm')
    strictEqual(forceOf(0.5), 'gentleBreeze')
    strictEqual(forceOf(7.9), 'gentleBreeze')
    strictEqual(forceOf(8), 'freshBreeze')
    strictEqual(forceOf(20.7), 'freshBreeze')
    strictEqual(forceOf(20.8), 'strongGale')
    strictEqual(forceOf(24.4), 'strongGale')
    strictEqual(forceOf(24.5), 'storm')
    strictEqual(forceOf(28.4), 'storm')
    strictEqual(forceOf(28.5), 'violentStorm')
  })

  /** Force 12 is hurricane force, which the slider stops short of. */
  test('stops the slider short of hurricane force', () => {
    ok(WIND_TOP < 32.7, `${WIND_TOP}`)
    ok(WIND_TOP > STORM, `${WIND_TOP} against ${STORM}`)
  })
})

describe('the copy of the wind the GPU reads', () => {
  /**
   * How strongly the wind shows is written twice, once here and once in
   * `src/shaders/common.glsl`, so the plants the vertex shader bends and the
   * sea the fragment shader paints answer one wind. This reads the numbers
   * back out of the shader rather than holding a third copy of them.
   */
  test('works the strength out the way the shader does', () => {
    // The speed is read as whatever the shader calls it, so that renaming it
    // leaves this test reading the formula rather than failing on the name.
    const found =
      /\bfloat\s+windShow\s*\(\s*float\s+(\w+)\s*\)\s*\{\s*return\s+([\d.]+)\s*\*\s*\1\s*\/\s*\(\s*\1\s*\+\s*([\d.]+)\s*\)\s*;\s*\}/.exec(
        GROUND_FRAGMENT,
      )
    ok(found, 'the shader should carry windShow in the shape this test reads')
    const [grow, soften] = [Number(found[2]), Number(found[3])]
    for (const speed of [0, 1, GENTLE_BREEZE, FRESH_BREEZE, STRONG_GALE, STORM, WIND_TOP]) {
      const asShader = (grow * speed) / (speed + soften)
      ok(Math.abs(asShader - windShow(speed)) < CLOSE, `at ${speed}: ${asShader} against ${windShow(speed)}`)
    }
  })

  /** The wind reaches the shader as one vector, so only its strength is written twice. */
  test('leaves the shader no second way to work out the wind itself', () => {
    strictEqual(GROUND_FRAGMENT.includes('uniform vec2 uWind'), true)
  })
})
