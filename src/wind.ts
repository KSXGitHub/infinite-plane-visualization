/**
 * The wind: one speed and one direction that everything moving in the air or
 * on the water is driven by.
 *
 * The plants bend along it, the gusts that bend them travel with it, the two
 * trains of wind waves on the sea run a few tens of degrees either side of
 * it, and the whitecaps drift with it. The shaders read all of that from one
 * vector, which `windVector` works out here, so nothing can disagree about
 * which way the wind blows.
 *
 * A direction is the bearing the wind comes *from*, which is how a weather
 * report gives one: a northerly blows from the north, towards the south.
 */

import { asDegrees, type Degrees, radiansOf } from './angle.ts'

/**
 * The speeds the wind's slider is marked at, in metres a second.
 *
 * Each is the middle of a force on the Beaufort scale, which is defined by
 * what the wind does to what it blows over rather than by an instrument, so
 * the numbers say what a reader would see.
 */

/** Force 3, a gentle breeze, which stirs leaves and small twigs without pause. */
export const GENTLE_BREEZE = 4.4

/** Force 5, a fresh breeze, at which small trees in leaf begin to sway. */
export const FRESH_BREEZE = 9.4

/** Force 9, a strong gale, the force under a storm, which breaks slates off roofs. */
export const STRONG_GALE = 22.6

/** Force 10, a storm, which uproots trees and does damage to buildings. */
export const STORM = 26.5

/**
 * The strongest wind the slider reaches, in metres a second.
 *
 * The top of force 11, a violent storm, so that force 12 and above, which is
 * hurricane force, is off the end rather than inside the span.
 */
export const WIND_TOP = 32.6

/**
 * The bearing the wind blows from when the sandbox opens, in degrees.
 *
 * `src/state.ts` starts the wind here, and the islands' shores are cut to it:
 * each carries its cliff on the side that faces this bearing and its beach in
 * the lee of it. The slider sets the wind of the moment, and moving it leaves
 * the shores where they are, because a coast is cut by the weather of
 * centuries rather than by this afternoon's.
 */
export const PREVAILING = asDegrees(241)

/**
 * The wind as a velocity, in metres a second east and north.
 *
 * A wind from bearing `from` blows towards `from` plus half a turn, and a
 * direction at bearing `b` runs `sin(b)` east and `cos(b)` north, which
 * together are the minus signs here.
 */
export const windVector = (speed: number, from: Degrees): readonly [number, number] => {
  const radians = radiansOf(from)
  return [-speed * Math.sin(radians), -speed * Math.cos(radians)]
}

/**
 * How strongly a wind of that speed shows, against how it shows in a gentle
 * breeze.
 *
 * It grows with the speed and runs out, because a plant already flat cannot
 * bend further and a wave steep enough to break stops growing taller.
 * `src/shaders/common.glsl` carries the same function for the GPU.
 */
export const windShow = (speed: number): number => (2.2 * speed) / (speed + 5.5)

/**
 * The name of the force a speed falls in, as a key of the catalogue.
 *
 * The Beaufort scale names thirteen forces; the page names the ones its
 * slider is marked at and the calm under them all, because a reader picking a
 * mark wants to read back what they picked.
 */
export const forceOf = (
  speed: number,
): 'calm' | 'gentleBreeze' | 'freshBreeze' | 'strongGale' | 'storm' | 'violentStorm' =>
  speed < 0.5
    ? 'calm'
    : speed < 8
      ? 'gentleBreeze'
      : speed < 20.8
        ? 'freshBreeze'
        : speed < 24.5
          ? 'strongGale'
          : speed < 28.5
            ? 'storm'
            : 'violentStorm'
