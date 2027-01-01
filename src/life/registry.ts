/**
 * The catalogue of meshes, built once per graphics context.
 *
 * A mesh is registered under the name the scene refers to it by, which is also
 * the name the crosshair reports for a fixed thing standing on the plane.
 *
 * Registration splits the mesh first, because every mesh is drawn through the
 * bending vertex shader and a long edge would be drawn straight across a curve.
 */

import { type Mesh, VERTEX } from './mesh.ts'

/** Which of the vertex shader's shapes a mesh is animated as. */
export const KIND = {
  solid: 0,
  bird: 1,
  swimmer: 2,
  plant: 3,
} as const

export type Kind = (typeof KIND)[keyof typeof KIND]

export interface Options {
  readonly kind?: Kind
  /** Whether the mesh is a sheet lit from both sides rather than a solid. */
  readonly thin?: number
  /** Half the wingspan for a bird, or the body length for a swimmer. */
  readonly span?: number
  /** Whether it casts a shadow on the ground. */
  readonly shadow?: number
  /** The longest edge it may keep, in metres. Defaults to 13. */
  readonly max?: number
}

export interface MeshSpec extends Options {
  /** How many vertices it holds. */
  readonly n: number
  /** The vertices, which are dropped once the GPU holds them. */
  data: number[] | null
}

/** The longest edge a mesh keeps unless it asks for another limit. */
export const LONGEST_EDGE = 13

/**
 * A catalogue, in the order the meshes were registered.
 *
 * The order reaches the viewer: it is the order the see-through passes draw
 * in, where what is drawn later lies over what came before.
 */
export type Catalogue = Map<string, MeshSpec>

export type Define = (name: string, m: Mesh, o?: Options) => void

/** A `Define` that fills the given catalogue. */
export const defineInto =
  (into: Catalogue): Define =>
  (name, m, o = {}) => {
    m.split(o.max ?? LONGEST_EDGE)
    into.set(name, { ...o, n: m.d.length / VERTEX, data: m.d })
  }
