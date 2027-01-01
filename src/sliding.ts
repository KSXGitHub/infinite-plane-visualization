/**
 * Keeping a slider still while the panel is scrolled past it.
 *
 * A press on a range input moves its value to wherever the finger landed, as
 * the default action of the touch that began the press, and the browser
 * decides only afterwards whether the gesture was a scroll. So a finger put
 * down on a slider to scroll the panel has moved that slider before it
 * travels at all. Preventing that default action stops the scroll along with
 * the jump, so neither can be had without the other.
 *
 * What says the gesture became a scroll is the browser taking the pointer
 * back, which arrives as `pointercancel` and after which the slider is left
 * alone for the rest of the gesture. So the value is read as the press lands
 * and written back when the pointer is taken, which leaves a press that stays
 * on the slider, and a press that never moves at all, doing what they did.
 */

/** A slider a press has landed on, and the value it had when it did. */
export interface Pressed {
  readonly input: HTMLInputElement
  readonly was: string
}

/** The slider a press landed on, or nothing where it landed on anything else. */
export const pressedSlider = (target: EventTarget | null): Pressed | null =>
  target instanceof HTMLInputElement && target.type === 'range' ? { input: target, was: target.value } : null

/**
 * Put a slider back to the value the press found it at, and say whether it
 * had moved at all.
 *
 * The rest of the page reads a slider through the `input` event rather than
 * off the element, so the event is raised again for the value put back.
 * Without it the sandbox keeps the value the press jumped to while the slider
 * shows the one it came from.
 */
export const putBack = (pressed: Pressed): boolean => {
  if (pressed.input.value === pressed.was) {
    return false
  }
  pressed.input.value = pressed.was
  pressed.input.dispatchEvent(new Event('input', { bubbles: true }))
  return true
}
