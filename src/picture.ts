/**
 * Saving what the page draws as a picture the reader downloads.
 *
 * The plane is drawn with WebGL into one canvas, and `src/overlay.ts` draws
 * into a second canvas over it, so a picture of what the reader sees is the
 * two canvases stacked in that order.
 *
 * The WebGL context is made without `preserveDrawingBuffer`, so the frame's
 * pixels are gone by the time a click on the button is read. They are read on
 * the frame that drew them instead: the click asks the loop in `src/app.ts`
 * for a frame at every pixel, and that frame calls `savePicture` once it has
 * written both canvases.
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

/** How big a picture is, and which of the layers offered go into it. */
export interface Layout<T> {
  readonly width: number
  readonly height: number
  /** The layers that have pixels in them, in the order they are drawn. */
  readonly layers: readonly T[]
}

/**
 * How big the picture is and which layers go into it.
 *
 * Every layer covers the same part of the page, so the picture is as wide as
 * the widest layer and as tall as the tallest, and each layer is stretched
 * over the whole of it. A layer drawn at fewer pixels than another, which is
 * what a frame drawn at less than every pixel leaves, is stretched up to the
 * picture rather than setting how big the picture is for the rest.
 *
 * A layer of no pixels has nothing in it to draw and is left out. A picture
 * left with no layers at all is one pixel square, since a canvas of no pixels
 * is one a browser refuses to read back.
 */
export const pictureLayout = <T extends Extent>(offered: readonly T[]): Layout<T> => {
  const layers = offered.filter(layer => layer.width > 0 && layer.height > 0)
  return {
    width: Math.max(1, ...layers.map(layer => layer.width)),
    height: Math.max(1, ...layers.map(layer => layer.height)),
    layers,
  }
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
 * Paint every layer over the whole picture, and say how it came out.
 *
 * The canvas is asked for at the size the layout gives, before anything is
 * painted on it, because setting the size of a canvas clears it.
 */
export const paintPicture = <T extends Extent>(
  open: (width: number, height: number) => Brush<T>,
  offered: readonly T[],
): Layout<T> => {
  const layout = pictureLayout(offered)
  const brush = open(layout.width, layout.height)
  for (const layer of layout.layers) {
    brush.drawImage(layer, 0, 0, layout.width, layout.height)
  }
  return layout
}

/**
 * The layers painted into one canvas, or nothing where the browser would not
 * give a 2D context to paint them on.
 */
export const pictureOf = (doc: Document, layers: readonly HTMLCanvasElement[]): HTMLCanvasElement | null => {
  const picture = doc.createElement('canvas')
  const brush = picture.getContext('2d')
  if (!brush) {
    return null
  }
  paintPicture<HTMLCanvasElement>((width, height) => {
    picture.width = width
    picture.height = height
    return brush
  }, layers)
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
export const savePicture = (doc: Document, layers: readonly HTMLCanvasElement[]): void => {
  pictureOf(doc, layers)?.toBlob(blob => {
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
