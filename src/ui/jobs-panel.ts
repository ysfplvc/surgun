import { BUILDING_TYPES, BUILDINGS, type BuildingType } from '../data/buildings';
import { t } from '../i18n';
import { maxWorkersOf } from '../sim/placement';
import type { GameState } from '../sim/state';
import { canWork } from '../sim/systems/workforce';
import { BUILDING_ICONS } from './build-menu';
import { button, el } from './dom';
import { Panel } from './panel';

export interface JobsPanelActions {
  setJobWorkers(type: BuildingType, total: number): void;
  close(): void;
}

interface Row {
  box: HTMLElement;
  sub: HTMLElement;
  count: HTMLElement;
  minus: HTMLButtonElement;
  plus: HTMLButtonElement;
}

const JOB_TYPES = BUILDING_TYPES.filter((type) => BUILDINGS[type].job);

/**
 * İşler paneli (GDD 6, 18): her meslek için bina sayısı, çalışan / istenen ve
 * − / + ile toplam işçi isteği. Satırlar bir kez kurulur, yalnızca metinler
 * güncellenir (düğmeye basılırken DOM değişmesin).
 */
export class JobsPanel extends Panel {
  private readonly summary = el('div', 'panel-summary');
  private readonly list = el('div', 'job-list');
  private readonly empty = el('p', 'panel-empty', t('jobs.none'));
  private readonly rows = new Map<BuildingType, Row>();
  private desired = new Map<BuildingType, number>();

  constructor(root: HTMLElement, private readonly actions: JobsPanelActions) {
    super(root, t('jobs.title'), () => actions.close());
    this.body.append(this.summary, el('p', 'panel-hint', t('jobs.laborHint')), this.empty, this.list);
  }

  private change(type: BuildingType, delta: number): void {
    this.actions.setJobWorkers(type, (this.desired.get(type) ?? 0) + delta);
    this.invalidate();
  }

  private row(type: BuildingType): Row {
    let r = this.rows.get(type);
    if (r) return r;
    const box = el('div', 'job-row');
    const name = el('div', 'job-name');
    const sub = el('span', 'job-sub');
    name.append(el('span', '', t(BUILDINGS[type].nameKey)), sub);
    const count = el('span', 'job-count');
    const minus = button('−', () => this.change(type, -1), 'btn btn-lg');
    const plus = button('+', () => this.change(type, 1), 'btn btn-lg');
    box.append(el('span', 'job-icon', BUILDING_ICONS[type]), name, minus, count, plus);
    r = { box, sub, count, minus, plus };
    this.rows.set(type, r);
    return r;
  }

  protected override key(state: GameState): string {
    // Atamalar gün içinde değişebilir; işçi isteği değişince de hemen çizilsin.
    const desired = state.buildings.map((b) => (b.complete ? b.desiredWorkers : '-')).join(',');
    return `${super.key(state)}|${desired}`;
  }

  protected render(state: GameState): void {
    const byId = new Map(state.buildings.map((b) => [b.id, b]));
    const assigned = new Map<BuildingType, number>();
    let workforce = 0;
    let employed = 0;
    for (const c of state.citizens) {
      if (canWork(state, c)) workforce++;
      if (c.jobBuildingId === null) continue;
      employed++;
      const type = byId.get(c.jobBuildingId)?.type;
      if (type) assigned.set(type, (assigned.get(type) ?? 0) + 1);
    }
    this.summary.textContent = t('jobs.summary', { workforce, employed, laborers: Math.max(0, workforce - employed) });

    const visible: HTMLElement[] = [];
    this.desired = new Map();
    for (const type of JOB_TYPES) {
      const list = state.buildings.filter((b) => b.type === type && b.complete);
      if (list.length === 0) continue;
      const desired = list.reduce((s, b) => s + b.desiredWorkers, 0);
      const max = list.reduce((s, b) => s + maxWorkersOf(b), 0);
      const working = assigned.get(type) ?? 0;
      this.desired.set(type, desired);
      const r = this.row(type);
      const missing = desired - working;
      r.sub.textContent = [
        t('jobs.buildings', { count: list.length }),
        t('jobs.max', { max }),
        ...(missing > 0 ? [t('jobs.unstaffed', { count: missing })] : []),
      ].join(' · ');
      r.sub.classList.toggle('warn', missing > 0);
      r.count.textContent = t('jobs.count', { assigned: working, desired });
      r.minus.disabled = desired <= 0;
      r.plus.disabled = desired >= max;
      visible.push(r.box);
    }
    this.empty.hidden = visible.length > 0;
    // Sıra değişmediyse DOM'a dokunma.
    const same = visible.length === this.list.children.length && visible.every((b, i) => this.list.children[i] === b);
    if (!same) this.list.replaceChildren(...visible);
  }
}
