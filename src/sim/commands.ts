import { BUILDINGS, type BuildingType } from '../data/buildings';
import type { CropId } from '../data/crops';
import type { MaterialId } from '../data/resources';
import { createBuilding, type Site } from './entities';
import { addLog } from './log';
import { placementProblem } from './placement';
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

/**
 * Verilen yerde bina inşaatını başlatır. Malzeme hemen düşülür
 * (M3'te taşıyıcılar getirecek). Yer uygun değilse sebebi döner.
 */
export function placeBuilding(state: GameState, type: BuildingType, site: Site): CommandResult {
  const def = BUILDINGS[type];
  if (!def.category) return { ok: false, reason: 'cmd.cannotBuild' };
  if (!canAfford(state, type)) return { ok: false, reason: 'cmd.notEnoughMaterials' };
  const problem = placementProblem(state, type, site);
  if (problem) return { ok: false, reason: problem };
  for (const k of Object.keys(def.cost) as MaterialId[]) state.resources[k] -= def.cost[k] ?? 0;
  const b = createBuilding(state, type, false, { x: site.x, y: site.y, rot: site.rot });
  addLog(state, 'log.constructionStarted', 'info', { building: def.nameKey });
  return { ok: true, id: b.id };
}

/**
 * Binayı yıkar. Bitmemiş inşaatın malzemesi tamamen geri alınır; biten binadan
 * bir şey dönmez (M3'te bir kısmı geri kazanılabilir). Evdeki aile açıkta kalır
 * ve boş bir konut bulunca taşınır.
 */
export function demolishBuilding(state: GameState, buildingId: number): CommandResult {
  const b = findBuilding(state, buildingId);
  if (!b) return { ok: false, reason: 'cmd.noSuchBuilding' };
  const def = BUILDINGS[b.type];
  if (!def.category) return { ok: false, reason: 'cmd.cannotDemolish' };
  if (!b.complete) {
    for (const k of Object.keys(def.cost) as MaterialId[]) state.resources[k] += def.cost[k] ?? 0;
  }
  for (const h of state.households) if (h.homeId === b.id) h.homeId = null;
  for (const c of state.citizens) if (c.jobBuildingId === b.id) c.jobBuildingId = null;
  state.buildings = state.buildings.filter((x) => x.id !== b.id);
  addLog(state, 'log.demolished', 'info', { building: def.nameKey });
  return { ok: true };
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
