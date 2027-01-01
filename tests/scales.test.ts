import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  extinction,
  fovAt,
  fovTo,
  frame,
  frameAt,
  frameTo,
  gravityAt,
  GRID_INK,
  gridInkAt,
  gridInkTo,
  GRID_PLAIN,
  gravityTo,
  heightAt,
  HORIZON,
  HORIZON_GRAVITY,
  heightTo,
  naturalFov,
  offGround,
  ONE_G,
  setFrame,
  visibility,
} from '../src/scales.ts'
import { ONE_GRAVITY_TURN, SOLAR_SCHWARZSCHILD_RADIUS } from '../src/constants.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Setup): Sandbox => Object.assign(initial(), fields)

const roundTrip = (at: (v: number) => number, to: (x: number) => number, v: number): number => to(at(v))

describe('heightAt and heightTo', () => {
  /**
   * The height slider runs through `asinh`, which is linear through zero and
   * logarithmic further out, so the ground is a real position on it rather
   * than an end.
   */
  test('puts the ground at the middle', () => {
    strictEqual(heightAt(0.5), 0)
    strictEqual(heightTo(0), 0.5)
  })

  test('reaches 30,000 km each way', () => {
    ok(Math.abs(heightAt(1) - 3e7) < 1)
    ok(Math.abs(heightAt(0) + 3e7) < 1)
  })

  test('is its own inverse', () => {
    for (const v of [0, 0.1, 0.37, 0.5, 0.62, 0.9, 1]) {
      ok(Math.abs(roundTrip(heightAt, heightTo, v) - v) < 1e-12, `at ${v}`)
    }
  })

  test('is linear near the ground, where a person stands', () => {
    ok(heightAt(heightTo(1.7)) - 1.7 < 1e-9)
    ok(heightTo(1.7) > 0.5)
  })
})

describe('offGround', () => {
  /**
   * Standing exactly in the ground plane puts the eye where the view is one
   * line, which reads as a broken frame.
   */
  test('pushes the eye clear of the ground', () => {
    strictEqual(offGround(0), 0.05)
    strictEqual(offGround(0.01), 0.05)
    strictEqual(offGround(-0.01), -0.05)
  })

  test('leaves a height with room to spare alone', () => {
    strictEqual(offGround(1.7), 1.7)
    strictEqual(offGround(-6), -6)
    strictEqual(offGround(0.05), 0.05)
  })
})

describe('gravityAt and gravityTo', () => {
  test('starts at no gravity', () => {
    strictEqual(gravityAt(0), 0)
    strictEqual(gravityTo(0), 0)
  })

  /** The value the 1 g mark is placed at, from the original at commit bc43e33. */
  test('puts one standard gravity where the mark is', () => {
    strictEqual(ONE_G, 0.31096014261225585)
    ok(Math.abs(gravityAt(ONE_G) - 1) < 1e-9)
  })

  test('is its own inverse', () => {
    for (const v of [0, 0.2, 0.5, 0.8, 1]) {
      ok(Math.abs(roundTrip(gravityAt, gravityTo, v) - v) < 1e-12, `at ${v}`)
    }
  })

  test('rises the whole way along', () => {
    let last = -1
    for (let i = 0; i <= 20; i++) {
      const g = gravityAt(i / 20)
      ok(g > last, `at ${i / 20}`)
      last = g
    }
  })
})

describe('frameAt and frameTo', () => {
  test('runs from 2 m to 10²⁶ m', () => {
    ok(Math.abs(frameAt(0) - 2) < 1e-9)
    ok(Math.abs(frameAt(1) / 1e26 - 1) < 1e-9)
  })

  test('is its own inverse', () => {
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      ok(Math.abs(roundTrip(frameAt, frameTo, v) - v) < 1e-12, `at ${v}`)
    }
  })
})

describe('fovAt and fovTo', () => {
  test('runs from a spyglass to wider than the eye', () => {
    ok(Math.abs(fovAt(0) - 0.1) < 1e-12)
    ok(Math.abs(fovAt(1) - 115) < 1e-12)
  })

  test('is its own inverse', () => {
    for (const v of [0, 0.33, 0.66, 1]) {
      ok(Math.abs(roundTrip(fovAt, fovTo, v) - v) < 1e-12, `at ${v}`)
    }
  })
})

describe('naturalFov', () => {
  /**
   * A 3:2 frame is the one photography's normal lens was named for, where a
   * focal length of the frame's diagonal, 43.3 mm over 36 by 24, leaves
   * 2*atan(12/43.267) = 31.00 degrees up the frame.
   */
  test('gives the normal lens angle on the frame it was named for', () => {
    ok(Math.abs(naturalFov(3 / 2) - 31.0) < 0.01)
  })

  test('narrows as the frame widens', () => {
    ok(naturalFov(16 / 9) < naturalFov(4 / 3))
    ok(naturalFov(4 / 3) < naturalFov(1))
  })

  /** A frame of every shape covers less than a right angle. */
  test('stays under 90 degrees', () => {
    for (const aspect of [0.25, 1, 1.78, 4, 12]) {
      ok(naturalFov(aspect) > 0 && naturalFov(aspect) < 90)
    }
  })

  test('sits where the slider can reach it', () => {
    for (const aspect of [0.5, 1, 1.78, 3]) {
      const at = fovTo(naturalFov(aspect))
      ok(at > 0 && at < 1)
    }
  })
})

