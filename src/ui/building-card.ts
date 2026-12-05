import { BUILDINGS } from '../data/buildings';
import { CROP_IDS, CROPS, type CropId } from '../data/crops';
import { ANIMAL_IDS, ANIMALS, type AnimalId } from '../data/livestock';
import { KNOWLEDGE_PER_DAY, PUPILS_PER_TEACHER, SCHOOL_MIN_AGE } from '../data/progress';
import { AGE_WORK } from '../data/population';
import { upgradeProblem, upgradeTarget } from '../sim/commands';
import { upgradeWork } from '../sim/systems/construction';
import { herdCare } from '../sim/systems/livestock';
import { ageOf } from '../sim/queries';
import { materialsText } from './build-menu';
import { JOBS } from '../data/jobs';
import { t } from '../i18n';
import { maxWorkersOf } from '../sim/placement';
import { findBuilding, occupancyByHome } from '../sim/queries';
import { storageUse } from '../sim/storage';
import { fieldTiles, landFertility } from '../sim/systems/farming';
import { homeOf, travelFactor } from '../sim/systems/logistics';
import { naturalFactor, treesAround } from '../sim/systems/nature';
import type { Building, GameState } from '../sim/state';
import { BUILDING_ICONS } from './build-menu';
import { homesServedBy } from '../sim/systems/services';
import { HEALER_PATIENTS_PER_DAY } from '../data/society';
import { TICKS_PER_DAY } from '../data/calendar';
import { button, el } from './dom';

export interface BuildingCardActions {
  setWorkers(buildingId: number, count: number): void;
  setCrop(buildingId: number, crop: CropId): void;
  demolish(buildingId: number): void;
  openTrade(): void;
  upgrade(buildingId: number): void;
  setAnimal(buildingId: number, kind: AnimalId): void;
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
  private readonly animalRow = el('div', 'card-row card-buttons');
  private readonly animalButtons = new Map<AnimalId, HTMLButtonElement>();
  private readonly upgradeBtn: HTMLButtonElement;
  private readonly detail = el('div', 'card-detail');
  private readonly demolishBtn: HTMLButtonElement;
  private readonly tradeBtn: HTMLButtonElement;
  private buildingId: number | null = null;
  private demolishArmed = false;
  private lastText = '';

