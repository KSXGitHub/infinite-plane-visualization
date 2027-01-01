/**
 * How coarsely the frame is drawn, decided by how late the frames arrive.
 *
 * A frame drawn at every pixel of a large display costs more than a weak
 * driver can pay at a useful rate, so a run of late frames shrinks the
 * drawing and a long run of punctual ones grows it back. The two runs are
 * different lengths because shrinking has to answer a stutter within a second
 * while growing must not start one.
 *
 * Late is measured against the display's own period rather than against a
 * fixed number of milliseconds, because a frame locked to a slow display is
 * not a frame the drawing can do anything about: drawing fewer pixels cannot
 * make a 30 Hz display arrive sooner. Reading such a frame as slow shrinks
 * the drawing with nothing to show for it, and on a display slower than the
 * fixed number nothing is ever punctual, so the drawing never grows back.
 *
 * That leaves one reading the intervals cannot settle on their own. A page
 * whose frames have never once arrived in time gives the same intervals as a
 * display that refreshes that slowly, and the drawing is the cause in the
 * first and no part of the second. So where the intervals are longer than a
 * display is usually built to be, the drawing is made smaller once as a
 * question: an answer that brings the frames in sooner says the drawing was
 * the cause, and one that changes nothing puts the drawing back.
 *
 * Both a question and a growth can turn out to have been wrong, and each
 * waits longer before trying again every time it does. A scene that costs
 * just over what the display allows would otherwise grow, stutter, shrink and
 * grow again for as long as the page is open.
 */

/** How many times the display's own period a frame takes before it is late. */
const LATE = 1.4

/** How many times that period a frame takes before it counts as punctual. */
const ONTIME = 1.2

/** How many late frames in a row it takes to make the drawing smaller. */
export const SLOW_RUN = 8

/** How many punctual frames in a row it takes to make the drawing larger. */
export const FAST_RUN = 90

/** How much of a run towards growing one late frame takes back. */
export const SETBACK = Math.round(FAST_RUN / 8)

/** How many frames a growth has to last for the next one to be as eager. */
const STUCK = 600

/** How many frames the display's own period is read as the shortest of. */
const PERIOD_RUN = 600

/** The shortest a display's own period is taken to be, in ms. */
const QUICKEST = 4

/**
 * The longest a display's own period is taken to be, in ms.
 *
 * A frame this slow is late whatever the display does, which is what shrinks
 * the drawing on a page that has never once arrived in time and so has no
 * period of its own to measure against.
 */
const SLOWEST = 50

/** A period longer than this is one the drawing may be the cause of, in ms. */
const SUSPECT = 22

/** How many frames a question about the drawing watches before it answers. */
const ASK_RUN = 120

/** How much shorter the period comes back for the drawing to have been the cause. */
const ASK_GAIN = 0.9

/** How many frames pass before the first question about the drawing. */
const ASK_WAIT = 300

/** How much longer a question or a growth waits each time it turns out to have been wrong. */
const BACKOFF = 3

/** The smallest fraction of the display's pixels the frame is drawn at. */
export const COARSEST = 0.4

/** How much of each step shrinks or grows the drawing. */
const STEP = 0.8

/**
 * The fraction of the display's pixels a frame starts out being drawn at.
 *
 * What a frame costs beyond its script follows the pixels it covers, and a
 * handheld packs two or three of its own pixels into a CSS pixel and drives
 * them from a weaker GPU than a desktop's. Starting at all of them there
 * spends the first seconds of every visit shrinking the drawing, once for
 * each step down, while the frames arrive late. One pixel of the display for
 * each CSS pixel is what a desktop display usually gives, so it is where a
 * handheld starts, and the pacer grows it from there on one that can afford
 * more.
 *
 * A display that packs no more than one pixel into a CSS pixel already draws
 * what a desktop draws, so nothing is taken off it.
 */
export const startingQuality = (ratio: number, coarse: boolean): number =>
  coarse ? Math.min(1, Math.max(COARSEST, 1 / ratio)) : 1

export class Pace {
  /** The frame rate, smoothed over the frames before it. */
  fps = 0

  /** The fraction of the display's pixels the frame is drawn at. */
  quality: number

  constructor(quality = 1) {
    this.quality = quality
  }

  private slow = 0
  private fast = 0

  /** The shortest interval of the block of frames before the one running. */
  private before = Infinity

  /** The shortest interval of the block of frames running. */
  private within = Infinity

  private left = PERIOD_RUN

  /**
   * Whether the interval being measured follows a gap in the frames: one the
   * loop left unmeasured, or one longer than any display leaves between them.
   *
   * A browser that has given the page no frame over such a stretch, because
   * its tab was in the background or because the machine was busy elsewhere,
   * gives the next one as soon as it can rather than on the display's next
   * refresh. That interval is shorter than the display's period, and reading
   * it as the period makes every frame the display can deliver late: the
   * drawing walks down to its floor and stays there, since growing back then
   * asks for frames sooner than the display gives them at all.
   */
  private afterGap = false

