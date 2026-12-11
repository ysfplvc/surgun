import { BUILDING_TYPES, BUILDINGS, type BuildCategory, type BuildingType } from '../data/buildings';
import { BRIDGE_COST } from '../data/economy';
import type { MaterialId } from '../data/resources';
import { t } from '../i18n';
import { canAfford } from '../sim/commands';
import { buildingLock } from '../sim/progress';
import { TIER_KEYS } from '../data/progress';
import { TECHS } from '../data/tech';
import type { Site } from '../sim/entities';
import { costOf } from '../sim/placement';
import type { GameState } from '../sim/state';
import { button, el } from './dom';
import { Panel, section } from './panel';

/** Bina simgeleri (yer tutucu; M7'de çizimlerle değişecek). */
export const BUILDING_ICONS: Record<BuildingType, string> = {
  town_square: '🔥',
  tent: '⛺',
  house: '🏠',
  gatherer_hut: '🫐',
  hunter_cabin: '🏹',
  fishing_dock: '🎣',
  field: '🌾',
  woodcutter_camp: '🪓',
  firewood_splitter: '🪵',
  quarry: '⛏️',
  granary: '🏚️',
  small_granary: '🌾',
  mill: '🌀',
  bakery: '🍞',
  forester_lodge: '🌱',
  iron_mine: '⛰️',
  smelter: '🔥',
  charcoal_kiln: '⚫',
  blacksmith: '⚒️',
  tannery: '🦌',
  tailor: '🧵',
  stockpile: '📦',
  storehouse: '🏬',
  well: '⛲',
  healer_hut: '🌿',
  chapel: '⛪',
  cemetery: '🪦',
  brewery: '🍺',
  tavern: '🍻',
  trading_post: '⚖️',
  builder_hut: '🏗️',
  market: '🛒',
  school: '📚',
  pasture: '🐑',
  orchard: '🍎',
  clay_pit: '🟤',
  sawmill: '🪚',
  brick_kiln: '🧱',
  stone_house: '🏰',
  weaver: '🧶',
  smokehouse: '🥓',
  cheesery: '🧀',
  church: '⛪',
  monastery: '📜',
  bathhouse: '♨️',
};

export const MATERIAL_ICONS: Record<MaterialId, string> = {
  logs: '🪵',
  firewood: '🔥',
  stone: '🪨',
  flour: '🌾',
  iron_ore: '⛰️',
  coal: '⚫',
  iron: '🔩',
  hide: '🦌',
  leather: '🟫',
  tools: '🔨',
  clothes: '🧥',
  beer: '🍺',
  herbs: '🌿',
  barley: '🌾',
  wool: '🧶',
  cloth: '🧵',
  lumber: '🪚',
  clay: '🟤',
  bricks: '🧱',
  silver: '🪙',
};
const CATEGORY_ORDER: BuildCategory[] = ['housing', 'food', 'materials', 'crafts', 'storage', 'services'];

export function materialsText(cost: Partial<Record<MaterialId, number>>): string {
  return (Object.keys(cost) as MaterialId[]).map((k) => `${MATERIAL_ICONS[k]}${cost[k]}`).join(' ');
}

export function costText(type: BuildingType, site?: Pick<Site, 'w' | 'h'>): string {
  return materialsText(costOf(type, site));
}

export interface BuildMenuActions {
  startPlacing(type: BuildingType): void;
  startRoad(remove: boolean): void;
  startOrder(mode: 'gather' | 'clear' | 'remove'): void;
  close(): void;
}

/** İnşa paneli (GDD 18): kategorilere ayrılmış binalar ve yollar. */
export const ORDER_ICONS = { gather: '🪓', clear: '🧹', remove: '✖️' } as const;
const ORDER_NAMES = { gather: 'ui.order', clear: 'ui.clear', remove: 'ui.orderRemove' } as const;

export class BuildMenu extends Panel {
  private readonly cards = new Map<BuildingType, HTMLButtonElement>();
  private readonly locks = new Map<BuildingType, HTMLElement>();

