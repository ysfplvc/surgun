import type { ResourceId } from './resources';

/**
 * Meslekler ve üretim tarifleri (GDD Bölüm 6–7).
 *
 * Oranlar "bir yetişkinin tam verimle bir günde ürettiği" miktardır.
 * Hedef: Bir gıda işçisi yılda ~450–480 gıda üretir. Böylece bir işçi kendisi
 * dahil yaklaşık 4 kişiyi besler (GDD Bölüm 8).
 *
 * KAYNAK KORUNUMU (GDD 7.3): `input` tanımlı tarifler girdiyi tüketmeden
 * çıktı üretemez. Doğal kaynaktan toplama (`input` yok) M3'te harita
 * kaynaklarına (orman, av, balık stoku) bağlanacak.
 */

export type JobId =
  | 'farmer'
  | 'gatherer'
  | 'hunter'
  | 'fisher'
  | 'woodcutter'
  | 'splitter'
  | 'quarrier';

export interface JobDef {
  nameKey: string;
  /** Günlük girdi (tam verimli bir işçi için). */
  input?: Partial<Record<ResourceId, number>>;
  /** Günlük çıktı (tam verimli bir işçi için). */
  output: Partial<Record<ResourceId, number>>;
  /** Ay başına verim çarpanı. İndeks 0 = Mart. */
  monthly: readonly number[];
  /** Gıda üreticisi mi? (Botlar ve istatistikler için.) */
  food: boolean;
}

const ALL_YEAR = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] as const;

export const JOBS: Record<JobId, JobDef> = {
  // Çiftçinin işi tarım sistemi tarafından yürütülür (sim/systems/farming.ts).
  farmer: { nameKey: 'job.farmer', output: {}, monthly: ALL_YEAR, food: true },
  gatherer: {
    nameKey: 'job.gatherer',
    output: { fruit: 2.0 },
    //        Mar  Nis  May  Haz  Tem  Ağu  Eyl  Eki  Kas  Ara Oca Şub
    monthly: [0.3, 0.8, 1.0, 1.0, 1.2, 1.2, 1.3, 0.8, 0.3, 0, 0, 0],
    food: true,
  },
  hunter: {
    nameKey: 'job.hunter',
    output: { meat: 1.4 },
    monthly: [1, 1, 1, 1, 1, 1, 1, 1, 0.9, 0.7, 0.7, 0.7],
    food: true,
  },
  fisher: {
    nameKey: 'job.fisher',
    output: { fish: 1.6 },
    monthly: [0.8, 1, 1, 1, 1, 1, 1, 0.9, 0.7, 0.4, 0.4, 0.5],
    food: true,
  },
  woodcutter: {
    nameKey: 'job.woodcutter',
    output: { logs: 1.5 },
    monthly: [1, 1, 1, 1, 1, 1, 1, 1, 1, 0.8, 0.8, 0.8],
    food: false,
  },
  splitter: {
    nameKey: 'job.splitter',
    input: { logs: 1 },
    output: { firewood: 3 },
    monthly: ALL_YEAR,
    food: false,
  },
  quarrier: {
    nameKey: 'job.quarrier',
    output: { stone: 1 },
    monthly: [1, 1, 1, 1, 1, 1, 1, 1, 1, 0.8, 0.8, 0.8],
    food: false,
  },
};
