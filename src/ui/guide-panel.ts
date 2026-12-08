import { BUILDING_TYPES, BUILDINGS, type BuildCategory, type BuildingType } from '../data/buildings';
import { CROP_IDS, CROPS } from '../data/crops';
import { JOBS } from '../data/jobs';
import { ANIMAL_IDS, ANIMALS, FODDER } from '../data/livestock';
import { TIER_KEYS } from '../data/progress';
import { FOOD_IDS, MATERIAL_IDS, isFood, type ResourceId } from '../data/resources';
import { TECHS } from '../data/tech';
import { t } from '../i18n';
import type { GameState } from '../sim/state';
import { BUILDING_ICONS, MATERIAL_ICONS, materialsText } from './build-menu';
import { button, el } from './dom';
import { FOOD_ICONS } from './economy-panel';
import { Panel, section, segmented } from './panel';

type Tab = 'tree' | 'buildings' | 'mechanics';

/** Rehberdeki oyun bilgisi başlıkları (metinler `guide.m.<id>.title/body`). */
const MECHANICS = ['start', 'seasons', 'food', 'pantry', 'heat', 'energy', 'wear', 'health', 'happiness', 'family', 'carry', 'trade', 'progress'] as const;

const CATEGORY_ORDER: BuildCategory[] = ['housing', 'food', 'materials', 'crafts', 'storage', 'services'];

/** Bir mal için tek satırlık bilgi: hangi bina, hangi tarifle. */
interface Link {
  building: BuildingType;
  /** Ek açıklama (tarif ya da ürün türü). */
  text: string;
}

export function resourceIcon(res: ResourceId): string {
  return isFood(res) ? FOOD_ICONS[res] : MATERIAL_ICONS[res];
}

function recipeText(input: Partial<Record<ResourceId, number>> | undefined, output: Partial<Record<ResourceId, number>>): string {
  const side = (m: Partial<Record<ResourceId, number>>) =>
    (Object.keys(m) as ResourceId[]).map((k) => `${resourceIcon(k)}${+(m[k] ?? 0).toFixed(2)}`).join(' ');
  const out = side(output);
  return input && Object.keys(input).length ? `${side(input)} → ${out}` : out;
}

/** Malı üreten binalar (iş tarifleri, tarla ürünleri, otlak hayvanları). */
export function sourcesOf(res: ResourceId): Link[] {
  const out: Link[] = [];
  for (const type of BUILDING_TYPES) {
    const job = BUILDINGS[type].job;
    if (!job) continue;
    const def = JOBS[job];
    if ((def.output[res] ?? 0) > 0) out.push({ building: type, text: `${recipeText(def.input, def.output)} ${t('guide.perDay')}` });
  }
  for (const crop of CROP_IDS) {
    if (CROPS[crop].food === res) out.push({ building: 'field', text: t('guide.cropYield', { crop: CROPS[crop].nameKey, n: CROPS[crop].yieldPerTile }) });
  }
  for (const a of ANIMAL_IDS) {
    const def = ANIMALS[a];
    if ((def.produce[res] ?? 0) > 0) out.push({ building: 'pasture', text: t('guide.animalProduce', { animal: def.nameKey }) });
    else if ((def.slaughter[res] ?? 0) > 0) out.push({ building: 'pasture', text: t('guide.animalSlaughter', { animal: def.nameKey }) });
  }
  return out;
}

/** Malı kullanan binalar (atölye girdisi, hayvan yemi). */
export function usesOf(res: ResourceId): Link[] {
  const out: Link[] = [];
  for (const type of BUILDING_TYPES) {
    const job = BUILDINGS[type].job;
    if (!job) continue;
    const def = JOBS[job];
    if ((def.input?.[res] ?? 0) > 0) out.push({ building: type, text: `${recipeText(def.input, def.output)} ${t('guide.perDay')}` });
    else if ((def.altInput?.[res] ?? 0) > 0) out.push({ building: type, text: `${t('guide.alt')} ${recipeText(def.altInput, def.output)}` });
  }
  if (FODDER.includes(res)) out.push({ building: 'pasture', text: t('guide.fodder') });
  if (res === 'beer') out.push({ building: 'tavern', text: t('guide.tavernBeer') });
  if (res === 'herbs') out.push({ building: 'healer_hut', text: t('guide.healerHerbs') });
  return out;
}

