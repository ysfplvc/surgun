import { BUILDINGS, type BuildingType } from '../data/buildings';
import { MAP_SIZE, TERRAIN } from '../data/map';
import type { Site } from './entities';
import { getMap, inBounds, tileIndex, type WorldMap } from './map';
import type { Building, GameState } from './state';

/**
 * Bina yerleştirme kuralları (GDD 4 ve 12.4). Durumu DEĞİŞTİRMEZ.
 * Arayüz (hayalet önizleme), komutlar ve botlar aynı kuralları kullanır.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function footprintOf(type: BuildingType, site: Site): Rect {
  const { w, h } = BUILDINGS[type].size;
  return site.rot === 1 ? { x: site.x, y: site.y, w: h, h: w } : { x: site.x, y: site.y, w, h };
}

export function buildingRect(b: Building): Rect {
  return footprintOf(b.type, b);
}

/** Her karoda duran binanın kimliği (0 = boş). */
export function occupancyGrid(state: GameState): Int32Array {
  const grid = new Int32Array(MAP_SIZE * MAP_SIZE);
  for (const b of state.buildings) {
    const r = buildingRect(b);
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        if (inBounds(x, y)) grid[tileIndex(x, y)] = b.id;
      }
    }
  }
  return grid;
}

/**
 * Yürümeyi engelleyen binaların ızgarası (tarla ve meydan engellemez).
 * isWalkable ve findPath bu ızgarayla çağrılır.
 */
export function blockingGrid(state: GameState): Int32Array {
  const grid = new Int32Array(MAP_SIZE * MAP_SIZE);
  for (const b of state.buildings) {
    if (BUILDINGS[b.type].walkable) continue;
    const r = buildingRect(b);
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        if (inBounds(x, y)) grid[tileIndex(x, y)] = b.id;
      }
    }
  }
  return grid;
}

export function buildingAt(state: GameState, x: number, y: number): Building | undefined {
  return state.buildings.find((b) => {
    const r = buildingRect(b);
    return x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
  });
}

/** Yerleştirme engelinin metin anahtarı. */
export type PlacementProblem =
  | 'place.outOfMap'
  | 'place.water'
  | 'place.rock'
  | 'place.occupied'
  | 'place.needsWater'
  | 'place.needsStone'
  | 'place.needsForest';

/**
 * Bina bu yere kurulabilir mi? Kurulabiliyorsa null, kurulamıyorsa sebebi.
 * Ağaçlı karolara kurulabilir (ağaçlar kesilir).
 */
export function placementProblem(
  state: GameState,
  type: BuildingType,
  site: Site,
  occupancy: Int32Array = occupancyGrid(state),
  map: WorldMap = getMap(state),
): PlacementProblem | null {
  const r = footprintOf(type, site);
  if (r.x < 1 || r.y < 1 || r.x + r.w > MAP_SIZE - 1 || r.y + r.h > MAP_SIZE - 1) return 'place.outOfMap';

  let minRock = 255;
  let minForest = 255;
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x; x < r.x + r.w; x++) {
      const i = tileIndex(x, y);
      if (map.terrain[i] === TERRAIN.water) return 'place.water';
      if (map.terrain[i] === TERRAIN.rock) return 'place.rock';
      if (occupancy[i] !== 0) return 'place.occupied';
      minRock = Math.min(minRock, map.distRock[i]!);
      minForest = Math.min(minForest, map.distForest[i]!);
    }
  }

  const rule = BUILDINGS[type].placement;
  if (!rule) return null;
  switch (rule.kind) {
    case 'waterEdge':
      return touchesWater(map, r) ? null : 'place.needsWater';
    case 'nearStone':
      return minRock <= rule.distance ? null : 'place.needsStone';
    case 'nearForest':
      return minForest <= rule.distance ? null : 'place.needsForest';
  }
}

function touchesWater(map: WorldMap, r: Rect): boolean {
  for (let x = r.x; x < r.x + r.w; x++) {
    if (isWater(map, x, r.y - 1) || isWater(map, x, r.y + r.h)) return true;
  }
  for (let y = r.y; y < r.y + r.h; y++) {
    if (isWater(map, r.x - 1, y) || isWater(map, r.x + r.w, y)) return true;
  }
  return false;
}

