/**
 * Kaynak tanımları (GDD Bölüm 7).
 * Aylık bozulma oranları GDD 7.5'ten alınmıştır.
 */

export type FoodGroup = 'grain' | 'produce' | 'protein';
export const FOOD_GROUPS: readonly FoodGroup[] = ['grain', 'produce', 'protein'];

export type FoodId = 'wheat' | 'bread' | 'vegetable' | 'fruit' | 'meat' | 'fish';
/** Gıda dışı her şey: yapı malzemesi, yakacak, ara ürün ve eşya. */
export type MaterialId =
  | 'logs'
  | 'firewood'
  | 'stone'
  | 'flour'
  | 'iron_ore'
  | 'iron'
  | 'hide'
  | 'leather'
  | 'tools'
  | 'clothes'
  | 'beer'
  | 'herbs';
export type ResourceId = FoodId | MaterialId;

export interface FoodDef {
  nameKey: string;
  group: FoodGroup;
  /** Aylık bozulma oranı, açıkta. */
  spoilOpen: number;
  /** Aylık bozulma oranı, ambarda. */
  spoilGranary: number;
  /**
   * Bir birimin karşıladığı gıda ihtiyacı. Ekmek daha doyurucudur (GDD 7.3):
   * 1 un → 1 ekmek olur (birim sayısı artmaz) ama ekmek 1,4 kişi-öğünü doyurur.
   */
  nutrition: number;
}

export const FOODS: Record<FoodId, FoodDef> = {
  wheat: { nameKey: 'res.wheat', group: 'grain', spoilOpen: 0.01, spoilGranary: 0.005, nutrition: 1 },
  bread: { nameKey: 'res.bread', group: 'grain', spoilOpen: 0.08, spoilGranary: 0.04, nutrition: 1.4 },
  vegetable: { nameKey: 'res.vegetable', group: 'produce', spoilOpen: 0.05, spoilGranary: 0.025, nutrition: 1 },
  fruit: { nameKey: 'res.fruit', group: 'produce', spoilOpen: 0.12, spoilGranary: 0.06, nutrition: 1 },
  meat: { nameKey: 'res.meat', group: 'protein', spoilOpen: 0.1, spoilGranary: 0.05, nutrition: 1 },
  fish: { nameKey: 'res.fish', group: 'protein', spoilOpen: 0.1, spoilGranary: 0.05, nutrition: 1 },
};

export const FOOD_IDS = Object.keys(FOODS) as FoodId[];

/** Önce çabuk bozulan yenir: bozulma hızına göre azalan sıra. */
export const FOOD_EAT_ORDER: readonly FoodId[] = [...FOOD_IDS].sort(
  (a, b) => FOODS[b].spoilOpen - FOODS[a].spoilOpen,
);

export type MaterialKind = 'building' | 'fuel' | 'intermediate' | 'goods';

export const MATERIALS: Record<MaterialId, { nameKey: string; kind: MaterialKind }> = {
  logs: { nameKey: 'res.logs', kind: 'building' },
  firewood: { nameKey: 'res.firewood', kind: 'fuel' },
  stone: { nameKey: 'res.stone', kind: 'building' },
  flour: { nameKey: 'res.flour', kind: 'intermediate' },
  iron_ore: { nameKey: 'res.iron_ore', kind: 'intermediate' },
  iron: { nameKey: 'res.iron', kind: 'intermediate' },
  hide: { nameKey: 'res.hide', kind: 'intermediate' },
  leather: { nameKey: 'res.leather', kind: 'intermediate' },
  tools: { nameKey: 'res.tools', kind: 'goods' },
  clothes: { nameKey: 'res.clothes', kind: 'goods' },
  beer: { nameKey: 'res.beer', kind: 'goods' },
  herbs: { nameKey: 'res.herbs', kind: 'goods' },
};

export const MATERIAL_IDS = Object.keys(MATERIALS) as MaterialId[];
export const RESOURCE_IDS: readonly ResourceId[] = [...FOOD_IDS, ...MATERIAL_IDS];

export function isFood(id: ResourceId): id is FoodId {
  return id in FOODS;
}
