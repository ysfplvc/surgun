import { BUILDINGS } from '../../data/buildings';
import { TICKS_PER_MONTH } from '../../data/calendar';
import {
  AGE_ADULT,
  AGE_ELDER,
  AGE_RETIRE,
  AGE_WORK,
  APPRENTICE_EFFICIENCY,
  ELDER_EFFICIENCY_LOSS_PER_YEAR,
  ELDER_MIN_EFFICIENCY,
  HUNGRY_EFFICIENCY,
  LATE_PREGNANCY_EFFICIENCY,
  PREGNANCY_MONTHS,
  STARVING_THRESHOLD,
} from '../../data/population';
import { NO_TOOL_EFFICIENCY } from '../../data/economy';
import { EDUCATED_EFFICIENCY } from '../../data/progress';
import { DISEASES, HAPPINESS_EFFICIENCY_RANGE } from '../../data/society';
import { ageOf } from '../queries';
import type { Citizen, GameState } from '../state';

/** Bu sağlığın altındaki köylü yatağa düşer, çalışamaz. */
const MIN_HEALTH_TO_WORK = 20;

export function canWork(state: GameState, c: Citizen): boolean {
  const age = ageOf(state, c);
  if (c.illness && DISEASES[c.illness.disease].efficiency <= 0) return false; // yatağa düşen hasta
  return age >= AGE_WORK && age < AGE_RETIRE && c.health >= MIN_HEALTH_TO_WORK;
}

/** Köylünün bugünkü verimi (0..1+). */
export function efficiency(state: GameState, c: Citizen): number {
  const age = ageOf(state, c);
  let e = 1;
  if (age < AGE_ADULT) e *= APPRENTICE_EFFICIENCY;
  else if (age >= AGE_ELDER) e *= Math.max(ELDER_MIN_EFFICIENCY, 1 - (age - AGE_ELDER) * ELDER_EFFICIENCY_LOSS_PER_YEAR);
  e *= 0.5 + 0.5 * (c.health / 100);
  if (c.nourishment < STARVING_THRESHOLD) e *= HUNGRY_EFFICIENCY;
  if (c.pregnancy && state.tick - c.pregnancy.conceivedTick >= (PREGNANCY_MONTHS - 2) * TICKS_PER_MONTH) {
    e *= LATE_PREGNANCY_EFFICIENCY;
  }
  if (c.tool <= 0) e *= NO_TOOL_EFFICIENCY;
  if (c.educated && age >= AGE_ADULT) e *= EDUCATED_EFFICIENCY;
  if (c.illness) e *= DISEASES[c.illness.disease].efficiency;
  // Mutluluk: 0 → %85, 50 → %100, 100 → %115 (GDD 11)
  e *= 1 - HAPPINESS_EFFICIENCY_RANGE / 2 + (HAPPINESS_EFFICIENCY_RANGE * c.happiness) / 100;
  return e;
}

/**
 * Banished tarzı atama: oyuncu her binaya işçi SAYISI verir, kimin gideceğini
 * oyun seçer. Mevcut atamalar mümkün olduğunca korunur (köylüler her gün iş
 * değiştirmesin). Deterministiktir: sıralama kimliğe göre yapılır.
 */
export function assignWorkers(state: GameState): void {
  const buildingById = new Map(state.buildings.map((b) => [b.id, b]));
  const assigned = new Map<number, Citizen[]>();

  // 1) Geçersiz atamaları temizle.
  for (const c of state.citizens) {
    if (c.jobBuildingId === null) continue;
    const b = buildingById.get(c.jobBuildingId);
    if (!b || !b.complete || !canWork(state, c) || b.desiredWorkers <= 0) {
      c.jobBuildingId = null;
      continue;
    }
    const list = assigned.get(b.id) ?? [];
    list.push(c);
    assigned.set(b.id, list);
  }

  // 2) Fazla işçileri çıkar (en düşük verimliler önce).
  for (const [buildingId, list] of assigned) {
    const b = buildingById.get(buildingId)!;
    if (list.length <= b.desiredWorkers) continue;
    list.sort((x, y) => efficiency(state, x) - efficiency(state, y) || x.id - y.id);
    const removed = list.splice(0, list.length - b.desiredWorkers);
    for (const c of removed) c.jobBuildingId = null;
  }

  // 3) Eksikleri boştaki işçilerle doldur (en verimliler önce).
  const pool = state.citizens
    .filter((c) => c.jobBuildingId === null && canWork(state, c))
    .sort((x, y) => efficiency(state, y) - efficiency(state, x) || x.id - y.id);
  let next = 0;
  for (const b of state.buildings) {
    if (!b.complete || b.desiredWorkers <= 0 || !BUILDINGS[b.type].job) continue;
    let have = assigned.get(b.id)?.length ?? 0;
    while (have < b.desiredWorkers && next < pool.length) {
      pool[next++]!.jobBuildingId = b.id;
      have++;
    }
  }
}

/** Atanmamış ama çalışabilen köylüler: genel işçiler (inşaat). */
export function laborers(state: GameState): Citizen[] {
  return state.citizens.filter((c) => c.jobBuildingId === null && canWork(state, c));
}
