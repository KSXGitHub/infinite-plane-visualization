import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  bindPicture,
  type Box,
  boxOn,
  type Brush,
  downloadLink,
  type Extent,
  type Layer,
  paintPicture,
  PICTURE_NAME,
  pictureLayout,
  pictureOf,
  savePicture,
} from '../src/picture.ts'
import { boxOf, elementIn, openPage } from './dom.ts'

/** A layer a test can tell from the others once it has been painted. */
interface Named extends Extent {
  readonly name: string
}

/** A layer covering the frame, at that many pixels of its own. */
const covers = (name: string, width: number, height: number): Layer<Named> => ({
  of: { name, width, height },
  at: null,
})

/** A layer sitting in a box of its own on the frame, such as the map. */
const sits = (name: string, width: number, height: number, at: Box): Layer<Named> => ({
  of: { name, width, height },
  at,
})

/** The frame in CSS pixels, half as wide and tall as the layers covering it. */
const FRAME: Extent = { width: 800, height: 600 }

/** The two layers that cover the frame, at every pixel of a display of two. */
const COVERING = [covers('frame', 1600, 1200), covers('overlay', 1600, 1200)]

/** One call the painting made, as the name of the layer and where it went. */
type Stroke = readonly [string, ...number[]]

/**
 * Paint the layers through a brush that writes down what it was asked to do,
 * so that what the painting claims can be checked without a canvas.
 */
const painted = (layers: readonly Layer<Named>[], frame: Extent = FRAME): { readonly strokes: readonly Stroke[] } => {
  const strokes: Stroke[] = []
  const brush: Brush<Named> = {
    drawImage: (drawn, x, y, width, height) => {
      strokes.push([drawn.name, x, y, width, height])
    },
  }
  paintPicture<Named>(
    (width, height) => {
      strokes.push(['open', width, height])
      return brush
    },
    frame,
    layers,
  )
  return { strokes }
}

/** Where each layer was placed, by the name of the layer. */
const places = (layers: readonly Layer<Named>[], frame: Extent = FRAME): readonly Stroke[] =>
  pictureLayout(frame, layers).layers.map(placed => [placed.of.name, placed.x, placed.y, placed.width, placed.height])

describe('pictureLayout', () => {
  /**
   * Both canvases over the frame cover the same part of the page, so the one
   * drawn at the most pixels says how much detail there is to save. The map
   * covers a corner, so however many pixels it holds it says nothing about
   * how big the picture is.
   */
  test('is as big as the largest layer covering the frame is in each direction', () => {
    const layout = pictureLayout(FRAME, [
      covers('frame', 800, 1200),
      covers('overlay', 1600, 600),
      sits('map', 4000, 4000, [0, 0, 168, 168]),
    ])
    strictEqual(layout.width, 1600)
    strictEqual(layout.height, 1200)
  })

  /** A layer drawn at its own size would leave part of the picture empty. */
  test('stretches a layer covering the frame over the whole picture', () => {
    deepStrictEqual(places([covers('frame', 800, 600), covers('overlay', 1600, 1200)]), [
      ['frame', 0, 0, 1600, 1200],
      ['overlay', 0, 0, 1600, 1200],
    ])
  })

  /**
   * The map is drawn 168 CSS pixels across and 16 in from the right of a frame
   * 800 CSS pixels wide, and the picture holds two pixels for each CSS pixel,
   * so the map lands on the pixels it covers on screen.
   */
  test('places a layer with a box of its own where the box sits on the frame', () => {
    deepStrictEqual(places([...COVERING, sits('map', 336, 336, [616, 16, 168, 168])]).slice(2), [
      ['map', 1232, 32, 336, 336],
    ])
  })

  /**
   * A browser measures a box in fractions of a CSS pixel, and it is the edges
   * that have to meet what is under them: rounding the left edge and the
   * width on their own would leave the right edge a pixel out.
   */
  test('rounds each edge of a box rather than its corner and its size', () => {
    const frame: Extent = { width: 1600, height: 1200 }
    deepStrictEqual(places([...COVERING, sits('map', 4, 4, [0.4, 0.4, 1.3, 1.3])], frame).slice(2), [
      ['map', 0, 0, 2, 2],
    ])
  })

  test('keeps the layers in the order they were offered', () => {
    deepStrictEqual(
      places([...COVERING, sits('map', 336, 336, [616, 16, 168, 168])]).map(([name]) => name),
      ['frame', 'overlay', 'map'],
    )
  })

  /** A canvas of no pixels holds nothing to draw, in either direction. */
  test('leaves out a layer whose canvas has no pixels', () => {
    deepStrictEqual(
      places([covers('frame', 0, 1200), covers('overlay', 1600, 1200), sits('map', 336, 0, [616, 16, 168, 168])]).map(
        ([name]) => name,
      ),
      ['overlay'],
    )
  })

  /** The map measures as nothing while the page has it folded away. */
  test('leaves out a layer whose box has no size on the frame', () => {
    deepStrictEqual(
      places([...COVERING, sits('map', 336, 336, [-16, -16, 0, 0])]).map(([name]) => name),
      ['frame', 'overlay'],
    )
  })

  /** A browser reads nothing back from a canvas of no pixels at all. */
  test('is one pixel square where no layer covers the frame', () => {
    for (const layers of [[], [covers('frame', 0, 0)], [sits('map', 336, 336, [0, 0, 168, 168])]]) {
      const layout = pictureLayout(FRAME, layers)
      strictEqual(layout.width, 1)
      strictEqual(layout.height, 1)
    }
  })

  /** A frame of no size is one the page is not showing, and divides into nothing. */
  test('places a box as it stands where the frame has no size', () => {
    deepStrictEqual(places([...COVERING, sits('map', 336, 336, [10, 20, 30, 40])], { width: 0, height: 0 }).slice(2), [
      ['map', 10, 20, 30, 40],
    ])
  })
})

