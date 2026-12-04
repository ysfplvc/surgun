import { BUILDINGS, type BuildingType } from '../data/buildings';
import { TICKS_PER_YEAR } from '../data/calendar';
import { consumptionFactor, FOOD_PER_ADULT_PER_MONTH } from '../data/population';
import { FOOD_IDS, FOODS } from '../data/resources';
import type { Building, Citizen, GameState, Household } from './state';

/**
 * Durumdan bilgi okuyan yardımcılar. Durumu DEĞİŞTİRMEZ.
 */

export function ageOf(state: GameState, c: Citizen): number {
  return (state.tick - c.birthTick) / TICKS_PER_YEAR;
}

/** Stoktaki yiyeceğin doyuruculuk karşılığı (ekmek 1,4 sayılır). */
export function totalFood(state: GameState): number {
  let sum = 0;
  for (const id of FOOD_IDS) sum += state.resources[id] * FOODS[id].nutrition;
  return sum;
}

export function completedBuildings(state: GameState, type?: BuildingType): Building[] {
  return state.buildings.filter((b) => b.complete && (type === undefined || b.type === type));
}

export function countBuildings(state: GameState, type: BuildingType, includeUnfinished = false): number {
  let n = 0;
  for (const b of state.buildings) if (b.type === type && (includeUnfinished || b.complete)) n++;
  return n;
}

export function findBuilding(state: GameState, id: number): Building | undefined {
  return state.buildings.find((b) => b.id === id);
}

export function findCitizen(state: GameState, id: number): Citizen | undefined {
  return state.citizens.find((c) => c.id === id);
}

export function householdMembers(state: GameState, h: Household): Citizen[] {
  return state.citizens.filter((c) => c.householdId === h.id);
}

/** Konut binası kimliği → orada oturan kişi sayısı. */
export function occupancyByHome(state: GameState): Map<number, number> {
  const homeOfHousehold = new Map<number, number | null>();
  for (const h of state.households) homeOfHousehold.set(h.id, h.homeId);
  const result = new Map<number, number>();
  for (const c of state.citizens) {
    if (c.householdId === null) continue;
    const home = homeOfHousehold.get(c.householdId);
    if (home == null) continue;
    result.set(home, (result.get(home) ?? 0) + 1);
  }
  return result;
}

/** Tamamlanmış ve hiçbir hanenin oturmadığı konutlar. */
export function emptyHomes(state: GameState): Building[] {
  const occupied = new Set(state.households.map((h) => h.homeId));
  return state.buildings.filter((b) => b.complete && BUILDINGS[b.type].housing && !occupied.has(b.id));
}

/** Toplam konut kapasitesi. */
export function housingCapacity(state: GameState): number {
  let cap = 0;
  for (const b of state.buildings) if (b.complete) cap += BUILDINGS[b.type].housing?.capacity ?? 0;
  return cap;
}

/** Nüfusun yıllık gıda ihtiyacı (bugünkü yaş dağılımıyla). */
export function annualFoodNeed(state: GameState): number {
  let factor = 0;
  for (const c of state.citizens) factor += consumptionFactor(ageOf(state, c));
  return factor * FOOD_PER_ADULT_PER_MONTH * 12;
}

/** Mevcut gıda stoğu kaç ay yeter? (Bozulma hesaba katılmaz.) */
export function foodMonthsLeft(state: GameState): number {
  const need = annualFoodNeed(state) / 12;
  return need > 0 ? totalFood(state) / need : Infinity;
}

export function averageHealth(state: GameState): number {
  if (state.citizens.length === 0) return 0;
  return state.citizens.reduce((s, c) => s + c.health, 0) / state.citizens.length;
}
