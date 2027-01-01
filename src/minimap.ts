/**
 * The map in the corner, a disc centred on the viewer and turned to face the
 * way they are looking.
 *
 * It shows the ground around wherever the viewer stands: the sea, the wood,
 * the islands out in the water, the ways across the land, the named places,
 * the fixed things, and the wedge of it the viewer is looking into. The plane has no edge, so the map has no
 * edge either, and how much of it a map holds follows the eye height, which
 * `reachFor` works out, and the zoom the viewer has set.
 *
 * What is ahead is at the top, so the wedge never moves and the mark for
 * north rides around the rim instead. That is the way a map reads while
 * walking, where the question is what is in front rather than what is north.
 *
 * Everything is drawn through a `Pen`, which a test stands in for, and every
 * position passes through `onMap`, so what the map claims can be checked
 * without a canvas.
 */

import { asDegrees, asRadians, type Degrees, degreesOf, radiansOf } from './angle.ts'
import { L } from './camera.ts'
import { cardinal } from './compass.ts'
import { dialAt } from './dial.ts'
import type { Say } from './i18n/say.ts'
import { edgeAt, ISLANDS } from './islands.ts'
import type { Pen } from './overlay.ts'
import { PLACES, regionAt } from './places.ts'
import { frame } from './scales.ts'
import type { Sandbox } from './state.ts'
import { FIXTURES } from './world.ts'

/** The part of a canvas the map draws through. */
export type MapPen = Pen & Pick<CanvasRenderingContext2D, 'arc' | 'closePath'>