/** Bina dışı kullanımlar: yemek, ısınma, eşya, inşaat. */
function otherUses(res: ResourceId): string[] {
  const out: string[] = [];
  if (isFood(res)) out.push(t('guide.useEat'));
  if (res === 'firewood') out.push(t('guide.useHeat'));
  if (res === 'tools') out.push(t('guide.useTools'));
  if (res === 'clothes') out.push(t('guide.useClothes'));
  if (res === 'silver') out.push(t('guide.useSilver'));
  const builds = BUILDING_TYPES.filter((b) => BUILDINGS[b].category && ((BUILDINGS[b].cost as Partial<Record<ResourceId, number>>)[res] ?? 0) > 0);
  if (builds.length) out.push(t('guide.useBuild', { n: builds.length }));
  return out;
}

export interface GuidePanelActions {
  close(): void;
}

/**
 * Rehber (GDD 22.1, M11 aşama 6): üretim ağacı (mal nereden gelir, neye dönüşür),
 * bina sayfaları ve oyun bilgileri. Durumu değiştirmez; yalnızca veri tablolarını okur.
 */
export class GuidePanel extends Panel {
  private tab: Tab = 'tree';
  private resource: ResourceId = 'bread';
  private building: BuildingType | null = null;
  private openTopic: string | null = 'start';

  constructor(root: HTMLElement, actions: GuidePanelActions) {
    super(root, t('guide.title'), () => actions.close());
  }

  /** Rehberi bir binanın sayfasında açar (bina kartındaki 📖). */
  showBuilding(type: BuildingType): void {
    this.tab = 'buildings';
    this.building = type;
    this.invalidate();
    this.body.scrollTop = 0;
  }

  showResource(res: ResourceId): void {
    this.tab = 'tree';
    this.resource = res;
    this.invalidate();
    this.body.scrollTop = 0;
  }

  /** İçerik oyun durumuna bağlı değil; yalnızca dokunuşla değişir. */
  protected override key(state: GameState): string {
    return `${this.tab}|${this.resource}|${this.building}|${this.openTopic}|${state.progress.tier}`;
  }

  protected render(state: GameState): void {
    const tabs = segmented<Tab>(
      [
        { id: 'tree', label: t('guide.tabTree') },
        { id: 'buildings', label: t('guide.tabBuildings') },
        { id: 'mechanics', label: t('guide.tabMechanics') },
      ],
      this.tab,
      (id) => {
        this.tab = id;
        if (id === 'buildings') this.building = null;
        this.invalidate();
      },
    );
    const content = this.tab === 'tree' ? this.renderTree() : this.tab === 'buildings' ? this.renderBuildings(state) : this.renderMechanics();
    this.body.replaceChildren(tabs, ...content);
  }

  private resChip(res: ResourceId, active = false): HTMLElement {
    return button(`${resourceIcon(res)} ${t(`res.${res}`)}`, () => this.showResource(res), `btn guide-chip${active ? ' active' : ''}`);
  }

  private buildingLink(type: BuildingType, text: string): HTMLElement {
    const row = button('', () => this.showBuilding(type), 'guide-link');
    row.append(el('span', 'guide-link-name', `${BUILDING_ICONS[type]} ${t(BUILDINGS[type].nameKey)}`), el('span', 'guide-link-text', text));
    return row;
  }

  private renderTree(): HTMLElement[] {
    const chipsOut: HTMLElement[] = [];
    for (const [title, ids] of [
      [t('guide.foods'), FOOD_IDS],
      [t('guide.materials'), MATERIAL_IDS],
    ] as const) {
      chipsOut.push(section(title));
      const chips = el('div', 'guide-chips');
      for (const r of ids) chips.append(this.resChip(r, r === this.resource));
      chipsOut.push(chips);
    }
    const res = this.resource;
    const card = el('div', 'guide-card');
    card.append(el('div', 'guide-card-title', `${resourceIcon(res)} ${t(`res.${res}`)}`));
    const sources = sourcesOf(res);
    card.append(section(t('guide.from')));
    if (sources.length === 0) card.append(el('div', 'guide-hint', t(res === 'silver' ? 'guide.fromSilver' : 'guide.fromTrade')));
    for (const s of sources) card.append(this.buildingLink(s.building, s.text));
    const uses = usesOf(res);
    const other = otherUses(res);
    card.append(section(t('guide.to')));
    for (const u of uses) card.append(this.buildingLink(u.building, u.text));
    for (const o of other) card.append(el('div', 'guide-line', `• ${o}`));
    if (uses.length === 0 && other.length === 0) card.append(el('div', 'guide-hint', t('guide.toTrade')));
    // Seçili malın kartı üstte (telefonda kaydırmadan görünsün), mal listesi altta.
    return [card, el('div', 'guide-hint', t('guide.treeHint')), ...chipsOut];
  }

