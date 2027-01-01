import { match, ok, strictEqual } from 'node:assert/strict'
import { EARTH_RADIUS } from '../src/constants.ts'
import { EN } from '../src/i18n/en.ts'
import { describe as group, test } from 'node:test'
import { view } from '../src/camera.ts'
import type { Vec3 } from '../src/math.ts'
import { describe, type Item, type Scene } from '../src/readout.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'
import { FIXTURES } from '../src/world.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Setup): Sandbox => Object.assign(initial(), fields)

/** A frame of the size the page opens at, with nothing alive in it. */
const scene = (state: Sandbox, fields: Partial<Scene> = {}): Scene =>
  Object.assign(
    {
      say: EN,
      state,
      view: view(state),
      aim: null,
      items: [] as readonly Item[],
      fixtures: FIXTURES,
      height: 700,
    },
    fields,
  )

group('what the crosshair reports', () => {
  test('names the ground and how far off it is', () => {
    const r = describe(scene(sandbox({ b: 0, h: 1.7, yaw: 0, pitch: -5 })))
    match(r.aimed, /^Ground, \d+(\.\d+)? m away, 5\.0° below eye level$/)
  })

  test('says sky where no sight line meets the ground', () => {
    strictEqual(describe(scene(sandbox({ b: 0, h: 1.7, pitch: 30 }))).aimed, 'Sky, 30° above eye level')
  })

  /** Looking level from a standing eye, the sight line never comes down. */
  test('says the sight line stays underground under falling light', () => {
    const r = describe(scene(sandbox({ b: 0, h: -6, pitch: -5, g: 1 })))
    strictEqual(r.aimed, 'Nothing: light from there falls away, 5.0° below eye level')
  })

  /** A living thing in front of the crosshair hides whatever is behind it. */
  test('names a living thing the crosshair is on', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: -2 })
    const at: Vec3 = [0, 1, 40]
    const r = describe(scene(state, { items: [{ name: 'a deer', at, radius: 1 }] }))
    match(r.aimed, /^a deer, /)
  })

  /** A living thing with no sight line to the frame is passed over. */
  test('passes over a living thing behind the viewer', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: 0, pitch: -5 })
    const at: Vec3 = [0, 1, -500]
    const r = describe(scene(state, { items: [{ name: 'a deer', at, radius: 1 }] }))
    match(r.aimed, /^Ground, /)
  })

  /**
   * A fixture the crosshair is on is solid, so a living thing standing behind
   * it does not take its place in the readout.
   */
  test('keeps a fixture in front of a living thing behind it', () => {
    const state = sandbox({ b: 0, h: 1.7, yaw: -13, pitch: -1 })
    const at: Vec3 = [-1.8 * 20, 1, 7.79 * 20]
    const r = describe(scene(state, { items: [{ name: 'a deer', at, radius: 1 }] }))
    match(r.aimed, /^Person, /)
  })

  /** In parallel projection there is no camera to measure a distance from. */
  test('leaves out the distance in parallel projection', () => {
    const r = describe(scene(sandbox({ b: 1, D: 4000, Fy: 0, pitch: -35.264 })))
    strictEqual(r.aimed, 'Ground, looking 35° down')
  })

  /** Seen edge-on with nothing else to report, the plane is one line. */
  test('says the plane is edge-on in parallel projection looking level', () => {
    strictEqual(describe(scene(sandbox({ b: 1, D: 4000, Fy: 0, pitch: 0 }))).aimed, 'Looking along the plane, edge-on')
  })

  /** Light that has climbed out of a well arrives redder than it left. */
  test('says how much the light of a far thing is shifted', () => {
    const r = describe(scene(sandbox({ b: 0, h: 400, pitch: -5, g: 9.16e12 })))
    match(r.aimed, /, light .+× (redder|bluer)$/)
  })

  test('says the light is true colour where the shift is too small to see', () => {
    const r = describe(scene(sandbox({ b: 0, h: 1.7, pitch: -5, g: 1 })))
    match(r.aimed, /, true colour$/)
  })
})

/**
 * Looking up under falling light, the sight line rises away from the ground
 * rather than coming down on it, so there is nothing along it to report.
 */
test('says the sight line stays underground looking up under falling light', () => {
  const r = describe(scene(sandbox({ b: 0, h: 1.7, yaw: 180, pitch: 30, g: 1e8 })))
  match(r.aimed, /^Ground, /)
})

/** From under the plane the light that would reach there falls away first. */
test('says the light falls away where none of it arrives', () => {
  const r = describe(scene(sandbox({ b: 0, h: -6, yaw: 180, pitch: -30, g: 1e8 })))
  strictEqual(r.aimed, 'Nothing: light from there falls away, 30° below eye level')
})

