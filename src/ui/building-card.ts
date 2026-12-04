import { BUILDINGS } from '../data/buildings';
import { FIELD_TILES } from '../data/crops';
import type { CropId } from '../data/crops';
import { t } from '../i18n';
import { findBuilding, occupancyByHome } from '../sim/queries';
import type { Building, GameState } from '../sim/state';
import { BUILDING_ICONS } from './build-menu';
import { button, el } from './dom';

export interface BuildingCardActions {
  setWorkers(buildingId: number, count: number): void;
  setCrop(buildingId: number, crop: CropId): void;
  demolish(buildingId: number): void;
  close(): void;
}

/**
 * Seçili binanın bilgi kartı: durum, işçi sayısı (− / +), tarla ürünü, yıkma.
 * Her karede çağrılır; yalnızca metin değişince DOM'a dokunur.
 */
export class BuildingCard {
  private readonly box = el('div', 'parchment-card building-card');
  private readonly title = el('div', 'card-title font-medieval');
  private readonly status = el('div', 'card-status');
  private readonly workersRow = el('div', 'card-row');
  private readonly workersText = el('span');
  private readonly cropRow = el('div', 'card-row');
  private readonly cropButtons = new Map<CropId, HTMLButtonElement>();
  private readonly detail = el('div', 'card-detail');
  private readonly demolishBtn: HTMLButtonElement;
  private buildingId: number | null = null;
  private demolishArmed = false;
  private lastText = '';

  constructor(root: HTMLElement, private readonly actions: BuildingCardActions) {
    const head = el('div', 'panel-head');
    head.append(this.title, button('✕', () => actions.close(), 'btn'));

    const minus = button('−', () => this.changeWorkers(-1), 'btn btn-lg');
    const plus = button('+', () => this.changeWorkers(1), 'btn btn-lg');
    this.workersRow.append(minus, this.workersText, plus);

    for (const crop of ['wheat', 'vegetable'] as CropId[]) {
      const b = button(t(`crop.${crop}`), () => this.buildingId !== null && actions.setCrop(this.buildingId, crop), 'btn');
      this.cropButtons.set(crop, b);
      this.cropRow.append(b);
    }

    this.demolishBtn = button(t('ui.demolish'), () => this.onDemolish(), 'btn btn-danger');
    this.box.append(head, this.status, this.workersRow, this.cropRow, this.detail, this.demolishBtn);
    this.box.hidden = true;
    root.append(this.box);
  }

  private state: GameState | null = null;

  show(buildingId: number | null): void {
    this.buildingId = buildingId;
    this.demolishArmed = false;
    this.lastText = '';
    this.box.hidden = buildingId === null;
  }

  get selected(): number | null {
    return this.buildingId;
  }

  private changeWorkers(delta: number): void {
    if (this.buildingId === null || !this.state) return;
    const b = findBuilding(this.state, this.buildingId);
    if (b) this.actions.setWorkers(b.id, b.desiredWorkers + delta);
  }

  private onDemolish(): void {
    if (this.buildingId === null) return;
    if (!this.demolishArmed) {
      this.demolishArmed = true;
      this.lastText = '';
      return;
    }
    this.actions.demolish(this.buildingId);
  }

  update(state: GameState): void {
    this.state = state;
    if (this.buildingId === null) return;
    const b = findBuilding(state, this.buildingId);
    if (!b) {
      this.actions.close();
      return;
    }
    const def = BUILDINGS[b.type];
    const assigned = state.citizens.filter((c) => c.jobBuildingId === b.id);
    const lines = this.describe(state, b, assigned.map((c) => c.firstName));
    const text = JSON.stringify([b.desiredWorkers, assigned.length, b.complete, lines, b.field?.crop, b.field?.stage, this.demolishArmed]);
    if (text === this.lastText) return;
    this.lastText = text;

    this.title.textContent = `${BUILDING_ICONS[b.type]} ${t(def.nameKey)}`;
    this.status.textContent = lines.status;
    this.detail.textContent = lines.detail;

    const hasJob = !!def.job && b.complete;
    this.workersRow.hidden = !hasJob;
    if (hasJob) {
      this.workersText.textContent = t('card.workers', {
        assigned: assigned.length,
        desired: b.desiredWorkers,
        max: def.maxWorkers ?? 0,
      });
    }

    this.cropRow.hidden = !b.field || !b.complete;
    if (b.field) {
      const locked = b.field.stage !== 'fallow' || b.field.sownTiles > 0;
      for (const [crop, btn] of this.cropButtons) {
        btn.classList.toggle('active', b.field.crop === crop);
        btn.disabled = locked && b.field.crop !== crop;
      }
    }

    this.demolishBtn.hidden = !def.category;
    this.demolishBtn.textContent = this.demolishArmed
      ? t(b.complete ? 'ui.demolishConfirm' : 'ui.cancelConfirm')
      : t(b.complete ? 'ui.demolish' : 'ui.cancelConstruction');
  }

  private describe(state: GameState, b: Building, workerNames: string[]): { status: string; detail: string } {
    const def = BUILDINGS[b.type];
    if (!b.complete) {
      return {
        status: t('card.construction', { percent: Math.floor((b.buildProgress / Math.max(1, def.buildWork)) * 100) }),
        detail: t('card.constructionHint'),
      };
    }
    if (def.housing) {
      const people = occupancyByHome(state).get(b.id) ?? 0;
      const families = state.households.filter((h) => h.homeId === b.id).map((h) => h.familyName);
      return {
        status: t('card.residents', { people, capacity: def.housing.capacity }),
        detail: families.length ? t('card.families', { names: families.join(', ') }) : t('card.empty'),
      };
    }
    if (b.field) {
      const f = b.field;
      const percent = (x: number) => Math.round((x / FIELD_TILES) * 100);
      const status =
        f.stage === 'fallow'
          ? f.sownTiles > 0
            ? t('card.field.sowing', { percent: percent(f.sownTiles) })
            : t('card.field.fallow')
          : f.stage === 'growing'
            ? t('card.field.growing', { percent: percent(f.sownTiles) })
            : t('card.field.ripe', { percent: Math.round((f.harvestedTiles / Math.max(1, f.sownTiles)) * 100) });
      return { status, detail: workerNames.length ? t('card.workerNames', { names: workerNames.join(', ') }) : t('card.calendarHint') };
    }
    if (def.granaryCapacity) {
      return { status: t('card.granary', { capacity: def.granaryCapacity }), detail: '' };
    }
    if (b.type === 'town_square') {
      return { status: t('card.square', { people: state.citizens.length }), detail: '' };
    }
    return {
      status: def.job ? t(`job.${def.job}`) : '',
      detail: workerNames.length ? t('card.workerNames', { names: workerNames.join(', ') }) : t('card.noWorkers'),
    };
  }
}
