/**
 * Angles, as two types that cannot stand in for each other.
 *
 * The sandbox is set in degrees and the geometry is worked in radians, so a
 * value in one of them is wrong wherever the other is wanted, and a plain
 * `number` says nothing about which of them it is in. A `Degrees` and a
 * `Radians` are each a `number` carrying a tag that no arithmetic on it keeps,
 * so a sum, a clamp, `Math.atan2` and a slider's own value are all plain
 * numbers until something in this module says which unit they are in.
 *
 * `radiansOf` and `degreesOf` say it by converting, which is why the
 * multiplication and the division each appear once. `asDegrees` and
 * `asRadians` say it without converting: each takes a number already in the
 * unit it names, such as a bearing written out in a table or the radians
 * `Math.atan2` hands back.
 *
 * Saying it is an assertion, and the only other module allowed one is
 * `src/state.ts`, which says it over a whole setup of the sandbox at once.
 * `.oxlintrc.json` is what holds the assertion to those two files, so every
 * other module has been shown a unit rather than trusted about one.
 *
 * The tags are in the types alone. Nothing is wrapped, nothing is validated
 * and nothing is allocated, so once the types are stripped `radiansOf` is the
 * multiplication it replaced and `asDegrees` hands back what it was given.
 */

/** Degrees to radians. */
const RADIANS = Math.PI / 180

/** Which unit a tagged number is in, which is a type and never a value. */
declare const UNIT: unique symbol

/** An angle in degrees, which is what the sandbox, the panel and a link hold. */
export type Degrees = number & { readonly [UNIT]: 'degrees' }

/** An angle in radians, which is what the trigonometry takes. */
export type Radians = number & { readonly [UNIT]: 'radians' }

/** A number that is already a count of degrees, as the angle it stands for. */
export const asDegrees = (n: number): Degrees => n as Degrees

/** A number that is already a count of radians, as the angle it stands for. */
export const asRadians = (n: number): Radians => n as Radians

/** An angle in degrees, as the radians the trigonometry takes. */
export const radiansOf = (degrees: Degrees): Radians => asRadians(degrees * RADIANS)

/** An angle in radians, as the degrees the sandbox holds and the page shows. */
export const degreesOf = (radians: Radians): Degrees => asDegrees(radians / RADIANS)
