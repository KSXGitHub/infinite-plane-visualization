import { match, ok, strictEqual } from 'node:assert/strict'
import { EN } from '../src/i18n/en.ts'
import { describe, test } from 'node:test'
import { setB } from '../src/camera.ts'
import { ISOMETRIC_PITCH, note, type SkyStatus, wording } from '../src/panel/wording.ts'
import { frameTo, heightTo, ONE_G } from '../src/scales.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'
import { STOPS } from '../src/tour.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Setup = {}): Sandbox => Object.assign(initial(), fields)

/** A sky with both catalogues already read. */
const READY: SkyStatus = { skyFailed: false, skyLoading: false }

describe('the height slider', () => {
  /** The first slider is the eye height at the eye and the frame height away from it. */
  test('is the eye height for a standing eye', () => {
    const say = wording(EN, sandbox({ b: 0, h: 19.5 }), READY)
    strictEqual(say.sizeLabel, 'Eye height')
    strictEqual(say.sizeOut, '19.5 m')
    strictEqual(say.size, heightTo(19.5))
    strictEqual(say.marksHidden, false)
  })

  test('is the frame height for a retreated camera', () => {
    const say = wording(EN, sandbox({ b: 0.5, D: 70, fov: 50 }), READY)
    strictEqual(say.sizeLabel, 'Frame height')
    match(say.sizeOut, /^\d+(\.\d+)? m$/)
    ok(Math.abs(say.size - frameTo(2 * 70 * Math.tan((50 * Math.PI) / 360))) < 1e-9)
  })

  /** From under the plane the height says which side of it the viewer is on. */
  test('says how far below ground the eye is', () => {
    strictEqual(wording(EN, sandbox({ b: 0, h: -6 }), READY).sizeOut, '6 m below ground')
  })

  /** The mark showing the ground means nothing once the slider is a frame height. */
  test('hides the ground mark for a retreated camera', () => {
    strictEqual(wording(EN, sandbox({ b: 0.5, D: 70 }), READY).marksHidden, true)
  })
})

describe('the field of view', () => {
  test('is a readable angle at the eye', () => {
    strictEqual(wording(EN, sandbox({ b: 0, fov: 65 }), READY).fovOut, '65°')
  })

  /**
   * A retreated camera is set by its frame height instead, so the field of
   * view is out of reach and says nothing.
   */
  test('is out of reach for a retreated camera', () => {
    const say = wording(EN, sandbox({ b: 0.5, D: 70 }), READY)
    strictEqual(say.fovDisabled, true)
    strictEqual(say.fovOut, '')
  })
})

describe('the projection slider', () => {
  test('says the camera is at the eye at one end', () => {
    strictEqual(wording(EN, sandbox({ b: 0 }), READY).projOut, 'at your eye')
  })

  /** `b` at 1 is parallel projection, where the camera is infinitely far back. */
  test('says the camera is infinitely far back at the other', () => {
    strictEqual(wording(EN, sandbox({ b: 1, D: 70 }), READY).projOut, 'infinite')
  })

  test('says how much further back the camera is between them', () => {
    match(wording(EN, sandbox({ b: 0.5, D: 70 }), READY).projOut, /^4× farther$/)
  })
})

describe('the gravity slider', () => {
  test('says gravity is off at nothing', () => {
    strictEqual(wording(EN, sandbox({ g: 0 }), READY).gravOut, 'off')
  })

  test('says the strength where there is some', () => {
    strictEqual(wording(EN, sandbox({ g: 1 }), READY).gravOut, '1 g')
    strictEqual(wording(EN, sandbox({ g: 1 }), READY).grav, ONE_G)
  })

  /**
   * The falling-light paths are the plane's own geometry, so Earth's pane
   * pauses them rather than drawing them on a ball.
   */
  test('says gravity is paused on Earth', () => {
    const say = wording(EN, sandbox({ g: 1, world: 1 }), READY)
    strictEqual(say.gravOut, 'paused')
    strictEqual(say.gravDisabled, true)
    strictEqual(say.gravHint, 'Paused: only works on the plane.')
  })

  test('is a control the viewer can reach on the plane', () => {
    strictEqual(wording(EN, sandbox({ g: 1 }), READY).gravDisabled, false)
  })

  test('says what gravity does where there is none', () => {
    match(wording(EN, sandbox({ g: 0 }), READY).gravHint, /^Uniform gravity over the whole plane/)
  })

  /** The hint names the distance light turns back over, which is what L is. */
  test('names the distance light turns back over', () => {
    match(wording(EN, sandbox({ g: 1 }), READY).gravHint, /^Light turns back over about 0\.969 light-years\./)
  })

  /**
   * Below a depth of L light can never climb back up, so the viewer is held
   * short of it, and the hint says why they cannot sink further.
   */
  test('says why the viewer cannot sink deeper', () => {
    match(wording(EN, sandbox({ g: 1, h: -1e30 }), READY).gravHint, /You cannot sink deeper than this/)
  })

  /**
   * Over a small frame the bend is thinner than a pixel, so the hint says to
   * raise the strength or the frame rather than leaving the viewer looking for
   * a curve that is there and too small to see.
   */
  test('says when the bend is thinner than a pixel', () => {
    const state = sandbox({ b: 1, D: 70, Fy: 0, pitch: -35, g: 1 })
    match(wording(EN, state, READY).gravHint, /thinner than a pixel/)
  })

  test('says the sight lines start side by side in parallel projection', () => {
    const state = sandbox({ b: 1, D: 1e20, Fy: 0, pitch: -35, g: 1 })
    match(wording(EN, state, READY).gravHint, /Sight lines start side by side, then each one falls\./)
  })

  test('says light has had unlimited time to arrive at the eye', () => {
    match(wording(EN, sandbox({ b: 0, h: 1.7, g: 1 }), READY).gravHint, /Light has had unlimited time to arrive\.$/)
  })
})

