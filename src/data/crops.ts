import type { FoodId } from './resources';

/**
 * Tarım (GDD Bölüm 8). M1'de tarlalar sabit boyutludur; M2'de oyuncu
 * alanı kendisi çizecek ve verim haritadaki toprak veriminden gelecek.
 */

export type CropId = 'wheat' | 'vegetable';

export interface CropDef {
  nameKey: string;
  food: FoodId;
  /** Normal bir yılda karo başına hasat. */
  yieldPerTile: number;
}

export const CROPS: Record<CropId, CropDef> = {
  wheat: { nameKey: 'crop.wheat', food: 'wheat', yieldPerTile: 15 },
  vegetable: { nameKey: 'crop.vegetable', food: 'vegetable', yieldPerTile: 13 },
};

/** M1 sabit tarla boyutu: 8×8 karo. */
export const FIELD_TILES = 64;

/** Bir karoyu ekmek / hasat etmek için gereken işçi-günü. */
export const SOW_WORK_PER_TILE = 0.5;
export const HARVEST_WORK_PER_TILE = 1.0;

/**
 * Tarım takvimi (ay indeksleri, 0 = Mart):
 *  - Ekim penceresi: Mart–Nisan. Mayıs başında ekilmemiş karolar o yıl boş kalır.
 *  - Ekinler Eylül başında olgunlaşır.
 *  - Hasat penceresi: Eylül–Ekim. Kasım başında hasat edilmemiş ürün çürür.
 */
export const SOW_MONTHS: readonly number[] = [0, 1];
export const GROWTH_START_MONTH = 2;
export const RIPE_MONTH = 6;
export const HARVEST_MONTHS: readonly number[] = [6, 7];
export const ROT_MONTH = 8;