group('where the horizon is', () => {
  /**
   * On the plane the horizon is exactly at eye level, whatever the height.
   * That is the sandbox's central claim and the readout says it plainly.
   */
  test('puts the plane horizon exactly at eye level', () => {
    for (const h of [1.7, 1000, 3e7]) {
      strictEqual(describe(scene(sandbox({ b: 0, h, pitch: 0 }))).horizon, 'Exactly at eye level')
    }
  })

  test('says the ground is above the horizon from below the plane', () => {
    strictEqual(
      describe(scene(sandbox({ b: 0, h: -6, pitch: 0 }))).horizon,
      'Exactly at eye level, with the ground above it',
    )
  })

  /** The pane only has so much room, and a horizon off it is worth saying. */
  test('says where the horizon is off the frame', () => {
    match(describe(scene(sandbox({ b: 0, h: 1.7, pitch: -40 }))).horizon, /above the frame$/)
    match(describe(scene(sandbox({ b: 0, h: 1.7, pitch: 40 }))).horizon, /below the frame$/)
  })

  /** On Earth the horizon dips, and how far depends on the height. */
  test('reports the dip of the Earth horizon', () => {
    const r = describe(scene(sandbox({ b: 0, h: 1.7, pitch: 0, world: 1 })))
    match(r.horizon, /^Earth: 0\.0\d+° below eye level, \d+(\.\d+)? km away$/)
  })

  test('says there is no Earth horizon from inside the ball', () => {
    strictEqual(
      describe(scene(sandbox({ b: 0, h: -1e7, pitch: 0, world: 1 }))).horizon,
      'Earth: none, you are inside the ball',
    )
  })

  /** With both panes shown the readout says where each horizon is. */
  test('reports both horizons where both panes are shown', () => {
    const r = describe(scene(sandbox({ b: 0, h: 1.7, pitch: 0, world: 2 })))
    match(r.horizon, /^Plane: at eye level.* Earth: /)
  })

  /** Under falling light every sight line comes down, so there is no horizon. */
  test('says there is no horizon under falling light', () => {
    strictEqual(
      describe(scene(sandbox({ b: 0, h: 1.7, pitch: 0, g: 1 }))).horizon,
      'None: ground everywhere but straight up',
    )
  })

  test('says the ceiling ends where falling light is seen from below', () => {
    match(describe(scene(sandbox({ b: 0, h: -6, pitch: 0, g: 1 }))).horizon, /^The ceiling ends .* above eye level$/)
  })

  /** In parallel projection the plane has no horizon at all. */
  test('says the plane is a single line in parallel projection looking level', () => {
    strictEqual(
      describe(scene(sandbox({ b: 1, D: 4000, Fy: 0, pitch: 0 }))).horizon,
      'None: the plane is a single line',
    )
  })

  test('says every sight line hits the ground looking down in parallel projection', () => {
    strictEqual(
      describe(scene(sandbox({ b: 1, D: 4000, Fy: 0, pitch: -35 }))).horizon,
      'None: every sight line hits the ground',
    )
  })

  test('says every sight line hits the underside looking up in parallel projection', () => {
    strictEqual(
      describe(scene(sandbox({ b: 1, D: 4000, Fy: 0, pitch: 35 }))).horizon,
      'None: every sight line hits the underside',
    )
  })

  test('says the ball has an edge in parallel projection', () => {
    match(describe(scene(sandbox({ b: 1, D: 4000, Fy: 0, pitch: -35, world: 1 }))).horizon, /edge of the ball/)
  })
})

/**
 * With the camera back from the eye and gravity on, every sight line comes
 * down somewhere, so no part of the frame is left for a horizon.
 */
test('reports no horizon for a retreated camera under falling light', () => {
  const down = describe(scene(sandbox({ b: 1, D: 4000, Fy: -20, pitch: -10, g: 1e6, h: -6 })))
  strictEqual(down.horizon, 'None: every sight line falls to the ground')
  const up = describe(scene(sandbox({ b: 1, D: 4000, Fy: 20, pitch: 10, g: 1e6, h: 6 })))
  strictEqual(up.horizon, 'None: every sight line that reaches the ground hits its underside')
})

/** Deep enough under the Earth's surface the ball is all around the viewer. */
test('reports no horizon from inside the Earth', () => {
  const r = describe(scene(sandbox({ b: 0, h: -1e7, pitch: 0, world: 1 })))
  strictEqual(r.horizon, 'Earth: none, you are inside the ball')
})

/** With both worlds shown the horizon sentence carries one clause for each. */
test('reports both worlds in parallel projection', () => {
  const r = describe(scene(sandbox({ b: 1, D: 4000, Fy: 0, pitch: -35, world: 2 })))
  strictEqual(r.horizon, 'Earth: the edge of the ball. Plane: none: every sight line hits the ground')
})

test('reports the Earth alone where the plane is not shown', () => {
  const r = describe(scene(sandbox({ b: 1, D: 4000, Fy: 0, pitch: -35, world: 1 })))
  strictEqual(r.horizon, 'Earth: the edge of the ball')
})

