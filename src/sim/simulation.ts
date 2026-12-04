import { TICKS_PER_REAL_SECOND_AT_1X } from '../data/calendar';
import { createRng } from './rng';
import type { GameState, Speed } from './state';
import { SAVE_VERSION } from '../save/version';

/**
 * Simülasyon çekirdeği.
 *
 * KURAL: Bu klasör (src/sim) DOM'a, Three.js'e veya tarayıcıya bağımlı
 * OLAMAZ. Aynı kod tarayıcıda da, Node'daki grafiksiz denge koşucusunda da
 * çalışır.
 */

export function createInitialState(seed: number): GameState {
  return {
    saveVersion: SAVE_VERSION,
    seed,
    rng: createRng(seed),
    tick: 0,
    nextId: 1,
  };
}

/** Simülasyonu tam olarak bir adım ilerletir. Tek giriş noktası budur. */
export function step(state: GameState): void {
  state.tick += 1;
  // İleriki aşamalarda burada sırasıyla çalışacak sistemler:
  // köylü ihtiyaçları → görevler → üretim → tüketim → bozulma/aşınma
  // → (gün başı) sağlık → (ay başı) doğum/ölüm/evlilik → olaylar.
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
