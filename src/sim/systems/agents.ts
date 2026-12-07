import {
  CARRY_TILES_PER_TICK,
  CHORE_FOOD,
  CHORE_WATER,
  LABORER_REST_EVERY,
  REST_EVERY,
  RIVER_WATER_RANGE,
  STAY,
  WALK_TILES_PER_TICK,
  WORK_SPOTS,
  CARRY_LOAD,
  SITES_IN_PARALLEL,
  UNLOAD_STAY,
  CARRY_LOAD_FOOD,
  CARRY_LOAD_GOODS,
  HAUL_FILL,
  HAUL_SHIFTS,
  LABORER_PILE_LOAD,
  INPUT_DAYS,
  MAX_CARRY_TRIPS,
  PANTRY_DAYS,
  PANTRY_URGENT_DAYS,
  PANTRY_TRIP_FILL,
  PANTRY_MIN_TRIP,
  type StayRange,
} from '../../data/agents';
import { BUILDINGS, type BuildingType } from '../../data/buildings';
import { TICKS_PER_DAY } from '../../data/calendar';
import { JOBS } from '../../data/jobs';
import { CROPS, HARVEST_WORK_PER_TILE } from '../../data/crops';
import { ANIMALS } from '../../data/livestock';
import { TERRAIN } from '../../data/map';
import { BUILDER_EFFICIENCY } from '../../data/progress';
import { FOOD_GROUPS, FOOD_IDS, FOODS, isFood, MATERIAL_IDS, type FoodGroup, type FoodId, type ResourceId } from '../../data/resources';
import { accepts, depositAt, storeRoom, takeAt } from '../storage';
import { AGE_CHILD, AGE_WORK, consumptionFactor } from '../../data/population';
import { dateFromTick, monthDef } from '../calendar';
import { getMap, inBounds, mapSize, tileIndex, type WorldMap } from '../map';
import { buildingRect, doorTile, isWalkable, layoutGrids, villageCenter, type Grids } from '../placement';
import { ageOf } from '../queries';
import { hashFloat } from '../rng';
import type { Agent, AgentLeg, AgentPoint, Building, Carry, Citizen, GameState, Household } from '../state';
import { householdFoodNeed, householdWoodNeed } from './consumption';
import { walkCost } from './logistics';
import { isSite, siteDelivered, siteReserve } from './construction';
import { canWork } from './workforce';
import { yieldPerTile } from './farming';

/**
 * Yaşayan köylüler (M9, GDD 7.7).
 *
 * Her köylü bir görev zinciri izler: bir yere yürür, orada bir süre kalır, sonra
 * sıradaki ayağa geçer. Nereye gittiği, ne zaman varacağı ve orada ne kadar kalacağı
 * durumdadır (Citizen.agent); render yalnızca bu bilgiyi çizer.
 *
 * Yürüme süresi gerçek yol maliyetinden (A*) gelir; maliyetler yerleşim sürümüne göre
 * önbelleğe alınır. Çalışma noktaları her bina için az ve sabit sayıdadır ki önbellek tutsun.
 *
 * Aşama 2–3: köylüler malı gerçekten taşır (şantiye malzemesi, ürün yığını → depo, depo →
 * atölye girdisi) ve iş yerinde ya da şantiyede geçirdikleri zaman emek sayılır (credit).
 * Rastgelelik GameState.rng'den değil hashFloat'tan gelir (rng sırası bozulmaz).
 */

const STORAGE_TYPES: readonly BuildingType[] = ['town_square', 'stockpile', 'granary', 'storehouse'];

type Tile = { x: number; y: number };

interface LayoutCache {
  version: number;
  map: WorldMap;
  grids: Grids;
  doors: Map<number, Tile | null>;
  spots: Map<string, Tile | null>;
}

/** Planlamada kullanılan özetler (günlük sistemler gün başında değiştirir, köylüler sonra planlar). */
interface TickContext {
  /** Gün ve yerleşim sürümü: özetler günde bir (ya da yerleşim değişince) kurulur. */
  day: number;
  version: number;
  byId: Map<number, Building>;
  homeOf: Map<number, number | null>;
  sites: Building[];
  winter: boolean;
  cold: boolean;
  /** Hane kimliği → hane ve üyeleri (kiler seferleri için). */
  households: Map<number, Household>;
  members: Map<number, Citizen[]>;
  /** Evde aynı evi paylaşan hane sayısı (yakacak payı). */
  sharing: Map<number, number>;
  /** Bu ay ve gelecek ayın soğuğundan büyüğü: kilere konacak yakacak buna göre. */
  coldAhead: number;
}

const layoutCaches = new WeakMap<GameState, LayoutCache>();
const tickContexts = new WeakMap<GameState, TickContext>();

function layout(state: GameState): LayoutCache {
  let c = layoutCaches.get(state);
  if (!c || c.version !== state.layoutVersion) {
    c = { version: state.layoutVersion, map: getMap(state), grids: layoutGrids(state), doors: new Map(), spots: new Map() };
    layoutCaches.set(state, c);
  }
  return c;
}

function context(state: GameState): TickContext {
  let c = tickContexts.get(state);
  const day = Math.floor(state.tick / TICKS_PER_DAY);
  if (!c || c.day !== day || c.version !== state.layoutVersion) {
    const season = dateFromTick(state.tick).season;
    c = {
      day,
      version: state.layoutVersion,
      byId: new Map(state.buildings.map((b) => [b.id, b])),
      homeOf: new Map(state.households.map((h) => [h.id, h.homeId])),
      sites: state.buildings.filter(isSite),
      winter: season === 'winter',
      cold: season === 'winter' || season === 'autumn',
      households: new Map(state.households.map((h) => [h.id, h])),
      members: new Map(),
      sharing: new Map(),
      coldAhead: Math.max(monthDef(dateFromTick(state.tick).month).cold, monthDef(dateFromTick(state.tick).month + 1).cold),
    };
    for (const m of state.citizens) {
      if (m.householdId === null) continue;
      let list = c.members.get(m.householdId);
      if (!list) c.members.set(m.householdId, (list = []));
      list.push(m);
    }
    for (const h of state.households) if (h.homeId !== null) c.sharing.set(h.homeId, (c.sharing.get(h.homeId) ?? 0) + 1);
    tickContexts.set(state, c);
  }
  return c;
}

/** Her tick çalışır: kalışı biten köylüyü sıradaki ayağa geçirir. */
export function stepAgents(state: GameState): void {
  for (const c of state.citizens) {
    const a = c.agent;
    if (a) {
      if (a.leg?.effect && state.tick >= a.arrive) arrive(state, a, c);
      if (state.tick >= a.until) nextLeg(state, c, a);
      else if (a.eff && a.leg && a.leg.place !== null && state.tick >= a.arrive) credit(state, c, a);
      continue;
    }
    // Yeni köylü (ya da eski kayıt). Bebekler evde kalır.
    if (ageOf(state, c) < AGE_CHILD) continue;
    const home = homePoint(state, c);
    const wait = Math.floor(hashFloat(state.seed, c.id, 7) * 40);
    c.agent = { from: home, leg: null, depart: state.tick, arrive: state.tick, until: state.tick + wait, queue: [], n: 0 };
  }
}

