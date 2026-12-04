/**
 * Tohumlu, deterministik rastgele sayı üreteci (mulberry32).
 *
 * Simülasyon içinde Math.random() KULLANILMAZ. Tüm rastgelelik buradan gelir
 * ve üreteç durumu GameState içinde saklanır. Böylece:
 *  - aynı tohum + aynı oyuncu kararları = aynı sonuç (denge testi için şart),
 *  - kayıt dosyası yüklendiğinde rastgelelik kaldığı yerden devam eder.
 */
export interface RngState {
  /** 32 bit işaretsiz tamsayı. */
  s: number;
}

export function createRng(seed: number): RngState {
  return { s: seed >>> 0 };
}

/** [0, 1) aralığında sayı döndürür ve durumu ilerletir. */
export function nextFloat(rng: RngState): number {
  rng.s = (rng.s + 0x6d2b79f5) >>> 0;
  let t = rng.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** [min, max] aralığında tamsayı (iki uç dahil). */
export function nextInt(rng: RngState, min: number, max: number): number {
  return min + Math.floor(nextFloat(rng) * (max - min + 1));
}

/** Verilen olasılıkla true döner (0..1). */
export function chance(rng: RngState, probability: number): boolean {
  return nextFloat(rng) < probability;
}

/** Diziden rastgele bir eleman seçer. Dizi boşsa undefined. */
export function pick<T>(rng: RngState, items: readonly T[]): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(nextFloat(rng) * items.length)];
}