/** Where the map is centred, which way it is turned, and how much it covers. */
export interface MapView {
  /** Where the viewer stands, in metres east and north of where they started. */
  readonly x: number
  readonly z: number
  /** The bearing drawn at the top of the map, in degrees clockwise from north. */
  readonly yaw: Degrees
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

/** The closest and furthest the zoom is allowed to take the map. */
export const ZOOM_IN = 4
export const ZOOM_OUT = -4

/**
 * How far the map reaches from the viewer, in metres.
 *
 * It grows with the square root of the eye height, so that walking keeps the
 * painted square and the railway legible while climbing brings the dock, the
 * wood and the line of towers in without the near ground collapsing to a dot.
 * Each step of zoom halves or doubles that.
 */
export const reachFor = (h: number, zoom = 0): number =>
  Math.min(FURTHEST, NEAR + PER_ROOT * Math.sqrt(Math.abs(h))) * 2 ** -clampZoom(zoom)

/** A zoom held to the steps the map can be turned to. */
export const clampZoom = (zoom: number): number => Math.min(ZOOM_IN, Math.max(ZOOM_OUT, Math.round(zoom)))

/** Where a point on the ground falls on the map, in pixels from its top left. */
export const onMap = (view: MapView, x: number, z: number): readonly [number, number] => {
  const k = view.size / (2 * view.reach)
  const turn = radiansOf(view.yaw)
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  const east = x - view.x
  const north = z - view.z
  const mid = view.size / 2
  return [mid + (east * cos - north * sin) * k, mid - (north * cos + east * sin) * k]
}

/** Which point of the ground a pixel of the map falls on, which `onMap` undoes. */
export const offMap = (view: MapView, mx: number, my: number): readonly [number, number] => {
  const k = (2 * view.reach) / view.size
  const mid = view.size / 2
  const across = (mx - mid) * k
  const down = (my - mid) * k
  const turn = radiansOf(view.yaw)
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  return [view.x + across * cos - down * sin, view.z - across * sin - down * cos]
}

/** Whether a point falls inside the map's disc, with `margin` pixels to spare. */
export const onScreen = (view: MapView, x: number, z: number, margin = 0): boolean => {
  const mid = view.size / 2
  const [mx, my] = onMap(view, x, z)
  return Math.hypot(mx - mid, my - mid) <= mid + margin
}

/**
 * Half the angle the frame reaches across the ground, in degrees, which is
 * the width of the map's wedge.
 *
 * Gravity here is uniform and straight down, so a sight line keeps the
 * horizontal direction it left with and its track across the ground is a
 * straight line out from the viewer. The wedge is therefore straight-sided
 * however hard the light falls, and its width is the one thing to get right.
 *
 * That width is not the frame's own half-angle except when looking at the
 * horizon. Tilting the camera away from the horizon swings the corners of
 * the frame further round than its middle, so the ground in view reaches
 * wider, and a camera pointed far enough down sees ground every way at once,
 * which is 180. Under straight light the rays above the horizon reach the
 * sky rather than the ground, so only the part of the frame below it counts,
 * and a camera pointed above the horizon by more than half its field of view
 * shows no ground at all, which is 0.
 */
export const wedgeHalfAngle = (state: Sandbox, aspect: number): Degrees => {
  const up = Math.tan(radiansOf(state.fov) / 2)
  const side = up * aspect
  const pitch = radiansOf(state.pitch)
  // How far up the frame a ray may sit and still reach the ground. Light that
  // falls brings every ray down, so the whole frame counts.
  const top = L(state) > 0 ? up : Math.min(up, -Math.tan(pitch))
  if (top < -up) {
    return asDegrees(0)
  }
  // How far ahead the ray that swings furthest round still points. The frame
  // tilts about the viewer, so that ray sits at whichever end of the frame
  // the tilt carries away from the heading.
  const ahead = Math.cos(pitch) - (Math.sin(pitch) > 0 ? top : -up) * Math.sin(pitch)
  return ahead <= 0 ? asDegrees(180) : degreesOf(asRadians(Math.atan(side / ahead)))
}

/** How wide the view is where the camera has pulled back to parallel, in metres. */
export const bandWidth = (state: Sandbox, aspect: number): number => frame(state) * aspect

/** The colours the map paints the ground with, dimmed from the scene's own. */
export const PAINT = {
  plain: '#6d4540',
  meadow: '#4c6b3f',
  wood: '#2f5733',
  sea: '#11454f',
  rock: '#5d544e',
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
 * A cell takes the cover under its middle, which is why the edges are ragged
 * at the width of a cell rather than smooth.
 *
 * The cells are rows of the drawn map rather than rows of the plane, so that
 * a turned map still fills with upright rectangles; `offMap` is what says
 * which piece of ground each one sits over.
 */
export const runs = (view: MapView): Run[] => {
  const found: Run[] = []
  const cells = Math.max(1, Math.round(view.size / CELL))
  const wide = view.size / cells
  for (let row = 0; row < cells; row++) {
    let cover: Cover | null = null
    let from = 0
    for (let col = 0; col <= cells; col++) {
      const here = col === cells ? null : growth(view, (col + 0.5) * wide, (row + 0.5) * wide)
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

/** What grows under a pixel, or nothing where the ground is bare, paved or wet. */
const growth = (view: MapView, mx: number, my: number): Cover | null => {
  const [x, z] = offMap(view, mx, my)
  const region = regionAt(x, z)
  return region === 'sunsetWood' || region === 'greenMeadows' ? region : null
}

/**
 * Fill the part of the map a world rectangle covers.
 *
 * A turned map draws it as a slanted quadrilateral, which is what projecting
 * all four of its corners gives, rather than as an upright rectangle.
 */
const patch = (
  pen: MapPen,
  view: MapView,
  colour: string,
  west: number,
  east: number,
  south: number,
  north: number,
): void => {
  const corners = [
    onMap(view, west, south),
    onMap(view, east, south),
    onMap(view, east, north),
    onMap(view, west, north),
  ]
  pen.fillStyle = colour
  pen.beginPath()
  pen.moveTo(corners[0][0], corners[0][1])
  for (const [mx, my] of corners.slice(1)) {
    pen.lineTo(mx, my)
  }
  pen.closePath()
  pen.fill()
}

/** A name's box on the map, as left, top, width and height. */
type Box = readonly [number, number, number, number]

/** Whether two boxes share any of the map. */
export const clash = (a: Box, b: Box): boolean =>
  a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]

/**
 * Where a name would sit beside the point it belongs to, or nothing where the
 * disc is too narrow at that height to hold it.
 *
 * The disc narrows towards the top and the bottom, so the room a name has is
 * the width of the chord across it rather than the width of the map.
 */
const nameBox = (pen: MapPen, view: MapView, text: string, mx: number, my: number): Box | null => {
  pen.font = FONT
  const wide = pen.measureText(text).width + 6
  const mid = view.size / 2
  const chord = Math.sqrt(Math.max(0, mid * mid - (my - mid) ** 2)) - 3
  if (wide > 2 * chord) {
    return null
  }
  return [Math.min(Math.max(mid - chord, mx - wide / 2), mid + chord - wide), my - 6, wide, 12]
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
  const mid = size / 2
  const view: MapView = {
    x: state.x,
    z: state.z,
    yaw: state.yaw,
    reach: reachFor(state.h, state.mapZoom),
    size,
  }
  pen.setTransform(on.dpr, 0, 0, on.dpr, 0, 0)
  pen.clearRect(0, 0, size, size)
  pen.save()
  pen.beginPath()
  pen.arc(mid, mid, mid, 0, Math.PI * 2)
  pen.clip()

  pen.fillStyle = PAINT.plain
  pen.fillRect(0, 0, size, size)
  const out = view.reach * 3
  patch(pen, view, PAINT.sea, WATER, view.x + out + WATER, view.z - out, view.z + out)
  drawIslands(pen, view)
  for (const run of runs(view)) {
    pen.fillStyle = run.cover === 'sunsetWood' ? PAINT.wood : PAINT.meadow
    pen.fillRect(run.x, run.y, run.w + 0.5, run.h + 0.5)
  }

  // The ways across the land, as the ground shader paints them.
  patch(pen, view, PAINT.rail, -7.7, -4.3, view.z - out, view.z + out)
  patch(pen, view, PAINT.paved, 35.8, 44.2, view.z - out, view.z + out)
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
  drawEdge(pen, marks)
  pen.restore()
  drawRim(pen, size)
}

/** How many corners an island's outline is drawn with. */
const OUTLINE = 28

/**
 * Draw the islands the map reaches, as the land each of them is.
 *
 * The outline is read from `edgeAt`, which is the waterline the island's own
 * mesh is built to, so the map draws land exactly where there is land to stand
 * on. Each is one colour: the green of a wood where it carries one, and bare
 * rock where it does not.
 */
const drawIslands = (pen: MapPen, view: MapView): void => {
  for (const isle of ISLANDS) {
    const across = (isle.r * view.size) / (2 * view.reach)
    if (!onScreen(view, isle.x, isle.z, 1.2 * across)) {
      continue
    }
    pen.fillStyle = isle.wood === null ? PAINT.rock : PAINT.wood
    pen.beginPath()
    for (let corner = 0; corner < OUTLINE; corner++) {
      const way = (2 * Math.PI * corner) / OUTLINE
      const edge = edgeAt(isle, way)
      const [mx, my] = onMap(view, isle.x + edge * Math.sin(way), isle.z + edge * Math.cos(way))
      if (corner === 0) {
        pen.moveTo(mx, my)
      } else {
        pen.lineTo(mx, my)
      }
    }
    pen.closePath()
    pen.fill()
  }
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
 * Pick out what the viewer is looking into, which the map draws straight up.
 *
 * With the camera at the eye that is a wedge, which is what a field of view
 * covers. Pulled all the way back to parallel there is no point to spread
 * from, so it is a band as wide as the frame instead.
 */
const drawWedge = (pen: MapPen, state: Sandbox, on: MapFrame, view: MapView): void => {
  const mid = view.size / 2
  const far = view.size * 1.5
  pen.fillStyle = 'rgb(255 255 255/.17)'
  if (state.b === 1) {
    if (L(state) === 0 && state.pitch > 0) {
      // Every ray of a parallel frame runs along the view axis, so one aimed
      // above the horizon under straight light reaches the sky rather than
      // the ground and leaves no band to draw.
      return
    }
    const half = ((bandWidth(state, on.aspect) / 2) * view.size) / (2 * view.reach)
    if (half < 1) {
      // A frame a metre or two tall is thinner than the map can draw, so what
      // is left of the band is the line of sight down the middle of it.
      pen.strokeStyle = 'rgb(255 255 255/.5)'
      pen.lineWidth = 1.2
      pen.beginPath()
      pen.moveTo(mid, mid)
      pen.lineTo(mid, mid - far)
      pen.stroke()
      return
    }
    pen.beginPath()
    pen.moveTo(mid - half, mid)
    pen.lineTo(mid + half, mid)
    pen.lineTo(mid + half, mid - far)
    pen.lineTo(mid - half, mid - far)
  } else {
    // The canvas measures its angles from east, and the map draws ahead up.
    const half = radiansOf(wedgeHalfAngle(state, on.aspect))
    if (half === 0) {
      return
    }
    pen.beginPath()
    pen.moveTo(mid, mid)
    pen.arc(mid, mid, far, -Math.PI / 2 - half, -Math.PI / 2 + half)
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
    if (box && taken.every(other => !clash(other, box))) {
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

/** How far in from the rim the mark for north rides, in pixels. */
const RIM = 9

/** Where the mark for north sits, as the map is turned away from it. */
export const northAt = (size: number, yaw: Degrees): readonly [number, number] => dialAt(size, RIM, asDegrees(0), yaw)

/**
 * How far from the middle a caption of that width can sit, in pixels, or
 * `null` where the disc is too narrow to hold it anywhere.
 *
 * The disc narrows away from its middle, so a caption pushed as far out as
 * `want` is pulled back in until the chord across the disc holds it. The
 * chord is measured against a rim drawn in by `EDGE`, which leaves room for
 * the half of the line that falls below the chord.
 */
const capAt = (mid: number, wide: number, want: number): number | null => {
  const room = mid - EDGE
  return wide / 2 > room ? null : Math.min(want, Math.sqrt(room * room - (wide / 2) ** 2))
}

/** How far in from the rim the chord for a caption is measured, in pixels. */
const EDGE = 8

/** How far in from the rim a caption is kept, in pixels. */
const INSET = 12

/**
 * The marks over the ground: which way is north, which way the viewer faces,
 * and what they are standing in.
 *
 * The map is turned to face the way the viewer is looking, so the mark for
 * north rides the rim and the word for the way they face sits at the top,
 * where the ground they are looking at is. The word for the way they face is
 * held well inside the rim so that the mark for north can pass over the top
 * without landing on it.
 */
const edgeMarks = (pen: MapPen, say: Say, state: Sandbox, size: number): readonly Mark[] => {
  pen.font = FONT
  const mid = size / 2
  const wide = (text: string): number => pen.measureText(text).width
  const north = say.compassMark.north
  const [nx, ny] = northAt(size, state.yaw)
  const facing = say.compass[cardinal(state.yaw)]
  const here = say.region[regionAt(state.x, state.z)]
  const down = capAt(mid, wide(here), mid - INSET)
  const up = capAt(mid, wide(facing), mid - 2 * RIM - INSET)
  const at: readonly (readonly [string, number, number] | null)[] = [
    [north, nx - wide(north) / 2, ny - 6],
    up === null ? null : [facing, (size - wide(facing)) / 2, mid - up - 6],
    down === null ? null : [here, (size - wide(here)) / 2, mid + down - 6],
  ]
  return at.filter(mark => mark !== null).map(([text, x, y]) => ({ text, box: [x - 2, y - 1, wide(text) + 4, 14] }))
}

/** One of the marks over the ground, with the room it takes. */
interface Mark {
  readonly text: string
  readonly box: Box
}

/** Write the marks over the ground. */
const drawEdge = (pen: MapPen, marks: readonly Mark[]): void => {
  pen.font = FONT
  pen.textAlign = 'left'
  pen.textBaseline = 'top'
  pen.strokeStyle = 'rgb(42 22 54/.85)'
  pen.lineWidth = 2.5
  pen.lineJoin = 'round'
  for (const mark of marks) {
    // Each mark is outlined rather than boxed, so that none of them hides the
    // ground the way a name's backing does.
    pen.strokeText(mark.text, mark.box[0] + 2, mark.box[1] + 1)
  }
  pen.fillStyle = '#fff6f1'
  for (const mark of marks) {
    pen.fillText(mark.text, mark.box[0] + 2, mark.box[1] + 1)
  }
}

/** Draw the rim, which is what makes the map read as a disc rather than a hole. */
const drawRim = (pen: MapPen, size: number): void => {
  const mid = size / 2
  pen.strokeStyle = 'rgb(255 255 255/.22)'
  pen.lineWidth = 1
  pen.beginPath()
  pen.arc(mid, mid, mid - 0.5, 0, Math.PI * 2)
  pen.stroke()
}
