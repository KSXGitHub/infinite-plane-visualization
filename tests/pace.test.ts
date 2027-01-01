import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { COARSEST, FAST_RUN, Pace, SETBACK, SLOW_RUN, startingQuality } from '../src/pace.ts'

/** How long a 60 Hz display leaves between frames, in ms. */
const SIXTY = 1000 / 60

/** How long a 30 Hz display leaves between frames, in ms. */
const THIRTY = 1000 / 30

/** A frame so slow that it is late whatever the display leaves between them. */
const STALLED = 200

/** A frame late on a 60 Hz display, and short enough to be read as a period. */
const LATE_FRAME = SIXTY * 3

/** A frame on a 60 Hz display that is neither late nor punctual. */
const MIDDLING = SIXTY * 1.3

/** A pacer that has seen a 60 Hz display and shrunk one step under late frames. */
const shrunk = (): Pace => {
  const pace = new Pace()
  feed(pace, SIXTY, 100)
  // Enough late frames to shrink the drawing and to leave no part of a run
  // towards growing behind, so that a test can count a whole run from here.
  feed(pace, LATE_FRAME, Math.max(SLOW_RUN + 1, Math.ceil(100 / SETBACK)))
  strictEqual(pace.quality, 0.8)
  strictEqual(pace.period, SIXTY)
  return pace
}

/** Feed one interval to a pacer a number of times. */
const feed = (pace: Pace, ms: number, frames: number): Pace => {
  for (let i = 0; i < frames; i++) {
    pace.measure(ms)
  }
  return pace
}

/** One frame as the loop sees it: how long it took, and whether the page was on screen. */
type Frame = readonly [ms: number, onScreen: boolean]

/**
 * Drive a pacer the way the frame loop drives it, so that a frame the loop
 * leaves unmeasured reaches the pacer as one.
 */
const drive = (pace: Pace, frames: readonly Frame[]): Pace => {
  for (const [ms, onScreen] of frames) {
    if (pace.shows(onScreen)) {
      pace.measure(ms)
    } else {
      pace.skipped()
    }
  }
  return pace
}

/**
 * How long the frame that ends a gap in the frames takes to arrive, in ms.
 *
 * Firefox 155 gave this interval on the frame after a minute in a background
 * tab, on a page whose display left 16.1 ms between frames. It is a third of
 * that period, so reading it as the period makes every frame the display can
 * deliver late.
 */
const AFTER_A_GAP = 6.16

/** How long a browser gives a page no frame over, for a minute in a background tab, in ms. */
const A_GAP = 60000

/**
 * Drive a pacer over a scene of a given cost on a display of a given period,
 * and report the fraction it settles on.
 *
 * The cost falls with the pixel count, which is the square of the fraction,
 * and the interval is a whole number of the display's periods because the
 * frame waits for one. So the pacer is driven by what it did to the last
 * frame rather than by a trace written in advance, which is the only way the
 * two readings of one interval can be told apart.
 */
const settle = (period: number, cost: number, frames: number): Pace => {
  const pace = new Pace()
  for (let i = 0; i < frames; i++) {
    const work = cost * pace.quality * pace.quality
    pace.measure(period * Math.max(1, Math.ceil(work / period)))
  }
  return pace
}

