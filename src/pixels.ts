/**
 * How many pixels of the display the page draws for one CSS pixel.
 *
 * A display that packs several of its own pixels into a CSS pixel is drawn at
 * more of them, up to a limit: past that the detail is finer than an eye
 * resolves at arm's length and the only thing that grows is what the frame
 * costs. A handheld reports two or three, so the limit is what a phone is
 * held to.
 */

/** How many pixels of the display one CSS pixel is drawn at, at most. */
export const MAX_DPR = 2

/**
 * How many pixels of the display one CSS pixel is drawn at, given what the
 * browser reports.
 *
 * A browser that reports nothing is read as one pixel to one, since drawing
 * at none of them would draw nothing at all.
 */
export const pixelRatio = (dpr: number): number => Math.min(dpr || 1, MAX_DPR)
