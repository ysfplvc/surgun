import type { JobId } from './jobs';
import type { MaterialId } from './resources';

/**
 * Bina tanımları (GDD Bölüm 12).
 * Boyutlar karo cinsindendir (1 karo ≈ 2 m). Döndürülen binada genişlik ve derinlik yer değiştirir.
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

/**
 * Konum şartları (GDD 12.4):
 *  - waterEdge: binanın bir kenarı suya değmeli.
 *  - nearStone: belirtilen uzaklıkta kayalık olmalı.
 *  - nearForest: belirtilen uzaklıkta orman olmalı.
 */
export type PlacementRule =
  | { kind: 'waterEdge' }
  | { kind: 'nearStone'; distance: number }
  | { kind: 'nearForest'; distance: number };

export type BuildCategory = 'housing' | 'food' | 'materials' | 'storage';

export interface BuildingDef {
  nameKey: string;
  cost: Partial<Record<MaterialId, number>>;
  /** İnşaat için gereken işçi-günü. */
  buildWork: number;
  /** Kaplanan alan: genişlik (x) × derinlik (y), karo. */
  size: { w: number; h: number };
  /** İnşa menüsündeki grup. Yoksa oyuncu bu binayı inşa edemez (ör. köy meydanı). */
  category?: BuildCategory;
  placement?: PlacementRule;
  /** Köylüler üzerinden yürüyebilir (tarla, meydan). */
  walkable?: boolean;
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
  town_square: { nameKey: 'building.town_square', cost: {}, buildWork: 0, size: { w: 4, h: 4 }, walkable: true },
  tent: {
    nameKey: 'building.tent',
    cost: { logs: 4 },
    buildWork: 2,
    size: { w: 2, h: 2 },
    category: 'housing',
    housing: { capacity: 4, heatMultiplier: 1.3 },
  },
  house: {
    nameKey: 'building.house',
    cost: { logs: 20, stone: 6 },
    buildWork: 30,
    size: { w: 3, h: 2 },
    category: 'housing',
    housing: { capacity: 6, heatMultiplier: 1 },
  },
  gatherer_hut: {
    nameKey: 'building.gatherer_hut',
    cost: { logs: 12 },
    buildWork: 12,
    size: { w: 2, h: 2 },
    category: 'food',
    placement: { kind: 'nearForest', distance: 10 },
    job: 'gatherer',
    maxWorkers: 3,
  },
  hunter_cabin: {
    nameKey: 'building.hunter_cabin',
    cost: { logs: 14, stone: 2 },
    buildWork: 14,
    size: { w: 2, h: 2 },
    category: 'food',
    placement: { kind: 'nearForest', distance: 8 },
    job: 'hunter',
    maxWorkers: 2,
  },
  fishing_dock: {
    nameKey: 'building.fishing_dock',
    cost: { logs: 16 },
    buildWork: 16,
    size: { w: 2, h: 3 },
    category: 'food',
    placement: { kind: 'waterEdge' },
    job: 'fisher',
    maxWorkers: 3,
  },
  // 8×8 = 64 karo (data/crops.ts FIELD_TILES ile aynı olmalı).
  field: {
    nameKey: 'building.field',
    cost: { logs: 4 },
    buildWork: 6,
    size: { w: 8, h: 8 },
    category: 'food',
    walkable: true,
    job: 'farmer',
    maxWorkers: 4,
  },
  woodcutter_camp: {
    nameKey: 'building.woodcutter_camp',
    cost: { logs: 10 },
    buildWork: 10,
    size: { w: 2, h: 2 },
    category: 'materials',
    placement: { kind: 'nearForest', distance: 6 },
    job: 'woodcutter',
    maxWorkers: 4,
  },
  firewood_splitter: {
    nameKey: 'building.firewood_splitter',
    cost: { logs: 14 },
    buildWork: 12,
    size: { w: 2, h: 2 },
    category: 'materials',
    job: 'splitter',
    maxWorkers: 2,
  },
  quarry: {
    nameKey: 'building.quarry',
    cost: { logs: 15 },
    buildWork: 20,
    size: { w: 3, h: 3 },
    category: 'materials',
    placement: { kind: 'nearStone', distance: 3 },
    job: 'quarrier',
    maxWorkers: 3,
  },
  granary: {
    nameKey: 'building.granary',
    cost: { logs: 30, stone: 12 },
    buildWork: 40,
    size: { w: 3, h: 3 },
    category: 'storage',
    granaryCapacity: 1500,
  },
};

export const BUILDING_TYPES = Object.keys(BUILDINGS) as BuildingType[];
