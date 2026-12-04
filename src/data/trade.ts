import type { ResourceId } from './resources';

/**
 * Ticaret (GDD 15): takas. Her malın bir değeri vardır; tüccar köyden aldığı
 * malı değerinin altında sayar, sattığını üstünde. Aynı malı çok satmak
 * fiyatını düşürür (doygunluk) ve fiyat aylar içinde toparlanır.
 */

/** Malın takas değeri (birim başına). */
export const TRADE_VALUE: Record<ResourceId, number> = {
  wheat: 1,
  vegetable: 1,
  fruit: 1.2,
  meat: 1.6,
  fish: 1.5,
  bread: 2,
  logs: 1,
  firewood: 0.8,
  stone: 1.5,
  flour: 1.3,
  iron_ore: 2,
  iron: 6,
  hide: 2,
  leather: 4,
  tools: 14,
  clothes: 12,
  beer: 3,
  herbs: 5,
};

/** Tüccar köyden aldığını değerinin bu oranıyla sayar. */
export const SELL_RATIO = 0.75;
/** Tüccar sattığını değerinin bu katına verir. */
export const BUY_RATIO = 1.25;
/** Doygunluk: köyün sattığı her birim, fiyatı (1 − doygunluk / ölçek) kadar düşürür. */
export const SATURATION_SCALE = 400;
/** Fiyat en fazla bu orana kadar düşer. */
export const MIN_PRICE_FACTOR = 0.25;
/** Doygunluk her ay bu oranda azalır (toparlanma). */
export const SATURATION_MONTHLY_RECOVERY = 0.15;

/** Tüccarların gelebileceği aylar: Nisan, Temmuz, Ekim (0 = Mart). */
export const MERCHANT_MONTHS: readonly number[] = [1, 4, 7];
/** Tüccarın gelme olasılığı (karakol varsa) ve kalış süresi. */
export const MERCHANT_CHANCE = 0.85;
export const MERCHANT_STAY_DAYS = 30;
/** Tüccarın salgın taşıma olasılığı; takas yapılırsa birine bulaşma olasılığı. */
export const MERCHANT_PLAGUE_CHANCE = 0.06;
export const MERCHANT_INFECT_CHANCE = 0.6;

export type MerchantKind = 'smith' | 'grocer' | 'herbalist' | 'builder';
export const MERCHANT_KINDS: readonly MerchantKind[] = ['smith', 'grocer', 'herbalist', 'builder'];

/** Tüccar türlerinin getirdiği mallar: [en az, en çok] adet. */
export const MERCHANT_GOODS: Record<MerchantKind, Partial<Record<ResourceId, [number, number]>>> = {
  smith: { tools: [10, 25], iron: [10, 30], iron_ore: [20, 60] },
  grocer: { meat: [80, 200], fish: [80, 200], fruit: [60, 160], vegetable: [100, 250] },
  herbalist: { herbs: [30, 80], clothes: [10, 25], leather: [10, 30] },
  builder: { stone: [100, 250], logs: [100, 250], tools: [4, 10] },
};
