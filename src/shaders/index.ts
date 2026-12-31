/**
 * The shader sources, assembled.
 *
 * Each shader is its own file and carries its own `#version` line, because
 * that line has to come first in whatever the driver is handed. How a source
 * is put together out of its pieces is in `src/shaders/compose.ts`, which has
 * no shader of its own to import and so can be read by the tests.
 */

import common from './common.glsl' with { type: 'text' }
import groundSource from './ground.frag.glsl' with { type: 'text' }
import spriteVertexSource from './sprite.vert.glsl' with { type: 'text' }
import spriteFragmentSource from './sprite.frag.glsl' with { type: 'text' }
import lifeVertexSource from './life.vert.glsl' with { type: 'text' }
import lifeFragmentSource from './life.frag.glsl' with { type: 'text' }
import dotMain from './dot.vert.glsl' with { type: 'text' }
import coverSource from './cover.vert.glsl' with { type: 'text' }
import { withCommon, withOtherMain } from './compose.ts'

export const GROUND_FRAGMENT = withCommon(common, groundSource)
export const SPRITE_VERTEX = spriteVertexSource
export const SPRITE_FRAGMENT = spriteFragmentSource
export const LIFE_VERTEX = withCommon(common, lifeVertexSource)
export const LIFE_FRAGMENT = withCommon(common, lifeFragmentSource)
export const DOT_VERTEX = withOtherMain(LIFE_VERTEX, dotMain)

export const COVER_VERTEX = coverSource