  /** How many punctual frames in a row it takes to grow, which a growth undone soon raises. */
  private runUp = FAST_RUN

  /** How many frames have passed since the drawing last grew, counted while one has. */
  private since = Infinity

  /** How many frames the running question has left to watch, or 0 where none runs. */
  private asking = 0

  /** The period the running question started from. */
  private asked = 0

  /** The fraction the running question shrank the drawing from. */
  private was = 1

  /** How many frames have passed since the last question ended. */
  private waited = 0

  /** How many frames pass before the next question, which each one that changed nothing raises. */
  private patience = ASK_WAIT

  /**
   * How long the display leaves between frames, as the frames so far show it.
   *
   * The shortest interval of two blocks, because the display cannot go faster
   * than it refreshes and nothing the drawing does can make it. Two blocks
   * rather than one so that the measure follows a display that changes its
   * rate, and blocks that long so that a stretch of dropped frames does not
   * become the measure the next stretch is judged against.
   *
   * A gap in the frames gives one interval shorter than the display's period,
   * which `afterGap` keeps out of the measure.
   */
  get period(): number {
    return Math.min(this.before, this.within)
  }

  /** Whether the page was on screen when the frame before this one was taken. */
  private wasShown = true

  /**
   * Note whether the page is on screen now, and say whether the frame just
   * taken is one to measure.
   *
   * A page the browser has put out of sight is given frames a second or more
   * apart however little it draws, and the frame it comes back on covers the
   * whole stretch it was away. Neither interval says anything about what the
   * machine can draw, so neither is measured.
   */
  shows(shown: boolean): boolean {
    const both = shown && this.wasShown
    this.wasShown = shown
    return both
  }

  /**
   * Note that the frame just taken is not one to measure, so that the interval
   * the next frame arrives on is not read as the display's period.
   *
   * The frame after one the loop left unmeasured is the frame that ends a gap
   * in the frames, and it arrives sooner than the display refreshes.
   */
  skipped(): void {
    this.afterGap = true
  }

  /** Take the time one frame took, in ms, and decide what the next costs. */
  measure(ms: number): void {
    this.fps = Math.round(this.fps ? this.fps * 0.9 + 100 / ms : 1000 / ms)
    if (ms >= QUICKEST && ms <= SLOWEST && !this.afterGap) {
      this.within = Math.min(this.within, ms)
    }
    this.afterGap = ms > SLOWEST
    if (--this.left <= 0) {
      this.before = this.within
      this.within = Infinity
      this.left = PERIOD_RUN
    }
    if (this.since < STUCK && ++this.since >= STUCK) {
      // The growth lasted, so the one after it may be as eager as the first.
      this.runUp = FAST_RUN
    }
    if (this.ask()) {
      return
    }
    const period = this.period
    if (ms > SLOWEST || ms > period * LATE) {
      this.late()
      return
    }
    this.slow = 0
    if (this.fast > 0 && this.fast % STUCK === 0) {
      // A punctual stretch this long says the drawing is affordable after
      // all, so the next growth may be as eager as the first. Without it the
      // wait an undone growth lengthened is never taken back, and a few
      // expensive moments leave the page drawing small for the rest of the
      // session.
      this.runUp = FAST_RUN
    }
    if (ms <= period * ONTIME && ++this.fast > this.runUp && this.quality < 1) {
      this.quality = Math.min(1, this.quality / STEP)
      this.fast = 0
      this.since = 0
    }
  }

  /** Answer one late frame, shrinking the drawing where enough have run together. */
  private late(): void {
    this.fast = Math.max(0, this.fast - SETBACK)
    if (++this.slow <= SLOW_RUN || this.quality <= COARSEST) {
      return
    }
    if (this.since < STUCK) {
      // The growth these frames are late under did not last, so the next one
      // waits longer rather than stuttering again as soon as it is allowed.
      this.runUp *= BACKOFF
      this.since = Infinity
    }
    // Without the clamp a step from just above the floor lands beneath it,
    // because the test that allows the step is made before it.
    this.quality = Math.max(COARSEST, this.quality * STEP)
    this.slow = 0
  }

  /**
   * Carry the question about the drawing one frame on, and say whether one is
   * running, which is while the ordinary rules are left alone.
   */
  private ask(): boolean {
    if (this.asking > 0) {
      if (--this.asking > 0) {
        return true
      }
      if (this.period > this.asked * ASK_GAIN) {
        this.quality = this.was
        this.patience *= BACKOFF
        this.waited = 0
      } else {
        this.patience = ASK_WAIT
        this.waited = this.patience
      }
      return true
    }
    if (this.quality <= COARSEST || this.period <= SUSPECT || ++this.waited <= this.patience) {
      return false
    }
    this.asked = this.period
    this.was = this.quality
    this.quality = Math.max(COARSEST, this.quality * STEP)
    this.before = Infinity
    this.within = Infinity
    this.left = PERIOD_RUN
    this.asking = ASK_RUN
    return true
  }
}