describe('how coarsely the frame is drawn', () => {
  test('draws at every pixel until the frames run late', () => {
    const pace = feed(new Pace(), SIXTY, 100)
    strictEqual(pace.quality, 1)
  })

  test('shrinks the drawing after a run of late frames', () => {
    const pace = new Pace()
    feed(pace, SIXTY, 100)
    feed(pace, SIXTY * 2, 9)
    ok(pace.quality < 1, `quality: ${pace.quality}`)
  })

  test('starts the count again where a frame comes back punctual', () => {
    const pace = new Pace()
    feed(pace, SIXTY, 100)
    feed(pace, SIXTY * 2, 8)
    pace.measure(SIXTY)
    feed(pace, SIXTY * 2, 8)
    strictEqual(pace.quality, 1)
  })

  test('shrinks the drawing no further than the coarsest it draws at', () => {
    strictEqual(feed(new Pace(), STALLED, 2000).quality, COARSEST)
  })

  test('grows the drawing back after a long run of punctual frames', () => {
    const pace = feed(new Pace(), STALLED, 2000)
    feed(pace, SIXTY, 400)
    ok(pace.quality > COARSEST, `quality: ${pace.quality}`)
  })

  test('grows the drawing no further than every pixel', () => {
    const pace = feed(new Pace(), STALLED, 2000)
    strictEqual(pace.quality, COARSEST)
    feed(pace, SIXTY, 20000)
    strictEqual(pace.quality, 1)
  })

  /**
   * A frame that is neither late nor punctual holds the drawing where it is,
   * which is what the gap between the two thresholds is for.
   */
  test('holds the drawing where a frame is neither late nor punctual', () => {
    const pace = shrunk()
    feed(pace, MIDDLING, 500)
    strictEqual(pace.quality, 0.8)
  })

  /**
   * A cadence the page keeps for long enough becomes the period it is judged
   * against, because a display that has left that long between every frame
   * for twenty seconds is a display that refreshes that slowly.
   */
  test('takes a cadence held long enough as the period itself', () => {
    const pace = shrunk()
    feed(pace, MIDDLING, 2000)
    strictEqual(pace.period, MIDDLING)
    strictEqual(pace.quality, 1)
  })

  /** A page with no period of its own to measure against still shrinks. */
  test('shrinks for frames too slow for any display, with no period measured', () => {
    const pace = feed(new Pace(), STALLED, 20)
    strictEqual(pace.period, Infinity)
    ok(pace.quality < 1, `quality: ${pace.quality}`)
  })

  test('grows only after the whole run of punctual frames', () => {
    const pace = shrunk()
    feed(pace, SIXTY, FAST_RUN)
    strictEqual(pace.quality, 0.8)
    pace.measure(SIXTY)
    strictEqual(pace.quality, 1)
  })

  /** One late frame takes back part of the run towards growing, not all of it. */
  test('sets a run towards growing back by part of it for one late frame', () => {
    const pace = shrunk()
    feed(pace, SIXTY, FAST_RUN - 20)
    pace.measure(LATE_FRAME)
    // The late frame took SETBACK off the run, so crossing the whole run
    // needs those frames on top of the 20 it was still short of.
    feed(pace, SIXTY, 20 + SETBACK)
    strictEqual(pace.quality, 0.8)
    pace.measure(SIXTY)
    strictEqual(pace.quality, 1)
  })

  /** An interval shorter than any display refreshes is no display's period. */
  test('reads no period from an interval shorter than a display can refresh', () => {
    const pace = new Pace()
    feed(pace, SIXTY, 50)
    pace.measure(0)
    strictEqual(pace.period, SIXTY)
  })

  /**
   * The display's own period is the shortest interval the frames have shown,
   * because nothing the drawing does can make a display refresh sooner.
   */
  test('reads the display period as the shortest interval it has seen', () => {
    const pace = new Pace()
    feed(pace, SIXTY * 2, 50)
    strictEqual(pace.period, SIXTY * 2)
    pace.measure(SIXTY)
    strictEqual(pace.period, SIXTY)
    feed(pace, SIXTY * 2, 50)
    strictEqual(pace.period, SIXTY)
  })
})

