import { BUILDINGS } from '../../data/buildings';
import { JOBS } from '../../data/jobs';
import type { ResourceId } from '../../data/resources';
import { YEAR_TYPES } from '../../data/weather';
import type { GameState } from '../state';

/**
 * Bir günlük iş gücü özeti: bina kimliği → çalışan işçilerin toplam verimi.
 * Her gün başında bir kez hesaplanır, sistemler paylaşır.
 */
export interface WorkDay {
  month: number;
  /** bina kimliği → toplam verim (tam verimli 1 işçi = 1) */
  effort: Map<number, number>;
  /** Genel işçilerin toplam verimi (inşaat için). */
  laborEffort: number;
}

/** Çiftçi dışındaki üretim binalarını çalıştırır. */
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

    // Girdi varsa, mevcut girdiyle yapılabilecek kadar üret (kaynak korunumu).
    if (job.input) {
      for (const [res, perDay] of Object.entries(job.input) as [ResourceId, number][]) {
        const need = perDay * scale;
        if (need > 0) scale = Math.min(scale, (state.resources[res] / need) * scale);
      }
      if (scale <= 0) continue;
      for (const [res, perDay] of Object.entries(job.input) as [ResourceId, number][]) {
        state.resources[res] = Math.max(0, state.resources[res] - perDay * scale);
      }
    }
    for (const [res, perDay] of Object.entries(job.output) as [ResourceId, number][]) {
      state.resources[res] += perDay * scale;
    }
  }
}
