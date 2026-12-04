import { BUILDINGS } from '../../data/buildings';
import { addLog } from '../log';
import type { GameState } from '../state';

/**
 * İnşaat: genel işçilerin (ve boştaki çiftçilerin) emeği, en eski şantiyeden
 * başlayarak dağıtılır. Bir şantiyeye aynı anda en fazla 4 işçi-günü gider ki
 * emek birkaç binaya yayılsın.
 */
const MAX_EFFORT_PER_SITE = 4;

export function dailyConstruction(state: GameState, effort: number): void {
  let left = effort;
  for (const b of state.buildings) {
    if (left <= 0) break;
    if (b.complete) continue;
    const def = BUILDINGS[b.type];
    const used = Math.min(left, MAX_EFFORT_PER_SITE, def.buildWork - b.buildProgress);
    b.buildProgress += used;
    left -= used;
    if (b.buildProgress >= def.buildWork - 1e-6) {
      b.complete = true;
      b.buildProgress = def.buildWork;
      addLog(state, 'log.constructionDone', 'good', { building: def.nameKey });
    }
  }
}