  constructor(root: HTMLElement, actions: BuildMenuActions) {
    super(root, t('ui.build'), () => actions.close());
    this.box.classList.add('build-panel');
    for (const cat of CATEGORY_ORDER) {
      const types = BUILDING_TYPES.filter((ty) => BUILDINGS[ty].category === cat);
      if (types.length === 0) continue;
      this.body.append(section(t(`buildcat.${cat}`)));
      const grid = el('div', 'build-grid');
      for (const type of types) {
        const card = button('', () => actions.startPlacing(type), 'build-card');
        const lock = el('span', 'build-lock');
        card.append(
          el('span', 'build-icon', BUILDING_ICONS[type]),
          el('span', 'build-name', t(BUILDINGS[type].nameKey)),
          el('span', 'build-cost', costText(type) || '—'),
          lock,
        );
        this.cards.set(type, card);
        this.locks.set(type, lock);
        grid.append(card);
      }
      this.body.append(grid);
    }
    // Yollar: toprak yol (köprü dahil) ve yol kaldırma.
    this.body.append(section(t('buildcat.roads')));
    const roads = el('div', 'build-grid');
    for (const remove of [false, true]) {
      const card = button('', () => actions.startRoad(remove), 'build-card');
      card.append(
        el('span', 'build-icon', remove ? '🚫' : '🛤️'),
        el('span', 'build-name', t(remove ? 'ui.roadRemove' : 'ui.road')),
        el('span', 'build-cost', remove ? '—' : t('ui.roadCost', { logs: BRIDGE_COST.logs ?? 0, stone: BRIDGE_COST.stone ?? 0 })),
      );
      roads.append(card);
    }
    this.body.append(roads);
    // Topla / kes emirleri (M10 aşama 2): alandaki ağaç, taş ve bitkileri boştaki işçiler toplar.
    this.body.append(section(t('buildcat.orders')));
    const orders = el('div', 'build-grid');
    for (const mode of ['gather', 'clear', 'remove'] as const) {
      const card = button('', () => actions.startOrder(mode), 'build-card');
      card.append(
        el('span', 'build-icon', ORDER_ICONS[mode]),
        el('span', 'build-name', t(ORDER_NAMES[mode])),
        el('span', 'build-cost', '—'),
      );
      orders.append(card);
    }
    this.body.append(orders);
  }

  protected render(state: GameState): void {
    for (const [type, card] of this.cards) {
      // Kilitli bina (kademe / teknoloji eksik, GDD 12, 14): kart soluk, sebebi altında.
      const lock = buildingLock(state, type);
      const text = !lock ? '' : lock.kind === 'tier' ? `🔒 ${t(TIER_KEYS[lock.tier]!)}` : `🔒 ${t(TECHS[lock.tech].nameKey)}`;
      const label = this.locks.get(type)!;
      label.textContent = text;
      label.hidden = !lock;
      card.disabled = !!lock;
      card.classList.toggle('locked', !!lock);
      card.classList.toggle('disabled', !lock && !canAfford(state, type));
    }
  }

  protected override key(state: GameState): string {
    return `${super.key(state)}|${state.progress.tier}|${state.progress.techs.length}`;
  }
}

export interface PlacementActions {
  /** Tarla aracında boyama ile karo silme arasında geçer. */
  toggleErase(): void;
  rotate(): void;
  confirm(): void;
  cancel(): void;
}

export interface PlacementView {
  title: string;
  /** Sorun yoksa gösterilecek bilgi/ipucu. */
  info: string;
  problem: string | null;
  canRotate: boolean;
  /** Tarla aracında karo silme açık mı; diğer araçlarda yok. */
  erasing?: boolean;
}

/** Yerleştirme sırasında görünen çubuk: döndür / onayla / iptal (mobilde parmağın altı görünmez). */
export class PlacementBar {
  private readonly box = el('div', 'hud-glass placement-bar');
  private readonly title = el('div', 'placement-title');
  private readonly problem = el('div', 'placement-problem');
  private readonly confirmBtn: HTMLButtonElement;
  private readonly rotateBtn: HTMLButtonElement;
  private readonly eraseBtn: HTMLButtonElement;

  constructor(root: HTMLElement, actions: PlacementActions) {
    const info = el('div', 'placement-info');
    info.append(this.title, this.problem);
    const buttons = el('div', 'placement-buttons');
    this.confirmBtn = button('✓', () => actions.confirm(), 'btn btn-lg btn-ok', t('ui.confirm'));
    this.rotateBtn = button('↻', () => actions.rotate(), 'btn btn-lg', t('ui.rotate'));
    this.eraseBtn = button('🚫', () => actions.toggleErase(), 'btn btn-lg', t('ui.fieldErase'));
    buttons.append(
      this.eraseBtn,
      this.rotateBtn,
      button('✕', () => actions.cancel(), 'btn btn-lg', t('ui.cancel')),
      this.confirmBtn,
    );
    this.box.append(info, buttons);
    this.box.hidden = true;
    root.append(this.box);
  }

  show(view: PlacementView): void {
    this.box.hidden = false;
    this.title.textContent = view.title;
    this.problem.textContent = view.problem ? t(view.problem) : view.info;
    this.problem.classList.toggle('bad', !!view.problem);
    this.confirmBtn.disabled = !!view.problem;
    this.rotateBtn.hidden = !view.canRotate;
    this.eraseBtn.hidden = view.erasing === undefined;
    this.eraseBtn.classList.toggle('active', !!view.erasing);
  }

  disableConfirm(): void {
    this.confirmBtn.disabled = true;
  }

  hide(): void {
    this.box.hidden = true;
  }
}
