import type { Difficulty } from '../data/difficulty';
import { t } from '../i18n';
import { monthDef } from '../sim/calendar';
import { AUTO_SLOTS, MANUAL_SLOTS, type SaveMeta, type SlotId } from '../save/storage';
import { button, el } from './dom';

/** Ekranı kaplayan menü katmanı. */
abstract class Overlay {
  protected readonly root = el('div', 'overlay');
  protected readonly card = el('div', 'parchment-card overlay-card');

  constructor(host: HTMLElement) {
    this.root.append(this.card);
    this.root.hidden = true;
    host.append(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  close(): void {
    this.root.hidden = true;
  }
}

function saveLine(meta: SaveMeta): string {
  const s = meta.summary;
  return t('save.summary', {
    year: s.year,
    month: t(monthDef(s.month).nameKey),
    people: s.population,
    difficulty: `difficulty.${s.difficulty}`,
  });
}

function savedAtText(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('tr-TR')} ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`;
}

function slotName(slot: SlotId): string {
  const n = slot.split('-')[1];
  return slot.startsWith('auto') ? t('save.autoSlot', { n: n ?? '' }) : t('save.manualSlot', { n: n ?? '' });
}

// ---------- Ana menü ----------

export interface MainMenuActions {
  continueLatest(): void;
  newGame(difficulty: Difficulty): void;
  openLoad(): void;
  importFile(file: File): void;
}

export class MainMenu extends Overlay {
  private readonly continueBtn: HTMLButtonElement;
  private readonly mainButtons = el('div', 'menu-buttons');
  private readonly difficultyBox = el('div', 'menu-buttons');

  constructor(host: HTMLElement, actions: MainMenuActions) {
    super(host);
    this.root.classList.add('main-menu');
    this.card.append(
      el('h1', 'game-title font-medieval', t('game.title')),
      el('p', 'game-subtitle', t('menu.subtitle')),
    );

    this.continueBtn = button(t('menu.continue'), () => actions.continueLatest(), 'btn btn-lg btn-wide');
    const fileInput = el('input');
    fileInput.type = 'file';
    fileInput.accept = '.surgun,.json,application/json,application/gzip';
    fileInput.hidden = true;
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (file) actions.importFile(file);
      fileInput.value = '';
    });
    this.mainButtons.append(
      this.continueBtn,
      button(t('menu.newGame'), () => this.showDifficulty(true), 'btn btn-lg btn-wide'),
      button(t('menu.load'), () => actions.openLoad(), 'btn btn-lg btn-wide'),
      button(t('menu.importFile'), () => fileInput.click(), 'btn btn-lg btn-wide'),
      fileInput,
    );

    this.difficultyBox.append(el('div', 'panel-section', t('menu.chooseDifficulty')));
    for (const d of ['easy', 'normal', 'hard'] as Difficulty[]) {
      const b = button('', () => actions.newGame(d), 'difficulty-card');
      b.append(el('strong', '', t(`difficulty.${d}`)), el('span', '', t(`difficulty.${d}.desc`)));
      this.difficultyBox.append(b);
    }
    this.difficultyBox.append(button(t('ui.back'), () => this.showDifficulty(false), 'btn'));
    this.card.append(this.mainButtons, this.difficultyBox);
    this.showDifficulty(false);
  }

  open(hasSaves: boolean): void {
    this.continueBtn.hidden = !hasSaves;
    this.showDifficulty(false);
    this.root.hidden = false;
  }

  private showDifficulty(show: boolean): void {
    this.mainButtons.hidden = show;
    this.difficultyBox.hidden = !show;
  }
}

// ---------- Oyun içi menü ----------

export interface GameMenuActions {
  save(): void;
  load(): void;
  exportFile(): void;
  importFile(file: File): void;
  toggleSteward(): void;
  mainMenu(): void;
  resume(): void;
}

export class GameMenu extends Overlay {
  private readonly stewardBtn: HTMLButtonElement;

  constructor(host: HTMLElement, actions: GameMenuActions) {
    super(host);
    const fileInput = el('input');
    fileInput.type = 'file';
    fileInput.accept = '.surgun,.json,application/json,application/gzip';
    fileInput.hidden = true;
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (file) actions.importFile(file);
      fileInput.value = '';
    });
    this.stewardBtn = button('', () => actions.toggleSteward(), 'btn btn-lg btn-wide');
    const head = el('div', 'panel-head');
    head.append(el('span', 'font-medieval', t('ui.menu')), button('✕', () => actions.resume(), 'btn'));
    const list = el('div', 'menu-buttons');
    list.append(
      button(t('menu.resume'), () => actions.resume(), 'btn btn-lg btn-wide'),
      button(t('menu.save'), () => actions.save(), 'btn btn-lg btn-wide'),
      button(t('menu.load'), () => actions.load(), 'btn btn-lg btn-wide'),
      button(t('menu.exportFile'), () => actions.exportFile(), 'btn btn-lg btn-wide'),
      button(t('menu.importFile'), () => fileInput.click(), 'btn btn-lg btn-wide'),
      this.stewardBtn,
      el('p', 'menu-hint', t('menu.stewardHint')),
      button(t('menu.mainMenu'), () => actions.mainMenu(), 'btn btn-lg btn-wide'),
      fileInput,
    );
    this.card.append(head, list);
  }

  open(steward: boolean): void {
    this.stewardBtn.textContent = t(steward ? 'menu.stewardOn' : 'menu.stewardOff');
    this.stewardBtn.classList.toggle('active', steward);
    this.root.hidden = false;
  }
}

// ---------- Kayıt yuvaları ----------

export interface SavePanelActions {
  saveTo(slot: SlotId): void;
  loadFrom(slot: SlotId): void;
  remove(slot: SlotId): void;
  back(): void;
}

export class SavePanel extends Overlay {
  private readonly title = el('span', 'font-medieval');
  private readonly list = el('div', 'save-list');
  private armed: string | null = null;

  constructor(host: HTMLElement, private readonly actions: SavePanelActions) {
    super(host);
    this.root.classList.add('top');
    const head = el('div', 'panel-head');
    head.append(this.title, button('✕', () => actions.back(), 'btn'));
    this.card.append(head, this.list);
  }

  open(mode: 'save' | 'load', saves: SaveMeta[]): void {
    this.armed = null;
    this.title.textContent = t(mode === 'save' ? 'menu.save' : 'menu.load');
    this.render(mode, saves);
    this.root.hidden = false;
  }

  private render(mode: 'save' | 'load', saves: SaveMeta[]): void {
    this.list.replaceChildren();
    const slots: SlotId[] = mode === 'save' ? [...MANUAL_SLOTS] : [...MANUAL_SLOTS, ...AUTO_SLOTS];
    const bySlot = new Map(saves.map((s) => [s.slot, s]));
    if (mode === 'load' && saves.length === 0) {
      this.list.append(el('p', 'menu-hint', t('save.none')));
      return;
    }
    for (const slot of slots) {
      const meta = bySlot.get(slot);
      if (mode === 'load' && !meta) continue;
      const row = el('div', 'save-row');
      const thumb = el('div', 'save-thumb');
      if (meta?.thumbnail) thumb.style.backgroundImage = `url(${meta.thumbnail})`;
      const info = el('div', 'save-info');
      info.append(el('strong', '', meta ? meta.name : slotName(slot)));
      info.append(el('span', '', meta ? saveLine(meta) : t('save.empty')));
      if (meta) info.append(el('span', 'save-date', `${slotName(slot)} · ${savedAtText(meta.savedAt)}`));
      const buttons = el('div', 'save-buttons');
      const key = `${mode}:${slot}`;
      if (mode === 'save') {
        const overwrite = !!meta && this.armed !== key;
        buttons.append(
          button(overwrite ? t('save.overwrite') : t('save.saveHere'), () => {
            if (overwrite) {
              this.armed = key;
              this.render(mode, saves);
            } else this.actions.saveTo(slot);
          }, 'btn'),
        );
      } else {
        buttons.append(button(t('save.loadThis'), () => this.actions.loadFrom(slot), 'btn'));
        const delKey = `del:${slot}`;
        buttons.append(
          button(this.armed === delKey ? t('save.deleteConfirm') : '🗑', () => {
            if (this.armed === delKey) this.actions.remove(slot);
            else {
              this.armed = delKey;
              this.render(mode, saves);
            }
          }, 'btn btn-danger', t('save.delete')),
        );
      }
      row.append(thumb, info, buttons);
      this.list.append(row);
    }
  }
}
