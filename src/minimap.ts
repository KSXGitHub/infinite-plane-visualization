/**
 * The map in the corner, centred on the viewer and drawn north up.
 *
 * It shows a square of the plane around wherever the viewer stands: the sea,
 * the wood, the ways across the land, the named places, the fixed things, and
 * the wedge of it the viewer is looking into. The plane has no edge, so the
 * map has no edge either, and how much of it a map holds follows the eye
 * height, which `reachFor` works out.
 *
 * Everything is drawn through a `Pen`, which a test stands in for, and every
 * position passes through `onMap`, so what the map claims can be checked
 * without a canvas.
 */

import { cardinal } from './compass.ts'
import { RADIANS } from './constants.ts'
import type { Say } from './i18n/say.ts'
import type { Pen } from './overlay.ts'
import { PLACES, regionAt } from './places.ts'
import { frame } from './scales.ts'
import type { Sandbox } from './state.ts'
import { FIXTURES } from './world.ts'

/** The part of a canvas the map draws through. */
export type MapPen = Pen & Pick<CanvasRenderingContext2D, 'arc' | 'closePath'>

/** Where the map is centred and how much of the plane it covers. */
export interface MapView {
  /** Where the viewer stands, in metres east and north of where they started. */
  readonly x: number
  readonly z: number
  /** How far the map reaches from its middle, in metres. */
  readonly reach: number
  /** How wide the map is drawn, in CSS pixels. */
  readonly size: number
}

/** How far the map reaches from the viewer standing on the ground, in metres. */
const NEAR = 120

/** How much further it reaches for each square root of a metre climbed. */
const PER_ROOT = 60

/** The furthest the map ever reaches, in metres, which is a quarter of Earth. */
const FURTHEST = 1e7

/**
 * How far the map reaches from the viewer, in metres.
 *
 * It grows with the square root of the eye height, so that walking keeps the
 * painted square and the railway legible while climbing brings the dock, the
 * wood and the line of towers in without the near ground collapsing to a dot.
 */
export const reachFor = (h: number): number => Math.min(FURTHEST, NEAR + PER_ROOT * Math.sqrt(Math.abs(h)))

/** Where a point on the ground falls on the map, in pixels from its top left. */
export const onMap = (view: MapView, x: number, z: number): readonly [number, number] => {
  const k = view.size / (2 * view.reach)
  return [view.size / 2 + (x - view.x) * k, view.size / 2 - (z - view.z) * k]
}

/** Whether a point is inside the map's square, with `margin` pixels to spare. */
export const onScreen = (view: MapView, x: number, z: number, margin = 0): boolean => {
  const [mx, my] = onMap(view, x, z)
  return mx >= -margin && my >= -margin && mx <= view.size + margin && my <= view.size + margin
}

/**
 * Half the angle the viewer sees across the frame, in degrees.
 *
 * The sandbox states a field of view up the frame, so the width it covers
 * depends on how wide the frame is drawn.
 */
export const halfAngle = (state: Sandbox, aspect: number): number =>
  Math.atan(Math.tan((state.fov * RADIANS) / 2) * aspect) / RADIANS

/** How wide the view is where the camera has pulled back to parallel, in metres. */
export const bandWidth = (state: Sandbox, aspect: number): number => frame(state) * aspect

/** The colours the map paints the ground with, dimmed from the scene's own. */
const PAINT = {
  plain: '#6d4540',
  meadow: '#4c6b3f',
  wood: '#2f5733',
  sea: '#11454f',
  paved: '#9a8f96',
  rail: '#7a5560',
} as const

/** Where the water starts, in metres east. */
const WATER = 80

/** The font the map writes its names in. */
const FONT = '500 10px Rubik, system-ui, sans-serif'

/** How wide one sampled cell of ground is drawn, in CSS pixels. */
const CELL = 4

/** The ground cover the map paints by sampling, rather than by rectangle. */
type Cover = 'sunsetWood' | 'greenMeadows'

