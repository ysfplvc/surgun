import { BUILDINGS } from '../../data/buildings';
import { JOBS } from '../../data/jobs';
import { isFood, type ResourceId } from '../../data/resources';
import { YEAR_TYPES } from '../../data/weather';
import type { GameState } from '../state';
import { roomFor, store } from '../storage';
import { cutWood, deplete, naturalFactor, plantTrees } from './nature';
import { techJobBonus, techOutputBonus } from '../progress';

type Recipe = Partial<Record<ResourceId, number>>;

/** Bu tarifle en fazla kaç "iş birimi" yapılabilir (girdi stoğuna göre)? */
function recipeLimit(state: GameState, recipe: Recipe, reserved?: Recipe, reservedScale = 0): number {
  let limit = Infinity;
  for (const [res, perDay] of Object.entries(recipe) as [ResourceId, number][]) {
    const have = state.resources[res] - (reserved?.[res] ?? 0) * reservedScale;
    if (perDay > 0) limit = Math.min(limit, Math.max(0, have) / perDay);
  }
  return limit;
}

function consume(state: GameState, recipe: Recipe, scale: number): void {
  for (const [res, perDay] of Object.entries(recipe) as [ResourceId, number][]) {
    state.resources[res] = Math.max(0, state.resources[res] - perDay * scale);
  }
}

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
    // Ürünü başka sistemde hesaplanan meslekler (çoban, inşaatçı, hizmetler).
    if (jobId !== 'forester' && Object.keys(job.output).length === 0) continue;
    let scale = effort * (job.monthly[day.month] ?? 1) * techJobBonus(state, jobId);
    // Meyve bahçesi fidanları büyüdükçe verim artar (M6).
    if (b.type === 'orchard') scale *= b.stock;
    if (jobId === 'gatherer') scale *= YEAR_TYPES[state.weather.yearType].gatherMultiplier;
    if (scale <= 0) continue;

    if (jobId === 'forester') {
      plantTrees(state, b, scale);
      continue;
    }
    if (job.source && job.source !== 'forest') scale *= naturalFactor(state, b);

    // Girdi sınırı: ana tarif yetmezse kalanı seçenek tarifle (M6: terzi kumaş, tütsücü balık...).
    let mainScale = 0;
    let altScale = 0;
    if (job.input) {
      mainScale = Math.min(scale, recipeLimit(state, job.input));
      if (job.altInput && mainScale < scale) altScale = Math.min(scale - mainScale, recipeLimit(state, job.altInput, job.input, mainScale));
      scale = mainScale + altScale;
    }
    // Depo sınırı: ana ürünün sığacağı kadar üret. Yan ürün (avcının postu)
    // sığmazsa atılır, işi durdurmaz.
    const [main, mainPerDay] = (Object.entries(job.output) as [ResourceId, number][])[0] ?? [];
    if (main && mainPerDay && mainPerDay > 0) {
      const room = roomFor(state, main);
      const perDay = mainPerDay * techOutputBonus(state, main);
      if (perDay * scale > room) {
        state.stats.storageBlocked += perDay * scale - room;
        const keep = room / perDay / Math.max(1e-12, scale);
        scale *= keep;
        mainScale *= keep;
        altScale *= keep;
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

    if (job.input) consume(state, job.input, mainScale);
    if (job.altInput && altScale > 0) consume(state, job.altInput, altScale);
    let caught = 0;
    for (const [res, perDay] of Object.entries(job.output) as [ResourceId, number][]) {
      const put = store(state, res, perDay * scale * techOutputBonus(state, res));
      if (isFood(res)) caught += put;
    }
    if (job.source === 'game' || job.source === 'fish') deplete(state, b, caught);
  }
}
