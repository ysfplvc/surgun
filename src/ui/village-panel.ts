import { BUILDINGS } from '../data/buildings';
import { AGE_ADULT, AGE_CHILD, AGE_ELDER, AGE_RETIRE, AGE_WORK } from '../data/population';
import { t } from '../i18n';
import { ageOf, findBuilding, findCitizen, housingCapacity } from '../sim/queries';
import { DEATH_CAUSES, type Citizen, type GameState } from '../sim/state';
import { agePyramid, type PyramidBand } from './chart';
import { averageHappiness, happinessContext, happinessFactors } from '../sim/systems/happiness';
import { dailyServices } from '../sim/systems/services';
import { button, el } from './dom';
import { Panel, section, statRow } from './panel';

export interface VillagePanelActions {
  /** Kamerayı karoya kaydırır. */
  focusTile(x: number, y: number): void;
  /** Haritada görünen köylünün şu anki işi (görselden). */
  activity(id: number): { key: string; place?: string } | null;
  /** Seçili köylü değişti (haritadaki halka). */
  selectCitizen(id: number | null): void;
  /** Kamera köylüyü izlesin. */
  follow(id: number): void;
  close(): void;
}

const BAND_YEARS = 5;
const TOP_BAND = 75;

export function lifeStage(age: number): string {
  if (age < AGE_CHILD) return 'citizen.stage.baby';
  if (age < AGE_WORK) return 'citizen.stage.child';
  if (age < AGE_ADULT) return 'citizen.stage.apprentice';
  if (age < AGE_ELDER) return 'citizen.stage.adult';
  if (age < AGE_RETIRE) return 'citizen.stage.elder';
  return 'citizen.stage.retired';
}

/**
 * Köy paneli (GDD 5, 18): özet, yaş piramidi, köylü listesi ve köylü kartı
 * (kişisel bilgi, aile, iş, sağlık, eşyalar).
 */
export class VillagePanel extends Panel {
  private readonly overview = el('div');
  private readonly listBox = el('div', 'citizen-list');
  private readonly detail = el('div', 'citizen-detail');
  private readonly search = el('input', 'search-input');
  private readonly listHead = section(t('village.citizens'));
  private selected: number | null = null;
  private query = '';

  constructor(root: HTMLElement, private readonly actions: VillagePanelActions) {
    super(root, t('village.title'), () => actions.close());
    this.search.type = 'search';
    this.search.placeholder = t('village.search');
    this.search.addEventListener('input', () => {
      this.query = this.search.value.trim().toLocaleLowerCase('tr-TR');
      this.invalidate();
    });
    // Arama kutusuna yazarken oyun kısayolları çalışmasın.
    this.search.addEventListener('keydown', (e) => e.stopPropagation());
    this.body.append(this.overview, this.listHead, this.search, this.listBox, this.detail);
    this.detail.hidden = true;
  }

  /** Köylü kartını açar (ör. başka bir panelden). */
  showCitizen(id: number | null): void {
    this.selected = id;
    this.actions.selectCitizen(id);
    this.invalidate();
    this.body.scrollTop = 0;
  }

  protected override key(state: GameState): string {
    // Kart açıkken günde bir; listedeyken yalnızca liste değişince (düğmeler
    // dokunma sırasında yeniden kurulmasın).
    if (this.selected !== null) return `${super.key(state)}|${this.selected}|${this.activityText(this.selected)}`;
    const sig = state.citizens.map((c) => `${c.id}:${Math.floor(ageOf(state, c))}:${c.jobBuildingId ?? ''}:${c.householdId}`).join(',');
    return `list|${this.query}|${sig}|${state.households.length}|${state.stats.births}`;
  }

  protected render(state: GameState): void {
    const c = this.selected !== null ? findCitizen(state, this.selected) : undefined;
    if (this.selected !== null && !c) this.selected = null;
    const inDetail = !!c;
    this.overview.hidden = inDetail;
    this.listBox.hidden = inDetail;
    this.search.hidden = inDetail;
    this.listHead.hidden = inDetail;
    this.detail.hidden = !inDetail;
    if (c) this.renderDetail(state, c);
    else {
      this.renderOverview(state);
      this.renderList(state);
    }
  }

