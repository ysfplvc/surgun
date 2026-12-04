import { BUILDINGS, type BuildingType } from '../data/buildings';
import type { CropId } from '../data/crops';
import type { MaterialId } from '../data/resources';
import { createBuilding } from './entities';
import { addLog } from './log';
import { findBuilding } from './queries';
import type { GameState } from './state';

/**
 * Oyuncu komutları. Arayüz ve botlar durumu YALNIZCA bu fonksiyonlarla değiştirir.
 * (İleride tekrar oynatma ve çok oyunculu için tek kapı.)
 */

export type CommandResult = { ok: true; id?: number } | { ok: false; reason: string };

export function canAfford(state: GameState, type: BuildingType): boolean {
  const cost = BUILDINGS[type].cost;
  return (Object.keys(cost) as MaterialId[]).every((k) => state.resources[k] >= (cost[k] ?? 0));
}

/** Bina inşaatını başlatır. Malzeme hemen düşülür (M3'te taşıyıcılar getirecek). */
export function placeBuilding(state: GameState, type: BuildingType): CommandResult {
  if (type === 'town_square') return { ok: false, reason: 'cmd.cannotBuild' };
  if (!canAfford(state, type)) return { ok: false, reason: 'cmd.notEnoughMaterials' };
  const cost = BUILDINGS[type].cost;
  for (const k of Object.keys(cost) as MaterialId[]) state.resources[k] -= cost[k] ?? 0;
  const b = createBuilding(state, type, false);
  addLog(state, 'log.constructionStarted', 'info', { building: BUILDINGS[type].nameKey });
  return { ok: true, id: b.id };
}

/** Binaya istenen işçi sayısını ayarlar (0..maxWorkers). */
export function setWorkers(state: GameState, buildingId: number, count: number): CommandResult {
  const b = findBuilding(state, buildingId);
  if (!b) return { ok: false, reason: 'cmd.noSuchBuilding' };
  const max = BUILDINGS[b.type].maxWorkers ?? 0;
  b.desiredWorkers = Math.max(0, Math.min(max, Math.floor(count)));
  return { ok: true };
}

/** Tarlanın gelecek ekim döneminde ekeceği ürünü seçer. */
export function setFieldCrop(state: GameState, buildingId: number, crop: CropId): CommandResult {
  const b = findBuilding(state, buildingId);
  if (!b?.field) return { ok: false, reason: 'cmd.notAField' };
  if (b.field.stage !== 'fallow' || b.field.sownTiles > 0) return { ok: false, reason: 'cmd.fieldBusy' };
  b.field.crop = crop;
  return { ok: true };
}
