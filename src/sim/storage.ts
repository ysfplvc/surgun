import { BUILDINGS } from '../data/buildings';
import { FOOD_IDS, isFood, MATERIAL_IDS, MATERIALS, type ResourceId } from '../data/resources';
import type { GameState } from './state';

/**
 * Depolama (GDD 7.4): "küresel ama yerleşik" envanter.
 * Mallar ortak stokta tutulur ama tamamlanmış depoların kapasitesi kadar.
 *  - Genel (meydan, stok alanı): her şey.
 *  - Gıda (ambar): yalnızca gıda; bozulma yarıya iner.
 *  - Mal (depo): yalnızca gıda dışı.
 * Kapasite dolunca üretim durur; var olan stok yok edilmez (başlangıç stoğu taşabilir).
 */

export interface StorageCapacity {
  general: number;
  food: number;
  goods: number;
}

const capCache = new WeakMap<GameState, { version: number; cap: StorageCapacity }>();

/** Tamamlanmış depoların kapasitesi (yerleşim değişene kadar önbellekte). */
export function storageCapacity(state: GameState): StorageCapacity {
  const cached = capCache.get(state);
  if (cached && cached.version === state.layoutVersion) return { ...cached.cap };
  const cap: StorageCapacity = { general: 0, food: 0, goods: 0 };
  for (const b of state.buildings) {
    const s = BUILDINGS[b.type].storage;
    if (b.complete && s) cap[s.kind] += s.capacity;
  }
  capCache.set(state, { version: state.layoutVersion, cap });
  return { ...cap };
}

/** Depolardaki gıda birimi (doyuruculuk değil, kapladığı yer). */
export function storedFoodUnits(state: GameState): number {
  let sum = 0;
  for (const id of FOOD_IDS) sum += state.resources[id];
  return sum;
}

export function storedGoodsUnits(state: GameState): number {
  let sum = 0;
  for (const id of MATERIAL_IDS) if (MATERIALS[id].kind !== 'currency') sum += state.resources[id];
  return sum;
}

export interface StorageUse {
  capacity: StorageCapacity;
  food: number;
  goods: number;
  /** Kalan yer: gıda için ve mal için (genel alan ikisine de sayılır). */
  roomFood: number;
  roomGoods: number;
}

export function storageUse(state: GameState): StorageUse {
  const capacity = storageCapacity(state);
  const food = storedFoodUnits(state);
  const goods = storedGoodsUnits(state);
  const generalUsed = Math.max(0, food - capacity.food) + Math.max(0, goods - capacity.goods);
  const freeGeneral = Math.max(0, capacity.general - generalUsed);
  return {
    capacity,
    food,
    goods,
    roomFood: Math.max(0, capacity.food - food) + freeGeneral,
    roomGoods: Math.max(0, capacity.goods - goods) + freeGeneral,
  };
}

/** Bu kaynaktan kaç birim daha konabilir? */
export function roomFor(state: GameState, res: ResourceId): number {
  if (!isFood(res) && MATERIALS[res].kind === 'currency') return Infinity;
  const use = storageUse(state);
  return isFood(res) ? use.roomFood : use.roomGoods;
}

/**
 * Üretilen malı depoya koyar; sığmayan kısım üretilmemiş sayılır.
 * Konan miktarı döndürür.
 */
export function store(state: GameState, res: ResourceId, amount: number): number {
  if (amount <= 0) return 0;
  const put = Math.min(amount, roomFor(state, res));
  state.resources[res] += put;
  if (put < amount) state.stats.storageBlocked += amount - put;
  return put;
}

/** Ambarda korunan (yarı hızla bozulan) gıda miktarı. */
export function granaryProtected(state: GameState): number {
  return Math.min(storedFoodUnits(state), storageCapacity(state).food);
}
