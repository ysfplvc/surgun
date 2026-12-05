import { BUILDINGS } from '../../data/buildings';
import { ANIMALS } from '../../data/livestock';
import { UPGRADE_WORK_FACTOR } from '../../data/progress';
import { ARCHITECTURE_BUILD_FACTOR } from '../../data/tech';
import { addLog } from '../log';
import { hasTech } from '../progress';
import { constructionFactor } from './logistics';
import type { Building, GameState } from '../state';

/**
 * İnşaat: genel işçilerin (ve boştaki çiftçilerin) emeği, en eski şantiyeden
 * başlayarak dağıtılır. Bir şantiyeye aynı anda en fazla 4 işçi-günü gider ki
 * emek birkaç binaya yayılsın. Malzeme en yakın depodan taşınır: uzak
 * şantiyede emeğin bir kısmı yolda geçer (GDD 7.4).
 *
 * M6: inşaatçıların emeği (barakadan) de buraya gelir; mimarlık emeği artırır.
 * Ev yükseltmesi (ahşap → taş) de bir şantiye gibi işlenir; ev bu sürede oturulur.
 */
const MAX_EFFORT_PER_SITE = 4;

/** Yükseltmenin toplam işi. */
export function upgradeWork(b: Building): number {
  return b.upgrade ? BUILDINGS[b.upgrade.to].buildWork * UPGRADE_WORK_FACTOR : 0;
}

/** İnşaatı biten binanın ilk işleri (otlağın ilk sürüsü). */
function onComplete(state: GameState, b: Building): void {
  if (b.herd && b.herd.count <= 0) b.herd.count = ANIMALS[b.herd.kind].initial;
}

export function dailyConstruction(state: GameState, effort: number): void {
  let left = effort * (hasTech(state, 'architecture') ? ARCHITECTURE_BUILD_FACTOR : 1);
  for (const b of state.buildings) {
    if (left <= 0) break;
    if (b.complete && !b.upgrade) continue;
    const factor = constructionFactor(state, b);
    if (factor <= 0) continue;
    if (b.upgrade) {
      const work = upgradeWork(b);
      const used = Math.min(left, MAX_EFFORT_PER_SITE, (work - b.upgrade.progress) / factor);
      b.upgrade.progress += used * factor;
      left -= used;
      if (b.upgrade.progress >= work - 1e-6) {
        const to = b.upgrade.to;
        b.type = to;
        b.upgrade = null;
        b.burning = 0;
        state.layoutVersion += 1;
        addLog(state, 'log.upgradeDone', 'good', { building: BUILDINGS[to].nameKey });
      }
      continue;
    }
    const def = BUILDINGS[b.type];
    const used = Math.min(left, MAX_EFFORT_PER_SITE, (def.buildWork - b.buildProgress) / factor);
    b.buildProgress += used * factor;
    left -= used;
    if (b.buildProgress >= def.buildWork - 1e-6) {
      b.complete = true;
      state.layoutVersion += 1;
      b.buildProgress = def.buildWork;
      onComplete(state, b);
      addLog(state, 'log.constructionDone', 'good', { building: def.nameKey });
    }
  }
}
