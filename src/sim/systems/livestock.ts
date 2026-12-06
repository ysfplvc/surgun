import { DAYS_PER_MONTH } from '../../data/calendar';
import {
  ANIMALS,
  BREEDING_MONTHS,
  FODDER,
  ORCHARD_MATURE_MONTHS,
  STARVING_HERD_LOSS,
  WOLF_LOSS,
  WOLF_MONTHLY_CHANCE,
} from '../../data/livestock';
import type { ResourceId } from '../../data/resources';
import { HUSBANDRY_GROWTH_FACTOR, HUSBANDRY_WOLF_FACTOR } from '../../data/tech';
import { monthDef } from '../calendar';
import { addLog } from '../log';
import { hasTech } from '../progress';
import { chance } from '../rng';
import type { Building, GameState } from '../state';
import { PILE_LOADS } from '../../data/agents';
import { loadOf } from './agents';
import { toPile, type WorkDay } from './production';

/**
 * Hayvancılık ve meyve bahçeleri (GDD 7.2, 8; M6).
 *  - Günlük: çobanların bakabildiği hayvanlar ürün verir (yün, süt, yumurta).
 *  - Aylık: kışın yem, kurt, ilkbahar-yaz doğumları; otlak dolunca fazlası kesilir.
 *  - Bahçe fidanları ORCHARD_MATURE_MONTHS ayda olgunlaşır (Building.stock = olgunluk).
 */

/** Çobanların bakımıyla sürünün ne kadarının ürün verdiği (0..1). */
export function herdCare(b: Building, effort: number): number {
  if (!b.herd || b.herd.count <= 0) return 0;
  return Math.min(1, (effort * ANIMALS[b.herd.kind].perHerder) / b.herd.count);
}

export function dailyLivestock(state: GameState, day: WorkDay): void {
  for (const b of state.buildings) {
    if (!b.complete || !b.herd || b.herd.count <= 0) continue;
    const care = herdCare(b, day.effort.get(b.id) ?? 0);
    if (care <= 0) continue;
    const def = ANIMALS[b.herd.kind];
    // Ürün meradaki yığına gider, çoban depoya taşır (M9 aşama 5); yığın doluysa ürün boşa gider.
    for (const [res, perDay] of Object.entries(def.produce) as [ResourceId, number][]) {
      const room = Math.max(0, PILE_LOADS * loadOf(res) - (b.pile?.[res] ?? 0));
      toPile(b, res, Math.min(room, b.herd.count * perDay * care));
    }
  }
}

/** Kış yemi: verilen oranı döndürür (1 = hepsi doydu). */
function feed(state: GameState, need: number): number {
  if (need <= 0) return 1;
  let left = need;
  for (const res of FODDER) {
    const take = Math.min(state.resources[res], left);
    state.resources[res] -= take;
    left -= take;
  }
  return 1 - left / need;
}

function slaughter(state: GameState, b: Building, animals: number): void {
  if (!b.herd || animals <= 0) return;
  for (const [res, per] of Object.entries(ANIMALS[b.herd.kind].slaughter) as [ResourceId, number][]) {
    toPile(b, res, animals * per);
  }
  b.herd.count -= animals;
}

export function monthlyLivestock(state: GameState, month: number): void {
  const cold = monthDef(month).cold;
  const husbandry = hasTech(state, 'husbandry');
  for (const b of state.buildings) {
    if (!b.complete) continue;
    if (b.type === 'orchard') b.stock = Math.min(1, b.stock + 1 / ORCHARD_MATURE_MONTHS);
    const herd = b.herd;
    if (!herd || herd.count <= 0) continue;
    const def = ANIMALS[herd.kind];

    if (cold > 0) {
      const fed = feed(state, herd.count * def.fodder * cold * DAYS_PER_MONTH);
      if (fed < 0.999) {
        const lost = herd.count * STARVING_HERD_LOSS * (1 - fed);
        herd.count -= lost;
        if (lost >= 0.5) addLog(state, 'log.herd.starving', 'bad', { animal: def.nameKey, count: Math.round(lost) });
      }
      if (chance(state.rng, WOLF_MONTHLY_CHANCE)) {
        const lost = herd.count * WOLF_LOSS * (husbandry ? HUSBANDRY_WOLF_FACTOR : 1);
        herd.count -= lost;
        if (lost >= 0.5) addLog(state, 'log.herd.wolves', 'bad', { animal: def.nameKey, count: Math.round(lost) });
      }
    }

    // Doğumlar: en az bir çift gerekir.
    if (BREEDING_MONTHS.includes(month) && herd.count >= 2) {
      herd.count += herd.count * def.growth * (husbandry ? HUSBANDRY_GROWTH_FACTOR : 1);
    }
    // Otlak dolunca fazlası kesilir (bütün hayvan).
    const excess = Math.floor(herd.count - def.capacity);
    if (excess > 0) slaughter(state, b, excess);
    if (herd.count < 0.05) herd.count = 0;
  }
}

/** Otlaktaki toplam hayvan (başarım ve arayüz için). */
export function totalAnimals(state: GameState): number {
  let n = 0;
  for (const b of state.buildings) if (b.herd) n += Math.floor(b.herd.count);
  return n;
}
