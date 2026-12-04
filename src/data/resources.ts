/**
 * Kaynak tanımları (GDD Bölüm 7). M1 kapsamı: temel gıdalar ve malzemeler.
 * Aylık bozulma oranları GDD 7.5'ten alınmıştır.
 */

export type FoodGroup = 'grain' | 'produce' | 'protein';
export const FOOD_GROUPS: readonly FoodGroup[] = ['grain', 'produce', 'protein'];

export type FoodId = 'wheat' | 'vegetable' | 'fruit' | 'meat' | 'fish';
export type MaterialId = 'logs' | 'firewood' | 'stone';
export type ResourceId = FoodId | MaterialId;

export interface FoodDef {
  nameKey: string;
  group: FoodGroup;
  /** Aylık bozulma oranı, açıkta. */
  spoilOpen: number;
  /** Aylık bozulma oranı, ambarda. */
  spoilGranary: number;
}

export const FOODS: Record<FoodId, FoodDef> = {
  wheat: { nameKey: 'res.wheat', group: 'grain', spoilOpen: 0.01, spoilGranary: 0.005 },
  vegetable: { nameKey: 'res.vegetable', group: 'produce', spoilOpen: 0.05, spoilGranary: 0.025 },
  fruit: { nameKey: 'res.fruit', group: 'produce', spoilOpen: 0.12, spoilGranary: 0.06 },
  meat: { nameKey: 'res.meat', group: 'protein', spoilOpen: 0.1, spoilGranary: 0.05 },
  fish: { nameKey: 'res.fish', group: 'protein', spoilOpen: 0.1, spoilGranary: 0.05 },
};

export const FOOD_IDS = Object.keys(FOODS) as FoodId[];

/** Önce çabuk bozulan yenir: bozulma hızına göre azalan sıra. */
export const FOOD_EAT_ORDER: readonly FoodId[] = [...FOOD_IDS].sort(
  (a, b) => FOODS[b].spoilOpen - FOODS[a].spoilOpen,
);

export const MATERIALS: Record<MaterialId, { nameKey: string }> = {
  logs: { nameKey: 'res.logs' },
  firewood: { nameKey: 'res.firewood' },
  stone: { nameKey: 'res.stone' },
};

export const RESOURCE_IDS: readonly ResourceId[] = [...FOOD_IDS, ...(Object.keys(MATERIALS) as MaterialId[])];

export function isFood(id: ResourceId): id is FoodId {
  return id in FOODS;
}
