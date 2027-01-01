/**
 * Drawing one frame with WebGL2.
 *
 * The ground is one triangle covering the frame: its fragment shader solves
 * each sight line, so there is no ground mesh and no marching. Everything
 * alive is drawn over it as instanced meshes, and the sky as instanced
 * squares. A split view draws the whole thing twice, into one half of the
 * canvas each.
 *
 * The frame is drawn at `quality` of the display's own pixels while anything
 * moves and at all of them once it stops, and the resting frame also takes
 * four samples a pixel.
 */

import type { Say } from './i18n/say.ts'
import type { Named } from './life/scene.ts'
import { AU } from './constants.ts'
import { type View, view as viewOf, L } from './camera.ts'
import { extinction, frame } from './scales.ts'
import { fall } from './projection.ts'
import { windVector } from './wind.ts'
import { CELL } from './life/motion.ts'
import { COVER_VERTEX, GROUND_FRAGMENT, SPRITE_FRAGMENT, SPRITE_VERTEX } from './shaders/index.ts'
import type { Sandbox } from './state.ts'
import { FIXTURES } from './world.ts'
import { Life } from './life.ts'
import type { Camera } from './life.ts'
import { type Aim, fill, type Label } from './sky/bodies.ts'
import { fillBall } from './sky/ball.ts'
import { fetchText, type Kind, Sky } from './sky/catalogue.ts'
import { PLANETS } from './sky/planets.ts'
import { Sprites, STRIDE } from './sky/sprites.ts'

/** How many powers of ten the viewer's position is reduced by. */
const DECADES = 34

/** How many pixels of the display one CSS pixel is at most. */
const MAX_DPR = 2

/** Beyond this frame height nothing alive is large enough to see. */
const LIFELESS_FRAME = 4e4

/** What one pane drew, which the overlay and the readout are built from. */
export interface Pane {
  /** Where the pane starts in CSS pixels, and how wide it is. */
  readonly x: number
  readonly w: number
  readonly labels: readonly Label[]
}

/** What one frame drew. */
export interface Drawn {
  readonly view: View
  /** The drawing's size in pixels of the display. */
  readonly width: number
  readonly height: number
  /** Whether anything alive was large enough to draw. */
  readonly near: boolean
  /** How many moving parts the frame held. */
  readonly parts: number
  /** What the crosshair found in the sky, if anything. */
  readonly aim: Aim | null
  readonly panes: readonly Pane[]
}

/** What a pane kept from the frame before, for a camera that has not moved. */
interface Kept {
  readonly n: number
  readonly b: Float32Array
  readonly labels: readonly Label[]
}

/** A program and the uniform locations it has been asked for. */
class Uniforms {
  private readonly gl: WebGL2RenderingContext
  private readonly program: WebGLProgram
  private readonly locations = new Map<string, WebGLUniformLocation | null>()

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

/** What the page gives the renderer to draw into and over. */
export interface Surfaces {
  readonly canvas: HTMLCanvasElement
  /** The sphere of view's place on the page, which the renderer draws into. */
  readonly ballBox: HTMLElement
}

/** Why the renderer could not start. */
export interface Failure {
  /**
   * Why the drawing could not be set up, as the reason the driver gave, or
   * nothing where the browser gave no WebGL2 context at all.
   */
  readonly why: string | null
}

export class Renderer {
  private readonly gl: WebGL2RenderingContext
  private readonly surfaces: Surfaces
  private readonly groundProgram: WebGLProgram
  private readonly spriteProgram: WebGLProgram
  private readonly ground: Uniforms
  private readonly spriteSize: WebGLUniformLocation | null
  private readonly cover: WebGLVertexArrayObject
  private readonly spriteArray: WebGLVertexArrayObject
  private readonly spriteBuffer: WebGLBuffer
  private readonly sprites = new Sprites()
  private readonly sky = new Sky()
  private readonly life: Life | null
  private kept = new Map<string, Kept>()
  private aim: Aim | null = null

