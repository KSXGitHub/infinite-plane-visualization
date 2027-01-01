import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { flag, initial } from '../src/state.ts'
import { SQUARE_VIEW } from '../src/world.ts'
import { asDegrees } from '../src/angle.ts'

describe('flag', () => {
  /** The shaders take a switch as a number, so the panel's boolean becomes one. */
  test('turns a checkbox into the number the shaders are given', () => {
    strictEqual(flag(true), 1)
    strictEqual(flag(false), 0)
  })
})

describe('initial', () => {
  /** The sandbox opens standing by the painted square, looking a little down. */
  test('opens standing on the plane', () => {
    const state = initial()
    strictEqual(state.h, 1.7)
    strictEqual(state.b, 0)
    strictEqual(state.world, 0)
    strictEqual(state.g, 0)
    ok(state.pitch < 0, `the pitch is ${state.pitch}`)
  })

  /**
   * The viewer starts at the origin, facing a little east of north, which is
   * where the painted square 4 m east and 18 m north sits.
   */
  test('opens at the origin, facing the painted square', () => {
    const state = initial()
    strictEqual(state.x, 0)
    strictEqual(state.z, 0)
    const bearing = (Math.atan2(SQUARE_VIEW.x, SQUARE_VIEW.z) * 180) / Math.PI
    ok(Math.abs(state.yaw - bearing) < 6, `facing ${state.yaw}, the square is at ${bearing}`)
  })

  /** Each call hands back a sandbox of its own, which the tour then writes to. */
  test('hands back a fresh sandbox each time', () => {
    const first = initial()
    const second = initial()
    ok(first !== second)
    first.yaw = asDegrees(123)
    strictEqual(second.yaw, initial().yaw)
  })
})