/**
 * İş yerinde ya da şantiyede geçen tick emek sayılır (M9 aşama 3): iş başındaki işçi
 * binasına, şantiyedeki köylü şantiyeye verimi kadar emek yazar. Günlük sistemler bu
 * birikimi gün başında emeğe çevirir (simulation.ts).
 */
function credit(state: GameState, c: Citizen, a: Agent): void {
  const l = a.leg!;
  const b = context(state).byId.get(l.place!);
  if (!b) return;
  if (l.kind === 'site') {
    if (!isSite(b)) return;
    const job = c.jobBuildingId !== null ? context(state).byId.get(c.jobBuildingId) : undefined;
    b.shift = (b.shift ?? 0) + a.eff! * (job?.type === 'builder_hut' ? BUILDER_EFFICIENCY : 1);
    return;
  }
  if (l.place !== c.jobBuildingId || (l.kind !== 'work' && l.kind !== 'hunt') || l.carry || !b.complete) return;
  b.shift = (b.shift ?? 0) + a.eff!;
}

/** Ürün ve girdi için bir seferde taşınan miktar (gıda daha çok). Şantiye yükü CARRY_LOAD. */
export function loadOf(res: ResourceId): number {
  return isFood(res) ? CARRY_LOAD_FOOD : CARRY_LOAD_GOODS;
}

/** Sıradaki "bırak" ayağını boş yürüyüşe çevirir (alınacak bir şey kalmadıysa). */
function emptyHanded(next: AgentLeg | undefined, at: AgentPoint, act: AgentLeg['act']): void {
  if (next?.effect !== 'deliver') return;
  next.effect = null;
  next.carry = null;
  next.act = act;
  if (!act) {
    // Depoya boşuna gitmesin: olduğu yerde kısa bir an kalır.
    next.to = at;
    next.stay = 1;
    next.kind = 'work';
  }
}

/** Varışta yapılan iş: malzeme ya da ürün alma, girdi çekme, yük bırakma. */
function arrive(state: GameState, a: Agent, c: Citizen): void {
  const l = a.leg!;
  const effect = l.effect;
  l.effect = null;
  if (effect === 'heal') {
    // Şifacı muayene etti: bundan sonra şifalı otla bakılır (disease.ts).
    if (c.illness) c.illness.visited = true;
    return;
  }
  const next = a.queue[0];
  const byId = context(state).byId;
  if (effect === 'pickup') {
    const site = l.target !== undefined ? byId.get(l.target) : undefined;
    let res: ResourceId | null = null;
    let n = 0;
    if (site && isSite(site)) {
      const reserve = siteReserve(state, site);
      // Planlanan malzeme bittiyse (başka taşıyıcı aldı) gereken başka bir malzeme.
      const want = l.res as keyof typeof reserve | undefined;
      res = (want && (reserve[want] ?? 0) > 0 ? want : MATERIAL_IDS.find((k) => (reserve[k] ?? 0) > 0)) ?? null;
      if (res) n = Math.min(CARRY_LOAD, reserve[res as keyof typeof reserve] ?? 0);
    }
    if (res && n > 0 && site) {
      a.load = { res, n, to: site.id };
      if (next?.effect === 'deliver') next.carry = carryOf(res);
    } else {
      // Alınacak bir şey kalmadı: şantiyeye eli boş gidip çalışır.
      emptyHanded(next, l.to, 'hammer');
    }
    return;
  }
  if (effect === 'collect') {
    // İş yerindeki ürün yığınından bir yük al (en çok biriken ürün).
    const job = l.target !== undefined ? byId.get(l.target) : undefined;
    const pile = job?.pile;
    let res: ResourceId | null = null;
    if (pile) for (const k in pile) if ((pile[k as ResourceId] ?? 0) > (res ? pile[res] ?? 0 : 1e-6)) res = k as ResourceId;
    const to = next?.effect === 'deliver' ? next.to.b : null;
    if (job && pile && res && to !== null) {
      const n = Math.min(loadOf(res), pile[res] ?? 0);
      const left = (pile[res] ?? 0) - n;
      if (left > 1e-9) pile[res] = left;
      else delete pile[res];
      a.load = { res, n, to, from: job.id };
      next!.carry = carryOf(res);
    } else emptyHanded(next, l.to, null);
    return;
  }
  if (effect === 'fetch' && l.hh !== undefined) {
    // Kiler seferi: depodan evin eksiği kadar (en fazla bir yük).
    const h = context(state).households.get(l.hh);
    const store = l.to.b !== null ? byId.get(l.to.b) ?? null : null;
    const res = l.res;
    const gap = h && res ? pantryGap(state, h, res, a) : 0;
    const n = h && res && gap > 0 ? takeAt(state, store, res, Math.min(loadOf(res), gap)) : 0;
    if (h && res && n > 0 && l.target !== undefined) {
      a.load = { res, n, to: l.target, hh: h.id };
      if (next?.effect === 'deliver') next.carry = carryOf(res);
    } else emptyHanded(next, l.to, null);
    return;
  }
  if (effect === 'fetch') {
    // Atölyeye girdi: bu depodan (yetmezse ötekilerden) bir yük.
    const job = l.target !== undefined ? byId.get(l.target) : undefined;
    const store = l.to.b !== null ? byId.get(l.to.b) ?? null : null;
    const res = l.res;
    const n = job && res ? takeAt(state, store, res, Math.min(loadOf(res), inputNeed(job, res))) : 0;
    if (job && res && n > 0) {
      a.load = { res, n, to: job.id };
      if (next?.effect === 'deliver') next.carry = carryOf(res);
    } else emptyHanded(next, l.to, null);
    return;
  }
  if (effect === 'deliver') deliver(state, a);
}

/**
 * Elindeki yükü bırakır: şantiyeye (malzeme), depoya (ürün) ya da atölyeye (girdi).
 * Hedef artık yoksa ya da bittiyse yük köy stoğuna döner; depo doluysa sığmayan kısım
 * geldiği yığına döner.
 */