describe('the air slider', () => {
  test('says there is no air at nothing', () => {
    strictEqual(wording(EN, sandbox({ air: 0 }), READY).airOut, 'none')
  })

  test('says how far the air lets the viewer see', () => {
    strictEqual(wording(EN, sandbox({ air: 1 }), READY).airOut, 'visibility 2 km')
  })
})

describe('the sky hint', () => {
  test('says to reload the page where a catalogue failed', () => {
    const say = wording(EN, sandbox(), { skyFailed: true, skyLoading: false })
    strictEqual(say.skyHint, 'A sky catalogue could not be loaded. Reload the page to try again.')
  })

  /** A failure is said rather than a loading, since the loading will not finish. */
  test('says the failure rather than the loading where both hold', () => {
    const say = wording(EN, sandbox(), { skyFailed: true, skyLoading: true })
    match(say.skyHint, /could not be loaded/)
  })

  test('says a catalogue is on its way while it is', () => {
    strictEqual(wording(EN, sandbox(), { skyFailed: false, skyLoading: true }).skyHint, 'Loading the catalogues…')
  })

  test('says what the sky does to the ground while any of it is shown', () => {
    match(wording(EN, sandbox({ stars: 1 }), READY).skyHint, /^Ground far from the Sun is dark\./)
  })

  test('says nothing with the whole sky turned off', () => {
    strictEqual(wording(EN, sandbox({ stars: 0, planets: 0, galaxies: 0 }), READY).skyHint, '')
  })
})

describe('which parallel view the camera is in', () => {
  /** The isometric view looks down the body diagonal of a cube. */
  test('names the isometric view', () => {
    const say = wording(EN, sandbox({ b: 1, D: 70, yaw: 45, pitch: ISOMETRIC_PITCH }), READY)
    strictEqual(say.inView.iso, true)
    strictEqual(say.inView.under, false)
  })

  /** Raising the pitch to the isometric angle is the view from under the plane. */
  test('names the view from under the plane', () => {
    strictEqual(wording(EN, sandbox({ b: 1, D: 70, yaw: 45, pitch: -ISOMETRIC_PITCH }), READY).inView.under, true)
  })

  test('names the view from straight above', () => {
    strictEqual(wording(EN, sandbox({ b: 1, D: 70, yaw: 0, pitch: -90 }), READY).inView.top, true)
  })

  test('names the edge-on view', () => {
    strictEqual(wording(EN, sandbox({ b: 1, D: 70, yaw: 0, pitch: 0 }), READY).inView.edge, true)
  })

  /** Any quarter turn is the same isometric view, since the plane repeats. */
  test('names the isometric view at any quarter turn', () => {
    for (const yaw of [45, 135, 225, 315, -45, 405]) {
      strictEqual(
        wording(EN, sandbox({ b: 1, D: 70, yaw, pitch: ISOMETRIC_PITCH }), READY).inView.iso,
        true,
        `yaw ${yaw}`,
      )
    }
  })

  test('names no view where the camera is turned away from all of them', () => {
    const say = wording(EN, sandbox({ b: 1, D: 70, yaw: 20, pitch: -20 }), READY)
    ok(
      Object.values(say.inView).every(x => !x),
      JSON.stringify(say.inView),
    )
  })
})

