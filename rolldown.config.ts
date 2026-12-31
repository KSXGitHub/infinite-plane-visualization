import { defineConfig } from 'rolldown'

/**
 * One bundle, served from wherever the page is unpacked.
 *
 * The site has to work at the root of an Artifact and under
 * `/infinite-plane-visualization/` on GitHub Pages, so nothing here may
 * produce an absolute path. The bundle's name is fixed rather than hashed
 * because an Artifact keeps the files of earlier versions, and a hashed name
 * would leave a new one beside each old one.
 *
 * A `.glsl` file is read as text and inlined as a string, which is what the
 * `with { type: 'text' }` on each shader import asks for and what
 * `src/shaders/glsl.d.ts` types.
 */
export default defineConfig({
  input: 'src/main.ts',
  moduleTypes: { '.glsl': 'text' },
  // The browser the site is built for, so anything newer than it is lowered
  // rather than shipped and left to fail there.
  transform: { target: 'firefox136' },
  output: {
    dir: 'dist',
    entryFileNames: 'main.js',
    format: 'iife',
  },
})
