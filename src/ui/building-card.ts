import { BUILDINGS } from '../data/buildings';
import { CROP_IDS, CROPS, type CropId } from '../data/crops';
import { ANIMAL_IDS, ANIMALS, type AnimalId } from '../data/livestock';
import { KNOWLEDGE_PER_DAY, PUPILS_PER_TEACHER, SCHOOL_DAYS_TO_GRADUATE, SCHOOL_MIN_AGE, SCHOOL_TERM_MONTHS, SCHOOL_TERM_START } from '../data/progress';
import { AGE_WORK } from '../data/population';
import { upgradeProblem, upgradeTarget } from '../sim/commands';
import { isFood, type MaterialId, type ResourceId } from '../data/resources';
import { FOOD_ICONS } from './economy-panel';
import { HAULER, PRESENCE_FULL } from '../data/agents';
import { MATERIAL_ICONS } from './build-menu';
import { deliveredFraction, siteCost, siteDelivered, upgradeWork } from '../sim/systems/construction';
import { herdCare, herdSize, isAdult } from '../sim/systems/livestock';
import { ageOf } from '../sim/queries';
import { materialsText } from './build-menu';
import { JOBS } from '../data/jobs';
import { t } from '../i18n';
import { buildingDistance, buildingRect, maxWorkersOf } from '../sim/placement';
import { reputation } from '../sim/trade';
import { findBuilding, occupancyByHome } from '../sim/queries';
import { invUnits, storageUse } from '../sim/storage';
import { fieldTiles, landFertility } from '../sim/systems/farming';
import { homeOf, travelFactor } from '../sim/systems/logistics';
import { depositKind, depositLeft } from '../sim/deposits';
import { treesAround } from '../sim/systems/nature';
import { wildAround } from '../sim/wild';
import { animalsNear, fishNear } from '../sim/wildlife';
import { WILDLIFE, type WildAnimal } from '../data/wildlife';
import { WILD_GATHER_RADIUS } from '../data/wild';
import type { Building, Citizen, GameState } from '../sim/state';
import type { BuildingType } from '../data/buildings';
import { citizenJobText, householdHeadName } from './village-panel';
import { commuteOf } from '../sim/systems/workforce';
import { efficiency, workerCandidates } from '../sim/systems/workforce';
import { dateFromTick } from '../sim/calendar';

/** Kartın dokunulabilir kısmı kaç tick'te bir yenilenir. */
const EXTRA_REFRESH_TICKS = 10;
/** İşçi seçiminde gösterilen aday sayısı (eve en yakın olanlar). */
const CHOOSER_ROWS = 15;
import { BUILDING_ICONS } from './build-menu';
import { dailyServices, homesServedBy } from '../sim/systems/services';
import { HEALER_PATIENTS_PER_DAY } from '../data/society';
import { MONTHS, TICKS_PER_DAY } from '../data/calendar';
import { button, el } from './dom';

export interface BuildingCardActions {
  setWorkers(buildingId: number, count: number): void;
  setCrop(buildingId: number, crop: CropId): void;
  demolish(buildingId: number): void;
  openTrade(): void;
  upgrade(buildingId: number): void;
  setAnimal(buildingId: number, kind: AnimalId): void;
  /** Köylü kartını açar (köy paneli). */
  showCitizen(citizenId: number): void;
  /** Belirli köylüyü bu binaya işçi yapar (M11 aşama 6). */
  assignCitizen(citizenId: number, buildingId: number): void;
  /** Köylüyü işinden çıkarır. */
  releaseCitizen(citizenId: number): void;
  /** Rehberde bu binanın sayfasını açar. */
  openGuide(type: BuildingType): void;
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
  /** Dokunulabilir listeler: oturanlar, işçiler, işçi seçimi, üretim geçmişi (M11 aşama 6). */
  private readonly extra = el('div', 'card-extra');
  private extraKey = '';
  private extraTick = -1;
  private chooserOpen = false;
  private readonly demolishBtn: HTMLButtonElement;
  private readonly tradeBtn: HTMLButtonElement;
  private readonly routesBtn: HTMLButtonElement;
  private buildingId: number | null = null;
  /** "Ev yolları" açık mı (M11 aşama 3; harita katmanını app çizer). */
  routesOn = false;
  private demolishArmed = false;
  private lastText = '';

