import type { JobId } from './jobs';
import type { MaterialId } from './resources';

/**
 * Bina tanımları (GDD Bölüm 12).
 * Boyutlar karo cinsindendir (1 karo ≈ 2 m). Döndürülen binada genişlik ve derinlik yer değiştirir.
 * Tarlanın boyutunu oyuncu çizer (data/economy.ts FIELD_MIN_SIZE..FIELD_MAX_SIZE); buradaki boyut varsayılandır.
 */

export type BuildingType =
  | 'town_square'
  | 'tent'
  | 'house'
  | 'gatherer_hut'
  | 'hunter_cabin'
  | 'fishing_dock'
  | 'field'
  | 'mill'
  | 'bakery'
  | 'woodcutter_camp'
  | 'forester_lodge'
  | 'firewood_splitter'
  | 'quarry'
  | 'iron_mine'
  | 'smelter'
  | 'blacksmith'
  | 'tannery'
  | 'tailor'
  | 'stockpile'
  | 'granary'
  | 'storehouse'
  | 'well'
  | 'healer_hut'
  | 'chapel'
  | 'cemetery'
  | 'brewery'
  | 'tavern'
  | 'trading_post';

/**
 * Konum şartları (GDD 12.4):
 *  - waterEdge: binanın bir kenarı suya değmeli.
 *  - nearStone / nearOre: belirtilen uzaklıkta kayalık / demir yatağı olmalı.
 *  - nearForest: belirtilen uzaklıkta orman olmalı.
 */
export type PlacementRule =
  | { kind: 'waterEdge' }
  | { kind: 'nearStone'; distance: number }
  | { kind: 'nearOre'; distance: number }
  | { kind: 'nearForest'; distance: number }
  /** Bir kenarı suya ya da yola değmeli (tüccar karakolu). */
  | { kind: 'waterOrRoad' };

export type BuildCategory = 'housing' | 'food' | 'materials' | 'crafts' | 'storage' | 'services';

/**
 * Depolama (GDD 7.4):
 *  - general: her şey konabilir (stok alanı, köy meydanı). Gıda açıkta bozulur.
 *  - food: yalnızca gıda; bozulma yarıya iner (ambar).
 *  - goods: yalnızca gıda dışı mallar (depo).
 */
