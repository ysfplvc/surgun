import { BUILDINGS, type BuildingType } from '../data/buildings';
import { TICKS_PER_YEAR } from '../data/calendar';
import { JOBS } from '../data/jobs';
import { FIREWOOD_PER_HOUSE_PER_COLD_MONTH, HARSH_WINTER_FIREWOOD_MULTIPLIER } from '../data/population';
import { canAfford, demolishBuilding, placeBuilding, setFieldCrop, setWorkers } from '../sim/commands';
import { maxWorkersOf } from '../sim/placement';
import { annualFoodNeed, countBuildings, emptyHomes, foodMonthsLeft, occupancyByHome } from '../sim/queries';
import { suggestSite } from '../sim/siting';
import type { GameState } from '../sim/state';
import { storageUse } from '../sim/storage';
import { fieldTiles, yieldPerTile } from '../sim/systems/farming';
import { treesAround } from '../sim/systems/nature';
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

/** Bir gıda işçisinin yıllık ortalama üretimi (kabaca; yürüme ve toprak kayıpları dahil). */
const FOOD_PER_WORKER_YEAR = 400;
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
  const stockAdjust = months > 15 ? 0.75 : months > 11 ? 0.92 : months < 6 ? 1.15 : 1;
  let foodWorkers = Math.ceil((need * p.foodFactor * stockAdjust) / FOOD_PER_WORKER_YEAR);
  if (months < 4) foodWorkers += 1;
  foodWorkers = Math.min(foodWorkers, budget);
  budget -= foodWorkers;

  const farmers = Math.round(foodWorkers * 0.5);
  const gatherers = Math.round(foodWorkers * 0.25);
  const protein = foodWorkers - farmers - gatherers;
  // Avcı post da getirir (giysi zinciri): önce avcı.
  const hunters = Math.ceil(protein / 2);
  const fishers = protein - hunters;

  staff(state, 'field', farmers, 2);
  staff(state, 'gatherer_hut', gatherers);
  staff(state, 'fishing_dock', fishers);
  staff(state, 'hunter_cabin', hunters);
  // Tarlaların yarısı sebze ekilsin (çeşitlilik); her yıl nöbetleşe değişir (toprak yorulmasın).
  const year = Math.floor(state.tick / TICKS_PER_YEAR);
  state.buildings
    .filter((b) => b.field)
    .forEach((b, i) => setFieldCrop(state, b.id, (i + year) % 2 === 0 ? 'wheat' : 'vegetable'));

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
  const logs = state.resources.logs;
  const logsNeeded = splitters * 360 * (logs > LOG_TARGET * 2 ? 0.3 : 1) + (logs < LOG_TARGET ? 300 : 0);
  const woodcutters = Math.min(budget, Math.ceil(logsNeeded / ((JOBS.woodcutter.output.logs ?? 0) * 340)));
  budget -= woodcutters;
  relocateWoodcutters(state);
  staff(state, 'woodcutter_camp', woodcutters);

  // Ormancı: kesilen ormanı yeniden diker.
  const foresters = state.citizens.length >= 20 ? Math.min(budget, state.citizens.length >= 50 ? 2 : 1) : 0;
  budget -= foresters;
  staff(state, 'forester_lodge', foresters);

  // ---------- Taş ----------
  const quarriers = Math.min(budget, state.resources.stone < STONE_TARGET * 0.5 ? 2 : state.resources.stone < STONE_TARGET ? 1 : 0);
  budget -= quarriers;
  staff(state, 'quarry', quarriers);

  // ---------- Zanaat zincirleri ----------
  budget -= crafts(state, budget, workforce);

  // ---------- Depolama ----------
  storage(state);
}

/** Bir yıllık alet/giysi ihtiyacının bu oranı stokta tutulur. */
const TOOL_STOCK_PER_WORKER = 0.4;
const CLOTHES_STOCK_PER_PERSON = 0.35;

/**
 * Demir (alet), deri (giysi) ve ekmek zincirleri. Stok hedefin altına inince
 * çalıştırılır. Kullanılan işçi sayısını döndürür.
 */
