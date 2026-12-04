import { BUILDINGS } from '../../data/buildings';
import { MIN_TRAVEL_FACTOR, WALK_TILES_PER_DAY } from '../../data/economy';
import { JOBS } from '../../data/jobs';
import { getMap } from '../map';
import { pathCost } from '../pathfinding';
import { doorTile, layoutGrids, villageCenter } from '../placement';
import type { Building, Citizen, GameState } from '../state';

/**
 * Lojistik (GDD 6, 7.4, 13): yürüme mesafesi verimi düşürür.
 *
 * Köylünün günü sınırlıdır (WALK_TILES_PER_DAY). Evden işe gidip gelmek ve
 * ürünü en yakın depoya taşımak bu süreden yer; kalan süre üretime gider.
 *   verim çarpanı = 1 − (2·ev→iş + 2·seferler·iş→depo) / günlük yürüyüş
 * Yollar mesafeyi kısaltır (ROAD_SPEED). Ulaşılamayan iş yeri (nehrin öte
 * yakası, köprü yok) çalışamaz.
 *
 * Mesafeler A* ile bulunur ve yerleşim değişene kadar önbellekte tutulur.
 * Önbellek durumun parçası değildir: aynı durum her zaman aynı sonucu verir.
 */

const MAX_EXPANDED = 8000;

interface Cache {
  layoutVersion: number;
  pairs: Map<string, number | null>;
  storage: Map<number, number | null>;
}

const caches = new WeakMap<GameState, Cache>();

// Bina tamamlanınca da layoutVersion artar (yeni depo mesafeleri değiştirir).
function cacheFor(state: GameState): Cache {
  let c = caches.get(state);
  if (!c || c.layoutVersion !== state.layoutVersion) {
    c = { layoutVersion: state.layoutVersion, pairs: new Map(), storage: new Map() };
    caches.set(state, c);
  }
  return c;
}

type Tile = { x: number; y: number };

function door(state: GameState, b: Building): Tile | null {
  return doorTile(b, getMap(state), layoutGrids(state));
}

function cost(state: GameState, from: Tile, to: Tile): number | null {
  if (from.x === to.x && from.y === to.y) return 0;
  return pathCost(getMap(state), layoutGrids(state), from, to, MAX_EXPANDED);
}

/** İki bina (ya da meydan) arasındaki yürüme mesafesi. null = ulaşılamaz. */
function distanceBetween(state: GameState, from: Building | null, to: Building): number | null {
  const c = cacheFor(state);
  const key = `${from?.id ?? 0}>${to.id}`;
  if (c.pairs.has(key)) return c.pairs.get(key)!;
  const a = from ? door(state, from) : villageCenter(state);
  const b = door(state, to);
  const d = a && b ? cost(state, a, b) : null;
  c.pairs.set(key, d);
  return d;
}

/** Binadan en yakın tamamlanmış depoya yürüme mesafesi. Depo yoksa ya da ulaşılamazsa null. */
export function storageDistance(state: GameState, b: Building): number | null {
  const c = cacheFor(state);
  if (c.storage.has(b.id)) return c.storage.get(b.id)!;
  const from = door(state, b);
  let best: number | null = null;
  if (from) {
    // Kuş uçuşu en yakın 3 depo denenir (A* pahalı).
    const stores = state.buildings
      .filter((s) => s.complete && BUILDINGS[s.type].storage)
      .map((s) => ({ s, t: door(state, s) }))
      .filter((x): x is { s: Building; t: Tile } => x.t !== null)
      .sort((p, q) => Math.hypot(p.t.x - from.x, p.t.y - from.y) - Math.hypot(q.t.x - from.x, q.t.y - from.y) || p.s.id - q.s.id)
      .slice(0, 3);
    for (const { t } of stores) {
      const d = cost(state, from, t);
      if (d !== null && (best === null || d < best)) best = d;
    }
  }
  c.storage.set(b.id, best);
  return best;
}

function factor(walked: number): number {
  return Math.max(MIN_TRAVEL_FACTOR, 1 - walked / WALK_TILES_PER_DAY);
}

/**
 * Köylünün iş yerindeki verim çarpanı (0 = ulaşamıyor).
 * `home`: oturduğu konut (evsizse null → meydandan yola çıkar).
 */
export function travelFactor(state: GameState, home: Building | null, job: Building): number {
  const commute = distanceBetween(state, home, job);
  if (commute === null) return 0;
  const jobId = BUILDINGS[job.type].job;
  const trips = jobId ? JOBS[jobId].storageTrips : 0;
  let walked = 2 * commute;
  if (trips > 0) {
    const d = storageDistance(state, job);
    if (d === null) return 0;
    walked += 2 * trips * d;
  }
  return factor(walked);
}

/** Şantiyenin malzeme taşıma çarpanı: malzeme en yakın depodan gelir. */
export function constructionFactor(state: GameState, site: Building): number {
  const d = storageDistance(state, site);
  if (d === null) return 0;
  return factor(4 * d);
}

/** Köylünün oturduğu konut binası. */
export function homeOf(state: GameState, c: Citizen, byId?: Map<number, Building>): Building | null {
  if (c.householdId === null) return null;
  const h = state.households.find((x) => x.id === c.householdId);
  if (!h || h.homeId === null) return null;
  return (byId ? byId.get(h.homeId) : state.buildings.find((b) => b.id === h.homeId)) ?? null;
}
