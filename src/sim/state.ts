import type { BuildingType } from '../data/buildings';
import type { CropId } from '../data/crops';
import type { Difficulty } from '../data/difficulty';
import type { DiseaseId } from '../data/society';
import type { AnimalId } from '../data/livestock';
import type { AchievementId } from '../data/progress';
import type { TechId } from '../data/tech';
import type { MerchantKind } from '../data/trade';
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
  /**
   * Yerleşim sürümü: bina, yol veya inşaat durumu değişince artar.
   * Yol ve mesafe önbellekleri buna bakarak yenilenir (durumun parçası değildir).
   */
  layoutVersion: number;
  /** Yol karoları (karo dizini, artan sırada). Su üstündekiler köprüdür. */
  roads: number[];
  /** Haritanın başlangıç ormanına göre değişiklikler (GDD 4). */
  trees: TreeState;

  weather: WeatherState;
  /** Son ~90 günde yenen gıdanın gruplara göre payı (çeşitlilik için). */
  diet: Record<FoodGroup, number>;
  /** Oyuncunun cevabını bekleyen kararlar (bayram, göçmen kafilesi). */
  decisions: Decision[];
  /** Köydeki tüccar (karakol varsa mevsimlik gelir). */
  merchant: Merchant | null;
  /** Takas doygunluğu: köyün yakın zamanda sattığı mal miktarı (fiyatı düşürür). */
  saturation: Partial<Record<ResourceId, number>>;
  /** Süreli köy etkileri ve olay zamanlayıcıları. */
  events: VillageEvents;
  /** İlerleme (M6): kademe, bilgi ve teknoloji, lord istekleri, başarımlar. */
  progress: ProgressState;
  stats: Stats;
  /** Grafikler için aylık ve yıllık örnekler (GDD 17.3, 18). */
  history: History;
  log: LogEntry[];
}

/**
 * Kesilen ve dikilen ağaçlar. Anahtar: karo dizini.
 *  - felled: kesildiği adım. Doğal olarak NATURAL_REGROWTH_YEARS sonra geri gelir.
 *  - planted: fidanın dikildiği adım. SAPLING_YEARS sonra kesilebilir ağaç olur.
 */
export interface TreeState {
  felled: Record<number, number>;
  planted: Record<number, number>;
}

export type Gender = 'M' | 'F';

/** illness: yaşa bağlı doğal ölüm (yetişkin); disease: bulaşıcı hastalık (GDD 10). */
export type DeathCause = 'oldAge' | 'illness' | 'infant' | 'starvation' | 'cold' | 'childbirth' | 'disease';
export const DEATH_CAUSES: readonly DeathCause[] = ['oldAge', 'illness', 'infant', 'starvation', 'cold', 'childbirth', 'disease'];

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
  lastHarm: 'starvation' | 'cold' | 'disease' | null;
  /** Aletin kalan ömrü (çalışılan gün). 0 = aleti yok (GDD 7.6). */
  tool: number;
  /** Giysinin kalan ömrü (gün). 0 = giysisi yok. */
  clothes: number;
  /** 0..100 (GDD 11). Hedefe her gün biraz yaklaşır. */
  happiness: number;
  /** Anılar: yas (−) ya da düğün sevinci (+); her gün sıfıra yaklaşır. */
  memory: number;
  illness: Illness | null;
  /** Hastalıktan sonra bağışıklık: hastalık → bu tick'e kadar. */
  immunity: Partial<Record<DiseaseId, number>>;
  /** Okulda geçen gün (M6). */
  schooling: number;
  /** Okuldan mezun mu? (Eğitimli yetişkin daha verimlidir, GDD 6.) */
  educated: boolean;
}

export interface Illness {
  disease: DiseaseId;
  /** Kalan gün. */
  days: number;
  /** Bugün şifacı baktı mı? (hizmet sistemi her gün belirler) */
  treated: boolean;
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
  /** Döndürülmemiş boyut (karo). Çoğu bina için tanımdaki boyut; tarlayı oyuncu çizer. */
  w: number;
  h: number;
  /** Av / balık stoğu (kapasiteye oranı, 0..1). Diğer binalarda 0. */
  stock: number;
  /** Oduncunun şu an kestiği karo ve o karodan çıkan kütük. */
  cut: { tile: number; logs: number } | null;
  /**
   * Çevredeki olgun ağaçlı karo sayısı (toplayıcı ve avcı için). Ay başında
   * güncellenir; -1 = henüz sayılmadı. Durumda tutulur ki kayıttan sonra da aynı olsun.
   */
  nearTrees: number;
  /** İnşaat bitti mi? */
  complete: boolean;
  /** Tamamlanan inşaat işi (işçi-günü). */
  buildProgress: number;
  /** Oyuncunun istediği işçi sayısı (Banished tarzı atama). */
  desiredWorkers: number;
  field: FieldState | null;
  /** Yangın: 0 = yanmıyor, aksi hâlde kaç gündür yanıyor (GDD 16). */
  burning: number;
  /** Otlaktaki sürü (M6). Diğer binalarda null. */
  herd: Herd | null;
  /** Süren yükseltme (ahşap ev → taş ev). Bina yükseltilirken de kullanılır. */
  upgrade: { to: BuildingType; progress: number } | null;
}

