/**
 * Harita üretimi ayarları (GDD Bölüm 4).
 * 1 karo ≈ 2 m. Arazi şimdilik düzdür; yükseklik ve tepeler görsel aşamada (M7) gelir.
 */

/** Haritanın bir kenarındaki karo sayısı. */
export const MAP_SIZE = 128;

/** Karo türleri. Sayısal değerler sim/map.ts'deki Uint8Array'de saklanır. */
export const TERRAIN = {
  grass: 0,
  water: 1,
  /** Kayalık: üzerine bina yapılamaz, yürünemez; taş ocağı yanına kurulur. */
  rock: 2,
} as const;
export type TerrainId = (typeof TERRAIN)[keyof typeof TERRAIN];

export const MAP_GEN = {
  /** Nehrin yarı genişliği (karo). */
  riverHalfWidth: 2.2,
  /** Nehrin kıvrım genliği (karo). */
  riverMeander: 14,
  /** Göl sayısı aralığı. */
  lakes: [1, 2] as const,
  lakeRadius: [5, 9] as const,
  /** Orman gürültüsü bu eşiğin üstündeyse karoda ağaç vardır (0..1). */
  forestThreshold: 0.52,
  /** Kayalık yatak sayısı ve yarıçapı. */
  rockDeposits: [5, 8] as const,
  rockRadius: [2, 4] as const,
  /** Başlangıç noktasının nehre uzaklığı (karo). */
  startRiverDistance: 9,
  /** Başlangıç çevresinde ağaç ve kaya olmayan açıklığın yarıçapı. */
  startClearing: 13,
  /** Başlangıç noktasından bu uzaklıkta en az bir taş yatağı garanti edilir. */
  startRockMaxDistance: 26,
  /** Başlangıca yakın (aynı yakada) demir yatağının uzaklık aralığı ve yarıçapı. */
  oreNearDistance: [20, 32] as const,
  oreRadius: 2.5,
} as const;
