import type { RngState } from './rng';

/**
 * Oyunun tüm durumu.
 *
 * KURAL: Burada yalnızca düz veri bulunur (sayı, metin, dizi, düz nesne).
 * Nesne referansı, sınıf örneği, fonksiyon, Map/Set YOK. Varlıklar birbirine
 * kimlik numarasıyla bağlanır. Böylece durum doğrudan JSON'a yazılıp
 * okunabilir (kayıt sistemi, GDD Bölüm 20).
 */
export interface GameState {
  /** Kayıt biçimi sürümü (save/serialize.ts içindeki SAVE_VERSION). */
  saveVersion: number;
  /** Haritanın ve rastgeleliğin tohumu. */
  seed: number;
  rng: RngState;
  /** Oyun başından beri geçen simülasyon adımı. Takvim buradan hesaplanır. */
  tick: number;
  /** Sonraki varlık kimliği (köylü, bina, aile...). */
  nextId: number;
}

export type Speed = 0 | 1 | 2 | 4;
export const SPEEDS: readonly Speed[] = [0, 1, 2, 4];
