import { FIELD_MAX_SIZE, FIELD_MAX_TILES, FIELD_MIN_TILES, FIELD_TILES_PER_LOG } from '../data/economy';
import { TERRAIN } from '../data/map';
import { getMap, inBounds, mapSize, tileIndex } from './map';
import { buildingTiles, layoutGrids } from './placement';
import { findBuilding } from './queries';
import type { Building, GameState } from './state';

/**
 * Modüler tarla (M11 aşama 3, GDD 22.1): oyuncu bir dikdörtgen boyar. Boyanan karolar
 * bitişikteki (tamamlanmış) tarlaya katılır; aynı ürün ve evredeki komşu tarlalar birleşir.
 * Komşu yoksa yeni tarla kurulur. Silme kipi tarlalardan karo çıkarır. Durumu DEĞİŞTİRMEZ;
 * uygulaması commands.ts'teki paintField.
 */

export interface Tile {
  x: number;
  y: number;
}

export interface FieldPlan {
  /** Eklenecek ya da çıkarılacak karolar. */
  tiles: number[];
  /** Karoların katılacağı tarla (ekleme); yoksa yeni tarla. */
  target: number | null;
  /** Hedefe katılacak öteki tarlalar. */
  merge: number[];
  /** Kütük bedeli. */
  logs: number;
  problem: string | null;
}

/** Boyanan dikdörtgen (kenarı en çok FIELD_MAX_SIZE). */
export function paintRect(a: Tile, b: Tile): { x: number; y: number; w: number; h: number } {
  const clamp = (from: number, to: number) => from + Math.sign(to - from) * Math.min(Math.abs(to - from), FIELD_MAX_SIZE - 1);
  const bx = clamp(a.x, b.x);
  const by = clamp(a.y, b.y);
  return { x: Math.min(a.x, bx), y: Math.min(a.y, by), w: Math.abs(bx - a.x) + 1, h: Math.abs(by - a.y) + 1 };
}

const isField = (b: Building | undefined): b is Building => b?.type === 'field';

export function fieldPaintPlan(state: GameState, a: Tile, b: Tile, remove: boolean): FieldPlan {
  const map = getMap(state);
  const grids = layoutGrids(state);
  const r = paintRect(a, b);
  const plan: FieldPlan = { tiles: [], target: null, merge: [], logs: 0, problem: null };
  const fieldAt = (i: number): Building | undefined => {
    const id = grids.occupancy[i];
    if (!id) return undefined;
    const bd = findBuilding(state, id);
    return isField(bd) ? bd : undefined;
  };

  if (remove) {
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        if (!inBounds(x, y)) continue;
        const i = tileIndex(x, y);
        const f = fieldAt(i);
        if (f && f.complete) plan.tiles.push(i);
      }
    }
    if (plan.tiles.length === 0) plan.problem = 'place.noFieldTiles';
    return plan;
  }

  const neighbours = new Set<number>();
  const s = mapSize();
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x; x < r.x + r.w; x++) {
      if (!inBounds(x, y)) continue;
      const i = tileIndex(x, y);
      const own = fieldAt(i);
      if (own) {
        if (own.complete) neighbours.add(own.id);
        continue;
      }
      if (grids.occupancy[i] !== 0 || grids.road[i] || map.terrain[i] !== TERRAIN.grass) continue;
      plan.tiles.push(i);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        if (!inBounds(x + dx, y + dy)) continue;
        const n = fieldAt((y + dy) * s + x + dx);
        if (n?.complete) neighbours.add(n.id);
      }
    }
  }
  const fields = [...neighbours].map((id) => findBuilding(state, id)!).sort((p, q) => buildingTiles(q).length - buildingTiles(p).length || p.id - q.id);
  const target = fields[0];
  let total = plan.tiles.length;
  if (target) {
    plan.target = target.id;
    total += buildingTiles(target).length;
    for (const f of fields.slice(1)) {
      if (f.field?.crop !== target.field?.crop || f.field?.stage !== target.field?.stage) continue;
      plan.merge.push(f.id);
      total += buildingTiles(f).length;
    }
  }
  if (plan.tiles.length === 0 && plan.merge.length === 0) plan.problem = 'place.fieldNothing';
  else if (total > FIELD_MAX_TILES) plan.problem = 'place.fieldTooBig';
  else if (!target && plan.tiles.length < FIELD_MIN_TILES) plan.problem = 'place.fieldTooSmall';
  plan.logs = plan.tiles.length === 0 ? 0 : Math.max(target ? 0 : 1, Math.round(plan.tiles.length / FIELD_TILES_PER_LOG));
  if (!plan.problem && state.resources.logs < plan.logs) plan.problem = 'cmd.notEnoughMaterials';
  return plan;
}

/** Tarlanın karolarını değiştirir; çevreleyen dikdörtgeni günceller. Tam dikdörtgense maske kalkar. */
export function setFieldTiles(b: Building, tiles: readonly number[]): void {
  const s = mapSize();
  const sorted = [...new Set(tiles)].sort((p, q) => p - q);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const i of sorted) {
    const x = i % s;
    const y = Math.floor(i / s);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  b.x = x0;
  b.y = y0;
  b.w = x1 - x0 + 1;
  b.h = y1 - y0 + 1;
  b.rot = 0;
  if (sorted.length === b.w * b.h) delete b.mask;
  else b.mask = sorted;
}
