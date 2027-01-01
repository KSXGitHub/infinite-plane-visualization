/**
 * How a shader source is assembled out of its pieces.
 *
 * GLSL has no way to include another file, so a shader that uses the shared
 * functions writes `//#common` on a line of its own and the splice happens
 * here. `src/shaders/index.ts` is what holds the sources and calls these.
 */

/** The line a shader writes where the shared functions go. */
const MARKER = /^\/\/#common[^\n]*\n/m

/** The entry point the meshes use, which the dot shader puts aside. */
const MAIN = 'void main() {'

/** Put the shared functions into a shader that asks for them. */
export const withCommon = (common: string, source: string): string => {
  if (!MARKER.test(source)) {
    throw new Error('the shader has no //#common line for the shared functions')
  }
  return source.replace(MARKER, common)
}

/**
 * The life vertex shader with another entry point in place of its own.
 *
 * A droplet is one square facing the camera, so it needs the same `proj` as
 * every other vertex and none of the rest. Its own `main` replaces the one the
 * meshes use, which is left in place under another name.
 */
export const withOtherMain = (source: string, main: string): string => {
  if (!source.includes(MAIN)) {
    throw new Error('the shader has no main to put aside')
  }
  return `${source.replace(MAIN, 'void main0() {').trimEnd()}\n${main}`
}
