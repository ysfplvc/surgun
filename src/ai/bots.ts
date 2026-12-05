import { BUILDINGS, type BuildingType } from '../data/buildings';
import { TICKS_PER_YEAR } from '../data/calendar';
import { JOBS } from '../data/jobs';
import { FORESTER_RADIUS } from '../data/economy';
import {
  canAfford,
  deliverToLord,
  demolishBuilding,
  placeBuilding,
  resolveDecision,
  setFieldCrop,
  setPastureAnimal,
  setWorkers,
  spendFavor,
  tradeWithMerchant,
  unlockTech,
  upgradeBuilding,
  upgradeProblem,
} from '../sim/commands';
import { ANIMALS, type AnimalId } from '../data/livestock';
import type { TechId } from '../data/tech';
import { buildingLock, techProblem } from '../sim/progress';
import type { LordRequest } from '../sim/state';
import { maxWorkersOf } from '../sim/placement';
import { annualFoodNeed, countBuildings, emptyHomes, foodMonthsLeft, housingCapacity, occupancyByHome, totalFood } from '../sim/queries';
import { suggestSite } from '../sim/siting';
import type { Building, GameState } from '../sim/state';
import { storageUse } from '../sim/storage';
import { fieldTiles, yieldPerTile } from '../sim/systems/farming';
import { treesAround } from '../sim/systems/nature';
import { canWork } from '../sim/systems/workforce';
import { forecast } from '../sim/forecast';
import { centerDistance, inServiceRange } from '../sim/systems/services';
import { buyValue, sellValue, type Bundle } from '../sim/trade';
import { isFood, type ResourceId } from '../data/resources';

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
  /** Stok eriyince gıda işçisini artırır (ihmalci bot artırmaz). */
  adaptive: boolean;
}

export const BOTS: Record<Exclude<BotId, 'passive'>, BotParams> = {
  reasonable: { foodFactor: 1.2, extraHomes: 0, adaptive: true },
  greedy: { foodFactor: 0.95, extraHomes: 2, adaptive: true },
  foodNeglect: { foodFactor: 0.7, extraHomes: 0, adaptive: false },
};

