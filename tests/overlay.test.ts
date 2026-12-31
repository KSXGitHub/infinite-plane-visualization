import { ok, strictEqual } from 'node:assert/strict'
import { EN } from '../src/i18n/en.ts'
import { describe, test } from 'node:test'
import { view } from '../src/camera.ts'
import { type Chrome, drawNames, drawOverlay, type Pen, tag } from '../src/overlay.ts'
import type { Label } from '../src/sky/bodies.ts'
import { initial, type Sandbox } from '../src/state.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Partial<Sandbox> = {}): Sandbox => Object.assign(initial(), fields)

/** One call the overlay made, as its name and its arguments. */
type Stroke = readonly [string, ...unknown[]]

/**
 * A pen that writes down what it was asked to draw.
 *
 * Every letter is counted as 7 pixels wide, so a test can work out where a
 * name was placed without a font.
 */
class Recorder implements Pen {
  readonly calls: Stroke[] = []
  font = ''
  fillStyle: string | CanvasGradient | CanvasPattern = ''
  strokeStyle: string | CanvasGradient | CanvasPattern = ''
  lineWidth = 1
  lineJoin: CanvasLineJoin = 'miter'
  textAlign: CanvasTextAlign = 'start'
  textBaseline: CanvasTextBaseline = 'alphabetic'

  /** Every call of one name, as the arguments it was given. */
  of(name: string): unknown[][] {
    return this.calls.filter(([called]) => called === name).map(([, ...args]) => args)
  }

  /** The text of every `fillText` call. */
  get written(): string[] {
    return this.of('fillText').map(([text]) => String(text))
  }

  private note(name: string, ...args: unknown[]): void {
    this.calls.push([name, ...args])
  }

  measureText(text: string): { readonly width: number } {
    return { width: text.length * 7 }
  }

  setTransform(...args: unknown[]): void {
    this.note('setTransform', ...args)
  }
  clearRect(...args: unknown[]): void {
    this.note('clearRect', ...args)
  }
  save(): void {
    this.note('save')
  }
  restore(): void {
    this.note('restore')
  }
  beginPath(): void {
    this.note('beginPath')
  }
  rect(...args: unknown[]): void {
    this.note('rect', ...args)
  }
  clip(...args: unknown[]): void {
    this.note('clip', ...args)
  }
  moveTo(x: number, y: number): void {
    this.note('moveTo', x, y)
  }
  lineTo(x: number, y: number): void {
    this.note('lineTo', x, y)
  }
  stroke(...args: unknown[]): void {
    this.note('stroke', ...args)
  }
  fill(...args: unknown[]): void {
    this.note('fill', ...args)
  }
  fillRect(...args: unknown[]): void {
    this.note('fillRect', ...args)
  }
  fillText(text: string, x: number, y: number): void {
    this.note('fillText', text, x, y)
  }
  strokeText(text: string, x: number, y: number): void {
    this.note('strokeText', text, x, y)
  }
  roundRect(...args: unknown[]): void {
    this.note('roundRect', ...args)
  }
  setLineDash(segments: readonly number[]): void {
    this.note('setLineDash', [...segments])
  }
}

/** A label the sky filled, by default 100 px right and 50 px up from the middle. */
const label = (name: string, m: number, X = 100, Y = 50): Label => ({
  X,
  Y,
  R: 3,
  m,
  name,
  x: 0,
  y: 9.4607e15,
  z: 0,
  ox: 0,
  oy: 0,
})

/** The page's furniture, with the tour card out of the way. */
const CHROME: Chrome = { readHeight: 60, card: [0, 0, 0, 0] }

/** Draw the overlay over a 1,400 by 875 canvas. */
const draw = (state: Sandbox, chrome: Chrome = CHROME): { pen: Recorder; corners: ReturnType<typeof drawOverlay> } => {
  const pen = new Recorder()
  const corners = drawOverlay(pen, EN, state, view(state), 1400, 875, 2, chrome)
  return { pen, corners }
}

describe('tag', () => {
  test('draws a rounded box behind the text', () => {
    const pen = new Recorder()
    tag(pen, 'Eye level', 100, 50)
    strictEqual(pen.of('roundRect').length, 1)
    strictEqual(pen.written.length, 1)
    strictEqual(pen.written[0], 'Eye level')
  })

  /** The box is as wide as the text and the padding around it. */
  test('sizes the box to the text', () => {
    const pen = new Recorder()
    tag(pen, 'abc', 100, 50)
    strictEqual(pen.of('roundRect')[0][2], 3 * 7 + 12)
  })

  test('puts a left-aligned box at the place it was given', () => {
    const pen = new Recorder()
    tag(pen, 'abc', 100, 50, 'left')
    strictEqual(pen.of('roundRect')[0][0], 100)
  })

  test('centres a centred box on the place it was given', () => {
    const pen = new Recorder()
    tag(pen, 'abc', 100, 50, 'center')
    strictEqual(pen.of('roundRect')[0][0], 100 - (3 * 7 + 12) / 2)
  })

  test('ends a right-aligned box at the place it was given', () => {
    const pen = new Recorder()
    tag(pen, 'abc', 100, 50, 'right')
    strictEqual(pen.of('roundRect')[0][0], 100 - (3 * 7 + 12))
  })
})