  private renderOverview(state: GameState): void {
    const homeless = state.households.filter((h) => h.homeId === null).length;
    const yearStart = state.history.yearly[state.history.yearly.length - 1];
    const deathsNow = DEATH_CAUSES.reduce((s, k) => s + state.stats.deaths[k], 0);
    const births = state.stats.births - (yearStart?.births ?? 0);
    const deaths = deathsNow - (yearStart?.deaths ?? 0);
    const health = state.citizens.length ? state.citizens.reduce((s, x) => s + x.health, 0) / state.citizens.length : 0;
    const grid = el('div', 'stat-grid');
    grid.append(
      statRow(t('village.people'), String(state.citizens.length)),
      statRow(t('village.families'), String(state.households.length)),
      statRow(t('village.housing'), t('village.housingValue', { people: state.citizens.length, capacity: housingCapacity(state) })),
      statRow(t('village.homeless'), String(homeless), homeless > 0 ? 'warn' : ''),
      statRow(t('village.thisYear'), t('village.thisYearValue', { births, deaths })),
      statRow(
        t('village.lifespan'),
        state.stats.adultDeaths > 0
          ? t('village.lifespanValue', { years: Math.round(state.stats.adultDeathAgeSum / state.stats.adultDeaths) })
          : t('citizen.none'),
      ),
      statRow(t('village.health'), `%${Math.round(health)}`),
      statRow(t('village.happiness'), `%${Math.round(averageHappiness(state))}`, averageHappiness(state) < 40 ? 'warn' : ''),
      statRow(t('village.sick'), String(state.citizens.filter((x) => x.illness).length), state.citizens.some((x) => x.illness?.disease === 'plague') ? 'warn' : ''),
    );

    const bands: PyramidBand[] = [];
    for (let from = 0; from <= TOP_BAND; from += BAND_YEARS) {
      bands.push({ label: from === TOP_BAND ? `${from}+` : `${from}–${from + BAND_YEARS - 1}`, men: 0, women: 0 });
    }
    for (const x of state.citizens) {
      const i = Math.min(bands.length - 1, Math.floor(ageOf(state, x) / BAND_YEARS));
      if (x.gender === 'M') bands[i]!.men++;
      else bands[i]!.women++;
    }
    const pyramid = agePyramid(bands, { men: t('village.men'), women: t('village.women') }, (b) =>
      t('village.pyramidTip', { band: b.label, men: b.men, women: b.women }),
    );
    this.overview.replaceChildren(grid, section(t('village.pyramid')), pyramid);
  }

  private jobText(state: GameState, c: Citizen): string {
    if (c.jobBuildingId !== null) {
      const b = findBuilding(state, c.jobBuildingId);
      const job = b ? BUILDINGS[b.type].job : undefined;
      return job ? t(`job.${job}`) : t('citizen.laborer');
    }
    const age = ageOf(state, c);
    return age >= AGE_WORK && age < AGE_RETIRE ? t('citizen.laborer') : t(lifeStage(age));
  }

  private renderList(state: GameState): void {
    const people = state.citizens
      .filter((c) => !this.query || `${c.firstName} ${c.familyName}`.toLocaleLowerCase('tr-TR').includes(this.query))
      .sort((a, b) => a.familyName.localeCompare(b.familyName, 'tr') || a.birthTick - b.birthTick);
    this.listBox.replaceChildren(
      ...people.map((c) => {
        const row = button('', () => this.showCitizen(c.id), 'citizen-row');
        row.append(
          el('span', 'citizen-gender', c.gender === 'M' ? '♂' : '♀'),
          el('span', 'citizen-name', `${c.firstName} ${c.familyName}`),
          el('span', 'citizen-meta', `${Math.floor(ageOf(state, c))} · ${this.jobText(state, c)}`),
        );
        return row;
      }),
    );
  }

  private personLink(state: GameState, id: number | null): HTMLElement {
    if (id === null) return el('span', '', t('citizen.none'));
    const p = findCitizen(state, id);
    if (!p) return el('span', 'muted', t('citizen.deceased'));
    return button(`${p.firstName} ${p.familyName}`, () => this.showCitizen(p.id), 'link-btn');
  }

