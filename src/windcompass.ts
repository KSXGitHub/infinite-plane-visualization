/**
 * The wind's compass, which the bearing the wind blows from is set on.
 *
 * It is turned the way the map in the corner is turned, with where the viewer
 * is looking at the top, so the four labels ride around the rim as the viewer
 * turns. The arrow across the middle is the wind: its root sits at the bearing
 * the wind blows from and its point at the half turn from there, which is the
 * way the wind travels, so a wind from the west has its root on the west side
 * and points east.
 *
 * Where every piece of the compass sits is a function of the size, the bearing
 * and the heading alone, so what it claims can be checked without a browser.
 * What a keyboard and a screen reader reach is the range the compass is drawn
 * for rather than the compass itself, so no key press is read here.
 */

import { asDegrees, type Degrees } from './angle.ts'
import { bearing, type Cardinal, cardinalBearing } from './compass.ts'
import { dialAt, dialBearing } from './dial.ts'
import type { Sandbox } from './state.ts'

/**
 * The box the compass is drawn in.
 *
 * Its shapes are placed in that box and its labels at percentages of it, so
 * one placement serves whatever width the panel gives the compass.
 */
export const BOX = 100

/** How far out the four labels ride, as a fraction of the way to the rim. */
const LABELS = 0.84

/** How far out each end of the arrow reaches, as a fraction of the way to the rim. */
const ARROW = 0.58

/** How near the middle a press lands without naming a bearing, as a fraction of the size. */
const MIDDLE = 0.12

/** What the compass reads and writes: the wind's bearing, and where the viewer faces. */
export type WindState = Pick<Sandbox, 'windFrom' | 'yaw'>

/** The inset `dialAt` takes for a point that far out towards the rim. */
const insetFor = (size: number, out: number): number => (size / 2) * (1 - out)

/** Where a direction's label sits on a compass of that size, at that heading. */
export const labelAt = (size: number, which: Cardinal, yaw: Degrees): readonly [number, number] =>
  dialAt(size, insetFor(size, LABELS), cardinalBearing(which), yaw)

/** The arrow, as the two ends of it. */
export interface Arrow {
  /** Where the wind comes from. */
  readonly root: readonly [number, number]
  /** Where it blows to. */
  readonly point: readonly [number, number]
}

/**
 * Where the arrow's root and point fall on a compass of that size.
 *
 * The root is at the bearing the wind blows from and the point at the half
 * turn from it, so the arrow runs the way the wind travels rather than back
 * along where it came from.
 */
export const arrowOf = (size: number, windFrom: Degrees, yaw: Degrees): Arrow => {
  const inset = insetFor(size, ARROW)
  return {
    root: dialAt(size, inset, windFrom, yaw),
    point: dialAt(size, inset, asDegrees(windFrom + 180), yaw),
  }
}

/**
 * The arrow's shape, each measured as a fraction of its own length.
 *
 * The shaft meets the head at the notch between its barbs rather than running
 * on to the point, which is left to the head alone: a shaft that reached the
 * point would be wider than the head is there, and would end the arrow in a
 * flat edge rather than in a point.
 *
 * The fletching is cut the same way round: it spreads from the shaft to the
 * two corners at the root, and the nock is a notch cut forward between them.
 */
/** How much of the arrow's length the head takes. */
const HEAD = 0.22

/** How far the head's barbs stand out from the line the arrow runs along. */
const HEAD_HALF = 0.086

/** How far forward of the barbs the notch between them cuts. */
const BARB = 0.072

/** Half the width of the shaft. */
const SHAFT_HALF = 0.021

/** How far forward of the root the fletching leaves the shaft. */
const VANE = 0.32

/** How far the fletching's corners stand out from the line the arrow runs along. */
const VANE_HALF = 0.1

/** How far forward of the root the nock is cut between the fletching's corners. */
const NOCK = 0.17

/**
 * The corners of the arrow's outline, starting at its point.
 *
 * It is one outline rather than a shaft with a head and a tail hung off its
 * ends, so nothing can overshoot the point, nothing can leave a seam where
 * two pieces meet, and what is drawn at any bearing is what is worked out
 * here.
 */
export const arrowOutline = (arrow: Arrow): readonly (readonly [number, number])[] => {
  const across = arrow.point[0] - arrow.root[0]
  const down = arrow.point[1] - arrow.root[1]
  // Where a point that far along the arrow and that far out to its side falls.
  const at = (along: number, side: number): readonly [number, number] => [
    arrow.root[0] + across * along - down * side,
    arrow.root[1] + down * along + across * side,
  ]
  // The walk runs from the point down one side to the nock and back up the
  // other, so the two sides are a mirror of each other in what is written.
  return [
    at(1, 0),
    at(1 - HEAD, -HEAD_HALF),
    at(1 - HEAD + BARB, -SHAFT_HALF),
    at(VANE, -SHAFT_HALF),
    at(0, -VANE_HALF),
    at(NOCK, 0),
    at(0, VANE_HALF),
    at(VANE, SHAFT_HALF),
    at(1 - HEAD + BARB, SHAFT_HALF),
    at(1 - HEAD, HEAD_HALF),
  ]
}

