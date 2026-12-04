import { BUILDINGS, type BuildingType } from '../data/buildings';
import { JOBS } from '../data/jobs';
import { FIREWOOD_PER_HOUSE_PER_COLD_MONTH, HARSH_WINTER_FIREWOOD_MULTIPLIER } from '../data/population';
import { canAfford, placeBuilding, setFieldCrop, setWorkers } from '../sim/commands';
import { findSite } from '../sim/placement';
import { annualFoodNeed, countBuildings, emptyHomes, foodMonthsLeft, occupancyByHome } from '../sim/queries';
import type { GameState } from '../sim/state';
import { canWork } from '../sim/systems/workforce';

/**
 * Denge testi botları (GDD 17.2). Botlar durumu YALNIZCA komutlarla değiştirir,
 * tıpkı oyuncu gibi. Her ay başında bir kez karar verirler.
 *
 * Bunlar "iyi oyuncu" değil, "makul oyuncu" taklitleridir: amaç sayıların
 * makul bir oyunda nasıl davrandığını görmek.
 */

export type BotId = 'passive' | 'reasonable' | 'greedy' | 'foodNeglect';

export interface BotParams {
  /** Gıda işçisi hedefi = ihtiyaç × bu katsayı / işçi başı üretim. */
  foodFactor: number;
  /** Boş ev varken bile fazladan ev inşa eder. */
  extraHomes: number;
}

export const BOTS: Record<Exclude<BotId, 'passive'>, BotParams> = {
  reasonable: { foodFactor: 1.2, extraHomes: 0 },
  greedy: { foodFactor: 0.95, extraHomes: 2 },
  foodNeglect: { foodFactor: 0.7, extraHomes: 0 },
};

/** Bir gıda işçisinin yıllık ortalama üretimi (kabaca; data/jobs.ts ile uyumlu). */
const FOOD_PER_WORKER_YEAR = 450;
/** Konut başına yıllık yakacak ihtiyacı (soğuk katsayıları toplamı ≈ 3,9 ay). */
const COLD_MONTHS_PER_YEAR = 3.9;
/** Bot bu stokların üstünde malzeme üretimini kısar. */
const LOG_TARGET = 250;
const STONE_TARGET = 120;

export function runBot(state: GameState, bot: BotId): void {
  if (bot === 'passive') return;
  decide(state, BOTS[bot]);
}