function deliver(state: GameState, a: Agent): void {
  const load = a.load;
  if (!load) return;
  a.load = null;
  if (load.hh !== undefined) {
    // Kiler: hane dağıldıysa yük köy stoğuna döner.
    const h = context(state).households.get(load.hh) ?? state.households.find((x) => x.id === load.hh);
    if (h) {
      const pantry = (h.pantry ??= {});
      pantry[load.res] = (pantry[load.res] ?? 0) + load.n;
    } else state.resources[load.res] += load.n;
    return;
  }
  const t = context(state).byId.get(load.to) ?? state.buildings.find((b) => b.id === load.to);
  if (t && (!t.complete || t.upgrade)) {
    const d = siteDelivered(t);
    const k = load.res as keyof typeof d;
    d[k] = (d[k] ?? 0) + load.n;
    return;
  }
  if (t && t.complete && BUILDINGS[t.type].storage) {
    const put = depositAt(state, t, load.res, load.n);
    const rest = load.n - put;
    if (rest > 1e-9) {
      state.stats.storageBlocked += rest;
      const src = load.from !== undefined ? context(state).byId.get(load.from) : undefined;
      if (src) {
        const pile = (src.pile ??= {});
        pile[load.res] = (pile[load.res] ?? 0) + rest;
      } else state.resources[load.res] += rest;
    }
    return;
  }
  if (t && t.complete && load.from === undefined && BUILDINGS[t.type].job) {
    const input = (t.input ??= {});
    input[load.res] = (input[load.res] ?? 0) + load.n;
    return;
  }
  state.resources[load.res] += load.n;
}

/** Atölyenin bu girdiden INPUT_DAYS günlük ihtiyacına kalan miktar. */
function inputNeed(job: Building, res: ResourceId): number {
  const def = JOBS[BUILDINGS[job.type].job!];
  const perDay = Math.max(def.input?.[res] ?? 0, def.altInput?.[res] ?? 0);
  const workers = Math.max(1, job.desiredWorkers);
  return Math.max(0, perDay * workers * INPUT_DAYS * 1.5 - (job.input?.[res] ?? 0));
}

function carryOf(res: ResourceId): Carry {
  if (res === 'logs' || res === 'lumber') return 'log';
  if (res === 'stone' || res === 'iron_ore' || res === 'clay' || res === 'bricks') return 'stone';
  return 'sack';
}

function nextLeg(state: GameState, c: Citizen, a: Agent): void {
  if (a.leg) a.from = a.leg.to;
  if (a.queue.length === 0) a.queue = plan(state, c, a);
  const leg = a.queue.shift()!;
  a.n++;
  let cost = travelCost(state, a.from, leg.to);
  if (cost === null) {
    // Ulaşılamıyor (ör. nehrin öte yakası): olduğu yerde kalır.
    // İş başında sayılmaz (place = null).
    leg.to = a.from;
    leg.hide = false;
    leg.place = null;
    cost = 0;
  }
  const speed = leg.carry ? CARRY_TILES_PER_TICK : WALK_TILES_PER_TICK;
  a.leg = leg;
  a.depart = state.tick;
  a.arrive = state.tick + Math.ceil(cost / speed);
  a.until = a.arrive + Math.max(1, leg.stay);
}

/**
 * İki nokta arasındaki yürüme maliyeti (karo; yol karoları ucuz). null = ulaşılamaz.
 *
 * A* yalnızca "çapalar" arasında yapılır: bir binaya ait noktanın çapası o binanın
 * kapısıdır (çalışma noktası, tarla karosu, şantiye kenarı), açık arazideki noktanın
 * çapası kendisidir. Kapıdan çalışma noktasına kalan kısa mesafe kuş uçuşu eklenir.
 * Böylece önbellek bina çiftleri kadar küçük kalır. Render ekrandaki gerçek yolu bu
 * süreye sığdırır.
 */
export function travelCost(state: GameState, from: AgentPoint, to: AgentPoint): number | null {
  if (from.x === to.x && from.y === to.y) return 0;
  const fa = anchor(state, from);
  const ta = anchor(state, to);
  const core = walkCost(state, fa, ta);
  if (core === null) return null;
  return core + octile(from, fa) + octile(to, ta);
}

function anchor(state: GameState, p: AgentPoint): Tile {
  if (p.b === null) return p;
  const b = context(state).byId.get(p.b);
  return (b && door(state, b)) ?? p;
}

function octile(a: Tile, b: Tile): number {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
}

// ---------- Görev zincirleri ----------

function rand(state: GameState, c: Citizen, a: Agent, k: number): number {
  return hashFloat(state.seed, c.id, a.n, k);
}

function stay(state: GameState, c: Citizen, a: Agent, s: StayRange, k: number): number {
  return Math.round(s.base + rand(state, c, a, k) * s.random);
}

function leg(kind: AgentLeg['kind'], to: AgentPoint, stayTicks: number, opts: Partial<Pick<AgentLeg, 'hide' | 'carry' | 'act' | 'place' | 'effect'>> = {}): AgentLeg {
  const l: AgentLeg = { kind, to, stay: stayTicks, hide: opts.hide ?? false, carry: opts.carry ?? null, act: opts.act ?? null, place: opts.place ?? null };
  if (opts.effect) l.effect = opts.effect;
  return l;
}

