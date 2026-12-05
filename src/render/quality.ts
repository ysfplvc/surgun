/**
 * Grafik kalitesi (GDD 21: gölge, çizim ayrıntısı, piksel oranı).
 * Telefonlarda varsayılan "orta", masaüstünde "yüksek". Seçim tarayıcıda saklanır.
 */

export type Quality = 'low' | 'medium' | 'high';
export const QUALITIES: readonly Quality[] = ['low', 'medium', 'high'];

export interface QualitySettings {
  /** En yüksek piksel oranı. */
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  /** Ot, çiçek gibi süsler. */
  decorations: boolean;
  /** Duman ve hava parçacıklarının çarpanı. */
  particles: number;
  antialias: boolean;
}

export const QUALITY_SETTINGS: Record<Quality, QualitySettings> = {
  low: { pixelRatio: 1, shadows: false, shadowMapSize: 512, decorations: false, particles: 0.35, antialias: false },
  medium: { pixelRatio: 1.5, shadows: true, shadowMapSize: 1024, decorations: true, particles: 0.7, antialias: true },
  high: { pixelRatio: 2, shadows: true, shadowMapSize: 2048, decorations: true, particles: 1, antialias: true },
};

const KEY = 'surgun.quality';

export function loadQuality(): Quality {
  const saved = localStorage.getItem(KEY);
  if (saved === 'low' || saved === 'medium' || saved === 'high') return saved;
  return window.matchMedia('(pointer: coarse)').matches ? 'medium' : 'high';
}

/** Oyuncu kaliteyi Ayarlar'dan kendisi seçti mi? Seçtiyse otomatik düşürme yapılmaz. */
export function qualityChosen(): boolean {
  return localStorage.getItem(KEY) !== null;
}

export function saveQuality(q: Quality): void {
  localStorage.setItem(KEY, q);
}
