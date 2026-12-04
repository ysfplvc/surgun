import { isFood, RESOURCE_IDS, type ResourceId } from '../data/resources';
import { BUY_RATIO, MIN_PRICE_FACTOR, SATURATION_SCALE, SELL_RATIO, TRADE_VALUE } from '../data/trade';
import type { GameState } from './state';
import { roomFor } from './storage';

/**
 * Takas fiyatları (GDD 15). Köyün sattığı mal, aynı maldan ne kadar çok
 * satılmışsa o kadar ucuza gider (doygunluk). Toplu satışta ortalama doygunluk
 * kullanılır: 100 birim satmak, 100 kez 1 birim satmakla aynı değeri verir.
 */

export type Bundle = Partial<Record<ResourceId, number>>;

function factorAt(saturation: number): number {
  return Math.max(MIN_PRICE_FACTOR, 1 - saturation / SATURATION_SCALE);
}

/** Köyün `amount` birim `res` satışından aldığı değer. */
export function sellValue(state: GameState, res: ResourceId, amount: number): number {
  if (amount <= 0) return 0;
  const sat = state.saturation[res] ?? 0;
  return TRADE_VALUE[res] * SELL_RATIO * amount * factorAt(sat + amount / 2);
}

/** Tüccardan `amount` birim `res` almanın değeri. */
export function buyValue(res: ResourceId, amount: number): number {
  return amount > 0 ? TRADE_VALUE[res] * BUY_RATIO * amount : 0;
}

/** Şu anki birim satış fiyatı (arayüz için). */
export function unitSellPrice(state: GameState, res: ResourceId): number {
  return TRADE_VALUE[res] * SELL_RATIO * factorAt(state.saturation[res] ?? 0);
}

export function bundleSellValue(state: GameState, give: Bundle): number {
  let v = 0;
  for (const r of RESOURCE_IDS) v += sellValue(state, r, give[r] ?? 0);
  return v;
}

export function bundleBuyValue(take: Bundle): number {
  let v = 0;
  for (const r of RESOURCE_IDS) v += buyValue(r, take[r] ?? 0);
  return v;
}

export type TradeProblem = 'trade.noMerchant' | 'trade.notEnough' | 'trade.merchantShort' | 'trade.unfair' | 'trade.noRoom' | 'trade.empty';

/** Takas yapılabilir mi? Yapılamıyorsa sebebi. */
export function tradeProblem(state: GameState, give: Bundle, take: Bundle): TradeProblem | null {
  const m = state.merchant;
  if (!m) return 'trade.noMerchant';
  let any = false;
  let foodIn = 0;
  let goodsIn = 0;
  for (const r of RESOURCE_IDS) {
    const g = give[r] ?? 0;
    const t = take[r] ?? 0;
    if (g < 0 || t < 0) return 'trade.empty';
    if (g > 0 || t > 0) any = true;
    if (g > state.resources[r] + 1e-9) return 'trade.notEnough';
    if (t > (m.stock[r] ?? 0) + 1e-9) return 'trade.merchantShort';
    if (isFood(r)) foodIn += t - g;
    else goodsIn += t - g;
  }
  if (!any) return 'trade.empty';
  if (bundleBuyValue(take) > bundleSellValue(state, give) + 1e-9) return 'trade.unfair';
  // Yer: giden mal yer açar. Genel alan iki türe de sayıldığından kaba bir denetim yeterli.
  if (foodIn > 0 && foodIn > roomFor(state, 'wheat') + 1e-9) return 'trade.noRoom';
  if (goodsIn > 0 && goodsIn > roomFor(state, 'logs') + 1e-9) return 'trade.noRoom';
  return null;
}