/** Bir gıda işçisinin yıllık ortalama üretimi (kabaca; yürüme ve toprak kayıpları dahil). */
const FOOD_PER_WORKER_YEAR = 400;
/** Bot bu stokların üstünde malzeme üretimini kısar. */
const LOG_TARGET = 250;
const STONE_TARGET = 120;
/** Bot bu nüfusa ulaşınca yeni ev kurmayı bırakır (yalnızca evsiz kalırsa kurar). */
const POPULATION_TARGET = 150;
/** Bot bu nüfusun üstünde göçmen kabul etmez. */
const MIGRANT_POPULATION_LIMIT = 120;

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
  // Makul oyuncu, vadinin taşıyabileceğinden (orman, av) fazla ev kurmaz: evlilik boş ev ister.
  const growing = state.citizens.length < POPULATION_TARGET;
  if (homesUnderConstruction === 0 && (homeless || (growing && (emptyHouses < 1 + p.extraHomes || (cramped && emptyHouses === 0))))) {
    if (canAfford(state, 'house')) build(state, 'house');
    else if (homeless && canAfford(state, 'tent')) build(state, 'tent');
  }

  // ---------- Gıda ----------
  // Stoğa bakarak ayarlar: makul bir oyuncu ambar taşarken daha çok çiftçi koymaz.
  const need = annualFoodNeed(state);
  const months = foodMonthsLeft(state);
  // Stok erirse (ör. yabani yiyecek tükendi) işçi sayısı belirgin artar.
  const low = p.adaptive ? 1 + Math.max(0, 8 - months) * 0.15 : months < 6 ? 1.15 : 1;
  const stockAdjust = months > 15 ? 0.75 : months > 11 ? 0.92 : low;
  // Geçen yıla göre stok azalıyorsa üretim ihtiyacın gerisinde kalıyordur.
  const past = state.history.monthly[state.history.monthly.length - 12];
  const trend = p.adaptive && past && past.food > 0 && totalFood(state) < past.food * 0.7 && months < 12 ? 1.2 : 1;
  let foodWorkers = Math.ceil((need * p.foodFactor * stockAdjust * trend) / FOOD_PER_WORKER_YEAR);
  if (months < 4) foodWorkers += 1;
  foodWorkers = Math.min(foodWorkers, budget);
  budget -= foodWorkers;

  // Büyük köyde yabani kaynaklar yetmez: fazlası tarlaya gider.
  const wildCap = 12;
  const gatherers = Math.min(Math.round(foodWorkers * 0.25), Math.round(wildCap * 0.5));
  const proteinShare = Math.min(Math.round(foodWorkers * 0.25), wildCap);
  const farmers = foodWorkers - gatherers - proteinShare;
  const protein = proteinShare;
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
  // Bir kışın gerçek ihtiyacı (ev ısı çarpanı ve sert kış dahil) tahmin modülünden gelir.
  const f = forecast(state);
  const winterNeed = Math.max(1, f.firewoodNeeded);
  const splitterMonth = (JOBS.splitter.output.firewood ?? 0) * 30;
  const stock = state.resources.firewood;
  // Kışa (Aralık) kalan ay; kış içindeysek kışın sonuna kalan ay.
  const month = Math.floor((state.tick % TICKS_PER_YEAR) / (TICKS_PER_YEAR / 12));
  const monthsLeft = month < 9 ? 9 - month : 12 - month;
  const base = Math.ceil(winterNeed / (splitterMonth * 12));
  const deficit = Math.max(0, winterNeed * 1.15 - stock);
  const splitters =
    stock > winterNeed * 1.6 ? 0 : Math.min(budget, base + Math.ceil(deficit / (splitterMonth * Math.max(1, monthsLeft))));
  budget -= splitters;
  staff(state, 'firewood_splitter', splitters);

  // Kütük stoğu hedefin üstündeyse yalnızca yakacak için gereken kadar kesilir.
  const logs = state.resources.logs;
  const logsNeeded = splitters * 360 * (logs > LOG_TARGET * 2 ? 0.3 : 1) + (logs < LOG_TARGET ? 300 : 0);
  // Yürüme ve verim kayıpları için %70 varsayılır.
  const woodcutters = Math.min(budget, Math.ceil(logsNeeded / ((JOBS.woodcutter.output.logs ?? 0) * 340 * 0.7)));
  budget -= woodcutters;
  relocateWoodcutters(state);
  staff(state, 'woodcutter_camp', woodcutters);

  // Ormancı: kesilen ormanı yeniden diker.
  // Her oduncu kampının yanında bir ormancı (kulübe başına bir kişi; yeni kulübe yanında ormancı olmayan kampa kurulur).
  const campCount = state.buildings.filter((b) => b.type === 'woodcutter_camp' && b.complete).length;
  const foresters = state.citizens.length >= 20 ? Math.min(budget, Math.max(1, campCount, Math.round(state.citizens.length / 50))) : 0;
  budget -= foresters;
  staff(state, 'forester_lodge', foresters, 1);

  // ---------- Taş ----------
  const quarriers = Math.min(budget, state.resources.stone < STONE_TARGET * 0.5 ? 2 : state.resources.stone < STONE_TARGET ? 1 : 0);
  budget -= quarriers;
  staff(state, 'quarry', quarriers);

  // ---------- Zanaat zincirleri ----------
  budget -= crafts(state, budget, workforce);

  // ---------- Hizmetler, kararlar, ticaret (M5) ----------
  budget -= services(state, budget);
  decisions(state);
  trade(state, workforce);

  // ---------- İlerleme (M6) ----------
  budget -= progress(state, budget);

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

  // Büyük köyde zanaatkâr sayısı nüfusla artar (her ~100 kişiye bir).
  const scale = Math.max(1, Math.ceil(pop / 100));

  // Alet: maden → izabe → demirci.
  const needTools = r.tools < workforce * TOOL_STOCK_PER_WORKER;
  assign('iron_mine', needTools && r.iron_ore < 8 * scale ? scale : 0);
  assign('smelter', needTools && r.iron < 4 * scale && r.iron_ore >= 0.8 ? scale : 0);
  assign('blacksmith', needTools && r.iron >= 0.2 ? scale : 0);

  // Giysi: post → deri → giysi.
  const needClothes = r.clothes < pop * CLOTHES_STOCK_PER_PERSON;
  assign('tannery', needClothes && r.hide >= 0.4 && r.leather < 4 * scale ? Math.min(scale, Math.ceil(r.hide / 20)) : 0);
  assign('tailor', needClothes && r.leather >= 0.25 ? Math.min(scale, Math.ceil(r.leather / 2)) : 0);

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