  private constructor(gl: WebGL2RenderingContext, surfaces: Surfaces, ground: WebGLProgram, sprite: WebGLProgram) {
    this.gl = gl
    this.surfaces = surfaces
    this.groundProgram = ground
    this.spriteProgram = sprite
    this.ground = new Uniforms(gl, ground)
    this.spriteSize = gl.getUniformLocation(sprite, 'uSize')
    this.cover = gl.createVertexArray()
    this.spriteArray = gl.createVertexArray()
    this.spriteBuffer = gl.createBuffer()
    gl.bindVertexArray(this.spriteArray)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuffer)
    const stride = STRIDE * 4
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, stride, 16 * i)
      gl.vertexAttribDivisor(i, 1)
    }
    gl.enableVertexAttribArray(3)
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 48)
    gl.vertexAttribDivisor(3, 1)
    gl.useProgram(ground)
    gl.bindVertexArray(this.cover)
    this.life = Life.create(gl)
    gl.useProgram(ground)
    gl.bindVertexArray(this.cover)
  }

  /** Set up the drawing, or say why the browser or the driver refused it. */
  static create(surfaces: Surfaces): Renderer | Failure {
    const gl = surfaces.canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      stencil: true,
      powerPreference: 'high-performance',
    })
    if (!gl) {
      return { why: null }
    }
    const shader = (type: number, source: string): WebGLShader => {
      const o = gl.createShader(type)
      if (!o) {
        throw new Error('the driver would not make a shader')
      }
      gl.shaderSource(o, source)
      gl.compileShader(o)
      return o
    }
    const link = (vertex: string, fragment: string): WebGLProgram | Failure => {
      const vs = shader(gl.VERTEX_SHADER, vertex)
      const fs = shader(gl.FRAGMENT_SHADER, fragment)
      const p = gl.createProgram()
      gl.attachShader(p, vs)
      gl.attachShader(p, fs)
      gl.linkProgram(p)
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        return {
          why: gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(p) || '',
        }
      }
      return p
    }
    const ground = link(COVER_VERTEX, GROUND_FRAGMENT)
    if ('why' in ground) {
      return ground
    }
    const sprite = link(SPRITE_VERTEX, SPRITE_FRAGMENT)
    if ('why' in sprite) {
      return sprite
    }
    return new Renderer(gl, surfaces, ground, sprite)
  }

  /** Whether anything alive is large enough to see from where the camera is. */
  lively(state: Sandbox, v: View): boolean {
    return this.life !== null && v.eye[1] > 0 && (state.b ? frame(state) < LIFELESS_FRAME : v.start[1] < LIFELESS_FRAME)
  }

  /** Whether anything would move if the clock ran on. */
  alive(state: Sandbox): boolean {
    return (
      Boolean(state.move) &&
      Boolean(state.traffic || state.ships || state.birds || state.sea || state.plants) &&
      this.lively(state, viewOf(state))
    )
  }

  /** Whether a sky catalogue failed to load. */
  get skyFailed(): boolean {
    return this.sky.state.stars === 'failed' || this.sky.state.galaxies === 'failed'
  }

  /** Whether a catalogue the state asked for has yet to arrive. */
  skyLoading(state: Sandbox): boolean {
    return (Boolean(state.stars) && !this.sky.get('stars')) || (Boolean(state.galaxies) && !this.sky.get('galaxies'))
  }

  /** What the crosshair may report, relative to the camera. */
  get items(): readonly Named[] {
    return this.life ? this.life.items : []
  }

  /** Ask for a catalogue the state wants and the sky has not got. */
  private want(state: Sandbox, kind: Kind, done: () => void): void {
    if (state[kind]) {
      this.sky.load(kind, fetchText, done)
    }
  }

  draw(
    say: Say,
    state: Sandbox,
    clock: number,
    fine: boolean,
    same: boolean,
    quality: number,
    redraw: () => void,
  ): Drawn {
    const gl = this.gl
    const cv = this.surfaces.canvas
    const u = this.ground
    this.want(state, 'stars', redraw)
    this.want(state, 'galaxies', redraw)
    const W = cv.clientWidth
    const H = cv.clientHeight
    const dpr = Math.min(devicePixelRatio || 1, MAX_DPR)
    const s = dpr * (fine ? 1 : quality)
    const w = Math.max(2, Math.round(W * s))
    const h = Math.max(2, Math.round(H * s))
    if (cv.width !== w || cv.height !== h) {
      cv.width = w
      cv.height = h
    }
    const v = viewOf(state)
    const g = state.world === 1 ? 0 : L(state)
    const A = v.start
    // Where the sight line through the middle of the frame lands, which the
    // ground shader measures its own detail from.
    const c0 = g && A[1] >= 0 && v.f[1] >= 0 && Math.hypot(v.f[0], v.f[2]) > 0.01 ? fall(A, v.f, g, false) : null
    const at0: readonly (readonly [number, number])[] = [
      [state.x, state.z],
      c0 ? [state.x + A[0] + (v.f[0] / c0.m) * c0.t, state.z + A[2] + (v.f[2] / c0.m) * c0.t] : [0, 0],
    ]
    // The position is reduced modulo each grid spacing in 64 bits here, so
    // that metre-sized detail stays sharp a light-year out.
    const off: number[] = []
    for (const a of at0) {
      for (let i = 0; i < DECADES; i++) {
        const P = 10 ** i
        const m = (q: number): number => (((q + 0.5 * P) % (2 * P)) + 2 * P) % (2 * P)
        off.push(m(a[0]), m(a[1]))
      }
    }
    gl.uniform3fv(u.at('uForward'), v.f)
    gl.uniform3fv(u.at('uRight'), v.r)
    gl.uniform3fv(u.at('uUp'), v.u)
    gl.uniform3fv(u.at('uFocus'), v.F)
    gl.uniform3fv(u.at('uEye'), v.eye)
    gl.uniform1f(u.at('uHalfFrame'), v.half)
    gl.uniform1f(u.at('uOverDist'), v.k)
    gl.uniform1f(u.at('uAir'), extinction(state))
    gl.uniform1i(u.at('uSamples'), fine ? 4 : 1)
    gl.uniform2fv(u.at('uGridOffset'), off)
    gl.uniform2fv(u.at('uWorldAt'), at0.flat())
    gl.uniform1fv(
      u.at('uNorthPhase'),
      at0.map(a => ((a[1] % 8.4) + 8.4) % 8.4),
    )
    gl.uniform1i(u.at('uFarFrame'), c0 ? 1 : 0)
    gl.uniform3fv(u.at('uStart'), A)
    gl.uniform1f(u.at('uSpread'), v.G)
    gl.uniform1f(u.at('uNearLimit'), v.lm)
    gl.uniform1f(u.at('uDist'), v.D)

    const real = Boolean(state.stars || state.planets || state.galaxies)
    const sun = PLANETS[0]
    /** How many metres one pixel covers at the focus point. */
    const pxm = (2 * v.half) / H
    const near = this.lively(state, v)
    const zoom = state.b ? 1 : Math.max(1, 60 / state.fov)
    const cam: Camera = {
      x: state.x,
      z: state.z,
      near,
      zoom,
      base: v.eye[1] < 0 || (state.b && pxm > 300) ? null : FIXTURES,
      train: state.b ? Math.min(2e4, 2 * frame(state) + 1500) : Math.min(6e4, 5000 * zoom),
      cars: state.b ? Math.min(4000, frame(state) + 300) : Math.min(9000, 1400 * zoom),
      same,
      frame: state.b ? frame(state) : 0,
      h: state.b ? 0 : Math.max(0, v.start[1]),
      reach:
        !near || !state.plants
          ? 0
          : state.b
            ? frame(state) < 6000
              ? 1.6 * frame(state) + 60
              : 0
            : v.start[1] < 9000
              ? 1e5
              : 0,
      cull:
        state.b === 0 && !g && Math.abs(state.pitch) < 30
          ? [
              Math.sin((state.yaw * Math.PI) / 180),
              Math.cos((state.yaw * Math.PI) / 180),
              Math.atan(v.k * v.half * Math.hypot(1, (state.world === 2 ? w / 2 : w) / h)) * 1.12 + 0.04,
            ]
          : null,
    }
    const life = this.life
    if (life) {
      life.update(clock, cam, state)
      const a = life.phases(clock, at0[0][1])
      const b = life.phases(clock, at0[1][1])
      gl.uniform1fv(u.at('uTrainPhase'), [a[0], b[0]])
      gl.uniform1fv(u.at('uCarPhase'), [a[1], a[2], b[1], b[2]])
      gl.useProgram(this.groundProgram)
      gl.bindVertexArray(this.cover)
    }
    gl.uniform2i(u.at('uShow'), state.plants, state.traffic)
    gl.uniform2fv(u.at('uWind'), windVector(state.wind, state.windFrom))
    // The grid's lines are bit 0 of the choice and its squares bit 1.
    gl.uniform2f(u.at('uGrid'), state.grid & 1 ? state.gridInk : 0, state.grid & 2 ? state.gridInk : 0)
    // The modelled cars reach one cell further than cam.cars, so the painted
    // ones stop one cell further too and neither a gap nor a doubled car is
    // left where the two meet.
    gl.uniform2f(u.at('uSolid'), near ? cam.train : 0, near ? cam.cars + CELL : 0)
    gl.uniform1f(u.at('uClock'), clock % 3600)
    gl.uniform2i(u.at('uBack'), state.stars ? 0 : 1, state.planets ? 0 : 1)
    gl.uniform1f(u.at('uNight'), real ? 1 : 0)
    gl.uniform1f(u.at('uShift'), state.shift)
    gl.uniform3f(u.at('uSunAt'), (sun.at[0] - state.x) / AU, sun.at[1] / AU, (sun.at[2] - state.z) / AU)

    if (!same) {
      this.aim = null
      this.kept = new Map()
    }
    const panes: Pane[] = []
    const drawSprites = (n: number, pw: number, ph: number, b: Float32Array): void => {
      if (!n) {
        return
      }
      gl.useProgram(this.spriteProgram)
      gl.bindVertexArray(this.spriteArray)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, b.subarray(0, STRIDE * n), gl.STREAM_DRAW)
      gl.uniform2f(this.spriteSize, pw, ph)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.depthFunc(gl.LESS)
      gl.depthMask(false)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)
      gl.depthMask(true)
      gl.depthFunc(gl.ALWAYS)
      gl.disable(gl.BLEND)
      gl.useProgram(this.groundProgram)
      gl.bindVertexArray(this.cover)
    }
    gl.disable(gl.BLEND)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.ALWAYS)
    gl.enable(gl.SCISSOR_TEST)
    gl.uniform1i(u.at('uMode'), 0)
    const pane = (x: number, pw: number, world: number): void => {
      const ball = world === 1
      gl.viewport(x, 0, pw, h)
      gl.scissor(x, 0, pw, h)
      gl.uniform4f(u.at('uPane'), x, 0, pw, h)
      gl.uniform1i(u.at('uBall'), ball ? 1 : 0)
      gl.uniform1f(u.at('uFallRadius'), ball ? 0 : g)
      gl.clearStencil(0)
      gl.clear(gl.STENCIL_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      const after =
        life && v.eye[1] > 0
          ? life.draw(v, {
              asp: pw / h,
              L: ball ? 0 : g,
              ball: ball ? 1 : 0,
              air: extinction(state),
              shift: state.shift,
              T: clock % 3600,
              plants: cam.reach > 0,
            })
          : null
      gl.depthFunc(gl.ALWAYS)
      gl.disable(gl.BLEND)
      gl.depthMask(true)
      if (real) {
        const key = String(x)
        let k = this.kept.get(key)
        if (!k) {
          const filled = fill(this.sprites, say, state, v, this.sky, ball, pw / h, h, s, x === 0)
          this.aim ??= filled.aim
          k = { n: filled.count, b: this.sprites.snapshot(), labels: filled.labels }
          this.kept.set(key, k)
        }
        drawSprites(k.n, pw, h, k.b)
        panes.push({ x: x / s, w: pw / s, labels: k.labels })
      }
      after?.()
      gl.depthFunc(gl.ALWAYS)
      gl.useProgram(this.groundProgram)
      gl.bindVertexArray(this.cover)
    }
    if (state.world === 2) {
      const m = w >> 1
      pane(0, m, 0)
      pane(m, w - m, 1)
    } else {
      pane(0, w, state.world)
    }

    // The sphere of view is drawn into the panel, over the element that holds
    // its place.
    const br = this.surfaces.ballBox.getBoundingClientRect()
    const cr = cv.getBoundingClientRect()
    if (state.ball && br.width) {
      const x = Math.round((br.left - cr.left) * s)
      const y = Math.round((cr.bottom - br.bottom) * s)
      const n = Math.round(br.height * s)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.viewport(x, y, n, n)
      gl.scissor(x, y, n, n)
      gl.uniform1i(u.at('uMode'), 1)
      gl.uniform1i(u.at('uBall'), state.world === 1 ? 1 : 0)
      gl.uniform1f(u.at('uFallRadius'), g)
      gl.uniform4f(u.at('uPane'), x, y, (state.world === 2 ? w / 2 : w) / h, n)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.disable(gl.BLEND)
      if (real) {
        let k = this.kept.get('ball')
        if (!k) {
          k = {
            n: fillBall(this.sprites, state, v, this.sky, s),
            b: this.sprites.snapshot(),
            labels: [],
          }
          this.kept.set('ball', k)
        }
        drawSprites(k.n, n, n, k.b)
      }
    }
    return {
      view: v,
      width: w,
      height: h,
      near,
      parts: life ? life.count() : 0,
      aim: this.aim,
      panes,
    }
  }
}