  constructor(root: HTMLElement, private readonly actions: BuildingCardActions) {
    const head = el('div', 'panel-head');
    head.append(this.title, button('✕', () => actions.close(), 'btn'));

    const minus = button('−', () => this.changeWorkers(-1), 'btn btn-lg');
    const plus = button('+', () => this.changeWorkers(1), 'btn btn-lg');
    this.workersRow.append(minus, this.workersText, plus);

    for (const crop of CROP_IDS) {
      const b = button(t(`crop.${crop}`), () => this.buildingId !== null && actions.setCrop(this.buildingId, crop), 'btn');
      this.cropButtons.set(crop, b);
      this.cropRow.append(b);
    }

    for (const kind of ANIMAL_IDS) {
      const b = button(t(ANIMALS[kind].nameKey), () => this.buildingId !== null && actions.setAnimal(this.buildingId, kind), 'btn');
      this.animalButtons.set(kind, b);
      this.animalRow.append(b);
    }
    this.upgradeBtn = button('', () => this.buildingId !== null && actions.upgrade(this.buildingId), 'btn btn-ok btn-lg');
    this.demolishBtn = button(t('ui.demolish'), () => this.onDemolish(), 'btn btn-danger');
    this.tradeBtn = button(`⚖️ ${t('card.openTrade')}`, () => actions.openTrade(), 'btn btn-ok btn-lg');
    this.box.append(head, this.status, this.workersRow, this.cropRow, this.animalRow, this.detail, this.upgradeBtn, this.tradeBtn, this.demolishBtn);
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
    const tradeHere = b.type === 'trading_post' && b.complete && state.merchant !== null;
    const target = upgradeTarget(b.type);
    const upgradeIssue = target ? upgradeProblem(state, b.id) : null;
    const text = JSON.stringify([b.desiredWorkers, assigned.length, b.complete, lines, b.field?.crop, b.field?.stage, this.demolishArmed, tradeHere, b.burning, b.herd?.kind, upgradeIssue, state.progress.tier]);
    if (text === this.lastText) return;
    this.lastText = text;

    this.title.textContent = `${BUILDING_ICONS[b.type]} ${t(def.nameKey)}`;
    this.status.textContent = b.burning > 0 ? `🔥 ${t('card.burning')} ${lines.status}` : lines.status;
    this.status.classList.toggle('warn', b.burning > 0);
    this.tradeBtn.hidden = !tradeHere;
    this.detail.textContent = lines.detail;

    const hasJob = !!def.job && b.complete;
    this.workersRow.hidden = !hasJob;
    if (hasJob) {
      this.workersText.textContent = t('card.workers', {
        assigned: assigned.length,
        desired: b.desiredWorkers,
        max: maxWorkersOf(b),
      });
    }

    this.cropRow.hidden = !b.field || !b.complete;
    if (b.field) {
      const locked = b.field.stage !== 'fallow' || b.field.sownTiles > 0;
      for (const [crop, btn] of this.cropButtons) {
        const tierLocked = CROPS[crop].minTier > state.progress.tier;
        btn.hidden = tierLocked && b.field.crop !== crop;
        btn.classList.toggle('active', b.field.crop === crop);
        btn.disabled = (locked || tierLocked) && b.field.crop !== crop;
      }
    }

    // Otlak: hayvan türü (M6).
    this.animalRow.hidden = !b.herd;
    if (b.herd) for (const [kind, btn] of this.animalButtons) btn.classList.toggle('active', b.herd.kind === kind);

    // Ev yükseltme (M6): ahşap ev → taş ev.
    this.upgradeBtn.hidden = !target || !b.complete || !!b.upgrade;
    if (target) {
      const cost = BUILDINGS[target].upgrade?.cost ?? {};
      this.upgradeBtn.textContent = `⬆️ ${t('card.upgradeTo', { building: BUILDINGS[target].nameKey })} ${materialsText(cost)}`;
      this.upgradeBtn.disabled = upgradeIssue !== null;
      this.upgradeBtn.title = upgradeIssue ? t(upgradeIssue) : '';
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
      const lines = [families.length ? t('card.families', { names: families.join(', ') }) : t('card.empty')];
      if (b.upgrade) lines.push(t('card.upgrading', { building: BUILDINGS[b.upgrade.to].nameKey, percent: Math.floor((b.upgrade.progress / Math.max(1, upgradeWork(b))) * 100) }));
      else if (upgradeTarget(b.type)) {
        const issue = upgradeProblem(state, b.id);
        if (issue && issue !== 'cmd.notEnoughMaterials') lines.push(t('card.upgradeLocked', { reason: t(issue) }));
      }
      return { status: t('card.residents', { people, capacity: def.housing.capacity }), detail: lines.join('\n') };
    }
    if (b.herd) {
      const effort = state.citizens.filter((c) => c.jobBuildingId === b.id).length;
      const a = ANIMALS[b.herd.kind];
      const care = Math.round(herdCare(b, effort) * 100);
      return {
        status: t('card.herd', { count: Math.floor(b.herd.count), capacity: a.capacity, animal: a.nameKey }),
        detail: [workerNames.length ? t('card.workerNames', { names: workerNames.join(', ') }) : t('card.noWorkers'), t('card.herdCare', { percent: care }), t('card.herdHint')].join('\n'),
      };
    }
    if (b.field) {
      const f = b.field;
      const tiles = fieldTiles(b);
      const percent = (x: number) => Math.round((x / tiles) * 100);
      const status =
        f.stage === 'fallow'
          ? f.sownTiles > 0
            ? t('card.field.sowing', { percent: percent(f.sownTiles) })
            : t('card.field.fallow')
          : f.stage === 'growing'
            ? t('card.field.growing', { percent: percent(f.sownTiles) })
            : t('card.field.ripe', { percent: Math.round((f.harvestedTiles / Math.max(1, f.sownTiles)) * 100) });
      const soil = t('card.field.size', {
        w: b.w,
        h: b.h,
        fertility: Math.round(landFertility(state, b) * 100),
        condition: Math.round(f.soil * 100),
      });
      const lines = [workerNames.length ? t('card.workerNames', { names: workerNames.join(', ') }) : t('card.calendarHint'), soil];
      if (f.soil < 0.95) lines.push(t('card.field.rotation'));
      lines.push(this.travelLine(state, b));
      return { status, detail: lines.join('\n') };
    }
    const storageLines = (): string => {
      const use = storageUse(state);
      const cap = use.capacity.general + use.capacity.food + use.capacity.goods;
      const free = Math.max(0, cap - use.food - use.goods);
      return t('card.storageTotal', { food: Math.round(use.food), goods: Math.round(use.goods), free: Math.round(free) });
    };
    if (b.type === 'town_square') {
      return { status: t('card.square', { people: state.citizens.length }), detail: storageLines() };
    }
    if (def.storage) {
      return {
        status: t('card.storage', { capacity: def.storage.capacity, kind: t(`card.storageKind.${def.storage.kind}`) }),
        detail: storageLines(),
      };
    }
    const service = this.serviceLines(state, b, workerNames.length);
    if (service) return service;
    const lines = [workerNames.length ? t('card.workerNames', { names: workerNames.join(', ') }) : t('card.noWorkers')];
    if (b.type === 'brewery' && workerNames.length === 0) lines.push(t('card.tavernNoBeer'));
    const source = def.job ? JOBS[def.job].source : undefined;
    if (source === 'forest') {
      const trees = treesAround(state, b);
      lines.push(trees > 0 ? t('card.trees', { trees }) : t('card.noTrees'));
    } else if (source === 'wild') {
      lines.push(t('card.wildFood', { percent: Math.round(naturalFactor(state, b) * 100) }));
    } else if (source === 'game' || source === 'fish') {
      lines.push(t('card.wildlife', { percent: Math.round(b.stock * 100) }));
    } else if (def.job === 'forester') {
      lines.push(t('card.saplings', { count: Object.keys(state.trees.planted).length }));
    } else if (b.type === 'orchard') {
      lines.push(t('card.orchard', { percent: Math.round(b.stock * 100) }));
    }
    if (def.job) lines.push(this.travelLine(state, b));
    return { status: def.job ? t(`job.${def.job}`) : '', detail: lines.join('\n') };
  }