describe('drawOverlay', () => {
  /** The canvas is drawn in CSS pixels, which the transform scales from. */
  test('scales the canvas to its device pixels', () => {
    const { pen } = draw(sandbox())
    strictEqual(pen.of('setTransform').length, 1)
    strictEqual(pen.of('setTransform')[0][0], 2)
    strictEqual(pen.of('clearRect').length, 1)
  })

  /** The crosshair is four strokes, so it leaves the middle of the frame clear. */
  test('draws the crosshair as four strokes around the middle', () => {
    const { pen } = draw(sandbox({ eye: 0, sq: 0 }))
    const middles = pen
      .of('moveTo')
      .filter(([x, y]) => Math.abs(Number(x) - 700) < 13 && Math.abs(Number(y) - 437.5) < 13)
    strictEqual(middles.length, 4)
  })

  /** The square's own corners are handed back for the readout to describe. */
  test('gives back the painted square corners', () => {
    const { corners } = draw(sandbox({ b: 0, h: 1.7, yaw: 8, pitch: -6 }))
    strictEqual(corners.length, 4)
    ok(
      corners.some(c => c !== null),
      'no corner was projected',
    )
  })

  /**
   * Each side is drawn as 24 straight pieces rather than as one line, because
   * under falling light and on the round Earth each side is a curve.
   */
  test('draws each side of the square as several pieces', () => {
    const { pen } = draw(sandbox({ b: 0, h: 1.7, yaw: 8, pitch: -6, sq: 1, eye: 0 }))
    ok(pen.of('lineTo').length > 4 * 20, `only ${pen.of('lineTo').length} pieces were drawn`)
  })

  /**
   * A side that leaves the frame breaks the outline rather than being drawn
   * across it, so facing east with the square to the north draws fewer pieces
   * than facing it does.
   */
  test('breaks the outline where a side leaves the frame', () => {
    const facing = draw(sandbox({ b: 0, h: 1.7, yaw: 8, pitch: -6, sq: 1, eye: 0, fov: 110 })).pen
    const away = draw(sandbox({ b: 0, h: 1.7, yaw: 90, pitch: -6, sq: 1, eye: 0, fov: 110 })).pen
    ok(
      away.of('lineTo').length < facing.of('lineTo').length,
      `${away.of('lineTo').length} against ${facing.of('lineTo').length}`,
    )
  })

  test('draws no square once it is switched off', () => {
    const plain = draw(sandbox({ b: 0, h: 1.7, pitch: -6, sq: 0, eye: 0 })).pen
    const square = draw(sandbox({ b: 0, h: 1.7, pitch: -6, sq: 1, eye: 0 })).pen
    ok(plain.of('lineTo').length < square.of('lineTo').length)
  })

  /** The eye-level line is dashed, and named where there is room for the name. */
  test('draws the eye-level line where it is switched on', () => {
    const { pen } = draw(sandbox({ b: 0, h: 1.7, pitch: -6, eye: 1, sq: 0 }))
    strictEqual(pen.of('setLineDash').length, 2)
    ok(pen.written.includes('Eye level'), pen.written.join())
  })

  test('draws no eye-level line once it is switched off', () => {
    const { pen } = draw(sandbox({ b: 0, h: 1.7, pitch: -6, eye: 0, sq: 0 }))
    strictEqual(pen.of('setLineDash').length, 0)
  })

  /** In parallel projection there is no horizon, so there is no line to draw. */
  test('draws no eye-level line in parallel projection', () => {
    const { pen } = draw(sandbox({ b: 1, D: 70, Fy: 0, pitch: -35, eye: 1, sq: 0 }))
    strictEqual(pen.of('setLineDash').length, 0)
  })

  /** The line is off the frame looking far enough up or down, and then not drawn. */
  test('draws no eye-level line once it leaves the frame', () => {
    const { pen } = draw(sandbox({ b: 0, h: 1.7, pitch: -60, eye: 1, sq: 0 }))
    strictEqual(pen.of('setLineDash').length, 0)
  })

  /** The tour card covers the corner the name would sit in, so it is dropped. */
  test('drops the eye-level name where the tour card covers it', () => {
    const covered = draw(sandbox({ b: 0, h: 1.7, pitch: -6, eye: 1, sq: 0 }), {
      readHeight: 60,
      card: [1000, 0, 400, 700],
    })
    ok(!covered.pen.written.includes('Eye level'), covered.pen.written.join())
  })

  /** With both panes shown each is clipped, labelled and parted by a rule. */
  test('draws two panes side by side where both worlds are shown', () => {
    const { pen } = draw(sandbox({ world: 2, eye: 0, sq: 0 }))
    strictEqual(pen.of('clip').length, 2)
    ok(pen.written.includes('Infinite plane'), pen.written.join())
    ok(pen.written.includes('Earth'), pen.written.join())
    strictEqual(pen.of('fillRect').length, 1)
  })

  test('draws one pane where one world is shown', () => {
    const { pen } = draw(sandbox({ world: 0, eye: 0, sq: 0 }))
    strictEqual(pen.of('clip').length, 1)
    strictEqual(pen.of('fillRect').length, 0)
  })

  /** The corners come from the leftmost pane, which the readout describes. */
  test('takes the corners from the leftmost pane', () => {
    const both = draw(sandbox({ world: 2, b: 0, h: 1.7, yaw: 8, pitch: -6 })).corners
    const plane = draw(sandbox({ world: 0, b: 0, h: 1.7, yaw: 8, pitch: -6 })).corners
    strictEqual(JSON.stringify(both), JSON.stringify(plane))
  })
})