group('what the sky reported', () => {
  /** A body the crosshair is on is named with how far off it is. */
  test('names a body the crosshair is on', () => {
    const r = describe(scene(sandbox({ b: 0, h: 1.7, pitch: 30 }), { aim: { name: 'Vega', d: 2.4e17, s: 1, m: 0.03 } }))
    ok(r.aimed.startsWith('Vega, '), r.aimed)
    match(r.aimed, /light-years away, 30° above eye level/)
  })
})

/**
 * Dropping far enough puts the viewer past the Earth's far side, where the
 * ball is overhead and its horizon lies above eye level.
 */
test('reports the Earth horizon above eye level from beyond the far side', () => {
  const r = describe(scene(sandbox({ b: 0, h: -3 * EARTH_RADIUS, pitch: 0, world: 1 })))
  ok(r.horizon.includes('above eye level'), r.horizon)
})

/** From under the ground the crosshair says which side of it is in view. */
test('names the underside of the ground from below it', () => {
  const r = describe(scene(sandbox({ b: 0, h: -6, yaw: 0, pitch: 7 })))
  ok(r.aimed.startsWith('Underside of the ground,'), r.aimed)
})

group('what the crosshair reports with the camera pulled back', () => {
  /**
   * Pulled back to parallel, every sight line runs the same way, so there is
   * no angle off the axis to report and the distance is measured from the
   * focus point rather than from an eye.
   */
  test('measures a named body from the focus point', () => {
    const r = describe(
      scene(sandbox({ b: 1, D: 4000, Fy: 0, pitch: -35 }), {
        aim: { name: 'Vega', d: 2.4e17, s: 1, m: 0.03 },
      }),
    )
    ok(r.aimed.startsWith('Vega, '), r.aimed)
    match(r.aimed, /from here/)
  })

  /**
   * Pulled back to parallel, a living thing on the axis is named with no
   * distance at all, because every sight line runs the same way and the thing
   * is as far from one as from another.
   */
  test('names a living thing on the axis with no distance', () => {
    const at: Vec3 = [0, 1.7, -4000]
    const items: readonly Item[] = [{ name: 'Gull', at, radius: 40 }]
    const r = describe(scene(sandbox({ b: 1, D: 4000, Fy: 1.7, yaw: 180, pitch: 0 }), { items }))
    ok(r.aimed.startsWith('Gull, '), r.aimed)
    ok(!r.aimed.includes(' away'), r.aimed)
  })

  /**
   * A living thing is measured from the focus point too, and the nearest one
   * the crosshair covers is the one named. Two gulls on the same sight line,
   * one of them twice as far, name the near one.
   */
  test('names the nearer of two living things on one sight line', () => {
    const near: Vec3 = [0, 1.7, -50]
    const far: Vec3 = [0, 1.7, -100]
    // The near one is named first, so only the test against what is already
    // the nearest keeps it rather than the list's own order.
    const items: readonly Item[] = [
      { name: 'Egret', at: near, radius: 0.3 },
      { name: 'Gull', at: far, radius: 0.3 },
    ]
    const r = describe(scene(sandbox({ b: 0, h: 1.7, yaw: 180, pitch: 0 }), { items }))
    ok(r.aimed.startsWith('Egret, '), r.aimed)
  })

  /**
   * A living thing behind something solid is hidden by it, so the crosshair
   * names what stands in front. The quay along the shore stands between the
   * viewer and a gull put well beyond it on the same sight line.
   */
  test('names what stands in front of a living thing rather than the thing', () => {
    const quay = FIXTURES.find(fixture => fixture.mesh === 'quay')
    ok(quay, 'the harbour has no quay')
    const yaw = (Math.atan2(quay.x, quay.z) * 180) / Math.PI
    const far = Math.hypot(quay.x, quay.z) * 3
    const beyond: Vec3 = [Math.sin((yaw * Math.PI) / 180) * far, 1.7, Math.cos((yaw * Math.PI) / 180) * far]
    const items: readonly Item[] = [{ name: 'Gull', at: beyond, radius: 3 }]
    const r = describe(scene(sandbox({ b: 0, h: 1.7, yaw, pitch: 0 }), { items }))
    strictEqual(r.aimed.startsWith('Gull'), false, r.aimed)
    ok(r.aimed.startsWith('Quay,'), r.aimed)
  })

  /**
   * Once the camera has pulled back at all, a thing's distance is measured
   * from the focus point rather than from the eye, and half way back the
   * distance is still reported, so the two can be told apart. Looking down at
   * 60 degrees from 10 km back, the eye sits 8.7 km above a focus point 20 km
   * up, and a gull 1 km along the axis from that point is 1 km from it and
   * 9.5 km from the eye's own height.
   */
  test('measures a living thing from the focus point once the camera pulls back', () => {
    const at: Vec3 = [0, 20000 - 866, -500]
    const items: readonly Item[] = [{ name: 'Gull', at, radius: 400 }]
    const r = describe(scene(sandbox({ b: 0.5, D: 20000, Fy: 20000, yaw: 180, pitch: -60 }), { items }))
    match(r.aimed, /^Gull, 1,000 m away/)
  })
})