  constructor(root: HTMLElement, private readonly actions: BuildingCardActions) {
    const head = el('div', 'panel-head');
    const guide = button('📖', () => {
      const b = this.state && this.buildingId !== null ? findBuilding(this.state, this.buildingId) : undefined;
      if (b) actions.openGuide(b.type);
    }, 'btn', t('card.guide'));
    // Rehber düğmesi çarpının hemen yanında.
    const headButtons = el('div', 'card-head-buttons');
    headButtons.append(guide, button('✕', () => actions.close(), 'btn'));
    head.append(this.title, headButtons);
    // Telefonda alt çekmece: tutamaç ya da başlık aşağı çekilince kart küçülür, sonra kapanır.
    const top = el('div', 'sheet-top');
    const handle = el('div', 'sheet-handle');
    handle.title = t('card.sheetHandle');
    top.append(handle, head);
    this.attachSheetDrag(top, handle);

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
    this.routesBtn = button(`🏠 ${t('card.routes')}`, () => {
      this.routesOn = !this.routesOn;
      this.lastText = '';
    }, 'btn');
    this.box.append(top, this.status, this.workersRow, this.routesBtn, this.cropRow, this.animalRow, this.detail, this.extra, this.upgradeBtn, this.tradeBtn, this.demolishBtn);
    this.box.hidden = true;
    root.append(this.box);
  }

  private state: GameState | null = null;

  show(buildingId: number | null): void {
    this.buildingId = buildingId;
    this.demolishArmed = false;
    this.routesOn = false;
    this.chooserOpen = false;
    this.lastText = '';
    this.extraKey = '';
    this.box.hidden = buildingId === null;
    this.setCollapsed(false);
    this.box.scrollTop = 0;
  }

  private setCollapsed(on: boolean): void {
    this.box.classList.toggle('collapsed', on);
  }

