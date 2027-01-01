import { deepStrictEqual, doesNotThrow, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  bindPicture,
  type Brush,
  downloadLink,
  type Extent,
  paintPicture,
  PICTURE_NAME,
  pictureLayout,
  pictureOf,
  savePicture,
} from '../src/picture.ts'
import { elementIn, openPage } from './dom.ts'

/** A layer a test can tell from the others once it has been painted. */
interface Named extends Extent {
  readonly name: string
}

const layer = (name: string, width: number, height: number): Named => ({ name, width, height })

/** One call the painting made, as the name of what it was for and its numbers. */
type Stroke = readonly [string, ...number[]]

/**
 * Paint the layers through a brush that writes down what it was asked to do,
 * so that what the painting claims can be checked without a canvas.
 */
const painted = (layers: readonly Named[]): { readonly strokes: readonly Stroke[] } => {
  const strokes: Stroke[] = []
  const brush: Brush<Named> = {
    drawImage: (drawn, x, y, width, height) => {
      strokes.push([drawn.name, x, y, width, height])
    },
  }
  paintPicture<Named>((width, height) => {
    strokes.push(['open', width, height])
    return brush
  }, layers)
  return { strokes }
}

describe('pictureLayout', () => {
  /**
   * Both canvases cover the same part of the page, so the one drawn at the
   * most pixels says how much detail there is to save.
   */
  test('is as big as the largest layer is in each direction', () => {
    const layout = pictureLayout([layer('frame', 800, 1200), layer('overlay', 1600, 600)])
    strictEqual(layout.width, 1600)
    strictEqual(layout.height, 1200)
  })

  test('keeps the layers in the order they were offered', () => {
    const layout = pictureLayout([layer('frame', 800, 600), layer('overlay', 800, 600)])
    deepStrictEqual(
      layout.layers.map(drawn => drawn.name),
      ['frame', 'overlay'],
    )
  })

  /** A canvas of no pixels holds nothing to draw, in either direction. */
  test('leaves out a layer that has no pixels', () => {
    const layout = pictureLayout([layer('frame', 0, 600), layer('overlay', 800, 600), layer('map', 800, 0)])
    deepStrictEqual(
      layout.layers.map(drawn => drawn.name),
      ['overlay'],
    )
    strictEqual(layout.width, 800)
  })

  /** A browser reads nothing back from a canvas of no pixels at all. */
  test('is one pixel square where no layer has any pixels', () => {
    for (const offered of [[], [layer('frame', 0, 0)]]) {
      const layout = pictureLayout(offered)
      strictEqual(layout.width, 1)
      strictEqual(layout.height, 1)
      deepStrictEqual(layout.layers, [])
    }
  })
})

describe('paintPicture', () => {
  /** Setting the size of a canvas clears it, so the size is set first. */
  test('opens the canvas at the size of the picture before painting on it', () => {
    const { strokes } = painted([layer('frame', 800, 600), layer('overlay', 1600, 1200)])
    deepStrictEqual(strokes[0], ['open', 1600, 1200])
  })

  /** A layer drawn at its own size would leave part of the picture empty. */
  test('stretches every layer over the whole picture', () => {
    const { strokes } = painted([layer('frame', 800, 600), layer('overlay', 1600, 1200)])
    deepStrictEqual(
      strokes.slice(1).map(([, ...where]) => where),
      [
        [0, 0, 1600, 1200],
        [0, 0, 1600, 1200],
      ],
    )
  })

  /** The overlay is drawn over the frame on the page, and so into the picture. */
  test('paints the layers in the order they were offered', () => {
    const { strokes } = painted([layer('frame', 800, 600), layer('overlay', 800, 600)])
    deepStrictEqual(
      strokes.slice(1).map(([name]) => name),
      ['frame', 'overlay'],
    )
  })

  test('paints nothing for a layer that has no pixels', () => {
    const { strokes } = painted([layer('frame', 800, 600), layer('overlay', 0, 600)])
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
    strictEqual(pictureOf(page.doc, [elementIn(page, 'gl', HTMLCanvasElement)]), null)
    page.close()
  })

  test('saves nothing, and leaves the page running', () => {
    const page = openPage()
    doesNotThrow(() => {
      savePicture(page.doc, [elementIn(page, 'gl', HTMLCanvasElement)])
    })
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
