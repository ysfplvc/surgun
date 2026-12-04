import { BUILDINGS } from '../../data/buildings';
import { FOOD_IDS, FOODS } from '../../data/resources';
import type { GameState } from '../state';

/**
 * Ay başı bozulma (GDD 7.5). Ambar kapasitesi kadar gıda yarı hızla bozulur.
 * Ambar, en çabuk bozulan gıdalara öncelik verir.
 */
export function monthlySpoilage(state: GameState): void {
  let granaryLeft = 0;
  for (const b of state.buildings) if (b.complete) granaryLeft += BUILDINGS[b.type].granaryCapacity ?? 0;

  const byPerishability = [...FOOD_IDS].sort((a, b) => FOODS[b].spoilOpen - FOODS[a].spoilOpen);
  for (const id of byPerishability) {
    const amount = state.resources[id];
    if (amount <= 0) continue;
    const protectedAmount = Math.min(amount, granaryLeft);
    granaryLeft -= protectedAmount;
    const def = FOODS[id];
    const lost = protectedAmount * def.spoilGranary + (amount - protectedAmount) * def.spoilOpen;
    state.resources[id] = amount - lost;
    state.stats.foodSpoiled += lost;
  }
}