/** Which end of the arrow a drag has hold of. */
export type End = 'root' | 'point'

/**
 * Which end of the arrow a press at that point takes hold of, or nothing
 * where it landed too near the middle to name a bearing at all.
 *
 * A press takes hold of whichever end it landed nearer, so that dragging the
 * point pushes the wind along rather than turning it back on itself.
 */
export const grabbed = (size: number, windFrom: Degrees, yaw: Degrees, x: number, y: number): End | null => {
  const mid = size / 2
  if (Math.hypot(x - mid, y - mid) < size * MIDDLE) {
    return null
  }
  const arrow = arrowOf(size, windFrom, yaw)
  const toRoot = Math.hypot(x - arrow.root[0], y - arrow.root[1])
  const toPoint = Math.hypot(x - arrow.point[0], y - arrow.point[1])
  return toRoot <= toPoint ? 'root' : 'point'
}

/**
 * The bearing the wind blows from once that end has been dragged to that
 * point, in whole degrees, which is the step the range holds to.
 */
export const draggedTo = (size: number, end: End, yaw: Degrees, x: number, y: number): Degrees => {
  const pointed = dialBearing(size, x, y, yaw)
  return bearing(asDegrees(Math.round(end === 'root' ? pointed : pointed + 180)))
}

/** The compass's own elements. */
export interface WindCompassPieces {
  /** The range the compass is drawn for, which is what a keyboard reaches. */
  readonly range: HTMLInputElement
  /** The compass itself, which a press anywhere on sets the bearing from. */
  readonly compass: HTMLElement
  /** The label for each direction, which sets the wind to blow from it. */
  readonly labels: ReadonlyMap<Cardinal, HTMLButtonElement>
  /** The arrow itself, drawn as one outline. */
  readonly arrow: Element
}

/** A position in the compass's box, as the markup writes one. */
const units = (n: number): string => n.toFixed(2)

/** An outline as the path that draws it, closed so that it can be filled. */
const pathOf = (corners: readonly (readonly [number, number])[]): string =>
  corners.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${units(x)} ${units(y)}`).join('') + 'z'

/**
 * Put the bearing into the compass: where each label rides, and where the
 * arrow lies.
 *
 * The range carries the bearing as a number, which says nothing about which
 * direction that is, so it is given the same sentence the readout shows.
 */
export const showWindCompass = (pieces: WindCompassPieces, state: WindState, valueText: string): void => {
  for (const [which, label] of pieces.labels) {
    const [x, y] = labelAt(BOX, which, state.yaw)
    label.style.left = `${units(x)}%`
    label.style.top = `${units(y)}%`
  }
  const corners = arrowOutline(arrowOf(BOX, state.windFrom, state.yaw))
  pieces.arrow.setAttribute('d', pathOf(corners))
  pieces.range.setAttribute('aria-valuetext', valueText)
}

/** What the compass asks the rest of the page to do. */
export interface WindCompassHandlers {
  /** The bearing changed and the frame has to be drawn again. */
  readonly dirty: () => void
  /** A control was touched, so a travelling camera stops where it is. */
  readonly halt: () => void
}

/** Where a pointer landed on the compass, and how wide the compass is drawn. */
interface Landed {
  readonly size: number
  readonly x: number
  readonly y: number
}

/**
 * Wire the four labels and the drag.
 *
 * The range is left to `src/panel.ts`, which wires every slider on the panel
 * the same way.
 */
export const bindWindCompass = (pieces: WindCompassPieces, state: WindState, on: WindCompassHandlers): void => {
  for (const [which, label] of pieces.labels) {
    label.addEventListener('click', () => {
      state.windFrom = cardinalBearing(which)
      on.dirty()
    })
  }
  const landed = (e: PointerEvent): Landed => {
    const box = pieces.compass.getBoundingClientRect()
    return { size: box.width, x: e.clientX - box.left, y: e.clientY - box.top }
  }
  /** Which end the pointer has hold of, or nothing while none is held. */
  let held: End | null = null
  const dragTo = (end: End, where: Landed): void => {
    state.windFrom = draggedTo(where.size, end, state.yaw, where.x, where.y)
    on.dirty()
  }
  pieces.compass.addEventListener('pointerdown', (e: PointerEvent) => {
    // A press on a label is that label's, and a label sets the direction it
    // names rather than the direction the press landed in.
    if (e.target instanceof Element && e.target.closest('button')) {
      return
    }
    const where = landed(e)
    const end = grabbed(where.size, state.windFrom, state.yaw, where.x, where.y)
    if (end === null) {
      return
    }
    held = end
    // Stop the browser selecting the words on the compass as the pointer moves.
    e.preventDefault()
    pieces.compass.setPointerCapture(e.pointerId)
    on.halt()
    dragTo(end, where)
  })
  pieces.compass.addEventListener('pointermove', (e: PointerEvent) => {
    if (held !== null) {
      dragTo(held, landed(e))
    }
  })
  const letGo = (): void => {
    held = null
  }
  for (const event of ['pointerup', 'pointercancel'] as const) {
    pieces.compass.addEventListener(event, letGo)
  }
}
