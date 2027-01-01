import { strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { pressedSlider, putBack } from '../src/sliding.ts'
import { elementIn, openPage, type Page } from './dom.ts'

/** The field of view's slider, which the page carries as a range input. */
const sliderIn = (page: Page): HTMLInputElement => elementIn(page, 'fov', HTMLInputElement)

describe('pressedSlider', () => {
  test('takes a range input and the value it has', () => {
    const page = openPage()
    const slider = sliderIn(page)
    slider.value = '0.4'
    const pressed = pressedSlider(slider)
    strictEqual(pressed?.input, slider)
    strictEqual(pressed?.was, '0.4')
    page.close()
  })

  test('takes nothing from an input that is no slider', () => {
    const page = openPage()
    strictEqual(pressedSlider(elementIn(page, 'dfull', HTMLInputElement)), null)
    page.close()
  })

  test('takes nothing from an element that is no input', () => {
    const page = openPage()
    strictEqual(pressedSlider(elementIn(page, 'close', HTMLElement)), null)
    page.close()
  })

  /** A press can land on nothing, which is what an event with no target is. */
  test('takes nothing where the press landed on nothing at all', () => {
    const page = openPage()
    strictEqual(pressedSlider(null), null)
    page.close()
  })
})

describe('putBack', () => {
  /**
   * A press moves the slider to where the finger landed before the browser
   * says whether the gesture was a scroll, so the value it came from is what
   * is written back.
   */
  test('puts back the value the press found, and says it had moved', () => {
    const page = openPage()
    const slider = sliderIn(page)
    slider.value = '0.4'
    const pressed = pressedSlider(slider)
    slider.value = '0.9'
    strictEqual(putBack(pressed!), true)
    strictEqual(slider.value, '0.4')
    page.close()
  })

  /** The page reads a slider through the event rather than off the element. */
  test('raises the input event for the value put back', () => {
    const page = openPage()
    const slider = sliderIn(page)
    slider.value = '0.4'
    const pressed = pressedSlider(slider)
    const heard: string[] = []
    page.doc.body.addEventListener('input', () => heard.push(slider.value))
    slider.value = '0.9'
    putBack(pressed!)
    strictEqual(heard.length, 1)
    strictEqual(heard[0], '0.4')
    page.close()
  })

  test('leaves a slider the press never moved alone, and says so', () => {
    const page = openPage()
    const slider = sliderIn(page)
    slider.value = '0.4'
    const pressed = pressedSlider(slider)
    const heard: string[] = []
    page.doc.body.addEventListener('input', () => heard.push(slider.value))
    strictEqual(putBack(pressed!), false)
    strictEqual(slider.value, '0.4')
    strictEqual(heard.length, 0)
    page.close()
  })
})
