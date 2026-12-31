/**
 * How TypeScript reads a `.glsl` import.
 *
 * The bundler inlines the file as a string, and the import attribute is what
 * selects this declaration, so an import that leaves the attribute out is an
 * error rather than an untyped value.
 */
declare module '*.glsl' with { type: 'text' } {
  const source: string
  export default source
}