function isWater(map: WorldMap, x: number, y: number): boolean {
  return inBounds(x, y) && map.terrain[tileIndex(x, y)] === TERRAIN.water;
}

/** Dikdörtgenin çevresinde `margin` karo içinde başka bina var mı? */
function hasNeighbour(occupancy: Int32Array, r: Rect, margin: number): boolean {
  for (let y = r.y - margin; y < r.y + r.h + margin; y++) {
    for (let x = r.x - margin; x < r.x + r.w + margin; x++) {
      if (inBounds(x, y) && occupancy[tileIndex(x, y)] !== 0) return true;
    }
  }
  return false;
}

function forestShare(map: WorldMap, r: Rect): number {
  let trees = 0;
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x; x < r.x + r.w; x++) trees += map.forest[tileIndex(x, y)]!;
  }
  return trees / (r.w * r.h);
}

export interface SiteSearch {
  /** Aramanın merkezi (karo). Varsayılan: köy meydanı. */
  near?: { x: number; y: number };
  /** Diğer binalarla arada bırakılacak boşluk (yürüme yolu). */
  margin?: number;
  maxRadius?: number;
}

/**
 * Merkezden dışa doğru halka halka arayarak ilk uygun yeri bulur (botlar ve
 * başlangıç yerleşimi için). Önce ormansız yerleri dener, bulamazsa ormana kurar.
 */
export function findSite(state: GameState, type: BuildingType, opts: SiteSearch = {}): Site | null {
  const map = getMap(state);
  const occupancy = occupancyGrid(state);
  const center = opts.near ?? villageCenter(state, map);
  const margin = opts.margin ?? 1;
  const maxRadius = opts.maxRadius ?? 60;
  const { w, h } = BUILDINGS[type].size;
  const rots: (0 | 1)[] = w === h ? [0] : [0, 1];

  for (const maxForest of [0.2, 1]) {
    for (let radius = 0; radius <= maxRadius; radius++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
          for (const rot of rots) {
            const fw = rot === 1 ? h : w;
            const fh = rot === 1 ? w : h;
            const site: Site = { x: center.x + dx - Math.floor(fw / 2), y: center.y + dy - Math.floor(fh / 2), rot };
            if (placementProblem(state, type, site, occupancy, map)) continue;
            const r = footprintOf(type, site);
            if (hasNeighbour(occupancy, r, margin)) continue;
            if (forestShare(map, r) > maxForest) continue;
            return site;
          }
        }
      }
    }
  }
  return null;
}

/** Köy meydanının ortası; meydan yoksa haritanın başlangıç noktası. */
export function villageCenter(state: GameState, map: WorldMap = getMap(state)): { x: number; y: number } {
  const square = state.buildings.find((b) => b.type === 'town_square');
  if (!square) return map.start;
  const r = buildingRect(square);
  return { x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) };
}

/** Yürünebilir karo mu? (Su, kaya ve engelleyen bina dışı.) `blocking`: blockingGrid. */
export function isWalkable(map: WorldMap, blocking: Int32Array, x: number, y: number): boolean {
  if (!inBounds(x, y)) return false;
  const i = tileIndex(x, y);
  return map.terrain[i] === TERRAIN.grass && blocking[i] === 0;
}

/**
 * Binanın kapısının önündeki yürünebilir karo. Önce ön (güney) kenarın ortası,
 * olmazsa çevredeki ilk yürünebilir karo.
 */
export function doorTile(
  b: Building,
  map: WorldMap,
  blocking: Int32Array,
): { x: number; y: number } | null {
  const r = buildingRect(b);
  const front = { x: r.x + Math.floor(r.w / 2), y: r.y + r.h };
  if (isWalkable(map, blocking, front.x, front.y)) return front;
  for (let ring = 1; ring <= 3; ring++) {
    for (let y = r.y - ring; y < r.y + r.h + ring; y++) {
      for (let x = r.x - ring; x < r.x + r.w + ring; x++) {
        const onEdge = y === r.y - ring || y === r.y + r.h + ring - 1 || x === r.x - ring || x === r.x + r.w + ring - 1;
        if (onEdge && isWalkable(map, blocking, x, y)) return { x, y };
      }
    }
  }
  return null;
}