  /** Hizmet binaları (M5): kapsadığı ev sayısı, eksikler. */
  private serviceLines(state: GameState, b: Building, workers: number): { status: string; detail: string } | null {
    const def = BUILDINGS[b.type];
    const homes = homesServedBy(state, b);
    const job = def.job ? t(`job.${def.job}`) : '';
    const names = state.citizens.filter((c) => c.jobBuildingId === b.id).map((c) => c.firstName).join(', ');
    const who = workers ? t('card.workerNames', { names }) : t('card.noWorkers');
    switch (b.type) {
      case 'well':
        return { status: '', detail: t('card.wellCover', { homes }) };
      case 'cemetery':
        return { status: '', detail: t('card.cemetery') };
      case 'chapel':
      case 'church':
        return {
          status: job,
          detail: [who, workers ? t('card.chapelCover', { homes }) : t('card.chapelNoPriest'), t('card.knowledge', { rate: ((KNOWLEDGE_PER_DAY[b.type] ?? 0) * 360).toFixed(0) })].join('\n'),
        };
      case 'monastery':
        return { status: job, detail: [who, t('card.knowledge', { rate: ((KNOWLEDGE_PER_DAY.monastery ?? 0) * 360).toFixed(0) })].join('\n') };
      case 'school': {
        const pupils = state.citizens.filter((c) => !c.educated && ageOf(state, c) >= SCHOOL_MIN_AGE && ageOf(state, c) < AGE_WORK).length;
        const educated = state.citizens.filter((c) => c.educated).length;
        return {
          status: job,
          detail: [who, t('card.school', { homes, seats: workers * PUPILS_PER_TEACHER, pupils, educated }), t('card.knowledge', { rate: ((KNOWLEDGE_PER_DAY.school ?? 0) * 360).toFixed(0) })].join('\n'),
        };
      }
      case 'market':
        return { status: job, detail: [who, t('card.marketCover', { homes })].join('\n') };
      case 'bathhouse':
        return { status: job, detail: [who, t('card.bathCover', { homes })].join('\n') };
      case 'builder_hut': {
        const sites = state.buildings.filter((x) => !x.complete || x.upgrade).length;
        return { status: job, detail: [who, t('card.builders', { sites })].join('\n') };
      }
      case 'tavern':
        return {
          status: job,
          detail: [who, state.resources.beer >= 1 ? t('card.tavernCover', { homes }) : t('card.tavernNoBeer')].join('\n'),
        };
      case 'healer_hut': {
        const sick = state.citizens.filter((c) => c.illness).length;
        const capacity = workers * HEALER_PATIENTS_PER_DAY;
        return { status: job, detail: [who, t('card.healer', { sick, capacity, herbs: Math.floor(state.resources.herbs) })].join('\n') };
      }
      case 'trading_post': {
        const m = state.merchant;
        const days = m ? Math.max(0, Math.ceil((m.leavesTick - state.tick) / TICKS_PER_DAY)) : 0;
        return {
          status: '',
          detail: m ? [t('card.merchantHere', { kind: `merchant.${m.kind}`, days }), ...(m.plague ? [t('trade.sick')] : [])].join('\n') : t('trade.waiting'),
        };
      }
      default:
        return null;
    }
  }

  /** İşçilerin ortalama yürüme verimi (işçi yoksa meydandan gelen biri için). */
  private travelLine(state: GameState, b: Building): string {
    const workers = state.citizens.filter((c) => c.jobBuildingId === b.id);
    const byId = new Map(state.buildings.map((x) => [x.id, x]));
    const factors = workers.length ? workers.map((c) => travelFactor(state, homeOf(state, c, byId), b)) : [travelFactor(state, null, b)];
    const avg = factors.reduce((s, x) => s + x, 0) / factors.length;
    return avg <= 0 ? t('card.unreachable') : t('card.travel', { percent: Math.round(avg * 100) });
  }
}
