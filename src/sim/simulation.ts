import { TICKS_PER_REAL_SECOND_AT_1X } from '../data/calendar';
import { dateFromTick, isDayStart, isMonthStart } from './calendar';
import type { GameState, Speed } from './state';
import { dailyConsumption } from './systems/consumption';
import { dailyConstruction } from './systems/construction';
import { dailyFarming, monthlyFarming } from './systems/farming';
import { dailyHealth } from './systems/health';
import {
  dailyBirths,
  monthlyConceptions,
  monthlyHomeUpgrades,
  monthlyMarriages,
  monthlyMortality,
  settleHomeless,
} from './systems/lifecycle';
import { runProduction, type WorkDay } from './systems/production';
import { monthlySpoilage } from './systems/spoilage';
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
  monthlyWeather(state, month);
  monthlyFarming(state, month);
  monthlySpoilage(state);
  monthlyMortality(state);
  monthlyHomeUpgrades(state);
  monthlyMarriages(state);
  monthlyConceptions(state);
}

function runDay(state: GameState, month: number): void {
  settleHomeless(state);
  assignWorkers(state);

  const day: WorkDay = { month, effort: new Map(), laborEffort: 0 };
  for (const c of state.citizens) {
    if (c.jobBuildingId === null) continue;
    day.effort.set(c.jobBuildingId, (day.effort.get(c.jobBuildingId) ?? 0) + efficiency(state, c));
  }
  for (const c of laborers(state)) day.laborEffort += efficiency(state, c);

  runProduction(state, day);
  const spareFarmers = dailyFarming(state, day);
  dailyConstruction(state, day.laborEffort + spareFarmers);

  const consumption = dailyConsumption(state, month);
  dailyHealth(state, consumption);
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
