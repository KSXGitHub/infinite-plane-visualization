import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { EN } from '../src/i18n/en.ts'
import {
  type Asked,
  askedFor,
  bindViewing,
  browserViewing,
  forThePage,
  showViewing,
  turnedBy,
  type Viewing,
  type ViewingPieces,
  type ViewingWords,
} from '../src/viewing.ts'
import { openPage, type Page } from './dom.ts'
import { asDegrees } from '../src/angle.ts'

/** The four words, written so that a test can tell which one a button took. */
const WORDS: ViewingWords = {
  fill: 'fill',
  unfill: 'unfill',
  immerse: 'immerse',
  emerge: 'emerge',
}

/** A press with nothing held down, which a test changes one key of. */
const bare = (held: Partial<Record<'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey', boolean>> = {}) => ({
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...held,
})

/** A browser that grants both asks, and says what it was asked. */
class Grants implements Viewing {
  fills = true
  takes = true
  filled = false
  took = false
  readonly asks: string[] = []
  filling = (): boolean => this.filled
  taking = (): boolean => this.took
  fill = async (want: boolean): Promise<void> => {
    this.asks.push(`fill ${want}`)
    this.filled = want
  }
  take = async (want: boolean): Promise<void> => {
    this.asks.push(`take ${want}`)
    this.took = want
  }
}

/** A browser that refuses both asks, as one does for an ask made without a gesture. */
class Refuses extends Grants {
  override fill = async (want: boolean): Promise<void> => {
    this.asks.push(`fill ${want}`)
  }
  override take = async (want: boolean): Promise<void> => {
    this.asks.push(`take ${want}`)
  }
}

/** The two buttons, each holding both of its symbols. */
const buttons = (page: Page): ViewingPieces => {
  const make = (): HTMLButtonElement => {
    const button = page.doc.createElement('button')
    for (const when of ['off', 'on']) {
      const shape = page.doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
      shape.dataset.when = when
      shape.toggleAttribute('hidden', when === 'on')
      button.append(shape)
    }
    page.doc.body.append(button)
    return button
  }
  return { fill: make(), immerse: make() }
}

/**
 * Give a page the calls and the pointer a browser would, so that what
 * `browserViewing` reports of a browser can be asked of one that has them.
 */
const offer = (
  page: Page,
  canvas: HTMLCanvasElement,
  has: {
    readonly fullscreen?: boolean
    readonly enabled?: boolean
    readonly pointerLock?: boolean
    readonly fine?: boolean
  },
): void => {
  if (has.fullscreen) {
    Object.defineProperty(page.doc.documentElement, 'requestFullscreen', { configurable: true, value: async () => {} })
  }
  Object.defineProperty(page.doc, 'fullscreenEnabled', { configurable: true, value: Boolean(has.enabled) })
  if (has.pointerLock) {
    Object.defineProperty(canvas, 'requestPointerLock', { configurable: true, value: async () => {} })
  }
  Object.defineProperty(page.doc.defaultView, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({ matches: query.includes('fine') ? Boolean(has.fine) : false }),
  })
}

/** Which of a button's two symbols is shown. */
const shown = (button: HTMLButtonElement): string =>
  [...button.querySelectorAll('svg')]
    .filter(shape => !shape.hasAttribute('hidden'))
    .map(shape => shape.dataset.when)
    .join(',')

describe('which mode a key press asks for', () => {
  test('reads Enter as the ask for the mouse and Alt with Enter as the ask for the screen', () => {
    strictEqual(askedFor('Enter', bare()), 'immerse')
    strictEqual(askedFor('Enter', bare({ altKey: true })), 'fill')
  })

  /**
   * A press carrying Ctrl, the platform's own modifier or Shift is the
   * browser's or the window manager's to read, so the page leaves it alone.
   */
  test('leaves a press carrying another modifier alone', () => {
    for (const held of ['ctrlKey', 'metaKey', 'shiftKey'] as const) {
      strictEqual(askedFor('Enter', bare({ [held]: true })), null, `${held} was read as an ask`)
      strictEqual(askedFor('Enter', bare({ [held]: true, altKey: true })), null, `${held} with Alt was read as an ask`)
    }
  })

  test('asks for neither mode on any other key', () => {
    for (const key of ['Escape', 'a', ' ', 'Tab', 'NumpadEnter', 'ArrowUp']) {
      strictEqual(askedFor(key, bare()), null, `${key} was read as an ask`)
    }
  })

  /** Enter presses a button and Enter in a field submits it, so those keep it. */
  test('leaves Enter to whatever reads it itself', () => {
    const page = openPage()
    for (const tag of ['button', 'a', 'input', 'select', 'textarea', 'summary']) {
      const on = page.doc.createElement(tag)
      page.doc.body.append(on)
      strictEqual(forThePage(on), false, `${tag} did not keep its own Enter`)
    }
    const inside = page.doc.createElement('span')
    page.doc.body.querySelector('button')?.append(inside)
    strictEqual(forThePage(inside), false, 'a span inside a button did not leave Enter to the button')
    strictEqual(forThePage(page.doc.createElement('canvas')), true)
    strictEqual(forThePage(null), true)
    page.close()
  })
})