describe('a display slower than the drawing can answer for', () => {
  /**
   * Drawing fewer pixels cannot make a 30 Hz display arrive sooner, so a
   * scene that already fits inside its period is drawn at every pixel however
   * long the page is left open. The drawing asks once by shrinking a step,
   * and puts itself back when the frames come in no sooner for it.
   */
  test('draws at every pixel on a slow display a light scene fits inside', () => {
    strictEqual(settle(THIRTY, 4, 4000).quality, 1)
  })

  /** One stall must not coarsen a display no frame of which is ever quick. */
  test('grows back after one stall on a display slower than 52 Hz', () => {
    const pace = new Pace()
    feed(pace, 40, 10)
    feed(pace, 1000 / 48, 3000)
    strictEqual(pace.quality, 1)
  })

  /**
   * A question whose answer was that the drawing is no cause makes the next
   * question wait longer, so the step it shrinks by to ask thins out instead
   * of returning at one rate for as long as the page is open.
   */
  test('asks about the drawing less often each time the answer is no', () => {
    const pace = new Pace()
    const asked: number[] = []
    let was = pace.quality
    for (let i = 0; i < 24000; i++) {
      const work = 4 * pace.quality * pace.quality
      pace.measure(THIRTY * Math.max(1, Math.ceil(work / THIRTY)))
      if (pace.quality < was) {
        asked.push(i)
      }
      was = pace.quality
    }
    ok(asked.length > 1, 'the drawing should ask more than once')
    const early = asked.filter(i => i < 12000).length
    const late = asked.filter(i => i >= 12000).length
    ok(early > late, `asked ${early} times in the first half and ${late} in the second`)
  })

  test('holds every pixel on a 48 Hz display that never drops a frame', () => {
    strictEqual(settle(1000 / 48, 4, 4000).quality, 1)
  })
})

