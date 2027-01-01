import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { go, STOPS, type Travel } from '../src/tour.ts'
import { EN } from '../src/i18n/en.ts'
import { wrap } from '../src/math.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Setup = {}): Sandbox => Object.assign(initial(), fields)

/** Whether a name the stop sets is a field of the sandbox, which narrows it. */
const sandboxKey = (state: Sandbox, key: string): key is keyof Sandbox => key in state

/** Run a travel to its end, as the frame loop would. */
const finish = (travel: Travel, from = 1000, step = 100): number => {
  let t = from
  for (let i = 0; i < 400; i++) {
    if (!travel(t)) {
      return t
    }
    t += step
  }
  throw new Error('the travel never finished')
}

describe('STOPS', () => {
  test('every stop has a title and words of its own', () => {
    strictEqual(EN.stops.length, STOPS.length)
    for (const [i, said] of EN.stops.entries()) {
      ok(said.t.length > 0, `stop ${i} has no title`)
      ok(said.p.length > 0, `stop ${i} has no words`)
    }
  })

  /** The note is shown only while the setup matches a stop, so each must differ. */
  test('no two stops share a title', () => {
    const titles = new Set(EN.stops.map(said => said.t))
    strictEqual(titles.size, STOPS.length)
  })

  test('the note shown off the tour says how to return to it', () => {
    ok(EN.ui.freeText.includes('Next'))
    ok(EN.ui.freeText.includes('Back'))
  })
})

describe('go', () => {
  test('puts the sandbox into the stop it was asked for', () => {
    const state = sandbox()
    go(state, 3, true)
    strictEqual(state.stop, 3)
    for (const [k, v] of Object.entries(STOPS[3].s)) {
      ok(sandboxKey(state, k), `${k} is not a field of the sandbox`)
      strictEqual(state[k], v, `field ${k}`)
    }
  })

  /** Next past the last stop comes round to the first, and Back past the first to the last. */
  test('wraps round at either end', () => {
    const state = sandbox()
    go(state, STOPS.length, true)
    strictEqual(state.stop, 0)
    go(state, -1, true)
    strictEqual(state.stop, STOPS.length - 1)
  })

  /**
   * A stop that leaves one of the fields this test names unset would
   * otherwise carry its value from the stop before it, so the tour would read
   * differently depending on how it was reached.
   */
  test('clears the world, the gravity, the air and the slider', () => {
    const state = sandbox({ world: 1, g: 1, air: 0.5, b: 0.5, D: 70 })
    const first = STOPS[0].s
    go(state, 0, true)
    strictEqual(state.world, first.world ?? 0)
    strictEqual(state.g, first.g ?? 0)
    strictEqual(state.air, first.air ?? 0)
    strictEqual(state.b, first.b ?? 0)
  })

  /** Reduced motion is a request not to animate, so every travel jumps to its end. */
  test('starts no travel under reduced motion', () => {
    for (let i = 0; i < STOPS.length; i++) {
      strictEqual(go(sandbox(), i, true), null, `stop ${i}`)
    }
  })

  test('stops the life under reduced motion', () => {
    const state = sandbox({ move: 1 })
    go(state, 0, true)
    strictEqual(state.move, 0)
  })

  /** A stop that retreats the camera ends in parallel projection either way. */
  test('reaches parallel projection on a stop that retreats the camera', () => {
    const index = STOPS.findIndex(stop => stop.dolly)
    ok(index >= 0, 'no stop retreats the camera')
    const jumped = sandbox()
    go(jumped, index, true)
    strictEqual(jumped.b, 1)
    const drawn = sandbox()
    const travel = go(drawn, index, false)
    ok(travel !== null)
    finish(travel)
    strictEqual(drawn.b, 1)
  })

  /** A stop that climbs ends at the height it names either way. */
  test('reaches the height on a stop that climbs', () => {
    const index = STOPS.findIndex(stop => stop.rise)
    ok(index >= 0, 'no stop climbs')
    const top = STOPS[index].rise
    const jumped = sandbox()
    go(jumped, index, true)
    strictEqual(jumped.h, top)
    const drawn = sandbox()
    const travel = go(drawn, index, false)
    ok(travel !== null)
    finish(travel)
    ok(Math.abs(drawn.h / (top ?? 1) - 1) < 1e-9, `reached ${drawn.h}`)
  })

  /**
   * A stop reached by travelling has to end in the same setup as one reached
   * by jumping, or the tour would read differently with motion turned down.
   */
  test('ends a travel in the setup the stop names', () => {
    for (let i = 0; i < STOPS.length; i++) {
      const stop = STOPS[i]
      if (stop.dolly !== undefined || stop.rise !== undefined) {
        continue
      }
      const drawn = sandbox()
      const travel = go(drawn, i, false)
      if (travel === null) {
        continue
      }
      finish(travel)
      for (const [k, v] of Object.entries(stop.s)) {
        // The travel turns the short way round, so it can land a whole turn
        // from the yaw the stop names while facing the same way.
        if (k === 'yaw' && typeof v === 'number') {
          strictEqual(wrap(drawn.yaw - v, 360), 0, `stop ${i}, field yaw`)
          continue
        }
        ok(sandboxKey(drawn, k), `${k} is not a field of the sandbox`)
        strictEqual(drawn[k], v, `stop ${i}, field ${k}`)
      }
    }
  })

  /**
   * Turning from 350 degrees to 10 should cross north rather than go round
   * the other way, so the yaw the travel passes through stays near the two.
   */
  test('turns the short way round', () => {
    const state = sandbox({ yaw: 350 })
    const target = STOPS.findIndex(stop => stop.s.yaw !== undefined && stop.s.yaw < 20 && stop.s.yaw >= 0)
    ok(target >= 0, 'no stop faces near north')
    const travel = go(state, target, false)
    ok(travel !== null)
    travel(1000)
    travel(1550)
    ok(state.yaw > 340 && state.yaw < 380, `the yaw passed through ${state.yaw}`)
  })

  /** Under falling light the camera jumps, since a travel would read as a fall. */
  test('jumps rather than travels under falling light', () => {
    const state = sandbox({ g: 1 })
    const plain = STOPS.findIndex(stop => !stop.dolly && !stop.rise && !stop.s.g)
    ok(plain >= 0)
    strictEqual(go(state, plain, false), null)
  })

  /** A stop that switches the names on leaves them on only for itself. */
  test('turns the names off again after the stop that switched them on', () => {
    const index = STOPS.findIndex(stop => stop.s.names)
    ok(index >= 0, 'no stop switches the names on')
    const state = sandbox()
    go(state, index, true)
    strictEqual(state.names, 1)
    strictEqual(state.auto, 1)
    go(state, index + 1, true)
    strictEqual(state.names, 0)
    strictEqual(state.auto, 0)
  })

  /** Names the viewer switched on themselves stay on through the tour. */
  test('leaves names the viewer switched on alone', () => {
    const state = sandbox({ names: 1 })
    const index = STOPS.findIndex(stop => stop.s.names)
    go(state, index, true)
    strictEqual(state.auto, 0)
    go(state, index + 1, true)
    strictEqual(state.names, 1)
  })
})