export interface Herd {
  kind: AnimalId;
  /** Hayvan sayısı (kesirli: büyüme ve kayıp aylık birikir). */
  count: number;
}

export type FieldStage = 'fallow' | 'growing' | 'ripe';

export interface FieldState {
  crop: CropId;
  stage: FieldStage;
  /** Bu yıl ekilen karo sayısı (kesirli olabilir). */
  sownTiles: number;
  /** Bu yıl hasat edilen karo sayısı. */
  harvestedTiles: number;
  /** Toprağın durumu (0,5..1): aynı ürün üst üste ekilirse düşer, münavebe ve nadas toparlar. */
  soil: number;
  /** Geçen yıl ekilen ürün (münavebe için). null = nadas. */
  lastCrop: CropId | null;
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
  /** Depo dolu olduğu için üretilemeyen mal (birim). */
  storageBlocked: number;
  /** Kullanılan alet ve giysi sayısı. */
  toolsUsed: number;
  clothesUsed: number;
  /** M5 sayaçları. */
  illnesses: number;
  migrants: number;
  leavers: number;
  fires: number;
  buildingsBurned: number;
  trades: number;
  festivals: number;
}

export interface VillageEvents {
  /** Bayram neşesi / kutlanmayan bayramın burukluğu bu tick'e kadar sürer. */
  festivalUntil: number;
  festivalSkippedUntil: number;
  /** Son göçmen kafilesinin geldiği (ya da reddedildiği) tick. */
  lastMigrationTick: number;
}

export interface MigrantPerson {
  firstName: string;
  gender: Gender;
  age: number;
}

export interface MigrantFamily {
  familyName: string;
  /** İlk ikisi (varsa) evli çift, gerisi çocukları. */
  members: MigrantPerson[];
  /** Aile çift ise true. */
  couple: boolean;
}

export type Decision =
  | { id: number; kind: 'festival'; festival: 'harvest' | 'midwinter'; expiresTick: number; food: number; beer: number }
  | { id: number; kind: 'migrants'; expiresTick: number; families: MigrantFamily[]; plague: boolean }
  | { id: number; kind: 'lord'; expiresTick: number; options: LordRequest[] };

/** Lordun bir isteği (GDD 14.1). */
export type LordRequest =
  | { kind: 'deliver'; resource: ResourceId; amount: number; delivered: number; deadlineTick: number; reward: number }
  | { kind: 'build'; building: BuildingType; deadlineTick: number; reward: number };

export interface ProgressState {
  /** 0 = sürgün kampı, 1 = köy, 2 = kasaba. */
  tier: number;
  /** Harcanmamış bilgi puanı. */
  knowledge: number;
  /** Oyun boyunca üretilen toplam bilgi. */
  knowledgeTotal: number;
  techs: TechId[];
  /** Lordun iyilik puanı. */
  favor: number;
  townRights: boolean;
  /** Bu yılın kabul edilmiş isteği. */
  request: LordRequest | null;
  requestsDone: number;
  requestsFailed: number;
  /** Ardışık ihmal sayısı (sonraki isteği ağırlaştırır). */
  neglect: number;
  /** Tüccar indirimi bu tick'e kadar sürer. */
  discountUntil: number;
  /** Kazanılan başarımlar ve kazanıldıkları tick. */
  achievements: Partial<Record<AchievementId, number>>;
}

export interface Merchant {
  kind: MerchantKind;
  leavesTick: number;
  stock: Partial<Record<ResourceId, number>>;
  /** Salgın taşıyor mu? (Varışta duyurulur; takas yapılırsa bulaşabilir.) */
  plague: boolean;
}

/** Bir anın özeti (grafikler). Doğum ve ölüm oyun başından beri toplamdır. */
export interface HistorySample {
  tick: number;
  population: number;
  children: number;
  elders: number;
  food: number;
  firewood: number;
  logs: number;
  stone: number;
  tools: number;
  clothes: number;
  health: number;
  /** Ortalama mutluluk (M5; eski kayıtlarda yok). */
  happiness?: number;
  births: number;
  deaths: number;
}

export interface History {
  /** Ay başı örnekleri (son HISTORY_MONTHS ay). */
  monthly: HistorySample[];
  /** Yıl başı örnekleri (oyunun tamamı). */
  yearly: HistorySample[];
}

export interface LogEntry {
  tick: number;
  key: string;
  params?: Record<string, string | number>;
  severity: 'info' | 'good' | 'warn' | 'bad';
}

export type Speed = 0 | 1 | 2 | 4;
export const SPEEDS: readonly Speed[] = [0, 1, 2, 4];