/** One stretch of a row of cells that all grow the same thing. */
export interface Run {
  readonly cover: Cover
  /** The pixels of the map it covers. */
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/**
 * Where the map has wood and meadow on it.
 *
 * Both are worked out by noise rather than by outline, so the map asks the
 * ground itself, cell by cell, through the same `regionAt` its caption reads.
 * A cell takes the cover at its middle, which is why the edges are ragged at
 * the width of a cell rather than smooth.
 */
export const runs = (view: MapView): Run[] => {
  const found: Run[] = []
  const cells = Math.max(1, Math.round(view.size / CELL))
  const wide = view.size / cells
  const metres = (2 * view.reach) / cells
  for (let row = 0; row < cells; row++) {
    const z = view.z + view.reach - (row + 0.5) * metres
    let cover: Cover | null = null
    let from = 0
    for (let col = 0; col <= cells; col++) {
      const here = col === cells ? null : growth(view.x - view.reach + (col + 0.5) * metres, z)
      if (here !== cover) {
        if (cover) {
          found.push({ cover, x: from * wide, y: row * wide, w: (col - from) * wide, h: wide })
        }
        cover = here
        from = col
      }
    }
  }
  return found
}

/** What grows at a point, or nothing where the ground is bare, paved or wet. */
const growth = (x: number, z: number): Cover | null => {
  const region = regionAt(x, z)
  return region === 'sunsetWood' || region === 'greenMeadows' ? region : null
}

/** Fill the part of the map a world rectangle covers. */
const patch = (
  pen: MapPen,
  view: MapView,
  colour: string,
  west: number,
  east: number,
  south: number,
  north: number,
  round = 0,
): void => {
  const [x0, y1] = onMap(view, west, south)
  const [x1, y0] = onMap(view, east, north)
  pen.fillStyle = colour
  pen.beginPath()
  pen.roundRect(x0, y0, x1 - x0, y1 - y0, round)
  pen.fill()
}

/** A name's box on the map, as left, top, width and height. */
type Box = readonly [number, number, number, number]

/** Whether two boxes share any of the map. */
export const clash = (a: Box, b: Box): boolean =>
  a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]

/** Where a name would sit beside the point it belongs to, kept inside the map. */
const nameBox = (pen: MapPen, view: MapView, text: string, mx: number, my: number): Box => {
  pen.font = FONT
  const wide = pen.measureText(text).width + 6
  return [Math.min(Math.max(2, mx - wide / 2), view.size - wide - 2), my - 6, wide, 12]
}

/** Write a name in the box worked out for it. */
const write = (pen: MapPen, text: string, box: Box): void => {
  pen.fillStyle = 'rgb(42 22 54/.72)'
  pen.beginPath()
  pen.roundRect(box[0], box[1], box[2], box[3], 3)
  pen.fill()
  pen.fillStyle = '#fff6f1'
  pen.textAlign = 'left'
  pen.textBaseline = 'middle'
  pen.fillText(text, box[0] + 3, box[1] + box[3] / 2)
}

/** How the map is asked to draw itself. */
export interface MapFrame {
  /** How wide the map is drawn, in CSS pixels. */
  readonly size: number
  /** How wide the frame is drawn, as a multiple of its height. */
  readonly aspect: number
  /** How many device pixels one CSS pixel is. */
  readonly dpr: number
}

/**
 * Draw the whole map.
 *
 * Nothing is read back from the canvas, so the same call with the same
 * sandbox always draws the same map.
 */
export const drawMinimap = (pen: MapPen, say: Say, state: Sandbox, on: MapFrame): void => {
  const { size } = on
  const view: MapView = { x: state.x, z: state.z, reach: reachFor(state.h), size }
  pen.setTransform(on.dpr, 0, 0, on.dpr, 0, 0)
  pen.clearRect(0, 0, size, size)
  pen.save()
  pen.beginPath()
  pen.rect(0, 0, size, size)
  pen.clip()

  pen.fillStyle = PAINT.plain
  pen.fillRect(0, 0, size, size)
  patch(pen, view, PAINT.sea, WATER, view.x + view.reach * 2, view.z - view.reach * 2, view.z + view.reach * 2)
  for (const run of runs(view)) {
    pen.fillStyle = run.cover === 'sunsetWood' ? PAINT.wood : PAINT.meadow
    pen.fillRect(run.x, run.y, run.w + 0.5, run.h + 0.5)
  }

  // The ways across the land, as the ground shader paints them.
  patch(pen, view, PAINT.rail, -7.7, -4.3, view.z - view.reach * 2, view.z + view.reach * 2)
  patch(pen, view, PAINT.paved, 35.8, 44.2, view.z - view.reach * 2, view.z + view.reach * 2)
  patch(pen, view, PAINT.paved, 46, 74, 110, 174)
  patch(pen, view, PAINT.paved, 44, 72, 136.6, 143.4)
  patch(pen, view, PAINT.paved, 70, 236, 134, 146)

  const marks = edgeMarks(pen, say, state, size)
  drawFixtures(pen, view)
  drawWedge(pen, state, on, view)
  drawPlaces(
    pen,
    say,
    view,
    marks.map(mark => mark.box),
  )
  drawViewer(pen, size)
  pen.restore()
  drawEdge(pen, marks)
}

/** Draw every fixed thing the map reaches, as a dot each. */
const drawFixtures = (pen: MapPen, view: MapView): void => {
  pen.fillStyle = '#dccbe2'
  for (const fixture of FIXTURES) {
    if (!onScreen(view, fixture.x, fixture.z)) {
      continue
    }
    const [mx, my] = onMap(view, fixture.x, fixture.z)
    pen.beginPath()
    pen.arc(mx, my, 1.6, 0, Math.PI * 2)
    pen.fill()
  }
}

