import { BUILDINGS } from '../../data/buildings';
import { JOBS } from '../../data/jobs';
import { isFood, type ResourceId } from '../../data/resources';
import { YEAR_TYPES } from '../../data/weather';
import type { GameState } from '../state';
import { roomFor, store } from '../storage';
import { cutWood, deplete, naturalFactor, plantTrees } from './nature';

/**
 * Bir günlük iş gücü özeti: bina kimliği → çalışan işçilerin toplam verimi.
 * Her gün başında bir kez hesaplanır, sistemler paylaşır.
 */
export interface WorkDay {
  month: number;
  /** bina kimliği → toplam verim (tam verimli 1 işçi = 1, alet ve yol dahil) */
  effort: Map<number, number>;
  /** Genel işçilerin toplam verimi (inşaat için). */
  laborEffort: number;
}

/**
 * Çiftçi dışındaki üretim binalarını çalıştırır.
 *  - Girdi yetmezse yetecek kadar üretir (kaynak korunumu).
 *  - Depoda yer yoksa üretim o kadar azalır (GDD 7.4); girdi boşa harcanmaz.
 *  - Doğadan toplayanlar haritadaki stoğa bağlıdır (orman, av, balık).
 */
export function runProduction(state: GameState, day: WorkDay): void {
  for (const b of state.buildings) {
    if (!b.complete) continue;
    const jobId = BUILDINGS[b.type].job;
    if (!jobId || jobId === 'farmer') continue;
    const effort = day.effort.get(b.id) ?? 0;
    if (effort <= 0) continue;

    const job = JOBS[jobId];
    let scale = effort * (job.monthly[day.month] ?? 1);
    if (jobId === 'gatherer') scale *= YEAR_TYPES[state.weather.yearType].gatherMultiplier;
    if (scale <= 0) continue;

    if (jobId === 'forester') {
      plantTrees(state, b, scale);
      continue;
    }
    if (job.source && job.source !== 'forest') scale *= naturalFactor(state, b);

    // Girdi sınırı.
    if (job.input) {
      for (const [res, perDay] of Object.entries(job.input) as [ResourceId, number][]) {
        const need = perDay * scale;
        if (need > 0) scale = Math.min(scale, state.resources[res] / perDay);
      }
    }
    // Depo sınırı: ana ürünün sığacağı kadar üret. Yan ürün (avcının postu)
    // sığmazsa atılır, işi durdurmaz.
    const [main, mainPerDay] = (Object.entries(job.output) as [ResourceId, number][])[0] ?? [];
    if (main && mainPerDay && mainPerDay > 0) {
      const room = roomFor(state, main);
      if (mainPerDay * scale > room) {
        state.stats.storageBlocked += mainPerDay * scale - room;
        scale = room / mainPerDay;
      }
    }
    if (scale <= 1e-9) continue;

    // Oduncu: ancak kesilecek ağaç kadar.
    if (job.source === 'forest') {
      const perDay = job.output.logs ?? 0;
      const got = cutWood(state, b, perDay * scale);
      scale = perDay > 0 ? got / perDay : 0;
      if (scale <= 1e-9) continue;
    }

    if (job.input) {
      for (const [res, perDay] of Object.entries(job.input) as [ResourceId, number][]) {
        state.resources[res] = Math.max(0, state.resources[res] - perDay * scale);
      }
    }
    let caught = 0;
    for (const [res, perDay] of Object.entries(job.output) as [ResourceId, number][]) {
      const put = store(state, res, perDay * scale);
      if (isFood(res)) caught += put;
    }
    if (job.source === 'game' || job.source === 'fish') deplete(state, b, caught);
  }
}
