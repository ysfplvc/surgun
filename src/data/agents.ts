/**
 * Yaşayan köylü sayıları (M9, GDD 7.7). Süreler tick cinsindendir (1 gün = 20 tick,
 * 1x hızda 1 tick = 0,1 gerçek saniye).
 *
 * Köylünün nereye gittiği, ne taşıdığı ve orada ne kadar kaldığı simülasyondadır. Aşama 3'ten
 * beri iş başında geçen zaman emektir: bu sayılar hem hareketin temposunu hem üretimi belirler.
 */

/** Düz arazide yürüme hızı (karo / tick). Yol karolarında ROAD_SPEED katı. */
export const WALK_TILES_PER_TICK = 0.18;
/** Yük taşırken yürüme hızı (karo / tick). */
export const CARRY_TILES_PER_TICK = 0.15;

/** Bir kalış süresi: taban + [0, rastgele) tick. */
export interface StayRange {
  base: number;
  random: number;
}

export const STAY = {
  /** İş başında bir vardiya (ağaç kesme, tarla, atölye). */
  work: { base: 80, random: 60 },
  /** Avda bekleme (işten uzun). */
  hunt: { base: 80, random: 60 },
  /** Balık tutma. */
  fish: { base: 80, random: 60 },
  /** Depoda yük boşaltma / alma. */
  store: { base: 11, random: 3 },
  /** Kuyuda ya da nehirde su doldurma. */
  water: { base: 15, random: 0 },
  /** Şantiyede çalışma. */
  site: { base: 60, random: 60 },
  /** İş arasında evde dinlenme. */
  rest: { base: 40, random: 40 },
  /** Ev işinden sonra evde. */
  homeAfterChore: { base: 30, random: 30 },
  /** Yaşlı ve hastaların evde uzun kalışı. */
  homeLong: { base: 100, random: 60 },
  /** Meydanda sohbet. */
  square: { base: 20, random: 30 },
  /** Çocuk oyunu. */
  play: { base: 10, random: 30 },
  /** Kapı önünde oyalanma. */
  idle: { base: 30, random: 30 },
  /** Hastanın şifacı kulübesinde muayenesi. */
  healer: { base: 15, random: 10 },
  /** İş binasına uğrama (alet bırakma). */
  drop: { base: 5, random: 0 },
} as const satisfies Record<string, StayRange>;

/** Çalışan köylü ortalama kaç turdan birinde eve dinlenmeye gider (olasılık 1/REST_EVERY). */
export const REST_EVERY = 4;
/** Boştaki işçi ortalama kaç turdan birinde eve dinlenmeye gider. */
export const LABORER_REST_EVERY = 8;
/** Ev işlerinde suya gitme / erzak alma olasılık eşikleri (kalanı meydan ya da yakacak). */
export const CHORE_WATER = 0.4;
export const CHORE_FOOD = 0.75;
/** Kuyu yoksa nehre en fazla bu kadar karo uzaklıktaysa nehirden su taşınır. */
export const RIVER_WATER_RANGE = 14;
/** Her iş binası için önceden seçilen çalışma noktası sayısı (yol maliyeti önbelleği için az ve sabit). */
export const WORK_SPOTS = 6;

// ---------- Aşama 2: şantiyeye malzeme taşıma ----------

/** Bir seferde taşınan şantiye malzemesi (birim). Bir "yük" soyut bir miktardır. */
export const CARRY_LOAD = 20;
/** Şantiyede yükü bırakma süresi (daha malzeme gerekiyorsa hemen yeni sefere çıkar). */
export const UNLOAD_STAY = { base: 8, random: 4 } as const satisfies StayRange;
/** Taşıyıcıların aynı anda malzeme götürdüğü en fazla şantiye (en eskiler önce). */
export const SITES_IN_PARALLEL = 3;

// ---------- Aşama 3: üretim, depo envanterleri, şantiyede bulunma ----------

