/**
 * Building every mesh of the scene, once per graphics context.
 *
 * The geometry is rebuilt rather than kept, because the vertices are handed to
 * the GPU and dropped: a context that is lost and restored needs them again.
 */

import { type Catalogue, defineInto } from './registry.ts'
import { register as aircraft } from './models/aircraft.ts'
import { register as birds } from './models/birds.ts'
import { register as dock } from './models/dock.ts'
import { register as elephants } from './models/elephants.ts'
import { register as fixtures } from './models/fixtures.ts'
import { register as foam } from './models/foam.ts'
import { register as grazers } from './models/grazers.ts'
import { register as islands } from './models/islands.ts'
import { register as plants } from './models/plants.ts'
import { register as rail } from './models/rail.ts'
import { register as road } from './models/road.ts'
import { register as shore } from './models/shore.ts'
import { register as sea } from './models/sea.ts'
import { register as ships } from './models/ships.ts'

export const buildMeshes = (): Catalogue => {
  const catalogue: Catalogue = new Map()
  const def = defineInto(catalogue)
  for (const register of [
    fixtures,
    ships,
    rail,
    road,
    aircraft,
    birds,
    sea,
    plants,
    dock,
    foam,
    shore,
    grazers,
    elephants,
    islands,
  ]) {
    register(def)
  }
  return catalogue
}