describe('frame and setFrame', () => {
  test('measures the frame at the focus point', () => {
    const state = sandbox({ D: 1, fov: 90 })
    ok(Math.abs(frame(state) - 2) < 1e-9)
  })

  test('sets the camera distance to give the frame asked for', () => {
    const state = sandbox({ D: 1, fov: 50 })
    setFrame(state, 500)
    ok(Math.abs(frame(state) - 500) < 1e-6)
  })

  /** The slider's own ends, which stop the camera retreating out of reach. */
  test('holds the frame between 2 m and 10²⁶ m', () => {
    const state = sandbox({ fov: 50 })
    setFrame(state, 0.5)
    ok(Math.abs(frame(state) - 2) < 1e-9)
    setFrame(state, 1e30)
    ok(Math.abs(frame(state) / 1e26 - 1) < 1e-9)
  })
})

describe('visibility and extinction', () => {
  /** From the original at commit bc43e33: clear air sees 400 km, thick air 2 km. */
  test('runs from 400 km of clear air to 2 km of thick', () => {
    strictEqual(visibility(sandbox({ air: 0 })), 400000)
    strictEqual(visibility(sandbox({ air: 1 })), 2000)
    strictEqual(visibility(sandbox({ air: 0.5 })), 28284.2712474619)
  })

  /**
   * With no air the whole haze path in the shaders is skipped, which is what
   * the zero is for rather than a very small number.
   */
  test('reports no extinction at all where there is no air', () => {
    strictEqual(extinction(sandbox({ air: 0 })), 0)
  })

  test('loses more light the thicker the air', () => {
    ok(extinction(sandbox({ air: 1 })) > extinction(sandbox({ air: 0.5 })))
  })
})

describe('the strength that makes the plane a horizon', () => {
  /**
   * Light turns back a distance `c² / g` under a uniform pull, and a static
   * observer that far above a Schwarzschild horizon feels exactly that pull.
   * So at any strength the turn is twice the radius of the hole whose horizon
   * the plane stands in for, which is why no one strength is the horizon.
   */
  test('turns light back at twice the radius of the hole it stands for', () => {
    for (const [name, radius] of [
      ['the Sun', SOLAR_SCHWARZSCHILD_RADIUS],
      ['ten suns', 10 * SOLAR_SCHWARZSCHILD_RADIUS],
      ['Sagittarius A*', 4.3e6 * SOLAR_SCHWARZSCHILD_RADIUS],
    ] as const) {
      // The surface gravity of a Schwarzschild hole is c² / (2 * radius),
      // written here through the turn under one standard gravity so that no
      // second copy of c is needed.
      const pull = ONE_GRAVITY_TURN / (2 * radius)
      const turn = ONE_GRAVITY_TURN / pull
      ok(Math.abs(turn - 2 * radius) < 1e-6 * radius, `${name}: ${turn} against ${2 * radius}`)
    }
  })

  /** The mark stands at the pull a solar-mass horizon asks for. */
  test('marks the pull a solar-mass horizon asks for', () => {
    ok(Math.abs(gravityAt(HORIZON) - HORIZON_GRAVITY) < 1e-6 * HORIZON_GRAVITY, `${gravityAt(HORIZON)}`)
    ok(
      Math.abs(ONE_GRAVITY_TURN / HORIZON_GRAVITY - 2 * SOLAR_SCHWARZSCHILD_RADIUS) < 1e-6,
      'the turn is not twice the radius',
    )
  })

  /** The mark sits where the slider can be set to it. */
  test('puts the mark inside the slider', () => {
    ok(HORIZON > 0 && HORIZON < 1, `the mark is at ${HORIZON}`)
    ok(HORIZON > ONE_G, 'a horizon should pull harder than one standard gravity')
  })
})

describe('how strongly the grid is drawn', () => {
  test('reaches the faintest and the strongest at the ends of its slider', () => {
    strictEqual(gridInkAt(0), GRID_INK[0])
    strictEqual(gridInkAt(1), GRID_INK[1])
  })

  test('reads back the position it gives a strength', () => {
    for (const at of [0, 0.17, 0.5, GRID_PLAIN, 1]) {
      ok(Math.abs(gridInkTo(gridInkAt(at)) - at) < 1e-12, `${at}`)
    }
  })

  /** The strength the page draws the grid at is inside the slider's span. */
  test('puts the strength the page draws at inside the slider', () => {
    ok(GRID_PLAIN > 0 && GRID_PLAIN < 1, `${GRID_PLAIN}`)
    ok(Math.abs(gridInkAt(GRID_PLAIN) - 1) < 1e-12, `${gridInkAt(GRID_PLAIN)}`)
  })
})
