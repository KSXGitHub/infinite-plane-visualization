/**
 * What is drawn over the frame in 2D: the eye-level line, the painted square's
 * outline, the crosshair, the pane labels, and the names of the sky.
 *
 * The square's outline is drawn as 24 straight pieces a side rather than as
 * four lines, because under falling light or on the round Earth each side is a
 * curve and four lines would cut across it.
 */

import { dist } from './words.ts'
import type { View } from './camera.ts'
import type { Say } from './i18n/say.ts'
import { project } from './projection.ts'
import type { Frame } from './math.ts'
import type { Sandbox } from './state.ts'
import { SQUARE_CORNERS } from './world.ts'
import type { Label } from './sky/bodies.ts'

/** A rectangle a name is kept clear of, as left, top, width and height. */
type Box = readonly [number, number, number, number]

/**
 * The part of a 2D canvas the overlay draws through.
 *
 * A `CanvasRenderingContext2D` is one of these, and so is a double a test
 * hands in to watch what was drawn. `measureText` is narrowed to the width,
 * which is all the overlay reads of it.
 */
export type Pen = Pick<
  CanvasRenderingContext2D,
  | 'beginPath'
  | 'clearRect'
  | 'clip'
  | 'fill'
  | 'fillRect'
  | 'fillStyle'
  | 'fillText'
  | 'font'
  | 'lineJoin'
  | 'lineTo'
  | 'lineWidth'
  | 'moveTo'
  | 'rect'
  | 'restore'
  | 'roundRect'
  | 'save'
  | 'setLineDash'
  | 'setTransform'
  | 'stroke'
  | 'strokeStyle'
  | 'strokeText'
  | 'textAlign'
  | 'textBaseline'
> & { measureText(text: string): { readonly width: number } }

/** Where the page's own furniture sits, in CSS pixels. */
export interface Chrome {
  /** How tall the readout under the frame is. */
  readonly readHeight: number
  /** The tour card, which a name or a label is never drawn over. */
  readonly card: Box
}

/** How many straight pieces each side of the painted square is drawn as. */
const PIECES = 24

/** How many names are drawn at most, brightest first. */
const NAMES = 26

const FONT = '500 13px Rubik,sans-serif'

/** Draw one rounded label. */
export const tag = (cx: Pen, s: string, x: number, y: number, align: 'left' | 'center' | 'right' = 'left'): void => {
  cx.font = FONT
  const w = cx.measureText(s).width + 12
  const at = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x
  cx.fillStyle = 'rgb(42 22 54/.85)'
  cx.beginPath()
  cx.roundRect(at, y - 11, w, 22, 5)
  cx.fill()
  cx.fillStyle = '#fff6f1'
  cx.textBaseline = 'middle'
  cx.textAlign = 'left'
  cx.fillText(s, at + 6, y + 0.5)
}

/**
 * Draw the overlay, and give back the painted square's corners.
 *
 * The corners come from the leftmost pane, which is the one the readout
 * describes. `W` and `H` are the canvas in CSS pixels and `dpr` how many
 * device pixels each of those is.
 */