describe('a scene the display has no room for', () => {
  /** One step of the drawing is enough for a scene a little over the period. */
  test('shrinks one step for a scene a 60 Hz display nearly fits', () => {
    const pace = settle(SIXTY, 25, 4000)
    strictEqual(pace.quality, 0.8)
    strictEqual(pace.period, SIXTY)
  })

  test('shrinks as far as a scene far over the period needs', () => {
    const pace = settle(SIXTY, 60, 4000)
    ok(pace.quality > COARSEST && pace.quality < 0.7, `quality: ${pace.quality}`)
    strictEqual(pace.period, SIXTY)
  })

  /**
   * A page whose frames have never once arrived in time gives the intervals a
   * slow display gives, so the drawing shrinks a step to ask which it is, and
   * keeps the step where the frames come in sooner for it.
   */
  test('shrinks for a scene that was over the period from the first frame', () => {
    const pace = settle(1000 / 120, 20, 6000)
    ok(pace.quality < 1, `quality: ${pace.quality}`)
  })

  /**
   * A scene costing a little more than a slow display allows grows, stutters
   * and shrinks back, and each growth that stutters makes the next one wait
   * longer, so the stutters thin out instead of running for as long as the
   * page is open.
   */
  test('waits longer before growing again where a growth went late at once', () => {
    const pace = shrunk()
    feed(pace, SIXTY, FAST_RUN + 1)
    strictEqual(pace.quality, 1)
    feed(pace, LATE_FRAME, 9)
    strictEqual(pace.quality, 0.8)
    // The growth before these late frames did not last, so the run towards
    // the next one is three times as long as the first.
    feed(pace, SIXTY, FAST_RUN + 1)
    strictEqual(pace.quality, 0.8)
    feed(pace, SIXTY, 2 * FAST_RUN + 1)
    strictEqual(pace.quality, 1)
  })

  /** A growth undone is not a growth that lasted, however long the page runs on. */
  test('holds the longer run after a growth undone, however long it runs on', () => {
    const pace = shrunk()
    feed(pace, SIXTY, FAST_RUN + 1)
    feed(pace, LATE_FRAME, 9)
    strictEqual(pace.quality, 0.8)
    // A punctual frame every twelfth keeps the period at what the display
    // refreshes at without reaching the run a growth takes.
    for (let i = 0; i < 40; i++) {
      pace.measure(SIXTY)
      feed(pace, MIDDLING, 11)
    }
    strictEqual(pace.period, SIXTY)
    feed(pace, SIXTY, FAST_RUN + 1)
    strictEqual(pace.quality, 0.8)
  })

  /** The question about the drawing watches a run of frames before it answers. */
  test('watches a run of frames before answering the question', () => {
    const pace = new Pace()
    let asked = 0
    for (let i = 0; i < 2000 && pace.quality === 1; i++) {
      pace.measure(THIRTY)
      asked = i
    }
    ok(pace.quality < 1, 'the drawing should shrink a step to ask')
    let watched = 0
    while (pace.quality < 1 && watched < 2000) {
      pace.measure(THIRTY)
      watched++
    }
    ok(watched > 2 && watched <= 122, `watched ${watched} frames after asking at ${asked}`)
  })

  /**
   * A page the browser has put out of sight is given frames a second or more
   * apart, and the frame it comes back on covers the whole stretch it was
   * away. Measuring either would shrink the drawing over a stretch where
   * nothing was drawn at all, which is what somebody who switched tabs and
   * came back to a coarser page was seeing.
   */
  test('skips the frames around a stretch the page spent out of sight', () => {
    const pace = new Pace()
    ok(pace.shows(true), 'a page on screen for two frames running is measured')
    ok(!pace.shows(false), 'the frame that goes out of sight is not measured')
    ok(!pace.shows(false), 'a frame taken out of sight is not measured')
    ok(!pace.shows(true), 'the frame coming back is not measured either')
    ok(pace.shows(true), 'the frame after that one is measured again')
  })

  /** A stretch out of sight leaves the drawing where it was, neither coarser nor finer. */
  test('keeps the drawing a page left with over a stretch out of sight', () => {
    const pace = shrunk()
    const was = pace.quality
    // A minute of one frame a second, which is what a background tab is given.
    const away: Frame[] = []
    for (let i = 0; i < 60; i++) {
      away.push([1000, false])
    }
    drive(pace, away)
    strictEqual(pace.quality, was)
    // Back in front, the page picks up from the drawing it left with.
    const back: Frame[] = []
    for (let i = 0; i < 2 * FAST_RUN; i++) {
      back.push([SIXTY, true])
    }
    drive(pace, back)
    strictEqual(pace.quality, 1)
  })

  /**
   * The frame that ends a gap in the frames arrives sooner than the display
   * refreshes, and reading its interval as the display's own period makes
   * every frame the display can deliver late. The drawing then walks down to
   * its floor within a second and cannot grow back, since growing asks for
   * frames sooner than the display gives them at all.
   */
  test('keeps the display period over a stretch the page spent out of sight', () => {
    const pace = new Pace()
    drive(pace, [
      ...Array.from({ length: 200 }, (): Frame => [SIXTY, true]),
      [SIXTY, false],
      [A_GAP, false],
      [A_GAP, true],
      [AFTER_A_GAP, true],
    ])
    strictEqual(pace.period, SIXTY)
    drive(
      pace,
      Array.from({ length: 200 }, (): Frame => [SIXTY, true]),
    )
    strictEqual(pace.period, SIXTY)
    strictEqual(pace.quality, 1)
  })

  /**
   * A browser reports the page on screen again before it gives the frame whose
   * interval covers the stretch away, so `shows` lets that frame and the one
   * after it through. The interval covering the stretch is longer than any
   * display leaves between frames, which is what keeps the frame after it out
   * of the measure.
   */
  test('keeps the display period where the frame covering a stretch away is measured', () => {
    const pace = feed(new Pace(), SIXTY, 200)
    strictEqual(pace.period, SIXTY)
    pace.measure(A_GAP)
    pace.measure(AFTER_A_GAP)
    strictEqual(pace.period, SIXTY)
    feed(pace, SIXTY, 200)
    strictEqual(pace.period, SIXTY)
    strictEqual(pace.quality, 1)
  })

  /**
   * A display that refreshes every few milliseconds is one the page has to keep
   * up with, so an interval that short is read as the period where the frame
   * before it was an ordinary frame rather than the end of a gap.
   */
  test('reads the display period from a short interval after an ordinary frame', () => {
    const pace = feed(new Pace(), SIXTY, 200)
    pace.measure(AFTER_A_GAP)
    strictEqual(pace.period, AFTER_A_GAP)
  })

  /**
   * The drawing comes back to full within a few seconds of a scene turning
   * cheap again, which is what somebody who walked out of an expensive view
   * sees. A longer run towards growing, or a wait left long by the growths
   * the expensive stretch undid, is what makes this drag.
   */
  test('comes back to full within a few seconds of the scene turning cheap', () => {
    const pace = new Pace()
    // Twenty seconds of a scene costing four display periods at full.
    for (let i = 0; i < 1200; i++) {
      pace.measure(Math.max(SIXTY, Math.ceil((60 * pace.quality ** 2) / SIXTY) * SIXTY))
    }
    ok(pace.quality < 1, 'the expensive stretch should have shrunk the drawing')
    let frames = 0
    while (pace.quality < 1 && frames < 60 * 600) {
      pace.measure(SIXTY)
      frames++
    }
    ok(frames < 300, `the drawing took ${frames} frames to come back to full`)
  })

  /**
   * A scene that costs a little more than the display allows at full fails
   * each growth as soon as it is tried. Without the wait coming off over the
   * punctual stretches between those failures, each failure multiplies the
   * next, and a page left open ends its run at the coarsest drawing it
   * allows rather than trying full again.
   */
  test('comes back to full over a run that keeps undoing its growths', () => {
    const pace = new Pace()
    let worst = 0
    let under = 0
    for (let i = 0; i < 60 * 300; i++) {
      // A little over one display period at full, and a third less at each
      // step down, so a growth is always tried and always fails.
      const drawn = 17 * pace.quality ** 2
      pace.measure(Math.max(SIXTY, Math.ceil(drawn / SIXTY) * SIXTY))
      under = pace.quality < 1 ? under + 1 : 0
      worst = Math.max(worst, under)
    }
    ok(worst < 1800, `the drawing stayed under full for ${worst} frames at worst`)
  })

  test('grows less often each time a growth stutters', () => {
    const pace = new Pace()
    const grew: number[] = []
    let was = pace.quality
    for (let i = 0; i < 12000; i++) {
      const work = 40 * pace.quality * pace.quality
      pace.measure(THIRTY * Math.max(1, Math.ceil(work / THIRTY)))
      if (pace.quality > was) {
        grew.push(i)
      }
      was = pace.quality
    }
    ok(grew.length > 1, 'the drawing should try growing back more than once')
    const early = grew.filter(i => i < 6000).length
    const late = grew.filter(i => i >= 6000).length
    ok(early > late, `grew ${early} times in the first half and ${late} in the second`)
  })
})

