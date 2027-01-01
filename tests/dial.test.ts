import { ok } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { dialAt, dialBearing } from '../src/dial.ts'
import { asDegrees } from '../src/angle.ts'

/** The circle these tests place bearings on, whose middle is at 100, 100. */
const SIZE = 200

describe('dialAt', () => {
  test('puts the heading itself at the top', () => {
    for (const yaw of [0, 37, 90, 180, 274]) {
      const [x, y] = dialAt(SIZE, 20, asDegrees(yaw), asDegrees(yaw))
      ok(Math.abs(x - 100) < 1e-9 && y < 100, `the heading ${yaw} is not at the top`)
    }
  })

  test('puts east to the right of a circle facing north', () => {
    const [x, y] = dialAt(SIZE, 20, asDegrees(90), asDegrees(0))
    ok(x > 100 && Math.abs(y - 100) < 1e-9, 'east is not to the right of a circle facing north')
  })

  test('puts north to the left of a circle facing east', () => {
    const [x, y] = dialAt(SIZE, 20, asDegrees(0), asDegrees(90))
    ok(x < 100 && Math.abs(y - 100) < 1e-9, 'north is not to the left of a circle facing east')
  })

  test('holds every bearing at the inset it is given', () => {
    for (const degrees of [0, 45, 123, 200, 359]) {
      const [x, y] = dialAt(SIZE, 14, asDegrees(degrees), asDegrees(61))
      ok(Math.abs(Math.hypot(x - 100, y - 100) - 86) < 1e-9, `the bearing ${degrees} left the circle`)
    }
  })
})

describe('dialBearing', () => {
  test('reads the top of the circle as the heading', () => {
    for (const yaw of [0, 37, 90, 180, 274]) {
      ok(Math.abs(dialBearing(SIZE, 100, 10, asDegrees(yaw)) - yaw) < 1e-9, `the top is not the heading ${yaw}`)
    }
  })

  test('reads back every bearing dialAt placed', () => {
    for (const yaw of [0, 48, 137, 285]) {
      for (const degrees of [0, 45, 123, 200, 359]) {
        const [x, y] = dialAt(SIZE, 30, asDegrees(degrees), asDegrees(yaw))
        const read = dialBearing(SIZE, x, y, asDegrees(yaw))
        ok(Math.abs(read - degrees) < 1e-9, `the bearing ${degrees} read back as ${read} at yaw ${yaw}`)
      }
    }
  })

  test('folds what it reads into one turn', () => {
    const read = dialBearing(SIZE, 100, 190, asDegrees(300))
    ok(Math.abs(read - 120) < 1e-9, `the bottom of a circle facing 300 read as ${read}`)
  })
})