export type StorageKind = 'general' | 'food' | 'goods';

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
  /** Köylüler üzerinden yürüyebilir (tarla, meydan, stok alanı). */
  walkable?: boolean;
  housing?: {
    capacity: number;
    /** Yakacak tüketimi çarpanı (çadır soğuk tutar). */
    heatMultiplier: number;
  };
  job?: JobId;
  maxWorkers?: number;
  storage?: { kind: StorageKind; capacity: number };
  /** Hizmet yarıçapı (karo): kuyu, şapel, meyhane bu uzaklıktaki evlere hizmet eder (GDD 10, 11). */
  radius?: number;
  /** Taş / toprak yapılar yanmaz (GDD 16). Belirtilmezse ahşaptır ve yanabilir. */
  fireproof?: boolean;
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  // Meydan aynı zamanda kampın açık stok alanıdır.
  town_square: {
    nameKey: 'building.town_square',
    fireproof: true,
    cost: {},
    buildWork: 0,
    size: { w: 4, h: 4 },
    walkable: true,
    storage: { kind: 'general', capacity: 1000 },
  },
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
  // Tarlanın maliyeti ve işçi sınırı alanına göre hesaplanır (sim/placement.ts fieldCost, fieldMaxWorkers).
  field: {
    nameKey: 'building.field',
    fireproof: true,
    cost: { logs: 4 },
    buildWork: 6,
    size: { w: 8, h: 8 },
    category: 'food',
    walkable: true,
    job: 'farmer',
    maxWorkers: 4,
  },
  mill: {
    nameKey: 'building.mill',
    cost: { logs: 24, stone: 8 },
    buildWork: 30,
    size: { w: 3, h: 3 },
    category: 'food',
    job: 'miller',
    maxWorkers: 2,
  },
  bakery: {
    nameKey: 'building.bakery',
    cost: { logs: 16, stone: 10 },
    buildWork: 20,
    size: { w: 2, h: 2 },
    category: 'food',
    job: 'baker',
    maxWorkers: 2,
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
  forester_lodge: {
    nameKey: 'building.forester_lodge',
    cost: { logs: 12 },
    buildWork: 10,
    size: { w: 2, h: 2 },
    category: 'materials',
    job: 'forester',
    maxWorkers: 2,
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
    fireproof: true,
    cost: { logs: 15 },
    buildWork: 20,
    size: { w: 3, h: 3 },
    category: 'materials',
    placement: { kind: 'nearStone', distance: 3 },
    job: 'quarrier',
    maxWorkers: 3,
  },
  iron_mine: {
    nameKey: 'building.iron_mine',
    fireproof: true,
    cost: { logs: 20, stone: 6 },
    buildWork: 30,
    size: { w: 3, h: 3 },
    category: 'crafts',
    placement: { kind: 'nearOre', distance: 2 },
    job: 'miner',
    maxWorkers: 4,
  },
  smelter: {
    nameKey: 'building.smelter',
    cost: { logs: 10, stone: 20 },
    buildWork: 25,
    size: { w: 2, h: 2 },
    category: 'crafts',
    job: 'smelter',
    maxWorkers: 2,
  },
  blacksmith: {
    nameKey: 'building.blacksmith',
    cost: { logs: 16, stone: 8 },
    buildWork: 20,
    size: { w: 2, h: 2 },
    category: 'crafts',
    job: 'blacksmith',
    maxWorkers: 2,
  },
  tannery: {
    nameKey: 'building.tannery',
    cost: { logs: 14 },
    buildWork: 12,
    size: { w: 2, h: 2 },
    category: 'crafts',
    job: 'tanner',
    maxWorkers: 2,
  },
  tailor: {
    nameKey: 'building.tailor',
    cost: { logs: 14, stone: 2 },
    buildWork: 12,
    size: { w: 2, h: 2 },
    category: 'crafts',
    job: 'tailor',
    maxWorkers: 2,
  },
  stockpile: {
    nameKey: 'building.stockpile',
    cost: { logs: 4 },
    buildWork: 3,
    size: { w: 4, h: 4 },
    category: 'storage',
    walkable: true,
    storage: { kind: 'general', capacity: 800 },
  },
  granary: {
    nameKey: 'building.granary',
    cost: { logs: 30, stone: 12 },
    buildWork: 40,
    size: { w: 3, h: 3 },
    category: 'storage',
    storage: { kind: 'food', capacity: 1500 },
  },
  storehouse: {
    nameKey: 'building.storehouse',
    cost: { logs: 25, stone: 10 },
    buildWork: 30,
    size: { w: 3, h: 3 },
    category: 'storage',
    storage: { kind: 'goods', capacity: 1500 },
  },
  // ---------- Hizmetler (M5: GDD 10, 11, 15, 16) ----------
  well: {
    nameKey: 'building.well',
    cost: { stone: 12, logs: 2 },
    buildWork: 15,
    size: { w: 2, h: 2 },
    category: 'services',
    walkable: true,
    radius: 14,
    fireproof: true,
  },
  healer_hut: {
    nameKey: 'building.healer_hut',
    cost: { logs: 18, stone: 4 },
    buildWork: 18,
    size: { w: 2, h: 2 },
    category: 'services',
    job: 'healer',
    maxWorkers: 2,
  },
  chapel: {
    nameKey: 'building.chapel',
    cost: { logs: 30, stone: 20 },
    buildWork: 45,
    size: { w: 3, h: 3 },
    category: 'services',
    job: 'priest',
    maxWorkers: 1,
    radius: 26,
  },
  cemetery: {
    nameKey: 'building.cemetery',
    cost: { logs: 4, stone: 6 },
    buildWork: 8,
    size: { w: 4, h: 4 },
    category: 'services',
    walkable: true,
    fireproof: true,
  },
  brewery: {
    nameKey: 'building.brewery',
    cost: { logs: 20, stone: 6 },
    buildWork: 20,
    size: { w: 2, h: 2 },
    category: 'crafts',
    job: 'brewer',
    maxWorkers: 2,
  },
  tavern: {
    nameKey: 'building.tavern',
    cost: { logs: 26, stone: 6 },
    buildWork: 25,
    size: { w: 3, h: 2 },
    category: 'services',
    job: 'tavernkeeper',
    maxWorkers: 1,
    radius: 22,
  },
  trading_post: {
    nameKey: 'building.trading_post',
    cost: { logs: 40, stone: 10 },
    buildWork: 40,
    size: { w: 3, h: 3 },
    category: 'services',
    placement: { kind: 'waterOrRoad' },
  },
};

export const BUILDING_TYPES = Object.keys(BUILDINGS) as BuildingType[];