  /** Aşağı çek: küçült, küçükken kapat. Yukarı çek: aç. Tutamaca dokunmak değiştirir. */
  private attachSheetDrag(top: HTMLElement, handle: HTMLElement): void {
    let startY: number | null = null;
    const end = (dy: number, onHandle: boolean) => {
      startY = null;
      this.box.style.transform = '';
      const collapsed = this.box.classList.contains('collapsed');
      if (dy > 40) {
        if (collapsed) this.actions.close();
        else this.setCollapsed(true);
      } else if (dy < -30) this.setCollapsed(false);
      else if (onHandle && Math.abs(dy) < 6) this.setCollapsed(!collapsed);
    };
    top.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button') || getComputedStyle(handle).display === 'none') return;
      startY = e.clientY;
      try {
        top.setPointerCapture(e.pointerId);
      } catch {
        // yapay (betikle üretilmiş) olaylarda yakalama yapılamaz
      }
    });
    top.addEventListener('pointermove', (e) => {
      if (startY !== null) this.box.style.transform = `translateY(${Math.max(0, e.clientY - startY)}px)`;
    });
    top.addEventListener('pointerup', (e) => {
      if (startY !== null) end(e.clientY - startY, e.target === handle);
    });
    top.addEventListener('pointercancel', () => {
      if (startY !== null) end(0, false);
    });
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
    // M11 aşama 3: her işçinin evine uzaklığı (karo).
    const distances = assigned.map((c) => commuteOf(state, c));
    // İşçi adları artık kartın altında dokunulabilir liste olarak durur (M11 aşama 6).
    const names = assigned.map((c) => c.firstName);
    this.updateExtra(state, b, assigned);
    const lines = this.describe(state, b, names);
    const merchantHere = state.merchant !== null;
    // Otlak kartında da: hayvanlar tüccardan alınır.
    const tradeHere = (b.type === 'trading_post' && b.complete) || (b.type === 'pasture' && b.complete && merchantHere);
    const target = upgradeTarget(b.type);
    const upgradeIssue = target ? upgradeProblem(state, b.id) : null;
    const text = JSON.stringify([b.desiredWorkers, assigned.length, b.complete, lines, b.field?.crop, b.field?.stage, this.demolishArmed, tradeHere, merchantHere, b.burning, b.herd?.kind, b.herd?.animals?.length, upgradeIssue, state.progress.tier, this.routesOn]);
    if (text === this.lastText) return;
    this.lastText = text;

    this.title.textContent = `${BUILDING_ICONS[b.type]} ${t(def.nameKey)}`;
    this.status.textContent = b.burning > 0 ? `🔥 ${t('card.burning')} ${lines.status}` : lines.status;
    this.status.classList.toggle('warn', b.burning > 0);
    this.tradeBtn.hidden = !tradeHere;
    this.tradeBtn.textContent = `⚖️ ${t(merchantHere ? 'card.openTrade' : 'card.openTradePanel')}`;
    const known = distances.filter((d): d is number => d !== null);
    const avg = known.length ? t('card.commuteAvg', { d: Math.round(known.reduce((a, d) => a + d, 0) / known.length) }) : '';
    this.detail.textContent = [...lines.detail.split('\n'), avg].filter(Boolean).join('\n');

    const hasJob = !!def.job && b.complete;
    this.workersRow.hidden = !hasJob;
    this.routesBtn.hidden = !hasJob || assigned.length === 0;
    this.routesBtn.classList.toggle('active', this.routesOn);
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
    // Tür yalnızca boş otlakta değişir (hayvanlar tek tek yaşar).
    if (b.herd) for (const [kind, btn] of this.animalButtons) {
      btn.classList.toggle('active', b.herd.kind === kind);
      btn.disabled = herdSize(b) > 0 && b.herd.kind !== kind;
    }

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

  /**
   * Kartın dokunulabilir kısmı (M11 aşama 6): evde oturanlar, işçiler (köylü kartı, işten
   * çıkarma), işçi seçimi, verim ve son 12 ayın üretimi. Birkaç tick'te bir ve yalnızca
   * içerik değişince kurulur (dokunuş kaçmasın).
   */
  private updateExtra(state: GameState, b: Building, assigned: Citizen[]): void {
    const tickStep = Math.floor(state.tick / EXTRA_REFRESH_TICKS);
    if (tickStep === this.extraTick && this.extraKey) return;
    this.extraTick = tickStep;
    const def = BUILDINGS[b.type];
    const residents = def.housing && b.complete ? this.residentsOf(state, b) : [];
    const hasJob = !!def.job && b.complete;
    const candidates = hasJob && this.chooserOpen ? workerCandidates(state, b).slice(0, CHOOSER_ROWS) : [];
    const pupils = b.type === 'school' && b.complete ? this.pupilsOf(state, b) : null;
    // Evi hiçbir okulun yarıçapında olmayan çocuk okula gidemez; listede nedeni yazar.
    const covered = pupils ? dailyServices(state, null).school : null;
    const log = b.madeLog ?? [];
    const eff = assigned.length ? assigned.reduce((s, c) => s + efficiency(state, c), 0) / assigned.length : null;
    const key = JSON.stringify([
      b.id,
      residents.map((c) => [c.id, c.jobBuildingId, Math.floor(ageOf(state, c))]),
      pupils?.map((c) => [c.id, Math.floor(ageOf(state, c)), c.schooling, !!c.inSchool, covered!.has(homeOf(state, c)?.id ?? -1)]),
      hasJob && assigned.map((c) => [c.id, c.pinned, commuteOf(state, c)]),
      this.chooserOpen,
      candidates.map((x) => [x.citizen.id, x.citizen.jobBuildingId, x.distance]),
      log.length,
      log[log.length - 1],
      eff === null ? null : Math.round(eff * 100),
      maxWorkersOf(b),
    ]);
    if (key === this.extraKey) return;
    this.extraKey = key;
    const parts: HTMLElement[] = [];
    const person = (c: Citizen, meta: string, onTap: () => void, cls = 'card-person'): HTMLElement => {
      const row = button('', onTap, cls);
      row.append(el('span', 'citizen-gender', c.gender === 'M' ? '♂' : '♀'), el('span', 'citizen-name', `${c.firstName} ${c.familyName}`), el('span', 'citizen-meta', meta));
      return row;
    };

    if (residents.length) {
      parts.push(el('div', 'card-sub', t('card.residentsList', { n: residents.length })));
      for (const c of residents) parts.push(person(c, `${Math.floor(ageOf(state, c))} · ${citizenJobText(state, c)}`, () => this.actions.showCitizen(c.id)));
    }

    if (pupils) {
      parts.push(el('div', 'card-sub', t('card.pupilList', { n: pupils.length })));
      if (pupils.length === 0) parts.push(el('div', 'card-hint', t('card.pupilNone')));
      const holiday = !SCHOOL_TERM_MONTHS.includes(dateFromTick(state.tick).month);
      for (const c of pupils) {
        const meta = t('card.pupil', { age: Math.floor(ageOf(state, c)), days: c.schooling, total: SCHOOL_DAYS_TO_GRADUATE });
        const status = c.inSchool ? t('card.pupilToday') : holiday ? t('card.pupilHoliday', { month: t(MONTHS[SCHOOL_TERM_START]!.nameKey) }) : !covered!.has(homeOf(state, c)?.id ?? -1) ? t('card.pupilFar') : t('card.pupilNoSeat');
        parts.push(person(c, `${meta} · ${status}`, () => this.actions.showCitizen(c.id)));
      }
    }

    if (hasJob) {
      if (assigned.length) {
        parts.push(el('div', 'card-sub', t('card.workerList')));
        for (const c of assigned) {
          const d = commuteOf(state, c);
          const line = el('div', 'card-person-line');
          line.append(
            person(c, `${c.pinned ? '📌 ' : ''}${d !== null ? t('card.tiles', { d: Math.round(d) }) : t('citizen.homeless')}`, () => this.actions.showCitizen(c.id)),
            button('✕', () => this.actions.releaseCitizen(c.id), 'btn card-release', t('card.release')),
          );
          parts.push(line);
        }
      }
      const pick = button(this.chooserOpen ? t('card.chooseClose') : `👤 ${t('card.choose')}`, () => {
        this.chooserOpen = !this.chooserOpen;
        this.extraKey = '';
        this.extraTick = -1;
      }, `btn${this.chooserOpen ? ' active' : ''}`);
      pick.disabled = !this.chooserOpen && assigned.length >= maxWorkersOf(b) && assigned.every((c) => c.pinned);
      parts.push(pick);
      if (this.chooserOpen) {
        parts.push(el('div', 'card-hint', t('card.chooseHint')));
        if (candidates.length === 0) parts.push(el('div', 'card-hint', t('card.chooseNone')));
        for (const x of candidates) {
          const c = x.citizen;
          const meta = `${citizenJobText(state, c)} · ${x.distance !== null ? t('card.tiles', { d: Math.round(x.distance) }) : t('citizen.homeless')}`;
          parts.push(person(c, meta, () => this.actions.assignCitizen(c.id, b.id), 'card-person pick'));
        }
      }
      if (eff !== null) parts.push(el('div', 'card-line', t('card.efficiency', { percent: Math.round(eff * 100) })));
    }

    // Son 12 ayın üretimi: ay başına toplam birim çubuk olarak, altında mal toplamları.
    if (log.some((m) => Object.keys(m).length > 0)) {
      parts.push(el('div', 'card-sub', t('card.madeTitle', { months: log.length })));
      const totals: Partial<Record<ResourceId, number>> = {};
      const sums = log.map((m) => {
        let s = 0;
        for (const k in m) {
          const v = m[k as ResourceId] ?? 0;
          s += v;
          totals[k as ResourceId] = (totals[k as ResourceId] ?? 0) + v;
        }
        return s;
      });
      const top = Math.max(1, ...sums);
      const chart = el('div', 'made-chart');
      const now = dateFromTick(state.tick).month;
      sums.forEach((s, i) => {
        const col = el('div', 'made-col');
        const bar = el('div', 'made-bar');
        bar.style.height = `${Math.round((s / top) * 100)}%`;
        const month = (now - (sums.length - i) + 12 * 4) % 12;
        col.title = `${t(MONTHS[month]!.nameKey)}: ${Math.round(s)}`;
        col.append(bar, el('span', 'made-label', t(MONTHS[month]!.nameKey).slice(0, 3)));
        chart.append(col);
      });
      parts.push(chart, el('div', 'card-line', t('card.madeTotal', { list: invText(totals) })));
    }
    this.extra.replaceChildren(...parts);
    this.extra.hidden = parts.length === 0;
  }

  /** Okul çağındaki ve en yakın okulu bu olan çocuklar. */
  private pupilsOf(state: GameState, school: Building): Citizen[] {
    const schools = state.buildings.filter((x) => x.type === 'school' && x.complete);
    const nearest = (c: Citizen): number | undefined => {
      const home = homeOf(state, c);
      if (!home || schools.length < 2) return school.id;
      return schools.reduce((a, x) => (buildingDistance(home, x) < buildingDistance(home, a) ? x : a)).id;
    };
    return state.citizens
      .filter((c) => {
        const age = ageOf(state, c);
        return age >= SCHOOL_MIN_AGE && age < AGE_WORK && nearest(c) === school.id;
      })
      .sort((x, y) => x.birthTick - y.birthTick);
  }

  /** Evde oturanlar: hane hane, büyükten küçüğe. */
  private residentsOf(state: GameState, b: Building): Citizen[] {
    const homes = new Set(state.households.filter((h) => h.homeId === b.id).map((h) => h.id));
    return state.citizens.filter((c) => c.householdId !== null && homes.has(c.householdId)).sort((x, y) => (x.householdId! - y.householdId!) || x.birthTick - y.birthTick);
  }

  /** Şantiyeye gelen malzeme: "Gelen malzeme: 🪵12/20 🪨0/6 · 1 yük yolda". */
  private siteMaterials(state: GameState, b: Building): string {
    const cost = siteCost(b);
    const got = siteDelivered(b);
    const parts = (Object.keys(cost) as MaterialId[]).map((k) => `${MATERIAL_ICONS[k]}${Math.floor(got[k] ?? 0)}/${cost[k]}`);
    if (parts.length === 0) return '';
    const loads = state.citizens.filter((c) => c.agent?.load?.to === b.id).length;
    const text = t('card.siteMaterials', { list: parts.join(' ') });
    return loads > 0 ? `${text} · ${t('card.loadsOnWay', { n: loads })}` : deliveredFraction(b) < 1 ? `${text} · ${t('card.waitingCarriers')}` : text;
  }

  private describe(state: GameState, b: Building, workerNames: string[]): { status: string; detail: string } {
    const def = BUILDINGS[b.type];
    if (!b.complete) {
      return {
        status: t('card.construction', { percent: Math.floor((b.buildProgress / Math.max(1, def.buildWork)) * 100) }),
        detail: [this.siteMaterials(state, b), t('card.constructionHint')].filter(Boolean).join('\n'),
      };
    }
    if (def.housing) {
      const people = occupancyByHome(state).get(b.id) ?? 0;
      const homeFamilies = state.households.filter((h) => h.homeId === b.id);
      const families = homeFamilies.map((h) => householdHeadName(state, h));
      const lines = [families.length ? t('card.families', { names: families.join(', ') }) : t('card.empty')];
      // M9 aşama 4: ailelerin kileri.
      for (const h of homeFamilies) {
        const list = invText(h.pantry);
        const family = householdHeadName(state, h);
        lines.push(list ? t('card.pantry', { family, list }) : t('card.pantryEmpty', { family }));
      }
      if (b.upgrade) {
        lines.push(t('card.upgrading', { building: BUILDINGS[b.upgrade.to].nameKey, percent: Math.floor((b.upgrade.progress / Math.max(1, upgradeWork(b))) * 100) }));
        const m = this.siteMaterials(state, b);
        if (m) lines.push(m);
      }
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
      const herd = b.herd.animals ?? [];
      if (herd.length === 0) {
        return {
          status: t('card.herdEmpty', { animal: a.nameKey }),
          detail: t(state.merchant ? 'card.herdBuyNow' : 'card.herdBuy'),
        };
      }
      const young = herd.filter((x) => !isAdult(state, b.herd!.kind, x)).length;
      const females = herd.filter((x) => x.female).length;
      const males = herd.length - females;
      const lines = [
        t('card.herdMix', { young, females, males }),
        ...(herd.some((x) => !x.female && isAdult(state, b.herd!.kind, x)) ? [] : [t('card.herdNoMale')]),
        workerNames.length ? '' : t('card.noWorkers'),
        t('card.herdCare', { percent: care }),
        t('card.herdHint'),
      ];
      return {
        status: t('card.herd', { count: herd.length, capacity: a.capacity, animal: a.nameKey }),
        detail: lines.filter(Boolean).join('\n'),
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
        tiles,
        fertility: Math.round(landFertility(state, b) * 100),
        condition: Math.round(f.soil * 100),
      });
      const lines = [workerNames.length ? '' : t('card.calendarHint'), soil];
      if (f.soil < 0.95) lines.push(t('card.field.rotation'));
      lines.push(this.travelLine(state, b));
      return { status, detail: lines.filter(Boolean).join('\n') };
    }
    const storageLines = (): string => {
      const use = storageUse(state);
      const cap = use.capacity.general + use.capacity.food + use.capacity.goods;
      const free = Math.max(0, cap - use.food - use.goods);
      return t('card.storageTotal', { food: Math.round(use.food), goods: Math.round(use.goods), free: Math.round(free) });
    };
    // M9 aşama 3: her deponun kendi envanteri.
    const hereLine = (): string => {
      const here = invUnits(b.inv);
      const cap = def.storage?.capacity ?? 1;
      return here >= 0.5 ? t('card.storeHere', { list: invText(b.inv), percent: Math.round((here / cap) * 100) }) : t('card.storeEmpty');
    };
    // M11: depocular (hizmet alanındaki atölyelere girdi getirir, yığınları toplar).
    const haulerLine = (): string =>
      workerNames.length ? t('card.haulersArea', { radius: HAULER.radius }) : t('card.noHaulers', { radius: HAULER.radius });
    if (b.type === 'town_square') {
      return { status: t('card.square', { people: state.citizens.length }), detail: [hereLine(), haulerLine(), storageLines()].join('\n') };
    }
    if (def.storage) {
      const kind = def.storage.only ? 'grain' : def.storage.kind;
      return {
        status: t('card.storage', { capacity: def.storage.capacity, kind: t(`card.storageKind.${kind}`) }),
        detail: [hereLine(), haulerLine(), storageLines()].join('\n'),
      };
    }
    const service = this.serviceLines(state, b, workerNames.length);
    if (service) return service;
    const lines = [workerNames.length ? '' : t('card.noWorkers')];
    if (b.type === 'brewery' && workerNames.length === 0) lines.push(t('card.tavernNoBeer'));
    const source = def.job ? JOBS[def.job].source : undefined;
    if (source === 'forest') {
      const trees = treesAround(state, b);
      lines.push(trees > 0 ? t('card.trees', { trees }) : t('card.noTrees'));
    } else if (source === 'wild') {
      // M10 aşama 2: çevredeki olgun böğürtlen, elma ve mantar.
      const r = buildingRect(b);
      const ripe = wildAround(state, r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2), WILD_GATHER_RADIUS, ['berry', 'apple', 'mushroom']);
      lines.push(ripe >= 1 ? t('card.wildFood', { amount: Math.round(ripe) }) : t('card.wildFoodNone'));
    } else if (source === 'game') {
      // M10 aşama 3: yakındaki sürüler.
      const r = buildingRect(b);
      const near = animalsNear(state, r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2));
      const list = (Object.keys(near) as WildAnimal[]).map((k) => `${t(WILDLIFE[k].nameKey)} ${Math.round(near[k] ?? 0)}`).join(', ');
      lines.push(list ? t('card.herdsNear', { list }) : t('card.noHerds'));
    } else if (source === 'fish') {
      const r = buildingRect(b);
      const fish = fishNear(state, r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2)).reduce((n, s) => n + s.n, 0);
      lines.push(fish >= 1 ? t('card.fishNear', { amount: Math.round(fish) }) : t('card.noFish'));
    } else if (source === 'stone' || source === 'ore') {
      // M11 aşama 3: yatakta kalan taş / cevher.
      const kind = depositKind(b.type);
      const left = kind ? Math.floor(depositLeft(state, buildingRect(b), kind)) : 0;
      lines.push(left >= 1 ? t(source === 'stone' ? 'card.depositStone' : 'card.depositOre', { amount: left }) : t('card.depositEmpty'));
    } else if (def.job === 'forester') {
      lines.push(t('card.saplings', { count: Object.keys(state.trees.planted).length }));
    } else if (b.type === 'orchard') {
      lines.push(t('card.orchard', { percent: Math.round(b.stock * 100) }));
    }
    // M9 aşama 3: atölyedeki girdi ve taşınmayı bekleyen ürün.
    if (invUnits(b.input) >= 0.5) lines.push(t('card.inputHere', { list: invText(b.input) }));
    if (invUnits(b.pile) >= 0.5) lines.push(t('card.pileHere', { list: invText(b.pile) }));
    if (def.job) lines.push(this.travelLine(state, b));
    return { status: def.job ? t(`job.${def.job}`) : '', detail: lines.filter(Boolean).join('\n') };
  }

  /** Hizmet binaları (M5): kapsadığı ev sayısı, eksikler. */
  private serviceLines(state: GameState, b: Building, workers: number): { status: string; detail: string } | null {
    const def = BUILDINGS[b.type];
    const homes = homesServedBy(state, b);
    const job = def.job ? t(`job.${def.job}`) : '';
    const who = workers ? '' : t('card.noWorkers');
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
        const pupils = state.citizens.filter((c) => ageOf(state, c) >= SCHOOL_MIN_AGE && ageOf(state, c) < AGE_WORK).length;
        const educated = state.citizens.filter((c) => c.educated).length;
        return {
          status: job,
          detail: [who, t('card.school', { homes, seats: workers * PUPILS_PER_TEACHER, pupils, educated }), t('card.knowledge', { rate: ((KNOWLEDGE_PER_DAY.school ?? 0) * 360).toFixed(0) })].join('\n'),
        };
      }
      case 'market':
        return { status: job, detail: [who, t('card.marketCover', { homes }), invText(b.stall) ? t('card.stall', { list: invText(b.stall) }) : t('card.stallEmpty')].join('\n') };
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
          detail: [
            ...(m ? [t('card.merchantHere', { kind: `merchant.${m.kind}`, days }), ...(m.plague ? [t('trade.sick')] : [])] : [t('trade.waiting')]),
            t('card.reputation', { rep: Math.round(reputation(state)) }),
          ].join('\n'),
        };
      }
      default:
        return null;
    }
  }

  /**
   * İşçilerin zamanının ne kadarı iş başında geçiyor (M9 aşama 3; kalanı yol, taşıma,
   * dinlenme). Ulaşılamayan iş yeri ayrıca uyarılır.
   */
  private travelLine(state: GameState, b: Building): string {
    const workers = state.citizens.filter((c) => c.jobBuildingId === b.id);
    if (travelFactor(state, workers.length ? homeOf(state, workers[0]!) : null, b) <= 0) return t('card.unreachable');
    if (workers.length === 0 || b.duty === undefined) return '';
    const staff = workers.reduce((n, c) => n + (c.agent?.eff ?? 1), 0);
    const share = Math.min(1, (b.duty * PRESENCE_FULL) / Math.max(1e-6, staff));
    return t('card.presence', { percent: Math.round(share * 100) });
  }
}

/** Bir envanterin en çok bulunan kalemleri: "🌾120 🪵40". */
function invText(inv: Partial<Record<ResourceId, number>> | undefined): string {
  if (!inv) return '';
  return (Object.entries(inv) as [ResourceId, number][])
    .filter(([, n]) => n >= 0.5)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([k, n]) => `${isFood(k) ? FOOD_ICONS[k] : MATERIAL_ICONS[k]}${Math.floor(n)}`)
    .join(' ');
}
