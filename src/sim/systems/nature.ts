import { BUILDINGS } from '../../data/buildings';
import {
  FISH_CAPACITY,
  FISH_FULL_WATER,
  FISH_RADIUS,
  FISH_REGROWTH,
  FORESTER_RADIUS,
  FORESTER_TILES_PER_DAY,
  GAME_CAPACITY,
  GAME_FULL_TREES,
  GAME_RADIUS,
  GAME_REGROWTH,
  GATHER_FULL_TREES,
  GATHER_RADIUS,
  LOGS_PER_TREE_TILE,
  MIN_NATURAL_STOCK,
  NATURAL_REGROWTH_YEARS,
  SCARCITY_THRESHOLD,
  WOODCUTTER_RADIUS,
} from '../../data/economy';
import { yearsToTicks } from '../calendar';
import { getMap } from '../map';
import { buildingRect, layoutGrids } from '../placement';
import type { Building, GameState } from '../state';
import { canPlant, countTrees, countWater, hasTree, tilesByDistance } from '../trees';

/**
 * Doğal kaynaklar (GDD 4): orman kesilir ve ormancı diker; av ve balık
 * stoğu avlandıkça azalır, kendiliğinden yavaşça toparlanır; yabani meyve
 * çevredeki ağaç sayısına bağlıdır.
 */

function center(b: Building): { x: number; y: number } {
  const r = buildingRect(b);
  return { x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) };
}

/** Toplayıcı / avcı binasının çevresindeki ağaç sayısı (ay başında sayılır). */
function nearTrees(state: GameState, b: Building): number {
  if (b.nearTrees < 0) {
    const job = BUILDINGS[b.type].job;
    const c = center(b);
    const radius = job === 'hunter' ? GAME_RADIUS : GATHER_RADIUS;
    b.nearTrees = countTrees(state, getMap(state), layoutGrids(state), c.x, c.y, radius);
  }
  return b.nearTrees;
}

/** Av / balık alanının kapasitesi (birim): çevredeki ormana / suya bağlı. */
export function habitatCapacity(state: GameState, b: Building): number {
  const map = getMap(state);
  const c = center(b);
  const job = BUILDINGS[b.type].job;
  if (job === 'hunter') {
    return GAME_CAPACITY * Math.max(0.1, Math.min(1, nearTrees(state, b) / GAME_FULL_TREES));
  }
  if (job === 'fisher') {
    return FISH_CAPACITY * Math.max(0.1, Math.min(1, countWater(map, c.x, c.y, FISH_RADIUS) / FISH_FULL_WATER));
  }
  return 0;
}

/** Toplayıcı / avcı / balıkçının bugünkü doğa çarpanı (0..1). */
export function naturalFactor(state: GameState, b: Building): number {
  const job = BUILDINGS[b.type].job;
  if (job === 'gatherer') return Math.min(1, nearTrees(state, b) / GATHER_FULL_TREES);
  if (job === 'hunter' || job === 'fisher') return Math.min(1, b.stock / SCARCITY_THRESHOLD);
  return 1;
}

/** Avlanan / tutulan miktar kadar stoğu azaltır. */
export function deplete(state: GameState, b: Building, caught: number): void {
  const cap = habitatCapacity(state, b);
  if (cap <= 0) return;
  b.stock = Math.max(MIN_NATURAL_STOCK, b.stock - caught / cap);
}

/**
 * Oduncu: istenen kadar kütüğü en yakın ağaçlardan keser. Bir karo bitince
 * ağaçlar kesilmiş sayılır. Gerçekten kesilen kütüğü döndürür.
 */
export function cutWood(state: GameState, b: Building, wanted: number): number {
  const map = getMap(state);
  const grids = layoutGrids(state);
  let got = 0;
  let guard = 0;
  while (got < wanted - 1e-9 && guard++ < 50) {
    if (!b.cut || !hasTree(state, map, grids, b.cut.tile)) {
      const c = center(b);
      const next = tilesByDistance(c.x, c.y, WOODCUTTER_RADIUS).find((i) => hasTree(state, map, grids, i));
      if (next === undefined) {
        b.cut = null;
        break;
      }
      b.cut = { tile: next, logs: 0 };
    }
    const take = Math.min(wanted - got, LOGS_PER_TREE_TILE - b.cut.logs);
    b.cut.logs += take;
    got += take;
    if (b.cut.logs >= LOGS_PER_TREE_TILE - 1e-9) {
      delete state.trees.planted[b.cut.tile];
      state.trees.felled[b.cut.tile] = state.tick;
      b.cut = null;
    }
  }
  return got;
}

/** Oduncunun yarıçapında kalan olgun ağaçlı karo. */
export function treesAround(state: GameState, b: Building, radius = WOODCUTTER_RADIUS): number {
  const c = center(b);
  return countTrees(state, getMap(state), layoutGrids(state), c.x, c.y, radius);
}

/**
 * Ormancı: verimine göre fidan diker. Önce kesilmiş orman karolarını, sonra
 * çevredeki boş çimenleri doldurur. İlerleme `stock` alanında birikir.
 */
export function plantTrees(state: GameState, b: Building, effort: number): number {
  b.stock += effort * FORESTER_TILES_PER_DAY;
  if (b.stock < 1) return 0;
  const map = getMap(state);
  const grids = layoutGrids(state);
  const c = center(b);
  const tiles = tilesByDistance(c.x, c.y, FORESTER_RADIUS);
  let planted = 0;
  const plant = (i: number) => {
    delete state.trees.felled[i];
    state.trees.planted[i] = state.tick;
    b.stock -= 1;
    planted++;
  };
  // Önce kesilmiş orman, sonra yeni alan.
  for (const preferFelled of [true, false]) {
    for (const i of tiles) {
      if (b.stock < 1) break;
      if (preferFelled !== (state.trees.felled[i] !== undefined)) continue;
      if (canPlant(state, map, grids, i)) plant(i);
    }
  }
  // Dikecek yer yoksa ilerleme birikmesin (ve her gün boşuna aranmasın).
  b.stock = planted === 0 ? 0 : Math.min(b.stock, 1);
  return planted;
}

/** Ay başı: av ve balık stoğu toparlanır, kesilen orman çok yavaş geri gelir. */
export function monthlyNature(state: GameState): void {
  for (const b of state.buildings) {
    const job = BUILDINGS[b.type].job;
    if (job === 'gatherer' || job === 'hunter') b.nearTrees = -1;
    if (!b.complete || (job !== 'hunter' && job !== 'fisher')) continue;
    const r = job === 'hunter' ? GAME_REGROWTH : FISH_REGROWTH;
    b.stock = Math.min(1, b.stock + r * b.stock * (1 - b.stock));
  }
  const regrow = yearsToTicks(NATURAL_REGROWTH_YEARS);
  for (const key of Object.keys(state.trees.felled)) {
    const i = Number(key);
    if (state.tick - state.trees.felled[i]! >= regrow) delete state.trees.felled[i];
  }
}
