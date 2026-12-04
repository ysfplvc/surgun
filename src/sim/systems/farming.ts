import {
  CROPS,
  FIELD_TILES,
  GROWTH_START_MONTH,
  HARVEST_MONTHS,
  HARVEST_WORK_PER_TILE,
  RIPE_MONTH,
  ROT_MONTH,
  SOW_MONTHS,
  SOW_WORK_PER_TILE,
} from '../../data/crops';
import { addLog } from '../log';
import type { GameState } from '../state';
import type { WorkDay } from './production';

/**
 * Tarım takvimi (GDD 8): Mart–Nisan ekim, Eylül–Ekim hasat.
 * Pencere kaçarsa kayıp olur, ama kısmi: ne kadar ekildiyse/hasat edildiyse o kadar.
 */

/** Ay başında tarla evrelerini ilerletir. */
export function monthlyFarming(state: GameState, month: number): void {
  for (const b of state.buildings) {
    const f = b.field;
    if (!b.complete || !f) continue;

    if (month === GROWTH_START_MONTH && f.stage === 'fallow') {
      if (f.sownTiles > 0) f.stage = 'growing';
      const unsown = FIELD_TILES - f.sownTiles;
      if (f.sownTiles > 0 && unsown > 0.5) {
        addLog(state, 'log.field.partlySown', 'warn', { percent: Math.round((f.sownTiles / FIELD_TILES) * 100) });
      }
    }
    if (month === RIPE_MONTH && f.stage === 'growing') {
      f.stage = 'ripe';
      f.harvestedTiles = 0;
    }
    if (month === ROT_MONTH && f.stage === 'ripe') {
      const lostTiles = f.sownTiles - f.harvestedTiles;
      if (lostTiles > 0.5) {
        const lost = lostTiles * CROPS[f.crop].yieldPerTile * state.weather.cropMultiplier;
        state.stats.cropsLost += lost;
        addLog(state, 'log.field.rotted', 'bad', { amount: Math.round(lost) });
      }
      f.stage = 'fallow';
      f.sownTiles = 0;
      f.harvestedTiles = 0;
    }
  }
}

/**
 * Günlük tarla işi. Tarlada iş olmayan günlerde çiftçilerin emeği genel işe
 * (inşaat) aktarılır: döndürülen değer bu boşta kalan emektir.
 */
export function dailyFarming(state: GameState, day: WorkDay): number {
  let spare = 0;
  for (const b of state.buildings) {
    const f = b.field;
    if (!b.complete || !f) continue;
    let effort = day.effort.get(b.id) ?? 0;
    if (effort <= 0) continue;

    if (SOW_MONTHS.includes(day.month) && f.stage === 'fallow' && f.sownTiles < FIELD_TILES) {
      const tiles = Math.min(FIELD_TILES - f.sownTiles, effort / SOW_WORK_PER_TILE);
      f.sownTiles += tiles;
      effort -= tiles * SOW_WORK_PER_TILE;
    } else if (HARVEST_MONTHS.includes(day.month) && f.stage === 'ripe' && f.harvestedTiles < f.sownTiles) {
      const tiles = Math.min(f.sownTiles - f.harvestedTiles, effort / HARVEST_WORK_PER_TILE);
      f.harvestedTiles += tiles;
      effort -= tiles * HARVEST_WORK_PER_TILE;
      const crop = CROPS[f.crop];
      state.resources[crop.food] += tiles * crop.yieldPerTile * state.weather.cropMultiplier;
      if (f.harvestedTiles >= f.sownTiles - 1e-6) {
        f.stage = 'fallow';
        f.sownTiles = 0;
        f.harvestedTiles = 0;
      }
    }
    spare += Math.max(0, effort);
  }
  return spare;
}