function decide(state: GameState, p: BotParams): void {
  const workforce = state.citizens.filter((c) => canWork(state, c)).length;
  let budget = workforce;

  // ---------- Konut ----------
  // Ev yapılır: boş ev yoksa, ya da hâlâ çadırda / dolu evde yaşayan aile varsa.
  const homesUnderConstruction = state.buildings.filter((b) => !b.complete && BUILDINGS[b.type].housing).length;
  const homeless = state.households.some((h) => h.homeId === null);
  const emptyHouses = emptyHomes(state).filter((b) => b.type !== 'tent').length;
  const occupancy = occupancyByHome(state);
  const cramped = state.households.some((h) => {
    if (h.homeId === null) return true;
    const home = state.buildings.find((b) => b.id === h.homeId);
    const cap = home ? BUILDINGS[home.type].housing?.capacity ?? 0 : 0;
    return home?.type === 'tent' || (occupancy.get(h.homeId) ?? 0) >= cap;
  });
  if (homesUnderConstruction === 0 && (emptyHouses < 1 + p.extraHomes || homeless || (cramped && emptyHouses === 0))) {
    if (canAfford(state, 'house')) build(state, 'house');
    else if (homeless && canAfford(state, 'tent')) build(state, 'tent');
  }

  // ---------- Gıda ----------
  // Stoğa bakarak ayarlar: makul bir oyuncu ambar taşarken daha çok çiftçi koymaz.
  const need = annualFoodNeed(state);
  const months = foodMonthsLeft(state);
  const stockAdjust = months > 18 ? 0.8 : months > 12 ? 0.95 : months < 6 ? 1.15 : 1;
  let foodWorkers = Math.ceil((need * p.foodFactor * stockAdjust) / FOOD_PER_WORKER_YEAR);
  if (months < 4) foodWorkers += 1;
  foodWorkers = Math.min(foodWorkers, budget);
  budget -= foodWorkers;

  const farmers = Math.round(foodWorkers * 0.5);
  const gatherers = Math.round(foodWorkers * 0.25);
  const protein = foodWorkers - farmers - gatherers;
  const fishers = Math.ceil(protein / 2);
  const hunters = protein - fishers;

  staff(state, 'field', farmers, 2);
  staff(state, 'gatherer_hut', gatherers);
  staff(state, 'fishing_dock', fishers);
  staff(state, 'hunter_cabin', hunters);
  // Tarlaların yarısı sebze ekilsin (çeşitlilik).
  state.buildings
    .filter((b) => b.field)
    .forEach((b, i) => setFieldCrop(state, b.id, i % 2 === 0 ? 'wheat' : 'vegetable'));

  // ---------- Yakacak ve odun ----------
  const homes = state.households.filter((h) => h.homeId !== null).length;
  const firewoodPerYear =
    homes * FIREWOOD_PER_HOUSE_PER_COLD_MONTH * COLD_MONTHS_PER_YEAR * HARSH_WINTER_FIREWOOD_MULTIPLIER;
  const splitterOutput = (JOBS.splitter.output.firewood ?? 0) * 360;
  // Stok bir yılın üstündeyse kesimi durdur, yarım yılın altındaysa hızlandır.
  const stock = state.resources.firewood;
  const splitters =
    stock > firewoodPerYear * 1.2
      ? 0
      : Math.min(budget, Math.ceil(firewoodPerYear / splitterOutput) + (stock < firewoodPerYear * 0.5 ? 1 : 0));
  budget -= splitters;
  staff(state, 'firewood_splitter', splitters);

  // Kütük stoğu hedefin üstündeyse yalnızca yakacak için gereken kadar kesilir.
  const logsNeeded = splitters * 360 + (state.resources.logs < LOG_TARGET ? 300 : 0);
  const woodcutters = Math.min(budget, Math.ceil(logsNeeded / ((JOBS.woodcutter.output.logs ?? 0) * 340)));
  budget -= woodcutters;
  staff(state, 'woodcutter_camp', woodcutters);

  // ---------- Taş ----------
  const quarriers = Math.min(budget, state.resources.stone < STONE_TARGET * 0.5 ? 2 : state.resources.stone < STONE_TARGET ? 1 : 0);
  budget -= quarriers;
  staff(state, 'quarry', quarriers);

  // ---------- Ambar ----------
  if (state.citizens.length >= 20 && countBuildings(state, 'granary', true) === 0 && canAfford(state, 'granary')) {
    build(state, 'granary');
  }
}

/**
 * Belirli tipteki binalara toplam `workers` işçi dağıtır; kapasite yetmezse
 * (ve malzeme varsa) yeni bina inşaatı başlatır.
 */
function staff(state: GameState, type: BuildingType, workers: number, perBuilding?: number): void {
  const max = perBuilding ?? BUILDINGS[type].maxWorkers ?? 0;
  const all = state.buildings.filter((b) => b.type === type);
  const done = all.filter((b) => b.complete);
  const unfinished = all.length - done.length;

  if (workers > done.length * max && unfinished === 0 && canAfford(state, type)) {
    build(state, type);
  }
  let left = workers;
  for (const b of done) {
    const n = Math.min(max, left);
    setWorkers(state, b.id, n);
    left -= n;
  }
}

/** Köy meydanına en yakın uygun yere inşaat başlatır (oyuncunun yapacağı gibi). */
function build(state: GameState, type: BuildingType): boolean {
  if (!canAfford(state, type)) return false;
  const site = findSite(state, type);
  return site !== null && placeBuilding(state, type, site).ok;
}
