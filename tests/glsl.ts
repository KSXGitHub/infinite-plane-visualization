/**
 * Reading a `.glsl` file as text, the way the bundler does.
 *
 * `src/shaders/` imports each shader with `with { type: 'text' }`, which
 * rolldown inlines as a string. Node knows no such type, so a module that
 * reaches a shader cannot be imported under the test runner without this.
 * `justfile` passes it to node, and it registers a hook that hands back the
 * file's text as the module's default export.
 */

import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

registerHooks({
  resolve: (specifier, context, next) =>
    specifier.endsWith('.glsl')
      ? { url: new URL(specifier, context.parentURL).href, format: 'module', shortCircuit: true }
      : next(specifier, context),
  load: (url, context, next) =>
    url.endsWith('.glsl')
      ? {
          format: 'module',
          shortCircuit: true,
          source: `export default ${JSON.stringify(readFileSync(fileURLToPath(url), 'utf8'))}`,
        }
      : next(url, context),
})