describe('the two viewing buttons', () => {
  /**
   * A button says what pressing it would do rather than which mode the page is
   * in, because that is what somebody reaching for it wants to know.
   */
  test('says what pressing it would do', () => {
    const page = openPage()
    const pieces = buttons(page)
    const viewing = new Grants()
    showViewing(pieces, WORDS, viewing)
    strictEqual(pieces.fill.getAttribute('aria-label'), 'fill')
    strictEqual(pieces.immerse.getAttribute('aria-label'), 'immerse')
    viewing.filled = true
    viewing.took = true
    showViewing(pieces, WORDS, viewing)
    strictEqual(pieces.fill.getAttribute('aria-label'), 'unfill')
    strictEqual(pieces.immerse.getAttribute('aria-label'), 'emerge')
    strictEqual(pieces.fill.getAttribute('title'), 'unfill')
    page.close()
  })

  test('shows the symbol for what pressing it would do', () => {
    const page = openPage()
    const pieces = buttons(page)
    const viewing = new Grants()
    showViewing(pieces, WORDS, viewing)
    strictEqual(shown(pieces.fill), 'off')
    viewing.filled = true
    showViewing(pieces, WORDS, viewing)
    strictEqual(shown(pieces.fill), 'on')
    strictEqual(shown(pieces.immerse), 'off')
    page.close()
  })

  /**
   * A browser that will not give a mode leaves a button that moves nothing and
   * says nothing about why, so the button is taken off the page instead.
   */
  test('is taken off the page where the browser would not give the screen', () => {
    const page = openPage()
    const pieces = buttons(page)
    const viewing = new Grants()
    viewing.fills = false
    showViewing(pieces, WORDS, viewing)
    strictEqual(pieces.fill.hidden, true)
    strictEqual(pieces.immerse.hidden, false)
    page.close()
  })

  test('is taken off the page where the browser would not give the pointer', () => {
    const page = openPage()
    const pieces = buttons(page)
    const viewing = new Grants()
    viewing.takes = false
    showViewing(pieces, WORDS, viewing)
    strictEqual(pieces.immerse.hidden, true)
    strictEqual(pieces.fill.hidden, false)
    page.close()
  })

  /** A browser that stops giving a mode is the one that granted it a moment ago. */
  test('comes back where the browser gives the mode again', () => {
    const page = openPage()
    const pieces = buttons(page)
    const viewing = new Grants()
    viewing.fills = false
    viewing.takes = false
    showViewing(pieces, WORDS, viewing)
    viewing.fills = true
    viewing.takes = true
    showViewing(pieces, WORDS, viewing)
    strictEqual(pieces.fill.hidden, false)
    strictEqual(pieces.immerse.hidden, false)
    page.close()
  })

  /** A screen reader is told which mode the page is in, which the word does not say. */
  test('tells a reader which mode the page is in', () => {
    const page = openPage()
    const pieces = buttons(page)
    const viewing = new Grants()
    viewing.took = true
    showViewing(pieces, WORDS, viewing)
    strictEqual(pieces.immerse.getAttribute('aria-pressed'), 'true')
    strictEqual(pieces.fill.getAttribute('aria-pressed'), 'false')
    page.close()
  })

  test('asks for the mode the page is not in', async () => {
    const page = openPage()
    const pieces = buttons(page)
    const viewing = new Grants()
    bindViewing(pieces, viewing, () => {})
    pieces.fill.click()
    pieces.immerse.click()
    await Promise.resolve()
    deepStrictEqual(viewing.asks, ['fill true', 'take true'])
    pieces.fill.click()
    pieces.immerse.click()
    await Promise.resolve()
    deepStrictEqual(viewing.asks.slice(2), ['fill false', 'take false'])
    page.close()
  })

  /**
   * A browser refuses an ask it did not get from a gesture the viewer made, so
   * what the buttons show comes from what it reports rather than what it was
   * asked, and a refused ask leaves them saying what is true.
   */
  test('goes on saying what is true where the browser refused', async () => {
    const page = openPage()
    const pieces = buttons(page)
    const viewing = new Refuses()
    bindViewing(pieces, viewing, () => {
      showViewing(pieces, WORDS, viewing)
    })
    pieces.fill.click()
    await Promise.resolve()
    await Promise.resolve()
    strictEqual(pieces.fill.getAttribute('aria-label'), 'fill')
    strictEqual(pieces.fill.getAttribute('aria-pressed'), 'false')
    deepStrictEqual(viewing.asks, ['fill true'])
    page.close()
  })

  /** A toggle the key uses is the one the button uses, so the two cannot drift. */
  test('hands back a toggle for each mode', async () => {
    const page = openPage()
    const pieces = buttons(page)
    const viewing = new Grants()
    const toggles = bindViewing(pieces, viewing, () => {})
    const each: Asked[] = ['fill', 'immerse']
    for (const which of each) {
      toggles[which]()
    }
    await Promise.resolve()
    deepStrictEqual(viewing.asks, ['fill true', 'take true'])
    page.close()
  })
})

