/**
 * Reading the keys that stop and start the scene.
 *
 * Stopping the scene is the "Everything moves" box of the panel under another
 * name, so a press flips that box rather than the field behind it. Everything
 * a click on the box already does then happens once, the storing included.
 */

/** The modifiers a key press carries, which decide whose press it is. */
export interface Held {
  readonly altKey: boolean
  readonly ctrlKey: boolean
  readonly metaKey: boolean
}

/** The kinds of input that read the arrows and the space bar, not letters. */
const NO_LETTERS = new Set(['button', 'checkbox', 'color', 'file', 'radio', 'range', 'reset', 'submit'])

/**
 * Whether this press asks the scene to stop or start again.
 *
 * Two keys ask for it: the letter P, and the Pause key that sits above the
 * arrows on a keyboard wide enough to carry one. The letter is read from what
 * the keyboard produced rather than from where the key sits, so it is the P on
 * the reader's own keycap whatever the layout, and Shift or Caps Lock still
 * give it. A press holding Control, Meta or Alt is the browser's or the window
 * manager's, so it is left alone.
 */
export const asksToPause = (key: string, held: Held): boolean => {
  if (held.altKey || held.ctrlKey || held.metaKey) {
    return false
  }
  return key === 'Pause' || key.toLowerCase() === 'p'
}

/**
 * Whether what has the focus reads letters itself.
 *
 * A letter typed into a field or a box that takes text belongs to that
 * element. A slider, a checkbox and a button read the arrows and the space bar
 * instead, so a letter pressed while one of those has the focus is still the
 * page's to act on, which is what keeps the key working after a click on a
 * control.
 */
export const typingIn = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element)) {
    return false
  }
  const reading = target.closest('input, textarea, select, [contenteditable]')
  if (reading === null) {
    return false
  }
  return reading instanceof HTMLInputElement ? !NO_LETTERS.has(reading.type) : true
}

/**
 * Wire the keys that stop and start the scene to the box that does it.
 *
 * The box is flipped and told that it changed, which is the path a click on it
 * takes, so the scene, the panel and the stored sandbox stay in step.
 *
 * `busy` says whether something has taken the page over, which a dialog
 * opened over it has: the scene behind one is not what the reader is looking
 * at, and a press that stopped it would be a change they could not see.
 */
export const bindPausing = (box: HTMLInputElement, page: Window, busy: () => boolean): void => {
  page.addEventListener('keydown', event => {
    if (!asksToPause(event.key, event) || typingIn(event.target) || busy()) {
      return
    }
    event.preventDefault()
    box.checked = !box.checked
    box.dispatchEvent(new Event('change'))
  })
}
