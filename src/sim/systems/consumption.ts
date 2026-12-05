import { BUILDINGS } from '../../data/buildings';
import { DAYS_PER_MONTH } from '../../data/calendar';
import {
  consumptionFactor,
  DIET_MEMORY_DAYS,
  FIREWOOD_PER_HOUSE_PER_COLD_MONTH,
  FOOD_PER_ADULT_PER_MONTH,
  HARSH_WINTER_FIREWOOD_MULTIPLIER,
  RAW_LOG_HEAT_VALUE,
} from '../../data/population';
import { FOOD_EAT_ORDER, FOOD_GROUPS, FOODS, type FoodGroup } from '../../data/resources';
import { monthDef } from '../calendar';
import { ageOf } from '../queries';
import type { GameState } from '../state';

export interface ConsumptionResult {
  /** Gıdanın karşılanma oranı 0..1 (herkes eşit pay alır). */
  foodRatio: number;
  /** Yakacağı yetmeyen konutlar (o gün üşüyenler). */
  coldHomes: Set<number>;
  /** Bugünün soğuk katsayısı. */
  cold: number;
}

/**
 * Günlük gıda ve yakacak tüketimi.
 *  - Gıda: köy ortak stoktan yer; yetmezse herkes eşit oranda az yer (paylaşım).
 *    Önce çabuk bozulan gıdalar tüketilir.
 *  - Yakacak: soğuk aylarda her konut yakar; stok yetmezse bazı evler üşür.
 */
export function dailyConsumption(state: GameState, month: number): ConsumptionResult {
  // ---- Gıda ----
  const perAdultPerDay = FOOD_PER_ADULT_PER_MONTH / DAYS_PER_MONTH;
  let need = 0;
  for (const c of state.citizens) need += consumptionFactor(ageOf(state, c)) * perAdultPerDay;

  const eatenByGroup: Record<FoodGroup, number> = { grain: 0, produce: 0, protein: 0, dairy: 0 };
  let remaining = need;
  for (const id of FOOD_EAT_ORDER) {
    if (remaining <= 0) break;
    // İhtiyaç doyuruculuk birimiyle ölçülür: ekmek (1,4) daha az birimle doyurur.
    const value = FOODS[id].nutrition;
    const take = Math.min(state.resources[id], remaining / value);
    state.resources[id] -= take;
    eatenByGroup[FOODS[id].group] += take * value;
    remaining -= take * value;
  }
  const eaten = need - remaining;
  const foodRatio = need > 0 ? eaten / need : 1;

  // Çeşitlilik hafızası: üstel hareketli ortalama (~90 gün).
  const alpha = 1 / DIET_MEMORY_DAYS;
  for (const g of FOOD_GROUPS) {
    const todayShare = eaten > 0 ? eatenByGroup[g] / eaten : 0;
    state.diet[g] = state.diet[g] * (1 - alpha) + todayShare * alpha;
  }

  // ---- Yakacak ----
  const cold = monthDef(month).cold;
  const coldHomes = new Set<number>();
  if (cold > 0) {
    const occupied = new Set(state.households.map((h) => h.homeId).filter((id): id is number => id !== null));
    const harsh = state.weather.harshWinter ? HARSH_WINTER_FIREWOOD_MULTIPLIER : 1;
    const homes = state.buildings.filter((b) => occupied.has(b.id));
    for (const home of homes) {
      const heat = BUILDINGS[home.type].housing?.heatMultiplier ?? 1;
      const burn = (FIREWOOD_PER_HOUSE_PER_COLD_MONTH / DAYS_PER_MONTH) * cold * harsh * heat;
      if (state.resources.firewood >= burn) {
        state.resources.firewood -= burn;
        continue;
      }
      // Yakacak yetmedi: kalanı ham kütükle tamamlanır (verimsiz).
      const missing = burn - state.resources.firewood;
      state.resources.firewood = 0;
      const logsNeeded = missing / RAW_LOG_HEAT_VALUE;
      if (state.resources.logs >= logsNeeded) state.resources.logs -= logsNeeded;
      else {
        state.resources.logs = 0;
        coldHomes.add(home.id);
      }
    }
  }

  return { foodRatio, coldHomes, cold };
}

/** Çeşitliliğe sayılan gıda grubu sayısı (0..4). */
export function dietVariety(state: GameState, minShare: number): number {
  return FOOD_GROUPS.filter((g) => state.diet[g] >= minShare).length;
}