describe('the card and the tour counter', () => {
  test('offers to expand a card that is minimised', () => {
    const say = wording(EN, sandbox({ min: 1 }), READY)
    strictEqual(say.minimise, 'Expand')
    strictEqual(say.expanded, false)
  })

  test('offers to minimise a card that is open', () => {
    const say = wording(EN, sandbox({ min: 0 }), READY)
    strictEqual(say.minimise, 'Minimize')
    strictEqual(say.expanded, true)
  })

  /** The counter is one-based, as a reader counts. */
  test('counts the stops from one', () => {
    strictEqual(wording(EN, sandbox({ stop: 0 }), READY).count, `1 of ${STOPS.length}`)
    strictEqual(wording(EN, sandbox({ stop: 4 }), READY).count, `5 of ${STOPS.length}`)
  })
})

describe('the controls toggle', () => {
  /**
   * The toggle stays on the frame in both states, so its word has to say
   * which press it is rather than name the panel twice.
   */
  test('offers to open a panel that is shut', () => {
    const say = wording(EN, sandbox({ shut: 1 }), READY)
    strictEqual(say.controlsToggle, EN.ui.controls)
    strictEqual(say.controlsOpen, false)
  })

  test('offers to hide a panel that is open', () => {
    const say = wording(EN, sandbox({ shut: 0 }), READY)
    strictEqual(say.controlsToggle, EN.ui.hideControls)
    strictEqual(say.controlsOpen, true)
  })
})

describe('note', () => {
  test('is the stop its own setup matches', () => {
    strictEqual(note(EN, sandbox({ stop: 0, ...STOPS[0].s })).t, EN.stops[0].t)
  })

  /**
   * The note is hidden once the viewer changes what the stop was showing, so
   * it never describes a scene that is no longer on the screen.
   */
  test('is the free note once the world is changed', () => {
    strictEqual(note(EN, sandbox({ stop: 0, ...STOPS[0].s, world: 1 })).t, EN.ui.freeTitle)
  })

  test('is the free note once the camera is retreated', () => {
    const state = sandbox({ stop: 0, ...STOPS[0].s })
    setB(state, 0.5)
    strictEqual(note(EN, state).t, EN.ui.freeTitle)
  })

  test('is the free note once gravity is turned on', () => {
    strictEqual(note(EN, sandbox({ stop: 0, ...STOPS[0].s, g: 1 })).t, EN.ui.freeTitle)
  })

  /** Moving within a stop's own setup leaves its note up. */
  test('stays on the stop when the viewer only walks', () => {
    strictEqual(note(EN, sandbox({ stop: 0, ...STOPS[0].s, x: 100, z: -40, yaw: 123 })).t, EN.stops[0].t)
  })

  /** A stop that retreats the camera keeps its note while the camera is back. */
  test('stays on a retreated stop that is still retreated', () => {
    const parallel = STOPS.findIndex(stop => stop.s.b === 1)
    ok(parallel >= 0, 'no stop reaches parallel projection')
    strictEqual(note(EN, sandbox({ stop: parallel, ...STOPS[parallel].s })).t, EN.stops[parallel].t)
  })

  test('leaves a retreated stop once the camera returns to the eye', () => {
    const parallel = STOPS.findIndex(stop => stop.s.b === 1)
    strictEqual(note(EN, sandbox({ stop: parallel, ...STOPS[parallel].s, b: 0 })).t, EN.ui.freeTitle)
  })

  /** A stop that turns gravity on keeps its note while gravity is on. */
  test('stays on a falling-light stop that still has gravity', () => {
    const falling = STOPS.findIndex(stop => (stop.s.g ?? 0) > 0)
    ok(falling >= 0, 'no stop turns gravity on')
    strictEqual(note(EN, sandbox({ stop: falling, ...STOPS[falling].s })).t, EN.stops[falling].t)
  })

  test('leaves a falling-light stop once gravity is turned off', () => {
    const falling = STOPS.findIndex(stop => (stop.s.g ?? 0) > 0)
    strictEqual(note(EN, sandbox({ stop: falling, ...STOPS[falling].s, g: 0 })).t, EN.ui.freeTitle)
  })

  test('tells the viewer how to return to the tour', () => {
    ok(EN.ui.freeText.includes('Next'))
    ok(EN.ui.freeText.includes('Back'))
  })
})

describe('the performance line', () => {
  test('counts the frames and the parts', () => {
    strictEqual(
      EN.panel.performance('980 × 800', 58, '15,454'),
      'Drawing 980 × 800, about 58 frames per second while moving. 15,454 moving parts. The GPU rests when nothing moves.',
    )
  })

  /** One frame a second is one frame, which the plural would misspell. */
  test('writes a single frame in the singular', () => {
    ok(EN.panel.performance('980 × 800', 1, null).includes('about 1 frame per second'))
  })

  /** Nothing is moving, so there is no rate to report and no parts to count. */
  test('leaves out the rate and the parts at rest', () => {
    strictEqual(EN.panel.performance('980 × 800', null, null), 'Drawing 980 × 800. The GPU rests when nothing moves.')
  })
})
