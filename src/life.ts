/**
 * Everything that stands, drives, flies or swims on the plane.
 *
 * All of it is drawn as instances of a few meshes, through a vertex shader
 * that bends each vertex along the same light paths the ground uses, so it
 * also works on Earth, in falling light and in parallel projection.
 *
 * Model space is +z forward, +x right and +y up; the world is x east, y up and
 * z north; units are metres and seconds.
 */

import type { View } from './camera.ts'
import { Planter } from './life/flora.ts'
import { Gpu, type PaneOptions } from './life/gpu.ts'
import { buildMeshes } from './life/models.ts'
import { CELL, LANES, TRAIN } from './life/motion.ts'
import { type Camera, type Named, Scene } from './life/scene.ts'
import type { Sandbox } from './state.ts'

export type { Camera, PaneOptions }

/** How far the painted cars repeat before the pattern starts again. */
const ROAD_PERIOD = CELL * 4096

const mod = (a: number, b: number): number => ((a % b) + b) % b

export class Life {
  private readonly scene = new Scene()
  private readonly planter = new Planter()
  private readonly gpu: Gpu

  private constructor(gpu: Gpu) {
    this.gpu = gpu
  }

  /** Set up the life drawing, or report that the driver refused a shader. */
  static create(gl: WebGL2RenderingContext): Life | null {
    const gpu = Gpu.create(gl, buildMeshes())
    return gpu && new Life(gpu)
  }

  /** Fill the frame at time `T` and hand it to the GPU. */
  update(T: number, cam: Camera, show: Sandbox): void {
    this.scene.fill(T, cam, show)
    this.gpu.posX = this.scene.X
    this.gpu.posZ = this.scene.Z
    this.gpu.upload(this.scene)
    if (cam.same) {
      return
    }
    // The plants do not move, so they are collected only when the camera does.
    if (cam.reach > 0 && show.plants) {
      this.gpu.uploadPlants(this.planter.collect(cam), this.planter.data)
    } else {
      this.gpu.clearPlants()
    }
  }

  draw(view: View, o: PaneOptions): () => void {
    return this.gpu.draw(view, o)
  }

  /** What the crosshair may report, relative to the camera. */
  get items(): readonly Named[] {
    return [...this.scene.items, ...this.gpu.named]
  }

  /** How many moving parts the frame holds. */
  count(): number {
    return this.gpu.count()
  }

  /**
   * Where the painted far-away trains and cars are.
   *
   * Beyond the distance they are drawn as solids, the ground shader paints
   * them instead, and it needs to know how far along the pattern each one is
   * at `z` so that a painted train lines up with the solid one ahead of it.
   */
  phases(T: number, z: number): number[] {
    return [
      mod(z - (TRAIN.v * T + TRAIN.z0 - TRAIN.len / 2), TRAIN.gap),
      ...LANES.map(l => mod(z - l.v * T, ROAD_PERIOD)),
    ]
  }
}
