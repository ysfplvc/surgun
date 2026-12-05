import { CHILD_CLOTHES_WEAR, CLOTHES_LIFE_DAYS, TOOL_LIFE_DAYS } from '../../data/economy';
import { AGE_ADULT } from '../../data/population';
import { ageOf } from '../queries';
import { IRONWORKING_TOOL_LIFE_FACTOR } from '../../data/tech';
import { hasTech } from '../progress';
import type { Citizen, GameState } from '../state';

/**
 * Alet ve giysi aşınması (GDD 7.6).
 * Her köylünün aletinin ve giysisinin kalan ömrü (gün) vardır. Biten eşya
 * stoktan yenilenir; stok yoksa köylü aletsiz (yarı verim) ya da giysisiz
 * (soğukta üşür) kalır.
 */

/** Gün başı: eşyası bitenler stoktan yenisini alır. Kimlik sırasıyla (deterministik). */
export function equipCitizens(state: GameState, workers: readonly Citizen[]): void {
  const toolLife = TOOL_LIFE_DAYS * (hasTech(state, 'ironworking') ? IRONWORKING_TOOL_LIFE_FACTOR : 1);
  for (const c of workers) {
    if (c.tool > 0 || state.resources.tools < 1) continue;
    state.resources.tools -= 1;
    c.tool = toolLife;
    state.stats.toolsUsed += 1;
  }
  for (const c of state.citizens) {
    if (c.clothes > 0 || state.resources.clothes < 1) continue;
    state.resources.clothes -= 1;
    c.clothes = CLOTHES_LIFE_DAYS;
    state.stats.clothesUsed += 1;
  }
}

/** Gün sonu: çalışanların aleti, herkesin giysisi bir gün eskir. */
export function wearOut(state: GameState, workers: readonly Citizen[]): void {
  for (const c of workers) if (c.tool > 0) c.tool = Math.max(0, c.tool - 1);
  for (const c of state.citizens) {
    if (c.clothes <= 0) continue;
    const rate = ageOf(state, c) < AGE_ADULT ? CHILD_CLOTHES_WEAR : 1;
    c.clothes = Math.max(0, c.clothes - rate);
  }
}