describe('the rate it reports', () => {
  /** The first frame measured is the whole of the rate it reports. */
  test('reports the rate of the first frame it is given', () => {
    const pace = new Pace()
    pace.measure(20)
    strictEqual(pace.fps, 50)
  })

  /** A frame after the first is smoothed together with the ones before it. */
  test('smooths the rate over the frames before it', () => {
    const pace = new Pace()
    pace.measure(20)
    pace.measure(10)
    strictEqual(pace.fps, Math.round(50 * 0.9 + 10))
  })
})

/**
 * Where a frame starts out being drawn, which is all of a display's pixels
 * on a desktop and one for each CSS pixel on a handheld.
 */
describe('startingQuality', () => {
  test('draws every pixel where the pointer is not a finger', () => {
    strictEqual(startingQuality(2, false), 1)
    strictEqual(startingQuality(1, false), 1)
  })

  /** One pixel of the display for each CSS pixel is what a desktop display gives. */
  test('draws one pixel of the display per CSS pixel where the pointer is a finger', () => {
    strictEqual(startingQuality(2, true), 0.5)
  })

  test('draws every pixel on a handheld whose display packs one into a CSS pixel', () => {
    strictEqual(startingQuality(1, true), 1)
  })

  /** A start under the coarsest the pacer shrinks to is one it could never reach. */
  test('starts no lower than the coarsest the pacer would shrink to', () => {
    strictEqual(startingQuality(100, true), COARSEST)
  })

  /** A pacer started low is one the punctual frames grow, not one pinned there. */
  test('grows back to every pixel where the frames arrive in time', () => {
    const pace = new Pace(startingQuality(2, true))
    strictEqual(pace.quality, 0.5)
    feed(pace, SIXTY, FAST_RUN * 10)
    strictEqual(pace.quality, 1)
  })

  test('starts a pacer given nothing at every pixel', () => {
    strictEqual(new Pace().quality, 1)
  })
})
