/**
 * Saving what the page draws as a picture the reader downloads.
 *
 * The page draws on more than one canvas: the plane with WebGL on the frame,
 * `src/overlay.ts` on a canvas over the whole of it, and `src/minimap.ts` on
 * one in a corner of it. A picture of what the reader sees is those canvases
 * painted in that order, each landing on the pixels it covers on screen.
 *
 * The WebGL context is made without `preserveDrawingBuffer`, so the frame's
 * pixels are gone by the time a click on the button is read. They are read on
 * the frame that drew them instead: the click asks the loop in `src/app.ts`
 * for a frame at every pixel, and that frame calls `savePicture` once it has
 * written every canvas.
 */

/**
 * What the saved file is called.
 *
 * It says what the picture is of and nothing else. A name carrying the date
 * would have to pick a way of writing one, which differs between languages,
 * and a reader who saves two pictures is given the browser's own numbering
 * either way.
 */
export const PICTURE_NAME = 'infinite-plane-sandbox.png'

/** A canvas the picture is made of, as the size the picture needs of it. */
export interface Extent {
  readonly width: number
  readonly height: number
}

/** A rectangle on the frame in CSS pixels, as left, top, width and height. */
export type Box = readonly [number, number, number, number]

/** What goes into a picture: a canvas, and where on the frame it is drawn. */
export interface Layer<T> {
  readonly of: T
  /** Where it sits on the frame, or nothing where it covers the whole frame. */
  readonly at: Box | null
}

