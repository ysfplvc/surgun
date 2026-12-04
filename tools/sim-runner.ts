/**
 * Grafiksiz simülasyon koşucusu (GDD Bölüm 17.2).
 *
 * Kullanım:  npm run sim -- [yıl] [tohum]
 *   npm run sim -- 100 42
 *
 * M0'da yalnızca takvimi ilerletip hız ölçüyor. M1'de nüfus, gıda ve yakacak
 * eğrilerini toplayıp reports/ klasörüne grafik olarak yazacak.
 */
import { TICKS_PER_YEAR, TICKS_PER_REAL_SECOND_AT_1X } from '../src/data/calendar';
import { dateFromTick } from '../src/sim/calendar';
import { createInitialState, runTicks } from '../src/sim/simulation';

const years = Number(process.argv[2] ?? 100);
const seed = Number(process.argv[3] ?? 42);

const state = createInitialState(seed);
const started = performance.now();
for (let y = 0; y < years; y++) {
  runTicks(state, TICKS_PER_YEAR);
}
const elapsedMs = performance.now() - started;
const d = dateFromTick(state.tick);
const gameSecondsAt1x = state.tick / TICKS_PER_REAL_SECOND_AT_1X;

console.log(`Tohum: ${seed}`);
console.log(`Simüle edilen süre: ${years} yıl (${state.tick.toLocaleString('tr-TR')} adım)`);
console.log(`Bitiş tarihi: Yıl ${d.year}, ay ${d.month + 1}, gün ${d.day + 1}`);
console.log(`1x hızda oynansa: ${(gameSecondsAt1x / 3600).toFixed(1)} saat`);
console.log(`Koşu süresi: ${elapsedMs.toFixed(0)} ms`);