describe('how far a taken mouse turns the view', () => {
  /**
   * The turn is the movement as a fraction of the frame, times the field of
   * view, so the part of the scene under the pointer stays under it however
   * far the view is zoomed in.
   */
  test('turns by as much of the field of view as the mouse crossed of the frame', () => {
    strictEqual(turnedBy(350, asDegrees(50), 700), 25)
    strictEqual(turnedBy(700, asDegrees(50), 700), 50)
    strictEqual(turnedBy(0, asDegrees(50), 700), 0)
  })

  test('turns the other way for a movement the other way', () => {
    strictEqual(turnedBy(-350, asDegrees(50), 700), -25)
  })

  /** A zoomed-in view turns less for the same movement, which is what keeps it steady. */
  test('turns less the further the view is zoomed in', () => {
    ok(turnedBy(100, asDegrees(5), 700) < turnedBy(100, asDegrees(50), 700))
    strictEqual(turnedBy(100, asDegrees(5), 700) * 10, turnedBy(100, asDegrees(50), 700))
  })

  /** A frame of no height would divide by zero, which is a turn of nothing instead. */
  test('turns by a finite amount in a frame with no height', () => {
    ok(Number.isFinite(turnedBy(100, asDegrees(50), 0)))
    strictEqual(turnedBy(100, asDegrees(50), 0), 5000)
  })
})

