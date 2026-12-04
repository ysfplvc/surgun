import { BUILDINGS } from '../../data/buildings';
import { addLog } from '../log';
import { constructionFactor } from './logistics';
import type { GameState } from '../state';

/**
 * İnşaat: genel işçilerin (ve boştaki çiftçilerin) emeği, en eski şantiyeden
 * başlayarak dağıtılır. Bir şantiyeye aynı anda en fazla 4 işçi-günü gider ki
 * emek birkaç binaya yayılsın. Malzeme en yakın depodan taşınır: uzak
 * şantiyede emeğin bir kısmı yolda geçer (GDD 7.4).
 */
const MAX_EFFORT_PER_SITE = 4;

export function dailyConstruction(state: GameState, effort: number): void {
  let left = effort;
  for (const b of state.buildings) {
    if (left <= 0) break;
    if (b.complete) continue;
    const def = BUILDINGS[b.type];
    const factor = constructionFactor(state, b);
    if (factor <= 0) continue;
    const used = Math.min(left, MAX_EFFORT_PER_SITE, (def.buildWork - b.buildProgress) / factor);
    b.buildProgress += used * factor;
    left -= used;
    if (b.buildProgress >= def.buildWork - 1e-6) {
      b.complete = true;
      state.layoutVersion += 1;
      b.buildProgress = def.buildWork;
      addLog(state, 'log.constructionDone', 'good', { building: def.nameKey });
    }
  }
}
