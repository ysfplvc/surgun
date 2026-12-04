import type { BuildingType } from '../data/buildings';
import type { CropId } from '../data/crops';
import type { Difficulty } from '../data/difficulty';
import type { FoodGroup, ResourceId } from '../data/resources';
import type { YearType } from '../data/weather';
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
  /** Kayıt biçimi sürümü (save/version.ts içindeki SAVE_VERSION). */
  saveVersion: number;
  seed: number;
  difficulty: Difficulty;
  rng: RngState;
  /** Oyun başından beri geçen simülasyon adımı. Takvim buradan hesaplanır. */
  tick: number;
  /** Sonraki varlık kimliği (köylü, bina, hane...). */
  nextId: number;

  citizens: Citizen[];
  households: Household[];
  buildings: Building[];
  resources: Record<ResourceId, number>;

  weather: WeatherState;
  /** Son ~90 günde yenen gıdanın gruplara göre payı (çeşitlilik için). */
  diet: Record<FoodGroup, number>;
  stats: Stats;
  log: LogEntry[];
}

export type Gender = 'M' | 'F';

export type DeathCause = 'oldAge' | 'illness' | 'infant' | 'starvation' | 'cold' | 'childbirth';
export const DEATH_CAUSES: readonly DeathCause[] = ['oldAge', 'illness', 'infant', 'starvation', 'cold', 'childbirth'];

export interface Citizen {
  id: number;
  firstName: string;
  familyName: string;
  gender: Gender;
  birthTick: number;
  householdId: number | null;
  /** [baba, anne, babanın babası, babanın annesi, annenin babası, annenin annesi]. Akraba evliliğini önlemek için. */
  ancestors: (number | null)[];
  spouseId: number | null;
  /** 0..100 */
  health: number;
  /** 0..100 */
  nourishment: number;
  /** Çalıştığı binanın kimliği. null = genel işçi (inşaat, taşıma) veya çalışmıyor. */
  jobBuildingId: number | null;
  pregnancy: { conceivedTick: number; fatherId: number } | null;
  lastBirthTick: number | null;
  widowedTick: number | null;
  /** Son sağlık kaybının sebebi (sağlık sıfırlanırsa ölüm sebebi olarak kullanılır). */
  lastHarm: 'starvation' | 'cold' | null;
}

export interface Household {
  id: number;
  familyName: string;
  /** Oturduğu konut binası. null = açıkta (zor başlangıç). */
  homeId: number | null;
}

export interface Building {
  id: number;
  type: BuildingType;
  /** Sol üst karo (harita koordinatı). */
  x: number;
  y: number;
  /** 0 = tanımdaki gibi, 1 = 90° döndürülmüş (genişlik ve derinlik yer değiştirir). */
  rot: 0 | 1;
  /** İnşaat bitti mi? */
  complete: boolean;
  /** Tamamlanan inşaat işi (işçi-günü). */
  buildProgress: number;
  /** Oyuncunun istediği işçi sayısı (Banished tarzı atama). */
  desiredWorkers: number;
  field: FieldState | null;
}

export type FieldStage = 'fallow' | 'growing' | 'ripe';

export interface FieldState {
  crop: CropId;
  stage: FieldStage;
  /** Bu yıl ekilen karo sayısı (kesirli olabilir). */
  sownTiles: number;
  /** Bu yıl hasat edilen karo sayısı. */
  harvestedTiles: number;
}

export interface WeatherState {
  yearType: YearType;
  /** Bu yılın hasat çarpanı (yıl karakteri × rastgele sapma). */
  cropMultiplier: number;
  harshWinter: boolean;
  /** Sert kış duyuruldu mu? (Duyurulmadan önce oyuncu bilmez.) */
  winterForecastDone: boolean;
}

export interface Stats {
  births: number;
  marriages: number;
  deaths: Record<DeathCause, number>;
  /** Ölüm yaşlarının toplamı ve 16 yaşını görenlerin sayısı (ortalama ömür hesabı). */
  adultDeathAgeSum: number;
  adultDeaths: number;
  /** Bozularak kaybedilen gıda. */
  foodSpoiled: number;
  /** Tarlada çürüyen ya da ekilemeyen için kaybedilen hasat. */
  cropsLost: number;
}

export interface LogEntry {
  tick: number;
  key: string;
  params?: Record<string, string | number>;
  severity: 'info' | 'good' | 'warn' | 'bad';
}

export type Speed = 0 | 1 | 2 | 4;
export const SPEEDS: readonly Speed[] = [0, 1, 2, 4];