describe("the browser's own answer to both asks", () => {
  /** What the page reports is what the browser says, not what it was asked. */
  test('reports neither mode where the browser grants neither', () => {
    const page = openPage()
    const canvas = page.doc.createElement('canvas')
    page.doc.body.append(canvas)
    const viewing = browserViewing(canvas)
    strictEqual(viewing.filling(), false)
    strictEqual(viewing.taking(), false)
    page.close()
  })

  test('reports the screen filled once the browser says an element fills it', () => {
    const page = openPage()
    const canvas = page.doc.createElement('canvas')
    page.doc.body.append(canvas)
    Object.defineProperty(page.doc, 'fullscreenElement', { value: page.doc.documentElement, configurable: true })
    strictEqual(browserViewing(canvas).filling(), true)
    page.close()
  })

  /** The pointer is the page's only where the browser gave it to this canvas. */
  test('reports the pointer taken only where it is this canvas that holds it', () => {
    const page = openPage()
    const canvas = page.doc.createElement('canvas')
    const other = page.doc.createElement('div')
    page.doc.body.append(canvas, other)
    Object.defineProperty(page.doc, 'pointerLockElement', { value: other, configurable: true })
    strictEqual(browserViewing(canvas).taking(), false)
    Object.defineProperty(page.doc, 'pointerLockElement', { value: canvas, configurable: true })
    strictEqual(browserViewing(canvas).taking(), true)
    page.close()
  })

  /**
   * A browser refuses an ask it did not get from a gesture the viewer made, and
   * one made while it is already leaving the other mode. A refusal is not worth
   * stopping the page for, so every ask settles rather than throwing.
   */
  test('settles every ask the browser refuses', async () => {
    const page = openPage()
    const canvas = page.doc.createElement('canvas')
    page.doc.body.append(canvas)
    for (const name of ['requestPointerLock', 'requestFullscreen'] as const) {
      Object.defineProperty(name === 'requestFullscreen' ? page.doc.documentElement : canvas, name, {
        configurable: true,
        value: () => {
          throw new Error('the browser refused')
        },
      })
    }
    for (const name of ['exitPointerLock', 'exitFullscreen'] as const) {
      Object.defineProperty(page.doc, name, {
        configurable: true,
        value: () => {
          throw new Error('the browser refused')
        },
      })
    }
    const viewing = browserViewing(canvas)
    await Promise.all([true, false].flatMap(want => [viewing.fill(want), viewing.take(want)]))
    strictEqual(viewing.filling(), false)
    strictEqual(viewing.taking(), false)
    page.close()
  })

  /**
   * Whether a mode is on offer at all is asked of the browser, because a
   * button for one it does not have offers a press that moves nothing.
   */
  test('offers neither mode where the browser has neither call', () => {
    const page = openPage()
    const canvas = page.doc.createElement('canvas')
    page.doc.body.append(canvas)
    const viewing = browserViewing(canvas)
    strictEqual(viewing.fills, false)
    strictEqual(viewing.takes, false)
    page.close()
  })

  test('offers the screen where the browser has the call and the document may have it', () => {
    const page = openPage()
    const canvas = page.doc.createElement('canvas')
    page.doc.body.append(canvas)
    offer(page, canvas, { fullscreen: true, enabled: true })
    strictEqual(browserViewing(canvas).fills, true)
    page.close()
  })

  /** A document in a frame that was not allowed the screen has the call and not the screen. */
  test('refuses the screen where the document may not have it', () => {
    const page = openPage()
    const canvas = page.doc.createElement('canvas')
    page.doc.body.append(canvas)
    offer(page, canvas, { fullscreen: true, enabled: false })
    strictEqual(browserViewing(canvas).fills, false)
    page.close()
  })

  test('offers the pointer where the browser has the call and the device has one to take', () => {
    const page = openPage()
    const canvas = page.doc.createElement('canvas')
    page.doc.body.append(canvas)
    offer(page, canvas, { pointerLock: true, fine: true })
    strictEqual(browserViewing(canvas).takes, true)
    page.close()
  })

  /** A finger is no pointer to take, so no press of it could be what the mode reads. */
  test('refuses the pointer where the device has none to take', () => {
    const page = openPage()
    const canvas = page.doc.createElement('canvas')
    page.doc.body.append(canvas)
    offer(page, canvas, { pointerLock: true, fine: false })
    strictEqual(browserViewing(canvas).takes, false)
    page.close()
  })

  /** An ask the browser grants reaches the element the mode is asked for. */
  test('asks the page for the screen and the canvas for the pointer', async () => {
    const page = openPage()
    const canvas = page.doc.createElement('canvas')
    page.doc.body.append(canvas)
    const asked: string[] = []
    const record = (on: object, name: string): void => {
      Object.defineProperty(on, name, {
        configurable: true,
        value: async () => {
          asked.push(name)
        },
      })
    }
    record(page.doc.documentElement, 'requestFullscreen')
    record(canvas, 'requestPointerLock')
    record(page.doc, 'exitFullscreen')
    record(page.doc, 'exitPointerLock')
    const viewing = browserViewing(canvas)
    await viewing.fill(true)
    await viewing.take(true)
    await viewing.fill(false)
    await viewing.take(false)
    deepStrictEqual(asked, ['requestFullscreen', 'requestPointerLock', 'exitFullscreen', 'exitPointerLock'])
    page.close()
  })
})

describe('the English the markup carries before a catalogue is applied', () => {
  /**
   * Neither button names a key in `data-say`, because what each says follows
   * the mode rather than the language alone, so the English in the markup is
   * written out and nothing else holds the two together. A reader sees it
   * until the catalogue is applied, so it has to be the English catalogue's
   * own word.
   */
  test('says what the English catalogue says', () => {
    const page = openPage()
    for (const [id, word] of [
      ['immerse', EN.ui.viewing.immerse],
      ['fill', EN.ui.viewing.fill],
    ] as const) {
      const button = page.doc.getElementById(id)
      ok(button, `the markup has no ${id} button`)
      strictEqual(button.getAttribute('aria-label'), word, `${id}'s aria-label`)
      strictEqual(button.getAttribute('title'), word, `${id}'s title`)
    }
    page.close()
  })

  /** Each button holds both symbols, since the one shown follows the mode. */
  test('holds a symbol for each mode, showing the one for what pressing it would do', () => {
    const page = openPage()
    for (const id of ['immerse', 'fill']) {
      const shapes = [...(page.doc.getElementById(id)?.querySelectorAll('svg') ?? [])]
      deepStrictEqual(
        shapes.map(shape => shape.getAttribute('data-when')),
        ['off', 'on'],
        `${id}'s symbols`,
      )
      deepStrictEqual(
        shapes.map(shape => shape.hasAttribute('hidden')),
        [false, true],
        `${id}'s hidden symbols`,
      )
    }
    page.close()
  })
})
