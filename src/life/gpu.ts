/**
 * Handing the scene to the GPU.
 *
 * Every instance of a frame goes into one buffer and every mesh is drawn from
 * a slice of it, so a frame costs one upload rather than one per mesh. The
 * plants have a buffer of their own, because they are refilled only when the
 * camera moves.
 *
 * The passes, in the order they run: the solids, then their shadows with the
 * stencil keeping overlapping ones from darkening each other, then, after the
 * stars have been drawn, the see-through things and the droplets.
 */

import type { View } from '../camera.ts'
import { DOT_VERTEX, LIFE_FRAGMENT, LIFE_VERTEX } from '../shaders/index.ts'
import type { Flora } from './flora.ts'
import { PLANT_INSTANCE } from './flora.ts'
import { VERTEX } from './mesh.ts'
import type { Catalogue } from './registry.ts'
import { DOT, INSTANCE, type Scene } from './scene.ts'

/** How many bytes one vertex takes. */
const VERTEX_BYTES = VERTEX * 4

/** How many bytes one instance takes. */
const INSTANCE_BYTES = INSTANCE * 4

/** How many bytes one droplet takes. */
const DOT_BYTES = DOT * 4

/** How many bytes one plant takes. */
const PLANT_BYTES = PLANT_INSTANCE * 4

/** The first attribute an instance is read from. */
const FIRST_INSTANCE_ATTRIBUTE = 4

/** What one pane needs from the sandbox to be drawn. */
export interface PaneOptions {
  /** The pane's width in half-frames. */
  readonly asp: number
  /** How far out falling light turns back, or 0 for straight light. */
  readonly L: number
  /** Whether this pane shows the round Earth. */
  readonly ball: number
  /** How much of the light the air absorbs per metre. */
  readonly air: number
  /** Whether gravity's colour shift is shown. */
  readonly shift: number
  /** The clock, in seconds. */
  readonly T: number
  /** Whether any plants were collected for this frame. */
  readonly plants: boolean
}

/** A program and the uniform locations it has been asked for. */
class Program {
  private readonly locations = new Map<string, WebGLUniformLocation | null>()
  private readonly gl: WebGL2RenderingContext
  readonly program: WebGLProgram

  constructor(gl: WebGL2RenderingContext, program: WebGLProgram) {
    this.gl = gl
    this.program = program
  }

  at(name: string): WebGLUniformLocation | null {
    let found = this.locations.get(name)
    if (found === undefined) {
      found = this.gl.getUniformLocation(this.program, name)
      this.locations.set(name, found)
    }
    return found
  }
}

const compile = (gl: WebGL2RenderingContext, vertex: string, fragment: string): Program | null => {
  const p = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const o = gl.createShader(type)
    if (!o) {
      return null
    }
    gl.shaderSource(o, source)
    gl.compileShader(o)
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) {
      console.error('life shader', gl.getShaderInfoLog(o))
    }
    gl.attachShader(p, o)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    console.error('life link', gl.getProgramInfoLog(p))
    return null
  }
  return new Program(gl, p)
}

/** Where one mesh's instances sit in the buffer. */
interface Slice {
  readonly offset: number
  readonly count: number
}

export class Gpu {
  private readonly gl: WebGL2RenderingContext
  private readonly meshes: Catalogue
  private readonly arrays = new Map<string, WebGLVertexArrayObject>()
  private readonly instances: WebGLBuffer
  private readonly plantBuffer: WebGLBuffer
  private readonly dotArray: WebGLVertexArrayObject
  private readonly solid: Program
  private readonly droplet: Program
  private data = new Float32Array(4096)
  private solids = new Map<string, Slice>()
  private softs = new Map<string, Slice>()
  private flora: Flora = { bins: new Map(), named: [], used: 0 }
  private dotOffset = 0
  private dotCount = 0
  /** How many floats the last frame's instances took. */
  total = 0
  /** Where the camera was when the frame was filled, which the plants need. */
  posX = 0
  posZ = 0