describe('boxOn', () => {
  /** The frame is itself somewhere on the page, so the box is measured against it. */
  test('measures a part of the page against the frame it sits on', () => {
    const frame = { getBoundingClientRect: () => boxOf(40, 10, 800, 600) }
    const part = { getBoundingClientRect: () => boxOf(656, 26, 168, 168) }
    deepStrictEqual(boxOn(frame, part), [616, 16, 168, 168])
  })

  /** A part the page is not showing measures as nothing, wherever the frame is. */
  test('measures a part the page is not showing as nothing', () => {
    const frame = { getBoundingClientRect: () => boxOf(40, 10, 800, 600) }
    const part = { getBoundingClientRect: () => boxOf(0, 0, 0, 0) }
    deepStrictEqual(boxOn(frame, part).slice(2), [0, 0])
  })
})

describe('paintPicture', () => {
  /** Setting the size of a canvas clears it, so the size is set first. */
  test('opens the canvas at the size of the picture before painting on it', () => {
    const { strokes } = painted([covers('frame', 800, 600), covers('overlay', 1600, 1200)])
    deepStrictEqual(strokes[0], ['open', 1600, 1200])
  })

  test('paints every layer where the layout puts it', () => {
    const { strokes } = painted([...COVERING, sits('map', 336, 336, [616, 16, 168, 168])])
    deepStrictEqual(strokes.slice(1), [
      ['frame', 0, 0, 1600, 1200],
      ['overlay', 0, 0, 1600, 1200],
      ['map', 1232, 32, 336, 336],
    ])
  })

  /** The overlay is drawn over the frame on the page, and so into the picture. */
  test('paints the layers in the order they were offered', () => {
    const { strokes } = painted(COVERING)
    deepStrictEqual(
      strokes.slice(1).map(([name]) => name),
      ['frame', 'overlay'],
    )
  })

  test('paints nothing for a layer that has no pixels', () => {
    const { strokes } = painted([covers('frame', 1600, 1200), covers('overlay', 0, 1200)])
    deepStrictEqual(
      strokes.slice(1).map(([name]) => name),
      ['frame'],
    )
  })
})

describe('PICTURE_NAME', () => {
  /**
   * The picture is written as a PNG, which the name has to say for a browser
   * to save it as one. What the name is made of is as plain as the file
   * systems it lands on: no space, no slash, and nothing a locale writes its
   * own way, such as a date.
   */
  test('names a PNG file under a plain name', () => {
    ok(/^[a-z\d-]+\.png$/.test(PICTURE_NAME), PICTURE_NAME)
  })
})

describe('downloadLink', () => {
  /** `download` is what makes the browser save the file rather than open it. */
  test('carries the address and the name the file is saved under', () => {
    const page = openPage()
    const link = downloadLink(page.doc, 'blob:https://example.com/a-picture', PICTURE_NAME)
    strictEqual(link.getAttribute('href'), 'blob:https://example.com/a-picture')
    strictEqual(link.download, PICTURE_NAME)
    page.close()
  })

  /** The link does its work from the page's hand, so nothing is added to it. */
  test('leaves the link off the page', () => {
    const page = openPage()
    const link = downloadLink(page.doc, 'blob:https://example.com/a-picture', PICTURE_NAME)
    strictEqual(link.parentNode, null)
    page.close()
  })
})

/**
 * A browser that gives no 2D context is every browser a test can open, since
 * happy-dom draws nothing, so these pin what the page does where there is no
 * canvas to paint the picture on.
 */
describe('painting the picture on a browser that draws nothing', () => {
  test('gives no picture at all', () => {
    const page = openPage()
    strictEqual(pictureOf(page.doc, FRAME, [{ of: elementIn(page, 'gl', HTMLCanvasElement), at: null }]), null)
    page.close()
  })
})

describe('savePicture', () => {
  /** The file is saved from whatever address the picture is being held at. */
  test("saves what is at that address under the picture's own name", () => {
    const page = openPage()
    const saved: { href: string | null; name: string }[] = []
    const was = page.doc.createElement.bind(page.doc)
    page.doc.createElement = (name: string) => {
      const made = was(name)
      if (made instanceof HTMLAnchorElement) {
        made.click = () => {
          saved.push({ href: made.getAttribute('href'), name: made.download })
        }
      }
      return made
    }
    savePicture(page.doc, 'blob:https://example.com/a-picture')
    deepStrictEqual(saved, [{ href: 'blob:https://example.com/a-picture', name: PICTURE_NAME }])
    page.close()
  })
})

describe('bindPicture', () => {
  test('asks for a picture when the button is pressed', () => {
    const page = openPage()
    let asked = 0
    bindPicture(elementIn(page, 'shot', HTMLButtonElement), () => {
      asked++
    })
    elementIn(page, 'shot', HTMLButtonElement).click()
    strictEqual(asked, 1)
    page.close()
  })
})