function crafts(state: GameState, budget: number, workforce: number): number {
  const pop = state.citizens.length;
  const r = state.resources;
  let used = 0;
  const assign = (type: BuildingType, want: number) => {
    const n = Math.min(Math.max(0, budget - used), want);
    used += n;
    staff(state, type, n);
  };

  // Alet: maden → izabe → demirci.
  const needTools = r.tools < workforce * TOOL_STOCK_PER_WORKER;
  assign('iron_mine', needTools && r.iron_ore < 8 ? 1 : 0);
  assign('smelter', needTools && r.iron < 4 && r.iron_ore >= 0.8 ? 1 : 0);
  assign('blacksmith', needTools && r.iron >= 0.2 ? 1 : 0);

  // Giysi: post → deri → giysi.
  const needClothes = r.clothes < pop * CLOTHES_STOCK_PER_PERSON;
  assign('tannery', needClothes && r.hide >= 0.4 && r.leather < 4 ? 1 : 0);
  assign('tailor', needClothes && r.leather >= 0.25 ? 1 : 0);

  // Ekmek: buğday → un → ekmek. Ekmek çabuk bozulur: bir aylık tahıl kadar.
  // Koşul sağlanmasa da staff() 0 ile çağrılır; yoksa önceki işçi değirmende kalır.
  const bread = pop >= 24 && countBuildings(state, 'field', true) >= 2;
  const grainPerMonth = (annualFoodNeed(state) / 12) * state.diet.grain;
  const wheatReserve = annualFoodNeed(state) * 0.15;
  assign('mill', bread && r.flour < 40 && r.wheat > wheatReserve ? 1 : 0);
  // Un bozulmaz ama boşa beklemesin: nüfus düşse de eldeki un ekmeğe çevrilir.
  assign('bakery', r.bread < grainPerMonth && r.flour >= 8 ? 1 : 0);
  return used;
}

/** Depo yetmiyorsa yenisini kurar: gıda için ambar, mal için depo, ikisi için stok alanı. */
function storage(state: GameState): void {
  if (state.buildings.some((b) => !b.complete && BUILDINGS[b.type].storage)) return;
  const use = storageUse(state);
  // Hasat yaklaşırken beklenen ürüne yer açılmalı.
  let harvest = 0;
  for (const b of state.buildings) {
    if (b.field && b.field.stage !== 'fallow') harvest += (b.field.sownTiles - b.field.harvestedTiles) * yieldPerTile(state, b);
    else if (b.field) harvest += fieldTiles(b) * yieldPerTile(state, b) * 0.5;
  }
  const foodLow = use.roomFood < Math.max(300, harvest + 150);
  const goodsLow = use.roomGoods < 250;
  if (foodLow && goodsLow) build(state, 'stockpile');
  else if (foodLow) {
    if (!build(state, 'granary')) build(state, 'stockpile');
  } else if (goodsLow) {
    if (state.citizens.length < 40 || !build(state, 'storehouse')) build(state, 'stockpile');
  }
}

/** Çevresinde ağaç kalmayan oduncu kampının yerine ormanın içinde yenisini kurar. */
function relocateWoodcutters(state: GameState): void {
  const camps = state.buildings.filter((b) => b.type === 'woodcutter_camp');
  const done = camps.filter((b) => b.complete);
  if (done.length === 0) return;
  const building = camps.length > done.length;
  if (!building && done.some((b) => treesAround(state, b) < 15)) build(state, 'woodcutter_camp');
  // Tükenmiş kamp, yenisi bitince yıkılır.
  if (done.length > 1) {
    for (const b of done) if (treesAround(state, b) === 0) demolishBuilding(state, b.id);
  }
}

/**
 * Belirli tipteki binalara toplam `workers` işçi dağıtır; kapasite yetmezse
 * (ve malzeme varsa) yeni bina inşaatı başlatır.
 */
function staff(state: GameState, type: BuildingType, workers: number, perBuilding?: number): void {
  const all = state.buildings.filter((b) => b.type === type);
  let done = all.filter((b) => b.complete);
  const unfinished = all.length - done.length;
  const cap = (b: (typeof all)[number]) => Math.min(perBuilding ?? Infinity, maxWorkersOf(b));
  // Oduncular önce ağacı bol kamplara gider.
  if (type === 'woodcutter_camp') done = [...done].sort((a, b) => treesAround(state, b) - treesAround(state, a) || a.id - b.id);

  const capacity = done.reduce((sum, b) => sum + cap(b), 0);
  if (workers > capacity && unfinished === 0 && canAfford(state, type)) {
    build(state, type);
  }
  let left = workers;
  for (const b of done) {
    const n = Math.min(cap(b), left);
    setWorkers(state, b.id, n);
    left -= n;
  }
}

/** Köy meydanına en yakın uygun yere inşaat başlatır (oyuncunun yapacağı gibi). */
function build(state: GameState, type: BuildingType): boolean {
  if (!canAfford(state, type)) return false;
  const site = suggestSite(state, type);
  return site !== null && placeBuilding(state, type, site).ok;
}