function plan(state: GameState, c: Citizen, a: Agent): AgentLeg[] {
  const ctx = context(state);
  // Elinde yük kaldıysa önce onu götürür (şantiyeye, depoya ya da atölyeye).
  if (a.load) {
    const t = ctx.byId.get(a.load.to);
    const carry = carryOf(a.load.res);
    if (a.load.hh !== undefined && t) return [leg('home', doorPoint(state, t), STAY.drop.base, { carry, hide: true, effect: 'deliver' })];
    if (t && isSite(t)) return [leg('site', doorPoint(state, t), UNLOAD_STAY.base, { carry, place: t.id, effect: 'deliver' })];
    if (t && t.complete) {
      const isStore = !!BUILDINGS[t.type].storage;
      return [leg(isStore ? 'store' : 'work', doorPoint(state, t), STAY.drop.base, { carry, place: isStore ? null : t.id, effect: 'deliver' })];
    }
    deliver(state, a);
  }
  const home = homePoint(state, c);
  const homeIsBuilding = home.b !== null;
  const age = ageOf(state, c);
  const restStay = stay(state, c, a, STAY.rest, 1);
  const rest = leg('home', home, restStay, { hide: homeIsBuilding });
  const job = c.jobBuildingId !== null ? ctx.byId.get(c.jobBuildingId) : undefined;
  const fetches = homeIsBuilding;
  // Eve dinlenmeye giderken kiler eksikse depoya uğrar (ayrı sefer gerekmesin).
  const goRest = (): AgentLeg[] => {
    const trip = fetches ? pantryTrip(state, c, a, home, false) : null;
    if (!trip) return [rest];
    trip[1]!.stay = restStay;
    return trip;
  };

  // Hasta önce şifacıya gider (muayene olmadan bakılmaz). Yürüyebilen hasta kısa bir
  // dinlenmeden sonra işine döner; yalnızca yatağa düşen evde uzun yatar.
  if (c.illness && !c.illness.visited) {
    const healer = nearestHealer(state, home);
    if (healer) {
      const bedridden = !canWork(state, c);
      return [
        leg('healer', doorPoint(state, healer), stay(state, c, a, STAY.healer, 8), { hide: true, effect: 'heal' }),
        leg('home', home, bedridden ? stay(state, c, a, STAY.homeLong, 9) : STAY.drop.base, { hide: homeIsBuilding }),
      ];
    }
  }

  // Çocuklar evin çevresinde oynar.
  if (age < AGE_WORK) return [leg('play', near(state, home, 5, rand(state, c, a, 2)), stay(state, c, a, STAY.play, 3))];

  const able = canWork(state, c);
  // Kiler azaldıysa (acil) işini bırakıp depodan eve erzak ya da yakacak taşır.
  if (able && fetches) {
    const urgent = pantryTrip(state, c, a, home, true);
    if (urgent) return urgent;
  }
  if (job && job.complete && able) {
    if (rand(state, c, a, 90) < 1 / REST_EVERY) return goRest();
    // Kışın tarlada iş yok: çiftçiler inşaata taşır.
    if (ctx.winter && (job.type === 'field' || job.type === 'orchard') && ctx.sites.length > 0) {
      return buildChain(state, c, a, pickSite(state, c, a));
    }
    return workChain(state, c, a, job);
  }
  if (able) {
    // Boştaki işçi inşaata gider: depodan malzeme al, şantiyeye taşı, çekiç salla.
    if (ctx.sites.length > 0) {
      if (rand(state, c, a, 90) < 1 / LABORER_REST_EVERY) return goRest();
      return buildChain(state, c, a, pickSite(state, c, a));
    }
    // Şantiye yoksa iş yerlerinde biriken ürünü depoya taşır (işçisi gitmiş binalar dahil).
    const pile = pickPile(state, c, a);
    if (pile && rand(state, c, a, 91) >= 1 / LABORER_REST_EVERY) {
      return haulTrip(state, c, a, pile.b, doorPoint(state, pile.b), carryOf(pile.res), pile.res, 0);
    }
    return choreChain(state, c, a, home);
  }
  // Yaşlılar ve hastalar: çoğunlukla evde, arada ev işinde ya da kapı önünde.
  if (!c.illness && a.n % 3 === 0) return choreChain(state, c, a, home);
  return a.n % 2
    ? [leg('idle', near(state, home, 2, rand(state, c, a, 4)), stay(state, c, a, STAY.idle, 5))]
    : [leg('home', home, stay(state, c, a, STAY.homeLong, 6), { hide: homeIsBuilding })];
}

