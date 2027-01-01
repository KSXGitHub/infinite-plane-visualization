import { describe, test } from 'node:test'
import { ok, strictEqual } from 'node:assert'
import { altitude, bearing, bearingTo, cardinal } from '../src/compass.ts'
import { asDegrees } from '../src/angle.ts'
import { SUN } from '../src/sky/planets.ts'

describe('bearing', () => {
  test('folds any angle into 0 up to 360 degrees', () => {
    strictEqual(bearing(asDegrees(0)), 0)
    strictEqual(bearing(asDegrees(90)), 90)
    strictEqual(bearing(asDegrees(360)), 0)
    strictEqual(bearing(asDegrees(-90)), 270)
    strictEqual(bearing(asDegrees(-450)), 270)
    strictEqual(bearing(asDegrees(725)), 5)
  })
})

describe('cardinal', () => {
  /** A yaw of 0 looks along +z, which is the direction the plane calls north. */
  test('names each quarter turn of the yaw', () => {
    strictEqual(cardinal(asDegrees(0)), 'north')
    strictEqual(cardinal(asDegrees(90)), 'east')
    strictEqual(cardinal(asDegrees(180)), 'south')
    strictEqual(cardinal(asDegrees(270)), 'west')
    strictEqual(cardinal(asDegrees(-90)), 'west')
  })

  /** Each direction owns the 90 degrees around it, so it changes at the 45s. */
  test('gives each direction the 90 degrees around it', () => {
    strictEqual(cardinal(asDegrees(44)), 'north')
    strictEqual(cardinal(asDegrees(46)), 'east')
    strictEqual(cardinal(asDegrees(134)), 'east')
    strictEqual(cardinal(asDegrees(136)), 'south')
    strictEqual(cardinal(asDegrees(314)), 'west')
    strictEqual(cardinal(asDegrees(316)), 'north')
  })
})

describe('bearingTo', () => {
  test('reads a point east and north of the viewer as a compass bearing', () => {
    strictEqual(bearingTo(0, 1), 0)
    strictEqual(bearingTo(1, 0), 90)
    strictEqual(bearingTo(0, -1), 180)
    strictEqual(bearingTo(-1, 0), 270)
    strictEqual(Math.round(bearingTo(1, 1)), 45)
  })
})

describe('the Sun against the directions', () => {
  /**
   * The Sun is at a fixed point, so where it stands decides which way the
   * plane's east can be. These hold the two to each other: break either and
   * the sandbox claims a sunrise the sky does not support.
   */
  test('stands in the south-west, a quarter of the way up', () => {
    const [east, up, north] = SUN.at
    const seen = bearingTo(east, north)
    ok(seen > 180 && seen < 270, `the Sun bears ${seen.toFixed(1)}°, which is not south-west`)
    const high = altitude(up, Math.hypot(east, north))
    ok(high > 0 && high < 45, `the Sun stands ${high.toFixed(1)}° up, which is not an afternoon`)
  })

  /**
   * A Sun past the south and still up is descending towards the west, which
   * is what makes the east it rose from the side the sea is on.
   */
  test('has already crossed the south, so it sets in the west', () => {
    const [east, , north] = SUN.at
    ok(bearingTo(east, north) > 180, 'the Sun has not passed the south yet')
    strictEqual(cardinal(bearingTo(east, north)), 'west')
  })
})