/** One layer as the picture holds it, in the picture's own pixels. */
export interface Placed<T> {
  readonly of: T
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** How big a picture is, and where each of the layers offered goes in it. */
export interface Layout<T> {
  readonly width: number
  readonly height: number
  /** The layers that have pixels to paint, in the order they are painted. */
  readonly layers: readonly Placed<T>[]
}

/** The part of an element the picture measures, which a test hands in its own of. */
export interface Measured {
  getBoundingClientRect(): {
    readonly left: number
    readonly top: number
    readonly width: number
    readonly height: number
  }
}

/**
 * Where a part of the page sits on the frame, in CSS pixels.
 *
 * A part the page is not showing, such as the map while it is folded away,
 * measures as nothing, which is what leaves it out of the picture.
 */
export const boxOn = (frame: Measured, part: Measured): Box => {
  const over = part.getBoundingClientRect()
  const under = frame.getBoundingClientRect()
  return [over.left - under.left, over.top - under.top, over.width, over.height]
}

/**
 * How big the picture is and where each layer goes in it.
 *
 * A layer covering the frame is painted over the whole picture, and the
 * picture is as wide as the widest of those layers and as tall as the tallest.
 * A layer drawn at fewer pixels than another, which is what a frame drawn at
 * less than every pixel leaves, is stretched up to the picture rather than
 * setting how big the picture is for the rest.
 *
 * A layer with a box of its own is placed where that box sits on the frame,
 * scaled by as many pixels of the picture as the frame holds for one CSS
 * pixel, so that it lands on the pixels it covers on screen rather than being
 * stretched over them. Each of its edges is rounded, rather than its left edge and its width,
 * because a browser measures a box in fractions of a CSS pixel and it is the
 * edges that have to meet what is under them.
 *
 * A layer with no pixels to paint, in its canvas or in its box, is left out. A
 * picture left with nothing covering the frame is one pixel square, since a
 * canvas of no pixels is one a browser refuses to read back.
 */
export const pictureLayout = <T extends Extent>(frame: Extent, layers: readonly Layer<T>[]): Layout<T> => {
  const covering = layers.filter(layer => layer.at === null).map(layer => layer.of)
  const width = Math.max(1, ...covering.map(layer => layer.width))
  const height = Math.max(1, ...covering.map(layer => layer.height))
  // A frame of no size is one the page is not showing, and a scale of one
  // leaves the boxes where they are rather than making them nothing at all.
  const across = frame.width > 0 ? width / frame.width : 1
  const down = frame.height > 0 ? height / frame.height : 1
  const placed: Placed<T>[] = []
  for (const { of, at } of layers) {
    if (of.width <= 0 || of.height <= 0) {
      continue
    }
    if (at === null) {
      placed.push({ of, x: 0, y: 0, width, height })
      continue
    }
    const x = Math.round(at[0] * across)
    const y = Math.round(at[1] * down)
    const box: Placed<T> = {
      of,
      x,
      y,
      width: Math.round((at[0] + at[2]) * across) - x,
      height: Math.round((at[1] + at[3]) * down) - y,
    }
    if (box.width > 0 && box.height > 0) {
      placed.push(box)
    }
  }
  return { width, height, layers: placed }
}

/**
 * The part of a 2D canvas a picture is painted through.
 *
 * A `CanvasRenderingContext2D` is one of these, and so is a double a test
 * hands in to watch what was painted.
 */
export interface Brush<T> {
  drawImage(layer: T, x: number, y: number, width: number, height: number): void
}

/**
 * Paint every layer where the layout puts it, and say how it came out.
 *
 * The canvas is asked for at the size the layout gives, before anything is
 * painted on it, because setting the size of a canvas clears it.
 */
export const paintPicture = <T extends Extent>(
  open: (width: number, height: number) => Brush<T>,
  frame: Extent,
  layers: readonly Layer<T>[],
): Layout<T> => {
  const layout = pictureLayout(frame, layers)
  const brush = open(layout.width, layout.height)
  for (const placed of layout.layers) {
    brush.drawImage(placed.of, placed.x, placed.y, placed.width, placed.height)
  }
  return layout
}

/**
 * The layers painted into one canvas, or nothing where the browser would not
 * give a 2D context to paint them on.
 */
export const pictureOf = (
  doc: Document,
  frame: Extent,
  layers: readonly Layer<HTMLCanvasElement>[],
): HTMLCanvasElement | null => {
  const picture = doc.createElement('canvas')
  const brush = picture.getContext('2d')
  if (!brush) {
    return null
  }
  paintPicture<HTMLCanvasElement>(
    (width, height) => {
      picture.width = width
      picture.height = height
      return brush
    },
    frame,
    layers,
  )
  return picture
}

/**
 * A link that saves what is at that address under that name.
 *
 * `download` is what makes a browser save the file rather than open it, and
 * what it carries is the name the file is saved under. The link is never put
 * on the page: a browser saves the file from a link the page is only holding.
 */
export const downloadLink = (doc: Document, href: string, name: string): HTMLAnchorElement => {
  const link = doc.createElement('a')
  link.href = href
  link.download = name
  return link
}

/**
 * How long the browser is given to fetch the picture before its address stops
 * answering, in ms.
 *
 * An address made by `createObjectURL` holds the picture in memory until it is
 * revoked, and a browser fetches it after the click returns rather than during
 * it, so revoking as soon as the link is clicked can leave the reader with an
 * empty file.
 */
const FETCH_WITHIN = 60000

/**
 * Save a picture of the frame as it has just been drawn.
 *
 * It has to be called on the frame that drew the pixels, since nothing keeps
 * the drawing buffer once the frame is shown.
 */
export const savePicture = (doc: Document, frame: Extent, layers: readonly Layer<HTMLCanvasElement>[]): void => {
  pictureOf(doc, frame, layers)?.toBlob(blob => {
    if (!blob) {
      return
    }
    const href = URL.createObjectURL(blob)
    downloadLink(doc, href, PICTURE_NAME).click()
    setTimeout(() => {
      URL.revokeObjectURL(href)
    }, FETCH_WITHIN)
  }, 'image/png')
}

/**
 * Wire the button that saves a picture.
 *
 * The button holds no state of its own: it does not toggle, nothing about it
 * is kept between visits, and a link carries no trace of it.
 */
export const bindPicture = (button: HTMLButtonElement, ask: () => void): void => {
  button.addEventListener('click', ask)
}
