import type { JobId } from './jobs';
import type { MaterialId } from './resources';

/**
 * Bina tanımları (GDD Bölüm 12). M1'de binaların haritada yeri yoktur;
 * yalnızca sayıları, işçileri ve etkileri simüle edilir. Boyut ve konum M2'de.
 */

export type BuildingType =
  | 'town_square'
  | 'tent'
  | 'house'
  | 'gatherer_hut'
  | 'hunter_cabin'
  | 'fishing_dock'
  | 'field'
  | 'woodcutter_camp'
  | 'firewood_splitter'
  | 'quarry'
  | 'granary';

export interface BuildingDef {
  nameKey: string;
  cost: Partial<Record<MaterialId, number>>;
  /** İnşaat için gereken işçi-günü. */
  buildWork: number;
  housing?: {
    capacity: number;
    /** Yakacak tüketimi çarpanı (çadır soğuk tutar). */
    heatMultiplier: number;
  };
  job?: JobId;
  maxWorkers?: number;
  /** Ambar: bozulmayı yarıya indiren gıda kapasitesi. */
  granaryCapacity?: number;
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  town_square: { nameKey: 'building.town_square', cost: {}, buildWork: 0 },
  tent: {
    nameKey: 'building.tent',
    cost: { logs: 4 },
    buildWork: 2,
    housing: { capacity: 4, heatMultiplier: 1.3 },
  },
  house: {
    nameKey: 'building.house',
    cost: { logs: 20, stone: 6 },
    buildWork: 30,
    housing: { capacity: 6, heatMultiplier: 1 },
  },
  gatherer_hut: {
    nameKey: 'building.gatherer_hut',
    cost: { logs: 12 },
    buildWork: 12,
    job: 'gatherer',
    maxWorkers: 3,
  },
  hunter_cabin: {
    nameKey: 'building.hunter_cabin',
    cost: { logs: 14, stone: 2 },
    buildWork: 14,
    job: 'hunter',
    maxWorkers: 2,
  },
  fishing_dock: {
    nameKey: 'building.fishing_dock',
    cost: { logs: 16 },
    buildWork: 16,
    job: 'fisher',
    maxWorkers: 3,
  },
  field: { nameKey: 'building.field', cost: { logs: 4 }, buildWork: 6, job: 'farmer', maxWorkers: 4 },
  woodcutter_camp: {
    nameKey: 'building.woodcutter_camp',
    cost: { logs: 10 },
    buildWork: 10,
    job: 'woodcutter',
    maxWorkers: 4,
  },
  firewood_splitter: {
    nameKey: 'building.firewood_splitter',
    cost: { logs: 14 },
    buildWork: 12,
    job: 'splitter',
    maxWorkers: 2,
  },
  quarry: { nameKey: 'building.quarry', cost: { logs: 15 }, buildWork: 20, job: 'quarrier', maxWorkers: 3 },
  granary: {
    nameKey: 'building.granary',
    cost: { logs: 30, stone: 12 },
    buildWork: 40,
    granaryCapacity: 1500,
  },
};
