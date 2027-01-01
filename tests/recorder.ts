/**
 * A pen that writes down what it was asked to draw, for a test to read back.
 *
 * It stands in for the part of a 2D canvas a drawing module is handed, so
 * what one of them claims can be checked without a browser.
 */

import type { MapPen } from '../src/minimap.ts'

/** One call that was made, as its name and its arguments. */
export type Stroke = readonly [string, ...unknown[]]

/**
 * Every letter is counted as 7 pixels wide, so a test can work out where a
 * name was placed without a font.
 */
export class Recorder implements MapPen {
  readonly calls: Stroke[] = []
  /**
   * The colour each `fill` was made with, in the order they were made.
   *
   * The colour is a property of the pen rather than an argument of the call,
   * so it is lost as soon as the next fill sets another.
   */
  readonly fills: string[] = []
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
    // A gradient and a pattern are the other two a canvas takes, and nothing
    // here paints with either, so one that reached this would be a defect
    // rather than a colour to write down.
    this.fills.push(typeof this.fillStyle === 'string' ? this.fillStyle : '')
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
  arc(...args: unknown[]): void {
    this.note('arc', ...args)
  }
  closePath(): void {
    this.note('closePath')
  }
}
