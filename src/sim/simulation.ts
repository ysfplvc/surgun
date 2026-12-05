import { TICKS_PER_REAL_SECOND_AT_1X } from '../data/calendar';
import { dateFromTick, isDayStart, isMonthStart, monthDef } from './calendar';
import type { GameState, Speed } from './state';
import { dailyConsumption } from './systems/consumption';
import { dailyConstruction } from './systems/construction';
import { dailyFarming, monthlyFarming } from './systems/farming';
import { dailyDisease, monthlyDisease } from './systems/disease';
import { dailyEvents, monthlyEvents } from './systems/events';
import { dailyFire } from './systems/fire';
import { dailyHappiness, happinessContext } from './systems/happiness';
import { dailyHealth } from './systems/health';
import { coveredHomes, dailyServices, staffedBuildings } from './systems/services';
import { dailyLivestock, monthlyLivestock } from './systems/livestock';
import { dailyKnowledge, dailySchool, monthlyProgress } from './systems/progress';
import { BUILDER_EFFICIENCY, MARKET_EFFICIENCY } from '../data/progress';
import {
  dailyBirths,
  monthlyConceptions,
  monthlyHomeUpgrades,
  monthlyMarriages,
  monthlyMortality,
  settleHomeless,
} from './systems/lifecycle';
import { runProduction, type WorkDay } from './systems/production';
import { homeOf, travelFactor } from './systems/logistics';
import { recordHistory } from './systems/history';
import { monthlyNature } from './systems/nature';
import { monthlySpoilage } from './systems/spoilage';
import { equipCitizens, wearOut } from './systems/wear';
import { monthlyWeather } from './systems/weather';
import { assignWorkers, efficiency, laborers } from './systems/workforce';

/**
 * Simülasyon çekirdeği.
 *
 * KURAL: Bu klasör (src/sim) DOM'a, Three.js'e veya tarayıcıya bağımlı
 * OLAMAZ. Aynı kod tarayıcıda da, Node'daki grafiksiz denge koşucusunda da
 * çalışır.
 *
 * Günlük ve aylık sistemler gün/ay başındaki adımda çalışır. Aradaki adımlar
 * (bir günde 20 adım) ileride köylü hareketi ve animasyon için kullanılacak.
 */

export { createInitialState } from './setup';

/** Simülasyonu tam olarak bir adım ilerletir. Tek giriş noktası budur. */
export function step(state: GameState): void {
  state.tick += 1;
  if (!isDayStart(state.tick)) return;

  const { month } = dateFromTick(state.tick);
  if (isMonthStart(state.tick)) runMonth(state, month);
  runDay(state, month);
}

function runMonth(state: GameState, month: number): void {
  recordHistory(state);
  monthlyWeather(state, month);
  monthlyFarming(state, month);
  monthlyLivestock(state, month);
  monthlyNature(state);
  monthlySpoilage(state);
  monthlyMortality(state);
  monthlyHomeUpgrades(state);
  monthlyMarriages(state);
  monthlyConceptions(state);
  monthlyDisease(state, monthDef(month).cold, dailyServices(state, null));
  monthlyEvents(state, month);
  monthlyProgress(state, month);
}

function runDay(state: GameState, month: number): void {
  settleHomeless(state);
  assignWorkers(state);

  const workers = state.citizens.filter((c) => c.jobBuildingId !== null);
  const idle = laborers(state);
  const working = [...workers, ...idle].sort((a, b) => a.id - b.id);
  equipCitizens(state, working);

  const byId = new Map(state.buildings.map((b) => [b.id, b]));
  const day: WorkDay = { month, effort: new Map(), laborEffort: 0 };
  const travel = new Map<number, number>();
  // Pazarın yakınında oturanlar yiyecek almak için az yürür (M6).
  const staffed = staffedBuildings(state);
  const market = state.buildings.some((b) => b.type === 'market') ? coveredHomes(state, 'market', (id) => staffed.has(id)) : null;
  let builders = 0;
  for (const c of workers) {
    const job = byId.get(c.jobBuildingId!)!;
    const home = homeOf(state, c, byId);
    const walk = travelFactor(state, home, job);
    travel.set(c.id, walk);
    let e = efficiency(state, c) * walk;
    if (market && home && market.has(home.id)) e *= MARKET_EFFICIENCY;
    day.effort.set(job.id, (day.effort.get(job.id) ?? 0) + e);
    if (job.type === 'builder_hut') builders += e * BUILDER_EFFICIENCY;
  }
  for (const c of idle) day.laborEffort += efficiency(state, c);

  runProduction(state, day);
  dailyLivestock(state, day);
  const spareFarmers = dailyFarming(state, day);
  dailyConstruction(state, day.laborEffort + spareFarmers + builders);
  dailyKnowledge(state, day);

  wearOut(state, working);

  const services = dailyServices(state, day);
  dailySchool(state, day, services);
  dailyDisease(state, services);

  const consumption = dailyConsumption(state, month);
  dailyHealth(state, consumption);
  dailyHappiness(state, happinessContext(state, services, consumption.coldHomes, travel));
  dailyEvents(state);
  dailyFire(state, consumption.cold);
  dailyBirths(state);
}

/** Simülasyonu belirli sayıda adım ilerletir (test ve koşucu için). */
export function runTicks(state: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(state);
}

/**
 * Gerçek zamanı sabit adımlara çevirir.
 *
 * Kare hızı ne olursa olsun simülasyon aynı hızda ve aynı sonuçla ilerler.
 * Çok uzun bir kare arası olursa (sekme arka plandaydı vb.) en fazla
 * `maxTicksPerUpdate` adım çalışır, oyun donmaz.
 */
export class FixedStepClock {
  private accumulator = 0;

  constructor(private readonly maxTicksPerUpdate = 200) {}

  /** Bu karede kaç adım çalıştırıldığını döndürür. */
  update(state: GameState, realDeltaSeconds: number, speed: Speed): number {
    if (speed === 0) return 0;
    this.accumulator += realDeltaSeconds * TICKS_PER_REAL_SECOND_AT_1X * speed;
    let ran = 0;
    // Küçük tolerans: 1/60 gibi kesirlerin toplamı kayan noktada 0,99999… kalabilir.
    while (this.accumulator >= 1 - 1e-9 && ran < this.maxTicksPerUpdate) {
      step(state);
      this.accumulator -= 1;
      ran++;
    }
    if (ran === this.maxTicksPerUpdate) this.accumulator = 0;
    return ran;
  }
}
