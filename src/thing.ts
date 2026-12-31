/**
 * What a living thing is called, kept as keys until the moment it is written.
 *
 * The scene is filled dozens of times a second and names whatever the
 * crosshair might land on, so it carries keys rather than words, and the
 * readout turns the one it reports into a sentence.
 */

import type { NameKey, Say, StateKey } from './i18n/say.ts'
import { count } from './words.ts'

/** A thing the crosshair can report. */
export type Thing =
  /** Something with a name, and what it is doing where that is worth saying. */
  | { readonly name: NameKey; readonly doing: StateKey | null }
  /** A vessel long enough that its length is worth reporting. */
  | { readonly name: NameKey; readonly metres: number }
  /** An aircraft, which is reported by the height it flies at. */
  | { readonly airliner: boolean; readonly feet: number; readonly metres: number }

/** Something with a name alone. */
export const named = (name: NameKey): Thing => ({ name, doing: null })

/** Something with a name and what it is doing. */
export const doing = (name: NameKey, state: StateKey): Thing => ({ name, doing: state })

/** A vessel of a length worth reporting. */
export const asLong = (name: NameKey, metres: number): Thing => ({ name, metres })

/** What to write for a thing the crosshair is on. */
export const thingName = (say: Say, thing: Thing): string => {
  if ('airliner' in thing) {
    const feet = count(say, thing.feet)
    const metres = count(say, thing.metres)
    return thing.airliner ? say.readout.airliner(feet, metres) : say.readout.lightAircraft(feet, metres)
  }
  const name = say.name[thing.name]
  if ('metres' in thing) {
    return say.readout.ofLength(name, count(say, thing.metres))
  }
  return thing.doing === null ? name : say.readout.doing(name, say.state[thing.doing])
}