/**
 * İş yerinde bulunma oranı → emek. Bir işçi zamanının bu kadarını iş başında geçirirse
 * tam verimle (1 işçi-günü) çalışmış sayılır. Eski yürüme formülünün ortalamasına göre
 * ayarlandı: yolu kısa, deposu yakın işçi daha çok iş başında kalır, daha çok üretir.
 */
export const PRESENCE_FULL = 0.3;
/**
 * Ürün taşımayan işçiler (hizmet, tarla, mera, ormancı) için aynı eşik. Yolları kısa olduğu için
 * daha çok iş başındadırlar; emek yine tam verimle sınırlıdır, düşük eşik yalnızca vardiya
 * arası boşlukların ortalamayı aşağı çekmesini önler.
 */
export const STEADY_PRESENCE_FULL = 0.22;
/**
 * Binanın emeği günlük bulunmanın kayan ortalamasıdır (vardiyalar birkaç gün sürer;
 * hizmetler gün gün açılıp kapanmasın). 0,1 ≈ son 10 günün ağırlığı: emek tam verimle
 * sınırlı olduğu için ortalama yavaş olmalı ki vardiya içindeki sıçramalar boşa kesilmesin.
 */
export const DUTY_SMOOTHING = 0.1;
/** Şantiyede bulunma oranı → inşaat emeği (taşıyıcıların yürüyüşü de işin parçası). */
export const SITE_PRESENCE_FULL = 0.35;
/** Üretilen ürün bir seferde: gıda (çuval, sepet) ve mal (kütük, taş, el işi). */
export const CARRY_LOAD_FOOD = 80;
export const CARRY_LOAD_GOODS = 30;
/** İş yerindeki ürün yığını en fazla bu kadar yük olur; dolunca üretim durur. */
export const PILE_LOADS = 2;
/** Yığın bu kadar yükü aşınca işçi vardiyadan önce de taşır (en fazla bu kadar sefer). */
export const MAX_CARRY_TRIPS = 3;
/** Atölye, girdisi bu kadar günlük ihtiyacın altına inince depodan girdi getirir. */
export const INPUT_DAYS = 10;
/** İşçi ürünü ancak yük bu kadar dolacaksa depoya götürür... */
export const HAUL_FILL = 0.75;
/** ...ya da bu kadar vardiyanın ürünü birikmişse (az üreten atölye). */
export const HAUL_SHIFTS = 3;
/** Boştaki köylü, şantiye yoksa en az bu kadar yük biriken yığınları depoya taşır. */
export const LABORER_PILE_LOAD = 0.3;

// ---------- Aşama 4: hane kilerleri ve acil ihtiyaçlar ----------

/** Ev halkı kileri bu kadar günlük yiyecek ve yakacakla doldurur (en az bir dolu yük). */
export const PANTRY_DAYS = 30;
/** Olağan kiler seferi ancak eksik bir yükün bu kadarını bulunca çıkar (az ve dolu sefer). */
export const PANTRY_TRIP_FILL = 0.6;
/** Acil sefer için köyde en az bu kadar yük bulunmalı (yoksa kiler boş kalır, aile depodan yer). */
export const PANTRY_MIN_TRIP = 0.25;
/**
 * Kiler bu kadar günlüğün altına inerse aileden biri işini bırakıp depoya koşar (acil görev).
 * Olağan doldurma ev işi yapanlarla ve dinlenmeye giderken depoya uğrayan işçilerle olur.
 */
export const PANTRY_URGENT_DAYS = 4;
/**
 * Kiler boşsa aile eksiği köy deposundan aceleyle karşılar: bu kadarını (1 = tamamı). Bedeli
 * "Kiler boş" mutsuzluğudur. 0,8 denendi: depo doluyken bile açlık ölümleri çıktı (denetim %6,5).
 */
export const PANTRY_FALLBACK = 1;

// ---------- Aşama 5: hasat ve sürü ürünü taşınır ----------

/**
 * Tarlada hasat edilen ürün bu kadar yüke kadar tarla kenarında birikir; dolunca hasat durur
 * (taşıyan yoksa ya da ambar doluysa). Bir tarla 8×8 karoda ~12 yük ürün verir.
 */
export const FIELD_PILE_LOADS = 4;
