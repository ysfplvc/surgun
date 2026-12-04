import { BUILDING_TYPES, BUILDINGS, type BuildCategory, type BuildingType } from '../data/buildings';
import type { MaterialId } from '../data/resources';
import { t } from '../i18n';
import { canAfford } from '../sim/commands';
import type { GameState } from '../sim/state';
import { button, el } from './dom';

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
};

const MATERIAL_ICONS: Record<MaterialId, string> = { logs: '🪵', firewood: '🔥', stone: '🪨' };
const CATEGORY_ORDER: BuildCategory[] = ['housing', 'food', 'materials', 'storage'];

export function costText(type: BuildingType): string {
  const cost = BUILDINGS[type].cost;
  return (Object.keys(cost) as MaterialId[]).map((k) => `${MATERIAL_ICONS[k]}${cost[k]}`).join(' ');
}

export interface BuildMenuActions {
  startPlacing(type: BuildingType): void;
  openMenu(): void;
}

/**
 * Alt araç çubuğu (İnşa et, Menü) ve inşa paneli (GDD 18).
 */
export class BuildMenu {
  private readonly panel = el('div', 'parchment-card build-panel');
  private readonly cards = new Map<BuildingType, HTMLButtonElement>();
  private readonly toolbar = el('div', 'hud-glass toolbar');
  private open = false;

  constructor(root: HTMLElement, actions: BuildMenuActions) {
    const buildBtn = button(`🔨 ${t('ui.build')}`, () => this.toggle(), 'btn btn-lg');
    const menuBtn = button('☰', () => actions.openMenu(), 'btn btn-lg', t('ui.menu'));
    this.toolbar.append(buildBtn, menuBtn);

    const head = el('div', 'panel-head');
    head.append(el('span', 'font-medieval', t('ui.build')), button('✕', () => this.toggle(false), 'btn'));
    this.panel.append(head);
    for (const cat of CATEGORY_ORDER) {
      const types = BUILDING_TYPES.filter((ty) => BUILDINGS[ty].category === cat);
      if (types.length === 0) continue;
      this.panel.append(el('div', 'panel-section', t(`buildcat.${cat}`)));
      const grid = el('div', 'build-grid');
      for (const type of types) {
        const card = button('', () => {
          this.toggle(false);
          actions.startPlacing(type);
        }, 'build-card');
        card.append(
          el('span', 'build-icon', BUILDING_ICONS[type]),
          el('span', 'build-name', t(BUILDINGS[type].nameKey)),
          el('span', 'build-cost', costText(type) || '—'),
        );
        this.cards.set(type, card);
        grid.append(card);
      }
      this.panel.append(grid);
    }
    this.panel.hidden = true;
    root.append(this.toolbar, this.panel);
  }

  toggle(force?: boolean): void {
    this.open = force ?? !this.open;
    this.panel.hidden = !this.open;
  }

  setVisible(visible: boolean): void {
    this.toolbar.hidden = !visible;
    if (!visible) this.toggle(false);
  }

  update(state: GameState): void {
    if (!this.open) return;
    for (const [type, card] of this.cards) card.classList.toggle('disabled', !canAfford(state, type));
  }
}

export interface PlacementActions {
  rotate(): void;
  confirm(): void;
  cancel(): void;
}

/** Yerleştirme sırasında görünen çubuk: döndür / onayla / iptal (mobilde parmağın altı görünmez). */
export class PlacementBar {
  private readonly box = el('div', 'hud-glass placement-bar');
  private readonly title = el('div', 'placement-title');
  private readonly problem = el('div', 'placement-problem');
  private readonly confirmBtn: HTMLButtonElement;

  constructor(root: HTMLElement, actions: PlacementActions) {
    const info = el('div', 'placement-info');
    info.append(this.title, this.problem);
    const buttons = el('div', 'placement-buttons');
    this.confirmBtn = button('✓', () => actions.confirm(), 'btn btn-lg btn-ok', t('ui.confirm'));
    buttons.append(
      button('↻', () => actions.rotate(), 'btn btn-lg', t('ui.rotate')),
      button('✕', () => actions.cancel(), 'btn btn-lg', t('ui.cancel')),
      this.confirmBtn,
    );
    this.box.append(info, buttons);
    this.box.hidden = true;
    root.append(this.box);
  }

  show(type: BuildingType, problem: string | null): void {
    this.box.hidden = false;
    this.title.textContent = `${BUILDING_ICONS[type]} ${t(BUILDINGS[type].nameKey)}  ${costText(type)}`;
    this.problem.textContent = problem ? t(problem) : t('ui.placeHint');
    this.problem.classList.toggle('bad', !!problem);
    this.confirmBtn.disabled = !!problem;
  }

  hide(): void {
    this.box.hidden = true;
  }
}