/**
 * Pick out what the viewer is looking into.
 *
 * With the camera at the eye that is a wedge, which is what a field of view
 * covers. Pulled all the way back to parallel there is no point to spread
 * from, so it is a band as wide as the frame instead.
 */
const drawWedge = (pen: MapPen, state: Sandbox, on: MapFrame, view: MapView): void => {
  const mid = view.size / 2
  const far = view.size * 1.5
  const yaw = state.yaw * RADIANS
  const along = [Math.sin(yaw) * far, -Math.cos(yaw) * far] as const
  pen.fillStyle = 'rgb(255 255 255/.17)'
  if (state.b === 1) {
    const half = ((bandWidth(state, on.aspect) / 2) * view.size) / (2 * view.reach)
    if (half < 1) {
      // A frame a metre or two tall is thinner than the map can draw, so what
      // is left of the band is the line of sight down the middle of it.
      pen.strokeStyle = 'rgb(255 255 255/.5)'
      pen.lineWidth = 1.2
      pen.beginPath()
      pen.moveTo(mid, mid)
      pen.lineTo(mid + along[0], mid + along[1])
      pen.stroke()
      return
    }
    const across = [Math.cos(yaw) * half, Math.sin(yaw) * half] as const
    pen.beginPath()
    pen.moveTo(mid - across[0], mid - across[1])
    pen.lineTo(mid + across[0], mid + across[1])
    pen.lineTo(mid + across[0] + along[0], mid + across[1] + along[1])
    pen.lineTo(mid - across[0] + along[0], mid - across[1] + along[1])
  } else {
    // The canvas measures its angles from east, the sandbox its yaw from north.
    const half = halfAngle(state, on.aspect) * RADIANS
    const from = yaw - Math.PI / 2 - half
    pen.beginPath()
    pen.moveTo(mid, mid)
    pen.arc(mid, mid, far, from, from + 2 * half)
  }
  pen.closePath()
  pen.fill()
}

/**
 * Draw every named place the map reaches, with its name beside it.
 *
 * The nearest place is written first, and a name that would land on one
 * already written is left off, so a crowded corner of the plane reads as the
 * few places nearest the viewer rather than as a stack of names.
 */
const drawPlaces = (pen: MapPen, say: Say, view: MapView, reserved: readonly Box[]): void => {
  const mid = view.size / 2
  const near = PLACES.filter(place => onScreen(view, place.x, place.z, -14))
    .map(place => ({ place, at: onMap(view, place.x, place.z) }))
    .sort((a, b) => Math.hypot(a.at[0] - mid, a.at[1] - mid) - Math.hypot(b.at[0] - mid, b.at[1] - mid))
  const taken: Box[] = [...reserved]
  for (const { place, at } of near) {
    pen.fillStyle = place.kind === 'start' ? '#ff9583' : '#fff6f1'
    pen.beginPath()
    pen.arc(at[0], at[1], place.kind === 'building' ? 2 : 2.8, 0, Math.PI * 2)
    pen.fill()
    const box = nameBox(pen, view, say.place[place.key], at[0], at[1] - 9)
    if (taken.every(other => !clash(other, box))) {
      write(pen, say.place[place.key], box)
      taken.push(box)
    }
  }
}

/** Draw the viewer, who is always at the middle. */
const drawViewer = (pen: MapPen, size: number): void => {
  const mid = size / 2
  pen.fillStyle = '#ff9583'
  pen.beginPath()
  pen.arc(mid, mid, 3.2, 0, Math.PI * 2)
  pen.fill()
  pen.strokeStyle = '#2a1636'
  pen.lineWidth = 1.2
  pen.stroke()
}

/**
 * The marks around the ground: which way is north, what the viewer is
 * standing in, and which way they face.
 *
 * North is up, so the mark at the top edge says which way that is without
 * the map having to turn.
 */
const edgeMarks = (pen: MapPen, say: Say, state: Sandbox, size: number): readonly Mark[] => {
  pen.font = FONT
  const wide = (text: string): number => pen.measureText(text).width
  const north = say.compassMark.north
  const here = say.region[regionAt(state.x, state.z)]
  const facing = say.compass[cardinal(state.yaw)]
  const at: readonly (readonly [string, number, number])[] = [
    [north, (size - wide(north)) / 2, 3],
    [here, 4, size - 15],
    [facing, size - 4 - wide(facing), size - 15],
  ]
  return at.map(([text, x, y]) => ({ text, box: [x - 2, y - 1, wide(text) + 4, 14] }))
}

/** One of the marks around the ground, with the room it takes. */
interface Mark {
  readonly text: string
  readonly box: Box
}

/** Write the marks around the ground. */
const drawEdge = (pen: MapPen, marks: readonly Mark[]): void => {
  pen.font = FONT
  pen.fillStyle = '#fff6f1'
  pen.textAlign = 'left'
  pen.textBaseline = 'top'
  for (const mark of marks) {
    pen.fillText(mark.text, mark.box[0] + 2, mark.box[1] + 1)
  }
}