  private renderDetail(state: GameState, c: Citizen): void {
    const age = ageOf(state, c);
    const head = el('div', 'citizen-head');
    head.append(
      button(t('citizen.back'), () => this.showCitizen(null), 'btn'),
      el('strong', 'citizen-title', `${c.gender === 'M' ? '♂' : '♀'} ${c.firstName} ${c.familyName}`),
    );
    const sub = el('div', 'citizen-sub', `${t('citizen.age', { age: Math.floor(age) })} · ${t(lifeStage(age))}${c.pregnancy ? ` · ${t('citizen.pregnant')}` : ''}`);

    const household = state.households.find((h) => h.id === c.householdId);
    const home = household?.homeId != null ? findBuilding(state, household.homeId) : undefined;
    const job = c.jobBuildingId !== null ? findBuilding(state, c.jobBuildingId) : undefined;

    const rows = el('div', 'stat-grid');
    const needs = this.needs(c, !!home);
    rows.append(
      statRow(t('citizen.now'), this.activityText(c.id)),
      statRow(t('citizen.needs'), needs.length ? needs.map((n) => t(n)).join(', ') : t('citizen.needs.none'), needs.length ? 'warn' : ''),
      statRow(t('citizen.job'), this.jobText(state, c)),
      statRow(t('citizen.home'), home ? t(BUILDINGS[home.type].nameKey) : t('citizen.homeless'), home ? '' : 'warn'),
      statRow(t('citizen.health'), `%${Math.round(c.health)}`, c.health < 50 ? 'warn' : ''),
      statRow(t('citizen.nourishment'), `%${Math.round(c.nourishment)}`, c.nourishment < 40 ? 'warn' : ''),
      statRow(t('citizen.happiness'), `%${Math.round(c.happiness)}`, c.happiness < 30 ? 'warn' : ''),
      statRow(
        t('citizen.illness'),
        c.illness
          ? `${t('citizen.illnessValue', { disease: `disease.${c.illness.disease}`, days: Math.ceil(c.illness.days) })}${c.illness.treated ? ` · ${t('citizen.treated')}` : ''}`
          : t('citizen.healthy'),
        c.illness ? 'warn' : '',
      ),
      statRow(t('citizen.tool'), c.tool > 0 ? t('citizen.days', { days: Math.round(c.tool) }) : t('citizen.noItem'), c.tool <= 0 && c.jobBuildingId !== null ? 'warn' : ''),
      statRow(t('citizen.clothes'), c.clothes > 0 ? t('citizen.days', { days: Math.round(c.clothes) }) : t('citizen.noItem'), c.clothes <= 0 ? 'warn' : ''),
      statRow(t('citizen.education'), c.educated ? t('citizen.educated') : c.schooling > 0 ? t('citizen.schooling', { days: c.schooling }) : t('citizen.noEducation')),
    );

    const family = el('div', 'stat-grid');
    const spouseRow = el('div', 'stat-row');
    spouseRow.append(
      el('span', 'stat-label', t('citizen.spouse')),
      c.spouseId !== null
        ? this.personLink(state, c.spouseId)
        : el('span', '', t(age < AGE_ADULT ? 'citizen.none' : c.widowedTick !== null ? 'citizen.widowed' : 'citizen.single')),
    );
    const parentsRow = el('div', 'stat-row');
    const parents = el('span', 'stat-links');
    parents.append(this.personLink(state, c.ancestors[0] ?? null), this.personLink(state, c.ancestors[1] ?? null));
    parentsRow.append(el('span', 'stat-label', t('citizen.parents')), parents);
    const kids = state.citizens.filter((x) => x.ancestors[0] === c.id || x.ancestors[1] === c.id);
    const kidsRow = el('div', 'stat-row');
    const kidLinks = el('span', 'stat-links');
    if (kids.length === 0) kidLinks.append(el('span', '', t('citizen.none')));
    for (const k of kids) kidLinks.append(this.personLink(state, k.id));
    kidsRow.append(el('span', 'stat-label', t('citizen.children')), kidLinks);
    family.append(spouseRow, parentsRow, kidsRow);

    const target = job ?? home;
    const show = button(t('citizen.show'), () => {
      if (target) this.actions.focusTile(target.x + Math.floor(target.w / 2), target.y + Math.floor(target.h / 2));
    }, 'btn btn-lg btn-wide');
    show.disabled = !target;
    const follow = button(t('citizen.follow'), () => this.actions.follow(c.id), 'btn btn-lg btn-wide');
    follow.disabled = this.actions.activity(c.id) === null;
    const btns = el('div', 'citizen-actions');
    btns.append(follow, show);

    // Mutluluk etkenleri (soğuk ev ve yürüme günlük hesaplanır, burada gösterilmez).
    const factors = happinessFactors(state, c, happinessContext(state, dailyServices(state, null)));
    const mood = el('div', 'stat-grid');
    for (const f of factors) mood.append(statRow(t(f.key), `${f.value > 0 ? '+' : ''}${f.value}`, f.value < 0 ? 'warn' : ''));
    this.detail.replaceChildren(head, sub, rows, section(t('citizen.happyFactors')), mood, section(t('citizen.family')), family, btns);
  }

  private activityText(id: number): string {
    const a = this.actions.activity(id);
    if (!a) return t('activity.unknown');
    return a.place ? `${t(a.key)} · ${t(a.place)}` : t(a.key);
  }

  /** Karşılanmayan ihtiyaçlar (öncelik sırasıyla). */
  private needs(c: Citizen, housed: boolean): string[] {
    const out: string[] = [];
    if (c.nourishment < 40) out.push('citizen.needs.food');
    if (!housed) out.push('citizen.needs.home');
    if (c.illness) out.push('citizen.needs.healer');
    if (c.clothes <= 0) out.push('citizen.needs.clothes');
    if (c.tool <= 0 && c.jobBuildingId !== null) out.push('citizen.needs.tool');
    if (c.happiness < 30) out.push('citizen.needs.joy');
    return out;
  }

  /** Panel kapanınca köylü kartı da kapanır. */
  override setOpen(open: boolean): void {
    if (!open && this.selected !== null) {
      this.selected = null;
      this.actions.selectCitizen(null);
    }
    super.setOpen(open);
  }
}
