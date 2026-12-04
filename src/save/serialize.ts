import type { GameState } from '../sim/state';
import { SAVE_VERSION } from './version';

/**
 * Kayıt dosyası biçimi (GDD Bölüm 20).
 *
 * M0'da yalnızca serileştirme ve sürüm kontrolü var. IndexedDB, kayıt
 * yuvaları ve dışa aktarma M2'de eklenecek.
 */
export interface SaveFile {
  format: 'surgun-save';
  saveVersion: number;
  savedAt: string;
  state: GameState;
}

/** Eski sürüm kayıtları bir üst sürüme taşıyan adımlar.
 * Anahtar: kaynak sürüm. Ör. 1: (s) => s'yi 2. sürüme çevir. */
const MIGRATIONS: Record<number, (state: Record<string, unknown>) => Record<string, unknown>> = {};

export function serialize(state: GameState, now: Date = new Date()): string {
  const file: SaveFile = {
    format: 'surgun-save',
    saveVersion: SAVE_VERSION,
    savedAt: now.toISOString(),
    state,
  };
  return JSON.stringify(file);
}

export function deserialize(json: string): GameState {
  const raw = JSON.parse(json) as Partial<SaveFile>;
  if (raw.format !== 'surgun-save' || typeof raw.saveVersion !== 'number' || !raw.state) {
    throw new Error('Bu dosya bir Sürgün kaydı değil.');
  }
  if (raw.saveVersion > SAVE_VERSION) {
    throw new Error('Bu kayıt oyunun daha yeni bir sürümüyle yapılmış.');
  }
  let state = raw.state as unknown as Record<string, unknown>;
  for (let v = raw.saveVersion; v < SAVE_VERSION; v++) {
    const migrate = MIGRATIONS[v];
    if (!migrate) throw new Error(`Kayıt sürümü ${v} için dönüştürme adımı yok.`);
    state = migrate(state);
  }
  const result = state as unknown as GameState;
  result.saveVersion = SAVE_VERSION;
  return result;
}