  private renderBuildings(state: GameState): HTMLElement[] {
    if (this.building) return this.renderBuilding(this.building, state);
    const out: HTMLElement[] = [el('div', 'guide-hint', t('guide.buildingsHint'))];
    for (const cat of CATEGORY_ORDER) {
      out.push(section(t(`buildcat.${cat}`)));
      const box = el('div', 'guide-chips');
      for (const type of BUILDING_TYPES) {
        if (BUILDINGS[type].category !== cat) continue;
        box.append(button(`${BUILDING_ICONS[type]} ${t(BUILDINGS[type].nameKey)}`, () => this.showBuilding(type), 'btn guide-chip'));
      }
      out.push(box);
    }
    return out;
  }

  private renderBuilding(type: BuildingType, state: GameState): HTMLElement[] {
    const def = BUILDINGS[type];
    const back = button(`‹ ${t('guide.allBuildings')}`, () => {
      this.building = null;
      this.invalidate();
    }, 'btn');
    const card = el('div', 'guide-card');
    card.append(el('div', 'guide-card-title', `${BUILDING_ICONS[type]} ${t(def.nameKey)}`), el('div', 'guide-text', t(`guide.b.${type}`)));
    const facts: string[] = [];
    if (Object.keys(def.cost).length) facts.push(t('guide.cost', { list: materialsText(def.cost) }));
    facts.push(t('guide.size', { w: def.size.w, h: def.size.h }));
    const tier = def.tier ?? 0;
    if (tier > 0) facts.push(t('guide.needsTier', { tier: t(TIER_KEYS[tier]!) }) + (state.progress.tier >= tier ? ' ✔' : ''));
    if (def.tech) facts.push(t('guide.needsTech', { tech: t(TECHS[def.tech].nameKey) }));
    if (def.upgrade) facts.push(t('guide.upgradeFrom', { from: t(BUILDINGS[def.upgrade.from].nameKey), list: materialsText(def.upgrade.cost) }));
    if (def.housing) facts.push(t('guide.housing', { n: def.housing.capacity }));
    if (def.storage) facts.push(t('guide.storage', { n: def.storage.capacity, kind: t(`card.storageKind.${def.storage.only ? 'grain' : def.storage.kind}`) }));
    if (def.radius) facts.push(t('guide.radius', { n: def.radius }));
    if (def.job) facts.push(t('guide.job', { job: t(`job.${def.job}`), n: def.maxWorkers ?? 1 }));
    for (const f of facts) card.append(el('div', 'guide-line', `• ${f}`));
    // Tarif: girdi ve çıktı mallarına dokununca üretim ağacı açılır.
    const job = def.job ? JOBS[def.job] : undefined;
    const ins = job ? ([...Object.keys(job.input ?? {}), ...Object.keys(job.altInput ?? {})] as ResourceId[]) : [];
    let outs = job ? (Object.keys(job.output) as ResourceId[]) : [];
    if (type === 'field') outs = CROP_IDS.map((c) => CROPS[c].food);
    if (type === 'pasture') outs = [...new Set(ANIMAL_IDS.flatMap((a) => [...Object.keys(ANIMALS[a].produce), ...Object.keys(ANIMALS[a].slaughter)] as ResourceId[]))];
    if (job && Object.keys(job.output).length && (ins.length || Object.keys(job.output).length)) {
      card.append(el('div', 'guide-line', `• ${t('guide.recipe', { recipe: recipeText(job.input, job.output) })}`));
      if (job.altInput) card.append(el('div', 'guide-line', `• ${t('guide.alt')} ${recipeText(job.altInput, job.output)}`));
    }
    if (ins.length) {
      card.append(section(t('guide.inputs')));
      const chips = el('div', 'guide-chips');
      for (const r of new Set(ins)) chips.append(this.resChip(r));
      card.append(chips);
    }
    if (outs.length) {
      card.append(section(t('guide.outputs')));
      const chips = el('div', 'guide-chips');
      for (const r of outs) chips.append(this.resChip(r));
      card.append(chips);
    }
    return [back, card];
  }

  private renderMechanics(): HTMLElement[] {
    const out: HTMLElement[] = [];
    for (const id of MECHANICS) {
      const open = this.openTopic === id;
      out.push(
        button(`${open ? '▾' : '▸'} ${t(`guide.m.${id}.title`)}`, () => {
          this.openTopic = open ? null : id;
          this.invalidate();
        }, `section-toggle${open ? ' open' : ''}`),
      );
      if (open) out.push(el('div', 'guide-text', t(`guide.m.${id}.body`)));
    }
    return out;
  }
}