describe('drawNames', () => {
  test('writes each name with how far away it is', () => {
    const pen = new Recorder()
    drawNames(pen, EN, sandbox({ b: 0, h: 1.7 }), [label('Vega', 0)], 0, 1400, 875, 815, [0, 0, 0, 0])
    strictEqual(pen.written.length, 1)
    strictEqual(pen.written[0], 'Vega, 1 ly')
  })

  /** A name is outlined before it is filled, so it reads over a bright sky. */
  test('outlines each name before filling it', () => {
    const pen = new Recorder()
    drawNames(pen, EN, sandbox(), [label('Vega', 0)], 0, 1400, 875, 815, [0, 0, 0, 0])
    strictEqual(pen.of('strokeText').length, 1)
  })

  /** The brightest are drawn first, so the faint ones give way to them. */
  test('draws the brightest names first', () => {
    const pen = new Recorder()
    drawNames(
      pen,
      EN,
      sandbox(),
      [label('faint', 5, 300, 0), label('bright', -1, 100, 0)],
      0,
      1400,
      875,
      815,
      [0, 0, 0, 0],
    )
    strictEqual(pen.written[0], 'bright, 1 ly')
  })

  /** A name that would overlap one already drawn is dropped rather than moved. */
  test('drops a name that overlaps one already drawn', () => {
    const pen = new Recorder()
    const crowd = Array.from({ length: 8 }, (_, i) => label(`star ${i}`, i, 100, 50))
    drawNames(pen, EN, sandbox(), crowd, 0, 1400, 875, 815, [0, 0, 0, 0])
    ok(pen.written.length < crowd.length, `all ${crowd.length} names were drawn`)
    ok(pen.written.length > 0, 'no name was drawn')
  })

  /** At most 26 names are drawn, however many the sky offers. */
  test('draws at most twenty-six names', () => {
    const pen = new Recorder()
    const many = Array.from({ length: 200 }, (_, i) =>
      label(`star ${i}`, i, (i % 20) * 60 - 600, Math.trunc(i / 20) * 40 - 300),
    )
    drawNames(pen, EN, sandbox(), many, 0, 1400, 875, 815, [0, 0, 0, 0])
    strictEqual(pen.written.length, 26)
  })

  /** A name is never drawn over the tour card. */
  test('drops a name the tour card covers', () => {
    const pen = new Recorder()
    drawNames(pen, EN, sandbox(), [label('Vega', 0)], 0, 1400, 875, 815, [700, 350, 400, 200])
    strictEqual(pen.written.length, 0)
  })

  /** A name is tried in four places around its body before being dropped. */
  test('moves a name beside its body to clear what is already there', () => {
    const pen = new Recorder()
    drawNames(pen, EN, sandbox(), [label('Vega', 0), label('Altair', 1, 110, 50)], 0, 1400, 875, 815, [0, 0, 0, 0])
    strictEqual(pen.written.length, 2)
    const places = pen.of('fillText').map(([, x, y]) => `${String(x)},${String(y)}`)
    strictEqual(new Set(places).size, 2)
  })

  /** A name past the bottom of the pane would sit under the readout. */
  test('drops a name below the end of the pane', () => {
    const pen = new Recorder()
    drawNames(pen, EN, sandbox(), [label('Vega', 0, 0, -430)], 0, 1400, 875, 815, [0, 0, 0, 0])
    strictEqual(pen.written.length, 0)
  })

  /** A light-year is abbreviated in a name, where room is short. */
  test('abbreviates light-years in a name', () => {
    const pen = new Recorder()
    drawNames(pen, EN, sandbox(), [label('Vega', 0)], 0, 1400, 875, 815, [0, 0, 0, 0])
    ok(pen.written[0].endsWith(' ly'), pen.written[0])
  })
})
