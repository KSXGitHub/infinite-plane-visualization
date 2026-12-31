/**
 * The shader sources, assembled.
 *
 * Each shader is its own file and carries its own `#version` line, because
 * that line has to come first in whatever the driver is handed. The functions
 * both the ground and the life shaders use live in `common.glsl`, which is
 * spliced in where a shader writes `//#common`: GLSL has no way to include
 * another file, so the splice happens here.
 */

import common from './common.glsl' with { type: 'text' }
import groundSource from './ground.frag.glsl' with { type: 'text' }
import spriteVertexSource from './sprite.vert.glsl' with { type: 'text' }
import spriteFragmentSource from './sprite.frag.glsl' with { type: 'text' }
import lifeVertexSource from './life.vert.glsl' with { type: 'text' }
import lifeFragmentSource from './life.frag.glsl' with { type: 'text' }
import dotMain from './dot.vert.glsl' with { type: 'text' }
import coverSource from './cover.vert.glsl' with { type: 'text' }

/** The line a shader writes where the shared functions go. */
const MARKER = /^\/\/#common[^\n]*\n/m

/** Put the shared functions into a shader that asks for them. */
export const withCommon = (source: string): string => {
  if (!MARKER.test(source)) {
    throw new Error('the shader has no //#common line for the shared functions')
  }
  return source.replace(MARKER, common)
}

export const GROUND_FRAGMENT = withCommon(groundSource)
export const SPRITE_VERTEX = spriteVertexSource
export const SPRITE_FRAGMENT = spriteFragmentSource
export const LIFE_VERTEX = withCommon(lifeVertexSource)
export const LIFE_FRAGMENT = withCommon(lifeFragmentSource)

/**
 * The dot shader: the life vertex shader with a different entry point.
 *
 * A droplet is one square facing the camera, so it needs the same `proj` as
 * every other vertex and none of the rest. Its own `main` replaces the one the
 * meshes use, which is left in place under another name.
 */
export const DOT_VERTEX = `${LIFE_VERTEX.replace('void main(){', 'void main0(){').trimEnd()}\n${dotMain}`

export const COVER_VERTEX = coverSource