/** Eve en yakın, işçisi olan şifacı kulübesi. */
function nearestHealer(state: GameState, from: AgentPoint): Building | null {
  let best: Building | null = null;
  let bestD = Infinity;
  for (const b of context(state).byId.values()) {
    if (b.type !== 'healer_hut' || !b.complete || b.desiredWorkers <= 0) continue;
    const r = buildingRect(b);
    const d = Math.abs(r.x + r.w / 2 - from.x) + Math.abs(r.y + r.h / 2 - from.y);
    if (d < bestD || (d === bestD && best && b.id < best.id)) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

function workChain(state: GameState, c: Citizen, a: Agent, job: Building): AgentLeg[] {
  const ctx = context(state);
  const door = doorPoint(state, job);
  const def = BUILDINGS[job.type];
  const shift = stay(state, c, a, STAY.work, 10);
  const pick = rand(state, c, a, 11);
  const place = job.id;
  const back = (): AgentLeg => leg('work', door, STAY.drop.base, { place });
  // Üreten binalar (M9 aşama 3): önce biriken yığını taşır, girdi eksikse depodan getirir,
  // vardiyadan sonra ürünü en yakın, yeri olan depoya götürür.
  const produce = (work: AgentLeg, carry: Carry): AgentLeg[] => [
    ...backlog(state, c, a, job, door, carry),
    ...fetchLegs(state, job, door),
    work,
    ...haul(state, c, a, job, door, carry),
  ];

  switch (job.type) {
    case 'woodcutter_camp':
      return produce(leg('work', forestSpot(state, job, door, pick) ?? door, shift, { act: 'chop', place }), 'log');
    case 'forester_lodge':
      return [leg('work', forestSpot(state, job, door, pick) ?? near(state, door, 4, pick), shift, { act: 'dig', place }), back()];
    case 'gatherer_hut':
      return produce(leg('work', forestSpot(state, job, door, pick) ?? near(state, door, 5, pick), shift, { act: 'gather', place }), 'basket');
    case 'hunter_cabin':
      return produce(leg('hunt', forestSpot(state, job, door, pick) ?? near(state, door, 6, pick), stay(state, c, a, STAY.hunt, 13), { place }), 'sack');
    case 'fishing_dock':
      return produce(leg('work', door, stay(state, c, a, STAY.fish, 14), { act: 'fish', place }), 'basket');
    case 'field': {
      // Hasatta ürün tarla kenarında birikir; çiftçi ambara taşır (M9 aşama 5).
      const work = leg('work', fieldSpot(job, pick), shift, { act: 'dig', place });
      return producesGoods(job) ? produce(work, 'sack') : [work];
    }
    case 'orchard':
      return produce(leg('work', fieldSpot(job, pick), shift, { act: 'gather', place }), 'basket');
    case 'pasture':
      return produce(leg('work', fieldSpot(job, pick), shift, { place }), 'sack');
    case 'quarry':
    case 'iron_mine':
    case 'clay_pit':
      return produce(leg('work', rockSpot(state, job, door, pick) ?? door, shift, { act: job.type === 'clay_pit' ? 'dig' : 'mine', place }), 'stone');
    case 'firewood_splitter':
      return produce(leg('work', door, shift, { act: 'chop', place }), 'bundle');
    case 'builder_hut':
      if (ctx.sites.length) return buildChain(state, c, a, pickSite(state, c, a));
      return [leg('work', door, shift, { hide: true, place })];
    default: {
      // Atölyeler içeride çalışır; hizmet binalarının taşıyacak ürünü yoktur.
      const inside = leg('work', door, shift, { hide: true, place });
      if (!producesGoods(job)) return [inside];
      return produce(inside, 'sack');
    }
  }
}

/**
 * Bina yığına ürün çıkarır mı? Atölyeler ve doğadan toplayanlar her zaman; tarla hasat
 * mevsiminde (ya da yığını kaldıysa), mera sürüsü varken (M9 aşama 5). Ormancı ve
 * hizmetler taşımaz.
 */
export function producesGoods(job: Building): boolean {
  if (job.field) return job.field.stage === 'ripe' || hasPile(job);
  if (job.type === 'pasture') return (job.herd?.count ?? 0) > 0 || hasPile(job);
  const id = BUILDINGS[job.type].job;
  if (!id || id === 'farmer' || id === 'forester') return false;
  return Object.keys(JOBS[id].output).length > 0;
}

function hasPile(job: Building): boolean {
  if (job.pile) for (const k in job.pile) if ((job.pile[k as ResourceId] ?? 0) > 1e-6) return true;
  return false;
}

/** Bir işçinin bir vardiyada yığına çıkardığı ana ürün (taşıma kararı için kaba tahmin). */
function shiftOutput(state: GameState, job: Building): { res: ResourceId; perShift: number } | null {
  const shiftDays = (STAY.work.base + STAY.work.random / 2) / TICKS_PER_DAY;
  if (job.field) {
    if (job.field.stage !== 'ripe') return null;
    return { res: CROPS[job.field.crop].food, perShift: (shiftDays / HARVEST_WORK_PER_TILE) * yieldPerTile(state, job) };
  }
  if (job.herd) {
    const first = (Object.entries(ANIMALS[job.herd.kind].produce) as [ResourceId, number][])[0];
    if (!first) return null;
    return { res: first[0], perShift: (job.herd.count * first[1] * shiftDays) / Math.max(1, job.desiredWorkers) };
  }
  const id = BUILDINGS[job.type].job;
  if (!id) return null;
  const main = (Object.keys(JOBS[id].output) as ResourceId[])[0];
  if (!main) return null;
  return { res: main, perShift: (JOBS[id].output[main] ?? 0) * shiftDays };
}

/** Yığında en çok biriken ürün ve miktarı. */
function topPile(job: Building): { res: ResourceId; n: number } | null {
  let best: { res: ResourceId; n: number } | null = null;
  const pile = job.pile;
  if (pile) for (const k in pile) {
    const n = pile[k as ResourceId] ?? 0;
    if (n > (best?.n ?? 1e-6)) best = { res: k as ResourceId, n };
  }
  return best;
}

/**
 * Boştaki köylünün taşıyacağı yığın: en dolu birkaç yığından biri (köylüler dağılsın).
 * Yığın en az LABORER_PILE_LOAD yük olmalı; işçisi olmayan binada 1 birim yeter.
 */
function pickPile(state: GameState, c: Citizen, a: Agent): { b: Building; res: ResourceId } | null {
  const ctx = context(state);
  const top: { b: Building; res: ResourceId; n: number }[] = [];
  for (const b of ctx.byId.values()) {
    if (!b.pile || !b.complete) continue;
    const p = topPile(b);
    // İşçisi kalmamış binanın yığını azsa da taşınır (yoksa sonsuza dek orada bekler).
    const min = b.desiredWorkers > 0 ? LABORER_PILE_LOAD * loadOf(p?.res ?? 'logs') : 1;
    if (!p || p.n < min) continue;
    top.push({ b, res: p.res, n: p.n / loadOf(p.res) });
  }
  if (top.length === 0) return null;
  top.sort((x, y) => y.n - x.n || x.b.id - y.b.id);
  const k = Math.min(3, top.length);
  return top[(c.id + a.n) % k]!;
}

/** Bir taşıma seferi: kapıda yığından al, depoya götür. */
function haulTrip(state: GameState, c: Citizen, a: Agent, job: Building, door: AgentPoint, carry: Carry, res: ResourceId, k: number): AgentLeg[] {
  return [
    { ...leg('work', door, 1, { place: job.id, effect: 'collect' }), res, target: job.id },
    leg('store', storeFor(state, door, res), stay(state, c, a, STAY.store, 40 + k), { carry, effect: 'deliver' }),
  ];
}

/** Vardiyadan sonra ürünü depoya götürür (taşınacak ürün çıktıysa ya da çıkacaksa). */
function haul(state: GameState, c: Citizen, a: Agent, job: Building, door: AgentPoint, carry: Carry): AgentLeg[] {
  if (!producesGoods(job)) return [];
  const top = topPile(job);
  const out = shiftOutput(state, job);
  // Hasat bittiyse tarla kenarında kalan ürün hemen taşınır.
  if (!out) return top ? haulTrip(state, c, a, job, door, carry, top.res, 0) : [];
  // Yük dolmadan sefere çıkmaz (yol uzun, zaman değerli); az üreten atölye (alet, giysi)
  // birkaç vardiyanın ürününü birden götürür.
  const { res: main, perShift } = out;
  if ((top?.n ?? 0) + perShift < Math.min(HAUL_FILL * loadOf(main), HAUL_SHIFTS * perShift)) return [];
  return haulTrip(state, c, a, job, door, carry, top?.res ?? main, 0);
}

/** Yığın bir yükü aştıysa vardiyadan önce taşır (yığın doluysa üretim durur). */
function backlog(state: GameState, c: Citizen, a: Agent, job: Building, door: AgentPoint, carry: Carry): AgentLeg[] {
  const top = topPile(job);
  if (!top) return [];
  const trips = Math.min(MAX_CARRY_TRIPS, Math.floor(top.n / loadOf(top.res)));
  const out: AgentLeg[] = [];
  for (let k = 1; k <= trips; k++) out.push(...haulTrip(state, c, a, job, door, carry, top.res, k));
  return out;
}

/** Atölyenin eksik girdisi için depodan getirme seferleri (girdi başına en fazla bir). */
function fetchLegs(state: GameState, job: Building, door: AgentPoint): AgentLeg[] {
  const id = BUILDINGS[job.type].job;
  const def = id ? JOBS[id] : undefined;
  if (!def?.input) return [];
  const out: AgentLeg[] = [];
  const workers = Math.max(1, job.desiredWorkers);
  for (const [res, perDay] of Object.entries(def.input) as [ResourceId, number][]) {
    const have = job.input?.[res] ?? 0;
    if (have >= perDay * workers * INPUT_DAYS) continue;
    // Ana girdi depoda yoksa seçenek girdi (terzi kumaş, biracı buğday...).
    let pickRes = res;
    if (state.resources[res] < 1 && def.altInput) {
      const alt = (Object.keys(def.altInput) as ResourceId[]).find((k) => state.resources[k] >= 1 && (job.input?.[k] ?? 0) < (def.altInput![k] ?? 0) * workers * INPUT_DAYS);
      if (alt) pickRes = alt;
    }
    if (state.resources[pickRes] < 1) continue;
    out.push(
      { ...leg('store', storeWith(state, door, pickRes), STAY.store.base, { effect: 'fetch' }), res: pickRes, target: job.id },
      leg('work', door, STAY.drop.base, { carry: carryOf(pickRes), place: job.id, effect: 'deliver' }),
    );
  }
  return out;
}

/**
 * Gidilecek şantiye: malzemesi taşınmamış en eski birkaç şantiye arasından (taşıyıcılar
 * dağılsın ama emek de dağılmasın); hepsine malzeme geldiyse herhangi biri.
 */
function pickSite(state: GameState, c: Citizen, a: Agent): Building {
  const ctx = context(state);
  const needing: Building[] = [];
  for (const b of ctx.sites) {
    if (needing.length >= SITES_IN_PARALLEL) break;
    const reserve = siteReserve(state, b);
    if (MATERIAL_IDS.some((k) => (reserve[k] ?? 0) > 0)) needing.push(b);
  }
  const list = needing.length > 0 ? needing : ctx.sites;
  return list[(c.id + Math.floor(a.n / 3)) % list.length]!;
}

/**
 * İnşaat: şantiyenin depoda ayrılmış malzemesi varsa depodan bir yük alıp şantiyeye taşır
 * (daha malzeme gerekiyorsa bırakıp yeni sefere çıkar); hepsi geldiyse şantiyede çakar.
 */
function buildChain(state: GameState, c: Citizen, a: Agent, site: Building): AgentLeg[] {
  const door = doorPoint(state, site);
  const spot = edgeSpot(state, site, rand(state, c, a, 20)) ?? door;
  const hammer = stay(state, c, a, STAY.site, 22);
  const reserve = siteReserve(state, site);
  const res = MATERIAL_IDS.find((k) => (reserve[k] ?? 0) > 0);
  if (!res) return [leg('site', spot, hammer, { act: 'hammer', place: site.id })];
  // Yükü bırakınca hemen yeni sefere çıkar: çakma emeği günlük hesaplanır, taşıma
  // ise gerçek zaman alır; taşıyıcıların şantiyede oyalanmaması inşaatı hızlandırır.
  const store = storageNear(state, door, 'goods');
  return [
    { ...leg('store', store, STAY.store.base, { place: site.id, effect: 'pickup' }), res, target: site.id },
    leg('site', spot, stay(state, c, a, UNLOAD_STAY, 23), {
      carry: carryOf(res),
      act: 'hammer',
      place: site.id,
      effect: 'deliver',
    }),
  ];
}

function choreChain(state: GameState, c: Citizen, a: Agent, home: AgentPoint): AgentLeg[] {
  const ctx = context(state);
  const r = rand(state, c, a, 30);
  const atHome = (carry: Carry | null = null): AgentLeg =>
    leg('home', home, stay(state, c, a, STAY.homeAfterChore, 31), { hide: home.b !== null, carry });
  if (r < CHORE_WATER) {
    const water = waterNear(state, home, rand(state, c, a, 32));
    if (water) return [leg('water', water, STAY.water.base), atHome('bucket')];
  }
  if (r < CHORE_FOOD || ctx.cold) {
    // Kileri doldurma (gerçek taşıma); evsizler ve dolu kiler için meydana uğrar.
    const trip = home.b !== null ? pantryTrip(state, c, a, home, false) : null;
    if (trip) return trip;
  }
  const center = villageCenter(state, layout(state).map);
  return [leg('square', near(state, { ...center, b: null }, 5, rand(state, c, a, 33)), stay(state, c, a, STAY.square, 34)), atHome()];
}

// ---------- Kiler (M9 aşama 4) ----------

/** Hanenin günlük ihtiyacı: gıda (doyuruculuk birimi) ve yakacak (önümüzdeki soğuğa göre). */
function dailyNeed(state: GameState, h: Household): { food: number; wood: number } {
  const ctx = context(state);
  const home = h.homeId !== null ? ctx.byId.get(h.homeId) : undefined;
  const members = ctx.members.get(h.id) ?? [];
  const food = householdFoodNeed(state, h, members.map((m) => consumptionFactor(ageOf(state, m))));
  const wood = home ? householdWoodNeed(state, h, home, ctx.sharing.get(home.id) ?? 1) * ctx.coldAhead : 0;
  return { food, wood };
}

/** Yolda (ya da planlanmış seferde) bu haneye gelen miktar; `skip` sayılmaz. Gıda doyuruculukla. */
function pantryInbound(state: GameState, h: Household, food: boolean, skip?: Agent): number {
  let n = 0;
  const value = (res: ResourceId): number => (food ? (isFood(res) ? FOODS[res as FoodId].nutrition : 0) : res === 'firewood' ? 1 : 0);
  for (const m of context(state).members.get(h.id) ?? []) {
    const a = m.agent;
    if (!a || a === skip) continue;
    if (a.load?.hh === h.id) n += a.load.n * value(a.load.res);
    for (const l of a.leg ? [a.leg, ...a.queue] : a.queue) {
      if (l.effect === 'fetch' && l.hh === h.id && l.res) n += loadOf(l.res) * value(l.res);
    }
  }
  return n;
}

/** Kilerdeki gıda (doyuruculuk birimi). */
function pantryFood(h: Household): number {
  let n = 0;
  const p = h.pantry;
  if (p) for (const id of FOOD_IDS) n += (p[id] ?? 0) * FOODS[id].nutrition;
  return n;
}

/**
 * Kilerin hedefe kalan eksiği (bu kaynağın biriminde). Hedef PANTRY_DAYS günlük ihtiyaç; gıdada en az
 * bir dolu yük (yürüyüş uzun sürdüğü için seferler az ve dolu olmalı). Yakacak önümüzdeki soğuğa
 * göredir: ilkbaharda odun evlerde birikmesin.
 */
function pantryGap(state: GameState, h: Household, res: ResourceId, skip?: Agent): number {
  const need = dailyNeed(state, h);
  if (res === 'firewood') {
    if (need.wood <= 0) return 0;
    return woodTarget(state, need.wood) - (h.pantry?.firewood ?? 0) - pantryInbound(state, h, false, skip);
  }
  if (!isFood(res)) return 0;
  const value = FOODS[res as FoodId].nutrition;
  const target = Math.max(need.food * PANTRY_DAYS, loadOf(res) * value);
  return (target - pantryFood(h) - pantryInbound(state, h, true, skip)) / value;
}

/** Kilerdeki yakacak hedefi: soğuk mevsimde (sonbahar, kış) en az bir dolu yük; ilkbaharda yalnızca birkaç günlük. */
function woodTarget(state: GameState, perDay: number): number {
  const days = perDay * PANTRY_DAYS;
  return context(state).cold ? Math.max(days, loadOf('firewood')) : days;
}

/** Kilere alınacak gıda: kilerde en az olan gruptan, köyde en çok bulunanı. */
function pickFood(state: GameState, h: Household): FoodId | null {
  const byGroup: Record<FoodGroup, number> = { grain: 0, produce: 0, protein: 0, dairy: 0 };
  for (const id of FOOD_IDS) byGroup[FOODS[id].group] += (h.pantry?.[id] ?? 0) * FOODS[id].nutrition;
  let best: FoodId | null = null;
  let bestScore = -Infinity;
  for (const id of FOOD_IDS) {
    const stock = state.resources[id];
    if (stock < 1) continue;
    // Grup ne kadar azsa ve köyde ne kadar çoksa o kadar öncelikli.
    const score = Math.log(stock) - byGroup[FOODS[id].group] * 0.2;
    if (score > bestScore) {
      best = id;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Kileri doldurma seferi: depodan bir yük gıda ya da yakacak alıp eve taşır. Acil sefer kiler
 * PANTRY_URGENT_DAYS günün altındaysa çıkar (iş bırakılır); olağan sefer ev işi olarak,
 * eksik en az yarım yük ya da hedefin dörtte biriyse. Başka bir üye zaten yoldaysa çıkılmaz
 * (yoldaki yük eksikten düşülür).
 */
function pantryTrip(state: GameState, c: Citizen, a: Agent, home: AgentPoint, urgent: boolean): AgentLeg[] | null {
  if (c.householdId === null || home.b === null) return null;
  const h = context(state).households.get(c.householdId);
  if (!h || h.homeId !== home.b) return null;
  const need = dailyNeed(state, h);
  const options: { res: ResourceId; days: number; gap: number }[] = [];
  if (need.food > 0) {
    const res = pickFood(state, h);
    if (res) {
      const have = pantryFood(h) + pantryInbound(state, h, true);
      options.push({ res, days: have / need.food, gap: pantryGap(state, h, res) });
    }
  }
  // Yakacak acil sefere yalnızca kışın değer (sonbaharda eksik köy deposundan yakılır).
  if (need.wood > 0 && state.resources.firewood >= 1 && (!urgent || context(state).winter)) {
    const have = (h.pantry?.firewood ?? 0) + pantryInbound(state, h, false);
    options.push({ res: 'firewood', days: have / need.wood, gap: pantryGap(state, h, 'firewood') });
  }
  options.sort((x, y) => x.days - y.days);
  const pick = options[0];
  if (!pick || pick.gap <= 0) return null;
  const load = loadOf(pick.res);
  if (urgent) {
    // Acil sefer: köyde getirmeye değecek kadar varsa (yoksa boşuna gidip gelmesin).
    if (pick.days >= PANTRY_URGENT_DAYS || state.resources[pick.res] < Math.min(pick.gap, load * PANTRY_MIN_TRIP)) return null;
  } else {
    // Olağan sefer: eksik bir yükün PANTRY_TRIP_FILL kadarını (ya da hedefin yarısını) bulunca.
    const target = pick.res === 'firewood' ? woodTarget(state, need.wood) : Infinity;
    const enough = Math.min(load * PANTRY_TRIP_FILL, target / 2);
    if (pick.gap < enough || state.resources[pick.res] < enough) return null;
  }
  const store = storeWith(state, home, pick.res);
  const fetch = leg('store', store, stay(state, c, a, STAY.store, 35), { effect: 'fetch' });
  fetch.res = pick.res;
  fetch.target = home.b;
  fetch.hh = h.id;
  const back = leg('home', home, stay(state, c, a, STAY.homeAfterChore, 36), { hide: true, carry: carryOf(pick.res), effect: 'deliver' });
  return [fetch, back];
}

// ---------- Yer bulma ----------

function door(state: GameState, b: Building): Tile | null {
  const L = layout(state);
  let d = L.doors.get(b.id);
  if (d === undefined) {
    d = doorTile(b, L.map, L.grids);
    L.doors.set(b.id, d);
  }
  return d;
}

function doorPoint(state: GameState, b: Building): AgentPoint {
  const d = door(state, b);
  if (d) return { x: d.x, y: d.y, b: b.id };
  const r = buildingRect(b);
  return { x: r.x, y: Math.min(r.y + r.h, mapSize() - 1), b: b.id };
}

/** Köylünün evinin kapısı; evsizse meydanın yakını. */
export function homePoint(state: GameState, c: Citizen): AgentPoint {
  const ctx = context(state);
  const homeId = c.householdId !== null ? ctx.homeOf.get(c.householdId) : null;
  const home = homeId != null ? ctx.byId.get(homeId) : undefined;
  if (home) {
    const d = door(state, home);
    if (d) return { x: d.x, y: d.y, b: home.id };
  }
  const center = villageCenter(state, layout(state).map);
  return near(state, { ...center, b: null }, 3, hashFloat(state.seed, c.id, 3));
}

/** En yakın uygun deponun kapısı (gıda için ambar, mal için depo; yoksa genel depo / meydan). */
function storageNear(state: GameState, from: Tile, kind: 'food' | 'goods'): AgentPoint {
  let best: AgentPoint | null = null;
  let bestScore = Infinity;
  for (const b of state.buildings) {
    if (!b.complete || !STORAGE_TYPES.includes(b.type)) continue;
    const sk = BUILDINGS[b.type].storage?.kind;
    if (sk && sk !== 'general' && sk !== kind) continue;
    const r = buildingRect(b);
    // Türüne uygun depo genel depoya tercih edilir.
    const score = (Math.abs(r.x + r.w / 2 - from.x) + Math.abs(r.y + r.h / 2 - from.y)) * (sk === kind ? 0.7 : 1);
    if (score >= bestScore) continue;
    const d = door(state, b);
    if (!d) continue;
    best = { x: d.x, y: d.y, b: b.id };
    bestScore = score;
  }
  if (best) return best;
  const center = villageCenter(state, layout(state).map);
  return near(state, { ...center, b: null }, 3, 0);
}

/** En yakın depo (kuş uçuşu, türüne uygun depo tercihli) — koşulu sağlayanlar arasından. */
function nearestStore(state: GameState, from: Tile, res: ResourceId, ok: (b: Building) => boolean): AgentPoint | null {
  let best: AgentPoint | null = null;
  let bestScore = Infinity;
  const food = isFood(res);
  for (const b of state.buildings) {
    const s = BUILDINGS[b.type].storage;
    if (!b.complete || !s || !accepts(b, res) || !ok(b)) continue;
    const r = buildingRect(b);
    const special = s.kind === (food ? 'food' : 'goods');
    const score = (Math.abs(r.x + r.w / 2 - from.x) + Math.abs(r.y + r.h / 2 - from.y)) * (special ? 0.7 : 1);
    if (score >= bestScore) continue;
    const d = door(state, b);
    if (!d) continue;
    best = { x: d.x, y: d.y, b: b.id };
    bestScore = score;
  }
  return best;
}

/** Ürünün götürüleceği depo: en yakın, yeri olan; hiçbirinde yer yoksa en yakın uygun depo. */
function storeFor(state: GameState, from: Tile, res: ResourceId): AgentPoint {
  return (
    nearestStore(state, from, res, (b) => storeRoom(b, res) >= 1) ??
    nearestStore(state, from, res, () => true) ??
    storageNear(state, from, isFood(res) ? 'food' : 'goods')
  );
}

/** Girdinin alınacağı depo: en yakın, o maldan bulunduran (envanter güncel değilse yine en yakını). */
function storeWith(state: GameState, from: Tile, res: ResourceId): AgentPoint {
  return (
    nearestStore(state, from, res, (b) => (b.inv?.[res] ?? 0) >= 1) ??
    nearestStore(state, from, res, () => true) ??
    storageNear(state, from, isFood(res) ? 'food' : 'goods')
  );
}

/** Kuyu varsa en yakını, yoksa yakın bir nehir kıyısı. */
function waterNear(state: GameState, from: Tile, r: number): AgentPoint | null {
  let best: AgentPoint | null = null;
  let bestDist = Infinity;
  for (const b of state.buildings) {
    if (b.type !== 'well' || !b.complete) continue;
    const d = door(state, b);
    if (!d) continue;
    const dist = Math.abs(d.x - from.x) + Math.abs(d.y - from.y);
    if (dist < bestDist) {
      best = { x: d.x, y: d.y, b: b.id };
      bestDist = dist;
    }
  }
  if (best) return best;
  const L = layout(state);
  if (L.map.distWater[tileIndex(from.x, from.y)]! > RIVER_WATER_RANGE) return null;
  const t = spot(state, `w${from.x},${from.y}`, Math.floor(r * 3), from, RIVER_WATER_RANGE, (_i, x, y) => touches(L.map, x, y, TERRAIN.water));
  return t ? { ...t, b: null } : null;
}

function forestSpot(state: GameState, job: Building, from: AgentPoint, r: number): AgentPoint | null {
  const rule = BUILDINGS[job.type].placement;
  const radius = rule && rule.kind === 'nearForest' ? rule.distance + 3 : 8;
  const map = layout(state).map;
  const t = spot(state, `f${job.id}`, Math.floor(r * WORK_SPOTS), from, radius, (i) => map.forest[i] === 1);
  return t ? { ...t, b: job.id } : null;
}

function rockSpot(state: GameState, job: Building, from: AgentPoint, r: number): AgentPoint | null {
  const map = layout(state).map;
  const t = spot(state, `r${job.id}`, Math.floor(r * WORK_SPOTS), from, 6, (_i, x, y) => touches(map, x, y, TERRAIN.rock));
  return t ? { ...t, b: job.id } : null;
}

/** Tarlada, bahçede ya da merada çalışılacak karo (bina başına birkaç sabit nokta). */
function fieldSpot(job: Building, r: number): AgentPoint {
  const rect = buildingRect(job);
  const k = Math.floor(r * WORK_SPOTS);
  return {
    x: rect.x + Math.floor(hashFloat(job.id, k, 1) * rect.w),
    y: rect.y + Math.floor(hashFloat(job.id, k, 2) * rect.h),
    b: job.id,
  };
}

/** Şantiyenin kenarına bitişik yürünebilir bir karo. */
function edgeSpot(state: GameState, site: Building, r: number): AgentPoint | null {
  const L = layout(state);
  const k = Math.floor(r * WORK_SPOTS);
  const key = `e${site.id}:${k}`;
  let t = L.spots.get(key);
  if (t === undefined) {
    t = null;
    const rect = buildingRect(site);
    const ring: Tile[] = [];
    for (let x = rect.x - 1; x <= rect.x + rect.w; x++) ring.push({ x, y: rect.y - 1 }, { x, y: rect.y + rect.h });
    for (let y = rect.y; y < rect.y + rect.h; y++) ring.push({ x: rect.x - 1, y }, { x: rect.x + rect.w, y });
    for (let tries = 0; tries < 8; tries++) {
      const cand = ring[Math.floor(hashFloat(site.id, k, tries, 5) * ring.length)]!;
      if (isWalkable(L.map, L.grids, cand.x, cand.y)) {
        t = cand;
        break;
      }
    }
    L.spots.set(key, t);
  }
  return t ? { ...t, b: site.id } : null;
}

/** Bir noktanın çevresinde yürünebilir karo (merkez başına 4 sabit nokta). */
function near(state: GameState, center: AgentPoint, radius: number, r: number): AgentPoint {
  const t = spot(state, `n${center.x},${center.y},${radius}`, Math.floor(r * 4), center, radius, () => true);
  return t ? { ...t, b: center.b } : center;
}

/**
 * Önbellekli rastgele nokta: aynı anahtar ve sıra (k) için yerleşim değişene dek aynı karo.
 * Böylece yürüme maliyetleri de önbellekte tutulur.
 */
function spot(
  state: GameState,
  key: string,
  k: number,
  center: Tile,
  radius: number,
  ok: (i: number, x: number, y: number) => boolean,
): Tile | null {
  const L = layout(state);
  const full = `${key}:${k}`;
  const hit = L.spots.get(full);
  if (hit !== undefined) return hit;
  let found: Tile | null = null;
  const salt = center.x * 131 + center.y * 7 + radius;
  for (let tries = 0; tries < 24; tries++) {
    const x = center.x + Math.round((hashFloat(state.seed, salt, k * 31 + tries, 1) * 2 - 1) * radius);
    const y = center.y + Math.round((hashFloat(state.seed, salt, k * 31 + tries, 2) * 2 - 1) * radius);
    if (!isWalkable(L.map, L.grids, x, y)) continue;
    if (ok(tileIndex(x, y), x, y)) {
      found = { x, y };
      break;
    }
  }
  L.spots.set(full, found);
  return found;
}

function touches(map: WorldMap, x: number, y: number, terrain: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (inBounds(nx, ny) && map.terrain[tileIndex(nx, ny)] === terrain) return true;
    }
  }
  return false;
}

// ---------- Sorgular (arayüz) ----------

/** Köylünün şu an ne yaptığı: metin anahtarı ve (varsa) yer adının anahtarı. */
export function agentActivity(state: GameState, c: Citizen): { key: string; place?: string } | null {
  const a = c.agent;
  const l = a?.leg;
  if (!a || !l) return a ? { key: 'activity.stay.home' } : null;
  const b = l.place !== null ? state.buildings.find((x) => x.id === l.place) : undefined;
  const place = b ? BUILDINGS[b.type].nameKey : undefined;
  if (state.tick < a.arrive) return { key: l.carry ? `activity.carry.${l.carry}` : `activity.go.${l.kind}`, place };
  if (l.hide && l.kind === 'healer') return { key: 'activity.stay.healer' };
  if (l.hide) return { key: l.kind === 'home' ? 'activity.atHome' : 'activity.indoors', place };
  if (l.act) return { key: `activity.act.${l.act}`, place };
  return { key: `activity.stay.${l.kind}`, place };
}