/** Hizmet binası türleri ve botun onları kurduğu nüfus eşikleri. */
const SERVICE_THRESHOLDS: [BuildingType, number][] = [
  ['well', 20],
  ['cemetery', 25],
  ['chapel', 30],
  ['healer_hut', 30],
  ['trading_post', 35],
  ['brewery', 40],
  ['tavern', 40],
];

/** Hizmet binalarını kurar ve çalıştırır. Kullanılan işçi sayısını döndürür. */
function services(state: GameState, budget: number): number {
  const pop = state.citizens.length;
  const r = state.resources;
  let used = 0;
  const assign = (type: BuildingType, want: number) => {
    const n = Math.min(Math.max(0, budget - used), want);
    used += n;
    staff(state, type, n);
  };

  // Aynı anda tek hizmet binası inşa edilir (kütük stoğunu tüketmesin).
  const serviceTypes = new Set(SERVICE_THRESHOLDS.map(([t]) => t));
  const busy = state.buildings.some((b) => !b.complete && serviceTypes.has(b.type));
  if (!busy && r.logs > 60) {
    for (const [type, min] of SERVICE_THRESHOLDS) {
      if (pop < min) continue;
      if (type === 'well') {
        // Kuyusuz evler kümesinin ortasına kuyu.
        const uncovered = state.buildings.filter((b) => b.complete && BUILDINGS[b.type].housing && b.type !== 'tent' && !inServiceRange(state, b, 'well'));
        if (uncovered.length < 4) continue;
        const near = {
          x: Math.round(uncovered.reduce((s2, b) => s2 + b.x, 0) / uncovered.length),
          y: Math.round(uncovered.reduce((s2, b) => s2 + b.y, 0) / uncovered.length),
        };
        const site = canAfford(state, 'well') ? suggestSite(state, 'well', { near }) : null;
        if (!site) continue;
        // Yer gerçekten kuyusuz evlere yakın mı? (Değilse boşuna kuyu kurulmasın.)
        const probe = { ...site, w: BUILDINGS.well.size.w, h: BUILDINGS.well.size.h } as Building;
        const served = uncovered.filter((h) => centerDistance(probe, h) <= (BUILDINGS.well.radius ?? 0)).length;
        if (served >= 3 && placeBuilding(state, 'well', site).ok) break;
        continue;
      }
      if (countBuildings(state, type, true) > 0) continue;
      if (build(state, type)) break;
    }
  }

  const sick = state.citizens.filter((c) => c.illness).length;
  assign('chapel', 1);
  assign('healer_hut', sick > 8 ? 2 : sick > 0 && r.herbs >= 0.5 ? 1 : 0);
  const wheatReserve = annualFoodNeed(state) * 0.3;
  assign('brewery', r.beer < pop * 2 && r.wheat > wheatReserve ? 1 : 0);
  assign('tavern', r.beer > 1 ? 1 : 0);
  return used;
}

/** Bayramı yiyecek bolsa kutlar; salgınsız göçmenleri kabul eder. */
function decisions(state: GameState): void {
  for (const d of [...state.decisions]) {
    if (d.kind === 'festival') {
      const rich = foodMonthsLeft(state) - (d.food / Math.max(1, annualFoodNeed(state))) * 12 > 8;
      resolveDecision(state, d.id, rich ? 'celebrate' : 'skip');
    } else if (d.kind === 'lord') {
      resolveDecision(state, d.id, lordScore(state, d.options[1]) > lordScore(state, d.options[0]) ? 'second' : 'first');
    } else {
      // Makul oyuncu: salgınlıyı ve köy büyüyüp yiyecek azalınca kafileyi geri çevirir.
      const ok = !d.plague && foodMonthsLeft(state) > 6 && state.citizens.length < MIGRANT_POPULATION_LIMIT;
      resolveDecision(state, d.id, ok ? 'accept' : 'reject');
    }
  }
}

/** Teknolojileri bu sırayla açar (önce ekmek, alet, nüfus). */
const TECH_ORDER: TechId[] = [
  'milling',
  'crop_rotation',
  'ironworking',
  'midwifery',
  'herbalism',
  'masonry',
  'husbandry',
  'weaving',
  'smoking',
  'brickmaking',
  'architecture',
  'scholarship',
  'cheesemaking',
];

