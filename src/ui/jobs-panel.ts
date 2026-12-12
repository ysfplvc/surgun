import { BUILDING_TYPES, BUILDINGS, type BuildingType } from '../data/buildings';
import { t } from '../i18n';
import { buildingThumb } from '../render/building-thumbs';
import { maxWorkersOf } from '../sim/placement';
import type { GameState } from '../sim/state';
import { canWork } from '../sim/systems/workforce';
import { button, el } from './dom';
import { svgIcon } from './icons';
import { Panel } from './panel';

export interface JobsPanelActions {
  setJobWorkers(type: BuildingType, total: number): void;
  close(): void;
}

interface Row {
  box: HTMLElement;
  thumbHost: HTMLElement;
  sub: HTMLElement;
  count: HTMLElement;
  minus: HTMLButtonElement;
  plus: HTMLButtonElement;
}

const JOB_TYPES = BUILDING_TYPES.filter((type) => BUILDINGS[type].job);

export class JobsPanel extends Panel {
  private readonly summary = el('div', 'panel-summary');
  private readonly summaryBar = el('div', 'meter jobs-meter');
  private readonly summaryFill = el('div');
  private readonly list = el('div', 'job-list');
  private readonly empty = el('p', 'panel-empty', t('jobs.none'));
  private readonly rows = new Map<BuildingType, Row>();
  private desired = new Map<BuildingType, number>();

  constructor(root: HTMLElement, private readonly actions: JobsPanelActions) {
    super(root, t('jobs.title'), () => actions.close());
    const summaryBox = el('div', 'jobs-summary-box');
    this.summaryBar.append(this.summaryFill);
    summaryBox.append(this.summary, this.summaryBar, el('p', 'panel-hint', t('jobs.laborHint')));
    this.body.append(summaryBox, this.empty, this.list);
  }

  private change(type: BuildingType, delta: number): void {
    this.actions.setJobWorkers(type, (this.desired.get(type) ?? 0) + delta);
    this.invalidate();
  }

  private hydrateThumb(type: BuildingType, host: HTMLElement): void {
    if (host.dataset.ready) return;
    const url = buildingThumb(type);
    if (!url) return;
    const img = document.createElement('img');
    img.className = 'job-thumb';
    img.src = url;
    img.alt = '';
    img.draggable = false;
    host.replaceChildren(img);
    host.dataset.ready = '1';
  }

  private row(type: BuildingType): Row {
    let r = this.rows.get(type);
    if (r) return r;
    const box = el('div', 'job-row');
    const thumbHost = el('span', 'job-thumb-box');
    thumbHost.append(svgIcon('jobs', 'ui-svg res-svg'));
    const name = el('div', 'job-name');
    const sub = el('span', 'job-sub');
    name.append(el('span', '', t(BUILDINGS[type].nameKey)), sub);
    const controls = el('div', 'job-controls');
    const count = el('span', 'job-count job-count-pill');
    const minus = button('−', () => this.change(type, -1), 'btn btn-round');
    const plus = button('+', () => this.change(type, 1), 'btn btn-round');
    controls.append(minus, count, plus);
    box.append(thumbHost, name, controls);
    r = { box, thumbHost, sub, count, minus, plus };
    this.rows.set(type, r);
    return r;
  }

  protected override key(state: GameState): string {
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
    const laborers = Math.max(0, workforce - employed);
    this.summary.textContent = t('jobs.summary', { workforce, employed, laborers });
    const ratio = workforce > 0 ? Math.min(1, employed / workforce) : 0;
    this.summaryFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    this.summaryFill.classList.toggle('warn', workforce > 0 && laborers === 0);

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
      this.hydrateThumb(type, r.thumbHost);
      const missing = desired - working;
      r.sub.textContent = [
        t('jobs.buildings', { count: list.length }),
        t('jobs.max', { max }),
        ...(missing > 0 ? [t('jobs.unstaffed', { count: missing })] : []),
      ].join(' · ');
      r.sub.classList.toggle('warn', missing > 0);
      r.count.textContent = t('jobs.count', { assigned: working, desired });
      r.count.classList.toggle('warn', missing > 0);
      r.minus.disabled = desired <= 0;
      r.plus.disabled = desired >= max;
      visible.push(r.box);
    }
    this.empty.hidden = visible.length > 0;
    const same = visible.length === this.list.children.length && visible.every((b, i) => this.list.children[i] === b);
    if (!same) this.list.replaceChildren(...visible);
  }
}