  private constructor(gl: WebGL2RenderingContext, meshes: Catalogue, solid: Program, droplet: Program) {
    this.gl = gl
    this.meshes = meshes
    this.solid = solid
    this.droplet = droplet
    this.instances = gl.createBuffer()
    this.plantBuffer = gl.createBuffer()
    for (const [name, q] of meshes) {
      const vao = gl.createVertexArray()
      this.arrays.set(name, vao)
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q.data ?? []), gl.STATIC_DRAW)
      q.data = null
      const layout: readonly (readonly [number, number, number])[] = [
        [0, 3, 0],
        [1, 3, 12],
        [2, 3, 24],
        [3, 1, 36],
      ]
      for (const [l, n, o] of layout) {
        gl.enableVertexAttribArray(l)
        gl.vertexAttribPointer(l, n, gl.FLOAT, false, VERTEX_BYTES, o)
      }
      // A plant is placed from two attributes and everything else from four.
      const attributes = q.kind === 3 ? 6 : 8
      for (let i = FIRST_INSTANCE_ATTRIBUTE; i < attributes; i++) {
        gl.enableVertexAttribArray(i)
        gl.vertexAttribDivisor(i, 1)
      }
    }
    this.dotArray = gl.createVertexArray()
    gl.bindVertexArray(this.dotArray)
    for (let i = FIRST_INSTANCE_ATTRIBUTE; i < 6; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribDivisor(i, 1)
    }
    gl.bindVertexArray(null)
  }

  /** Set up the life drawing, or report that the driver refused a shader. */
  static create(gl: WebGL2RenderingContext, meshes: Catalogue): Gpu | null {
    const solid = compile(gl, LIFE_VERTEX, LIFE_FRAGMENT)
    const droplet = compile(gl, DOT_VERTEX, LIFE_FRAGMENT)
    return solid && droplet ? new Gpu(gl, meshes, solid, droplet) : null
  }

  /** Put the frame's instances and droplets into one buffer. */
  upload(scene: Scene): void {
    let total = 0
    for (const q of [scene.list, scene.soft]) {
      for (const v of q.values()) {
        total += v.length
      }
    }
    total += scene.dots.length
    this.total = total
    if (this.data.length < total) {
      this.data = new Float32Array(Math.max(total * 2, 4096))
    }
    let o = 0
    this.solids = new Map()
    this.softs = new Map()
    for (const [q, into] of [
      [scene.list, this.solids],
      [scene.soft, this.softs],
    ] as const) {
      for (const [k, v] of q) {
        this.data.set(v, o)
        into.set(k, { offset: o * 4, count: v.length / INSTANCE })
        o += v.length
      }
    }
    this.data.set(scene.dots, o)
    this.dotOffset = o * 4
    this.dotCount = scene.dots.length / DOT
    o += scene.dots.length
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.instances)
    this.gl.bufferData(this.gl.ARRAY_BUFFER, this.data.subarray(0, o), this.gl.STREAM_DRAW)
  }

  /** Put the plants into their own buffer, which outlives the frame. */
  uploadPlants(flora: Flora, data: Float32Array): void {
    this.flora = flora
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.plantBuffer)
    this.gl.bufferData(this.gl.ARRAY_BUFFER, data.subarray(0, flora.used), this.gl.DYNAMIC_DRAW)
  }

  /** Forget the plants, for a frame that draws none. */
  clearPlants(): void {
    this.flora = { bins: new Map(), named: [], used: 0 }
  }

  /** The plants the crosshair may report. */
  get named(): Flora['named'] {
    return this.flora.named
  }

  /** How many instances the frame holds, plants included. */
  count(): number {
    let plants = 0
    for (const b of this.flora.bins.values()) {
      plants += b.count
    }
    return this.total / INSTANCE + plants
  }

  /**
   * Draw one pane's solids and shadows, and give back what draws the
   * see-through things once the stars are down.
   */
  draw(view: View, o: PaneOptions): () => void {
    const gl = this.gl
    const set = (p: Program): Program => {
      gl.useProgram(p.program)
      gl.uniform3fv(p.at('uForward'), view.f)
      gl.uniform3fv(p.at('uRight'), view.r)
      gl.uniform3fv(p.at('uUp'), view.u)
      gl.uniform3fv(p.at('uFocus'), view.F)
      gl.uniform3fv(p.at('uStart'), view.start)
      gl.uniform3fv(p.at('uEye'), view.eye)
      gl.uniform1f(p.at('uHalfFrame'), view.half)
      gl.uniform1f(p.at('uOverDist'), view.k)
      gl.uniform1f(p.at('uSpread'), view.G)
      gl.uniform1f(p.at('uFallRadius'), o.L)
      gl.uniform1f(p.at('uAsp'), o.asp)
      gl.uniform1f(p.at('uTime'), o.T)
      gl.uniform1i(p.at('uBall'), o.ball)
      gl.uniform1f(p.at('uAir'), o.air)
      gl.uniform1f(p.at('uShift'), o.shift)
      gl.uniform2f(p.at('uPosW'), this.posX, this.posZ)
      return p
    }
    const u = set(this.solid)
    const bindInstances = (offset: number, n: number, stride: number): void => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instances)
      for (let i = 0; i < n; i++) {
        gl.vertexAttribPointer(FIRST_INSTANCE_ATTRIBUTE + i, 4, gl.FLOAT, false, stride, offset + 16 * i)
      }
    }
    const mob = (src: Map<string, Slice>, shadows: boolean): void => {
      for (const [k, slice] of src) {
        const q = this.meshes.get(k)
        const vao = this.arrays.get(k)
        if (!q || !vao || (shadows && !q.shadow)) {
          continue
        }
        gl.bindVertexArray(vao)
        bindInstances(slice.offset, 4, INSTANCE_BYTES)
        gl.uniform1i(u.at('uKind'), q.kind ?? 0)
        gl.uniform1i(u.at('uThin'), q.thin ?? 0)
        gl.uniform1f(u.at('uSpan'), q.span ?? 1)
        gl.drawArraysInstanced(gl.TRIANGLES, 0, q.n, slice.count)
      }
    }
    const plants = (shadows: boolean): void => {
      if (!o.plants) {
        return
      }
      gl.uniform1i(u.at('uKind'), 3)
      for (const [k, bin] of this.flora.bins) {
        const q = this.meshes.get(k)
        const vao = this.arrays.get(k)
        if (!q || !vao || (shadows && !q.shadow)) {
          continue
        }
        gl.bindVertexArray(vao)
        gl.bindBuffer(gl.ARRAY_BUFFER, this.plantBuffer)
        for (let i = 0; i < 2; i++) {
          gl.vertexAttribPointer(FIRST_INSTANCE_ATTRIBUTE + i, 4, gl.FLOAT, false, PLANT_BYTES, bin.offset + 16 * i)
        }
        gl.uniform1i(u.at('uThin'), q.thin ?? 0)
        gl.uniform1f(u.at('uSway'), bin.sway)
        gl.drawArraysInstanced(gl.TRIANGLES, 0, q.n, bin.count)
      }
    }
    gl.disable(gl.BLEND)
    gl.depthFunc(gl.LESS)
    gl.depthMask(true)
    gl.uniform1i(u.at('uPass'), 0)
    gl.uniform1f(u.at('uFlat'), 0)
    mob(this.solids, false)
    plants(false)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.depthMask(false)
    // The stencil keeps two shadows that overlap from darkening each other.
    gl.enable(gl.STENCIL_TEST)
    gl.stencilFunc(gl.EQUAL, 0, 255)
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR)
    gl.uniform1i(u.at('uPass'), 1)
    gl.uniform1f(u.at('uFlat'), 6e-4)
    mob(this.solids, true)
    plants(true)
    gl.disable(gl.STENCIL_TEST)
    return () => {
      const w = set(this.solid)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.depthFunc(gl.LESS)
      gl.depthMask(false)
      gl.uniform1i(w.at('uPass'), 2)
      gl.uniform1f(w.at('uFlat'), 4e-4)
      for (const [k, slice] of this.softs) {
        const q = this.meshes.get(k)
        const vao = this.arrays.get(k)
        if (!q || !vao) {
          continue
        }
        gl.bindVertexArray(vao)
        bindInstances(slice.offset, 4, INSTANCE_BYTES)
        gl.uniform1i(w.at('uKind'), 0)
        gl.uniform1i(w.at('uThin'), 1)
        gl.drawArraysInstanced(gl.TRIANGLES, 0, q.n, slice.count)
      }
      if (this.dotCount) {
        const d = set(this.droplet)
        gl.uniform1i(d.at('uPass'), 3)
        gl.uniform1f(d.at('uFlat'), 0)
        gl.bindVertexArray(this.dotArray)
        bindInstances(this.dotOffset, 2, DOT_BYTES)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.dotCount)
      }
      gl.depthMask(true)
      gl.disable(gl.BLEND)
    }
  }
}