export const drawOverlay = (
  cx: Pen,
  say: Say,
  state: Sandbox,
  view: View,
  W: number,
  H: number,
  dpr: number,
  chrome: Chrome,
): (Frame | null)[] => {
  cx.setTransform(dpr, 0, 0, dpr, 0, 0)
  cx.clearRect(0, 0, W, H)
  const panes: (readonly [x0: number, w: number, ball: number])[] =
    state.world === 2
      ? [
          [0, W / 2, 0],
          [W / 2, W / 2, 1],
        ]
      : [[0, W, state.world]]
  let corner: (Frame | null)[] | null = null
  const low = H - chrome.readHeight
  const cardR = chrome.card[0] + chrome.card[2]
  const cardB = chrome.card[1] + chrome.card[3]
  for (const [x0, w, world] of panes) {
    const ball = world === 1
    const sx = (a: number): number => x0 + w / 2 + (a * H) / 2
    const sy = (a: number): number => H / 2 - (a * H) / 2
    cx.save()
    cx.beginPath()
    cx.rect(x0, 0, w, H)
    cx.clip()
    if (state.eye && view.k && view.u[1] > 1e-6) {
      const y = sy(-view.f[1] / (view.k * view.u[1] * view.half))
      if (y > 0 && y < H) {
        cx.setLineDash([7, 7])
        cx.lineWidth = 1.5
        cx.strokeStyle = '#fff'
        cx.beginPath()
        cx.moveTo(x0, y)
        cx.lineTo(x0 + w, y)
        cx.stroke()
        cx.setLineDash([])
        const ly = y - 15
        if (!(ly < cardB + 12 && x0 + w - 90 < cardR)) {
          tag(cx, say.ui.eyeLevelTag, x0 + w - 10, ly, 'right')
        }
      }
    }
    const c = SQUARE_CORNERS.map(p => project(state, view, [p[0] - state.x, 0, p[1] - state.z], ball))
    corner ||= c
    if (state.sq) {
      cx.lineWidth = 2.5
      cx.strokeStyle = '#2a1636'
      cx.lineJoin = 'round'
      cx.beginPath()
      let on = false
      for (let i = 0; i < 4; i++) {
        const a = SQUARE_CORNERS[i]
        const b = SQUARE_CORNERS[(i + 1) % 4]
        for (let j = 0; j <= PIECES; j++) {
          const t = j / PIECES
          const p = project(
            state,
            view,
            [a[0] + (b[0] - a[0]) * t - state.x, 0, a[1] + (b[1] - a[1]) * t - state.z],
            ball,
          )
          if (!p || Math.abs(p[0]) > 50 || Math.abs(p[1]) > 50) {
            on = false
            continue
          }
          if (on) {
            cx.lineTo(sx(p[0]), sy(p[1]))
          } else {
            cx.moveTo(sx(p[0]), sy(p[1]))
          }
          on = true
        }
      }
      cx.stroke()
    }
    cx.strokeStyle = '#fff'
    cx.lineWidth = 2
    cx.beginPath()
    const X = x0 + w / 2
    const Y = H / 2
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      cx.moveTo(X + a * 5, Y + b * 5)
      cx.lineTo(X + a * 12, Y + b * 12)
    }
    cx.stroke()
    if (state.world === 2) {
      // The sphere of view sits over the right pane, so its label moves up.
      const lift = state.ball && !ball && w < 460 ? 205 : 22
      tag(cx, ball ? say.ui.earthTag : say.ui.planeTag, x0 + w / 2, low - lift, 'center')
    }
    cx.restore()
  }
  if (state.world === 2) {
    cx.fillStyle = '#fff6f1'
    cx.fillRect(W / 2 - 1.5, 0, 3, low)
  }
  return corner ?? []
}

/**
 * Draw the names of the sky, brightest first, skipping any that would overlap.
 *
 * Each name is tried in four places around its body, and dropped where none of
 * them is clear of the pane's edges, the tour card and the names already
 * drawn.
 */
export const drawNames = (
  cx: Pen,
  say: Say,
  state: Sandbox,
  list: readonly Label[],
  x0: number,
  w: number,
  H: number,
  end: number,
  card: Box,
): void => {
  cx.save()
  cx.beginPath()
  cx.rect(x0, 0, w, H)
  cx.clip()
  cx.font = FONT
  cx.textAlign = 'left'
  cx.textBaseline = 'middle'
  cx.lineJoin = 'round'
  const used: Box[] = [[card[0] - 4, card[1] - 4, card[2] + 8, card[3] + 8]]
  let n = 0
  for (const l of [...list].sort((a, b) => a.m - b.m)) {
    if (n >= NAMES) {
      break
    }
    const X0 = x0 + w / 2 + l.X
    const Y0 = H / 2 - l.Y
    const away = dist(say, Math.hypot(l.x - state.x, l.y - (state.b ? 0 : state.h), l.z - state.z)).replace(
      say.unit.lightYear,
      say.unit.lightYearShort,
    )
    const t = say.readout.skyName(l.name, away)
    const width = cx.measureText(t).width
    const at = (
      [
        [X0 + l.R + 6, Y0],
        [X0 - l.R - 6 - width, Y0],
        [X0 - width / 2, Y0 - l.R - 13],
        [X0 - width / 2, Y0 + l.R + 13],
      ] as const
    ).find(
      ([X, Y]) =>
        !(
          X < x0 ||
          X + width > x0 + w ||
          Y < 8 ||
          Y > end - 8 ||
          used.some(u => X < u[0] + u[2] && X + width > u[0] && Y - 9 < u[1] + u[3] && Y + 9 > u[1])
        ),
    )
    if (!at) {
      continue
    }
    const [X, Y] = at
    used.push([X, Y - 9, width, 18])
    n++
    cx.lineWidth = 4
    cx.strokeStyle = 'rgb(30 16 44/.85)'
    cx.strokeText(t, X, Y)
    cx.fillStyle = '#fff6f1'
    cx.fillText(t, X, Y)
  }
  cx.restore()
}