/** Lord isteğinin yapılabilirliği: stokla karşılanma oranı ya da binanın gücü yetmesi. */
function lordScore(state: GameState, r: LordRequest | undefined): number {
  if (!r) return -1;
  if (r.kind === 'build') return canAfford(state, r.building) && buildingLock(state, r.building) === null ? 0.9 : 0.3;
  // Gıda isteği köyü aç bırakmasın: stok bol değilse seçilmez.
  if (isFood(r.resource) && foodMonthsLeft(state) < 12) return 0;
  return Math.min(1.5, state.resources[r.resource] / Math.max(1, r.amount));
}

/** Bina türünün bir örneği yoksa kurar (aynı anda tek inşaat). */
function ensure(state: GameState, type: BuildingType): void {
  if (buildingLock(state, type) !== null) return;
  if (state.buildings.some((b) => b.type === type)) return;
  build(state, type);
}

/**
 * M6: araştırma, okul, pazar, inşaatçı, otlak, kasaba malzemeleri, ev yükseltme,
 * lord istekleri ve lütuflar. Kullanılan işçi sayısını döndürür.
 */
function progress(state: GameState, budget: number): number {
  const pop = state.citizens.length;
  const r = state.resources;
  const p = state.progress;
  let used = 0;
  const assign = (type: BuildingType, want: number) => {
    const n = Math.min(Math.max(0, budget - used), want);
    used += n;
    staff(state, type, n);
  };

  // Araştırma.
  for (const id of TECH_ORDER) if (techProblem(state, id) === null) unlockTech(state, id);

  // Lord: bina isteğini kur, teslim isteğini stok yetince ver (gıda yedeğine dokunmadan).
  const req = p.request;
  if (req?.kind === 'build') ensure(state, req.building);
  else if (req?.kind === 'deliver') {
    const left = req.amount - req.delivered;
    // Gıda: teslimden sonra da bir yıllık gıda kalmalı; yakacak: kışın ihtiyacı kalmalı.
    const foodOk = !isFood(req.resource) || foodMonthsLeft(state) - (left / Math.max(1, annualFoodNeed(state))) * 12 >= 11;
    const reserve = req.resource === 'firewood' ? forecast(state).firewoodNeeded : req.resource === 'logs' ? 60 : 0;
    if (foodOk && r[req.resource] - reserve >= left) deliverToLord(state);
  }
  if (p.tier >= 1 && !p.townRights && pop >= 70) spendFavor(state, 'town_rights');
  else if (p.favor >= (p.townRights ? 3 : 13) && r.tools < pop * 0.2) spendFavor(state, 'supplies');

  // İnşaatçı: şantiye varsa çalışır.
  if (pop >= 30) ensure(state, 'builder_hut');
  const sites = state.buildings.filter((b) => !b.complete || b.upgrade).length;
  assign('builder_hut', sites > 0 ? Math.min(3, sites + 1) : 0);

  // Okul ve pazar.
  if (pop >= 35) ensure(state, 'school');
  const pupils = state.citizens.filter((c) => !c.educated && state.tick - c.birthTick < 12 * TICKS_PER_YEAR && state.tick - c.birthTick >= 6 * TICKS_PER_YEAR).length;
  assign('school', pupils > 0 ? Math.min(2, Math.ceil(pupils / 15)) : 0);
  if (pop >= 50) ensure(state, 'market');
  assign('market', pop >= 50 ? 1 : 0);

  // Otlak: önce inek (süt grubu), sonra tavuk; koyun yünü dokumacılıkla.
  const wantPastures: AnimalId[] = pop >= 40 ? (pop >= 80 ? ['cow', 'chicken', 'sheep'] : ['cow']) : [];
  const pastures = state.buildings.filter((b) => b.type === 'pasture');
  if (pastures.length < wantPastures.length && !pastures.some((b) => !b.complete) && build(state, 'pasture')) {
    // Yeni otlağın türü inşaat bitmeden seçilir (ilk sürü o türden gelir).
    const fresh = state.buildings[state.buildings.length - 1]!;
    setPastureAnimal(state, fresh.id, wantPastures[pastures.length]!);
    pastures.push(fresh);
  }
  let herders = 0;
  pastures.forEach((b) => {
    if (b.complete && b.herd && b.herd.count > 0) herders += Math.ceil(b.herd.count / ANIMALS[b.herd.kind].perHerder);
  });
  assign('pasture', herders);
  if (r.wool >= 1) ensure(state, 'weaver');
  assign('weaver', r.wool >= 0.4 && r.cloth < 20 ? 1 : 0);

  // Kasaba: kereste, kil, tuğla; kilise, manastır, hamam; peynir.
  if (p.tier >= 2) {
    ensure(state, 'sawmill');
    ensure(state, 'clay_pit');
    ensure(state, 'brick_kiln');
    assign('sawmill', r.lumber < 80 && r.logs > 60 ? 1 : 0);
    assign('clay_pit', r.clay < 40 && r.bricks < 80 ? 1 : 0);
    assign('brick_kiln', r.bricks < 80 && r.clay >= 1 ? 1 : 0);
    if (pop >= 100) ensure(state, 'church');
    ensure(state, 'monastery');
    if (pop >= 110) ensure(state, 'bathhouse');
    assign('church', 1);
    assign('monastery', p.techs.length < TECH_ORDER.length ? 2 : 0);
    assign('bathhouse', 1);
    if (r.milk > 15) ensure(state, 'cheesery');
    assign('cheesery', r.milk >= 4 && r.cheese < pop ? 1 : 0);
    // Ev yükseltme: ayda bir ev. Yükseltme kapasite de artırır; vadinin taşıyabileceğini aşmasın.
    if (!state.buildings.some((b) => b.upgrade) && housingCapacity(state) < POPULATION_TARGET * 1.1) {
      const house = state.buildings.find((b) => b.type === 'house' && b.complete && upgradeProblem(state, b.id) === null);
      if (house) upgradeBuilding(state, house.id);
    }
  }
  return used;
}

/** Tüccar varsa fazlayı satıp eksik alet, giysi ve şifalı otu alır. */
function trade(state: GameState, workforce: number): void {
  const m = state.merchant;
  if (!m || m.plague) return;
  const r = state.resources;
  const want: [ResourceId, number][] = [
    ['tools', workforce * 0.8 - r.tools],
    ['clothes', state.citizens.length * 0.7 - r.clothes],
    ['herbs', 20 - r.herbs],
    ['iron', 10 - r.iron],
    // Kasabada lordun vergisi için gümüş biriktirir.
    ['silver', state.progress.tier >= 2 ? state.citizens.length * 0.5 - r.silver : 0],
  ];
  const take: Bundle = {};
  for (const [res, n] of want) {
    const amount = Math.floor(Math.min(n, m.stock[res] ?? 0));
    if (amount > 0) take[res] = amount;
  }
  if (Object.keys(take).length === 0) return;
  const surplus: [ResourceId, number][] = [
    ['logs', r.logs - LOG_TARGET * 1.5],
    ['stone', r.stone - STONE_TARGET * 1.5],
    ['wheat', r.wheat - annualFoodNeed(state) * 0.6],
    ['firewood', r.firewood - 400],
  ];
  let cost = 0;
  for (const [res, n] of Object.entries(take) as [ResourceId, number][]) cost += buyValue(res, n, state);
  const give: Bundle = {};
  let value = 0;
  for (const [res, n] of surplus) {
    if (value >= cost || n < 1) continue;
    // En fazla gereken kadar ver.
    let amount = Math.floor(n);
    while (amount > 1 && value + sellValue(state, res, amount / 2) >= cost) amount = Math.floor(amount / 2);
    give[res] = amount;
    value += sellValue(state, res, amount);
  }
  if (value < cost) {
    // Yetmiyorsa alınacak miktarı orantılı küçült.
    const ratio = value / cost;
    for (const k of Object.keys(take) as ResourceId[]) take[k] = Math.floor((take[k] ?? 0) * ratio);
  }
  tradeWithMerchant(state, give, take);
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
  const good = done.filter((b) => treesAround(state, b) >= 15);
  if (!building && good.length < done.length) {
    // Tükenmeye yüz tutan kampların yerine ormanda yenisi (iyi kamp yoksa).
    if (good.length === 0) build(state, 'woodcutter_camp');
    // İyi kamp varken tükenmiş kamplar yıkılır (işçileri iyi kampa geçer).
    // Yanında ormancı olan kamp kalır: orman yeniden büyüyecek.
    else {
      const lodges = state.buildings.filter((l) => l.type === 'forester_lodge');
      for (const b of done) {
        const tended = lodges.some((l) => Math.abs(l.x - b.x) + Math.abs(l.y - b.y) <= FORESTER_RADIUS);
        if (treesAround(state, b) < 15 && !tended) demolishBuilding(state, b.id);
      }
    }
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
