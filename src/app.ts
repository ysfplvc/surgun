import { runBot } from './ai/bots';
import type { BuildingType } from './data/buildings';
import { TICKS_PER_MONTH } from './data/calendar';
import type { Difficulty } from './data/difficulty';
import { t } from './i18n';
import { GameRenderer } from './render/renderer';
import {
  deleteSlot,
  exportToFile,
  importFromFile,
  listSaves,
  loadFromSlot,
  nextAutoSlot,
  saveToSlot,
  type SlotId,
} from './save/storage';
import { dateFromTick, monthDef } from './sim/calendar';
import { canAfford, demolishBuilding, placeBuilding, setFieldCrop, setWorkers } from './sim/commands';
import type { Site } from './sim/entities';
import { buildingAt, footprintOf, placementProblem } from './sim/placement';
import { createInitialState, FixedStepClock, runTicks } from './sim/simulation';
import type { GameState, Speed } from './sim/state';
import { BuildingCard } from './ui/building-card';
import { BuildMenu, PlacementBar } from './ui/build-menu';
import { toast } from './ui/dom';
import { Hud } from './ui/hud';
import { GameMenu, MainMenu, SavePanel } from './ui/menus';

const STEWARD_KEY = 'surgun.steward';

/**
 * Oyun oturumu: simülasyon, görselleştirme, arayüz ve kayıt katmanlarını bir araya getirir.
 * Durumu yalnızca komutlarla (sim/commands) değiştirir.
 */
export class App {
  private state: GameState;
  /** Ana menü açıkken arkada görünen, oynanmayan köy. */
  private playing = false;
  private readonly clock = new FixedStepClock();
  private speed: Speed = 1;
  private steward = localStorage.getItem(STEWARD_KEY) === '1';
  private lastStewardMonth = -1;
  private lastSeasonKey = -1;
  private placing: { type: BuildingType; site: Site } | null = null;
  private savePanelFrom: 'main' | 'game' = 'game';

  private readonly renderer: GameRenderer;
  private readonly hud: Hud;
  private readonly buildMenu: BuildMenu;
  private readonly placementBar: PlacementBar;
  private readonly card: BuildingCard;
  private readonly mainMenu: MainMenu;
  private readonly gameMenu: GameMenu;
  private readonly savePanel: SavePanel;

  constructor(canvasHost: HTMLElement, uiRoot: HTMLElement) {
    this.state = createInitialState(randomSeed());
    this.renderer = new GameRenderer(canvasHost);
    this.renderer.setWorld(this.state);
    this.renderer.isoCamera.onTap = (x, y) => this.onTap(x, y);

    this.hud = new Hud(uiRoot, {
      setSpeed: (s) => (this.speed = s),
      rotateCamera: (dir) => this.renderer.isoCamera.rotate(dir),
      zoomCamera: (factor) => this.renderer.isoCamera.zoomBy(factor),
      resetCamera: () => this.renderer.isoCamera.reset(),
    });
    this.buildMenu = new BuildMenu(uiRoot, {
      startPlacing: (type) => this.startPlacing(type),
      openMenu: () => this.openGameMenu(),
    });
    this.placementBar = new PlacementBar(uiRoot, {
      rotate: () => this.rotatePlacement(),
      confirm: () => this.confirmPlacement(),
      cancel: () => this.stopPlacing(),
    });
    this.card = new BuildingCard(uiRoot, {
      setWorkers: (id, n) => setWorkers(this.state, id, n),
      setCrop: (id, crop) => {
        const r = setFieldCrop(this.state, id, crop);
        if (!r.ok) toast(t(r.reason), 'error');
      },
      demolish: (id) => {
        const r = demolishBuilding(this.state, id);
        if (!r.ok) toast(t(r.reason), 'error');
        this.selectBuilding(null);
      },
      close: () => this.selectBuilding(null),
    });
    this.mainMenu = new MainMenu(uiRoot, {
      continueLatest: () => void this.continueLatest(),
      newGame: (d) => this.newGame(d),
      openLoad: () => void this.openSavePanel('load', 'main'),
      importFile: (f) => void this.importFile(f),
    });
    this.gameMenu = new GameMenu(uiRoot, {
      resume: () => this.gameMenu.close(),
      save: () => void this.openSavePanel('save', 'game'),
      load: () => void this.openSavePanel('load', 'game'),
      exportFile: () => void exportToFile(this.state).catch((e: unknown) => toast(errorText(e), 'error')),
      importFile: (f) => void this.importFile(f),
      toggleSteward: () => {
        this.steward = !this.steward;
        localStorage.setItem(STEWARD_KEY, this.steward ? '1' : '0');
        this.gameMenu.open(this.steward);
      },
      mainMenu: () => void this.showMainMenu(),
    });
    this.savePanel = new SavePanel(uiRoot, {
      saveTo: (slot) => void this.saveTo(slot),
      loadFrom: (slot) => void this.loadFrom(slot),
      remove: (slot) => void this.removeSave(slot),
      back: () => this.closeSavePanel(),
    });

    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  start(): void {
    void this.showMainMenu();
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      this.frame(dt);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /** Menüler açıkken oyun durur. */
  private get effectiveSpeed(): Speed {
    if (!this.playing || this.gameMenu.isOpen || this.savePanel.isOpen) return 0;
    return this.speed;
  }

  private frame(dt: number): void {
    const speed = this.effectiveSpeed;
    if (speed > 0) {
      this.runSteward();
      this.clock.update(this.state, dt, speed);
      this.checkAutosave();
    }
    if (this.placing) this.updatePlacement();
    this.renderer.render(this.state, dt, speed);
    if (this.playing) {
      this.hud.update(this.state, this.speed);
      this.card.update(this.state);
      this.buildMenu.update(this.state);
    }
  }

  // ---------- Oturum ----------

  private beginSession(state: GameState): void {
    this.state = state;
    this.playing = true;
    this.lastStewardMonth = Math.floor(state.tick / TICKS_PER_MONTH);
    this.lastSeasonKey = seasonKey(state);
    this.stopPlacing();
    this.selectBuilding(null);
    this.renderer.setWorld(state);
    this.hud.reset();
    this.buildMenu.setVisible(true);
    this.mainMenu.close();
    this.gameMenu.close();
    this.savePanel.close();
    document.body.classList.remove('in-menu');
  }

  private newGame(difficulty: Difficulty): void {
    // Ana menünün arkasında görünen vadi, yeni oyunun haritası olur.
    this.beginSession(createInitialState(this.state.seed, difficulty));
    this.speed = 1;
  }

  private async showMainMenu(): Promise<void> {
    if (this.playing) {
      // Ana menüye dönmeden önce kaybolmasın.
      await this.autosave();
    }
    this.playing = false;
    this.stopPlacing();
    this.selectBuilding(null);
    this.buildMenu.setVisible(false);
    this.gameMenu.close();
    this.savePanel.close();
    this.state = createInitialState(randomSeed());
    this.renderer.setWorld(this.state);
    document.body.classList.add('in-menu');
    const saves = await listSaves().catch(() => []);
    this.mainMenu.open(saves.length > 0);
  }

  private async continueLatest(): Promise<void> {
    const saves = await listSaves();
    const latest = saves[0];
    if (latest) await this.loadFrom(latest.slot);
  }

  private runSteward(): void {
    if (!this.steward) return;
    const month = Math.floor(this.state.tick / TICKS_PER_MONTH);
    if (month !== this.lastStewardMonth) {
      this.lastStewardMonth = month;
      runBot(this.state, 'reasonable');
    }
  }

  // ---------- Kayıt ----------

  private defaultSaveName(): string {
    const d = dateFromTick(this.state.tick);
    return t('save.defaultName', { year: d.year, month: t(monthDef(d.month).nameKey), people: this.state.citizens.length });
  }

  private checkAutosave(): void {
    const key = seasonKey(this.state);
    if (key !== this.lastSeasonKey) {
      this.lastSeasonKey = key;
      void this.autosave();
    }
  }

  private async autosave(): Promise<void> {
    try {
      const slot = await nextAutoSlot();
      await saveToSlot(slot, this.defaultSaveName(), this.state, this.renderer.thumbnail(this.state));
    } catch (e) {
      toast(t('save.autoFailed', { error: errorText(e) }), 'error');
    }
  }

  private async openSavePanel(mode: 'save' | 'load', from: 'main' | 'game'): Promise<void> {
    this.savePanelFrom = from;
    this.gameMenu.close();
    if (from === 'main') this.mainMenu.close();
    const saves = await listSaves().catch((e: unknown) => {
      toast(errorText(e), 'error');
      return [];
    });
    this.savePanel.open(mode, saves);
  }

  private closeSavePanel(): void {
    this.savePanel.close();
    if (this.savePanelFrom === 'main' && !this.playing) void this.showMainMenu();
    else this.gameMenu.open(this.steward);
  }

  private async saveTo(slot: SlotId): Promise<void> {
    try {
      this.savePanel.close();
      await saveToSlot(slot, this.defaultSaveName(), this.state, this.renderer.thumbnail(this.state));
      toast(t('save.saved'));
    } catch (e) {
      toast(errorText(e), 'error');
    }
  }

  private async loadFrom(slot: SlotId): Promise<void> {
    try {
      this.beginSession(await loadFromSlot(slot));
      toast(t('save.loaded'));
    } catch (e) {
      toast(errorText(e), 'error');
    }
  }

  private async removeSave(slot: SlotId): Promise<void> {
    await deleteSlot(slot);
    this.savePanel.open('load', await listSaves());
  }

  private async importFile(file: File): Promise<void> {
    try {
      this.beginSession(await importFromFile(file));
      toast(t('save.loaded'));
    } catch (e) {
      toast(errorText(e), 'error');
    }
  }

  private openGameMenu(): void {
    this.stopPlacing();
    this.gameMenu.open(this.steward);
  }

  // ---------- Seçim ve yerleştirme ----------

  private onTap(clientX: number, clientY: number): void {
    if (!this.playing) return;
    const tile = this.renderer.pickTile(clientX, clientY);
    if (!tile) return;
    if (this.placing) {
      this.placing.site = centeredSite(this.placing.type, tile, this.placing.site.rot);
      return;
    }
    this.selectBuilding(this.renderer.pickBuilding(clientX, clientY) ?? buildingAt(this.state, tile.x, tile.y)?.id ?? null);
  }

  private selectBuilding(id: number | null): void {
    this.card.show(id);
    this.renderer.select(id);
  }

  private startPlacing(type: BuildingType): void {
    this.selectBuilding(null);
    this.placing = { type, site: centeredSite(type, this.renderer.centerTile(), 0) };
  }

  private stopPlacing(): void {
    this.placing = null;
    this.renderer.hideGhost();
    this.placementBar.hide();
  }

  private rotatePlacement(): void {
    if (!this.placing) return;
    const p = this.placing;
    const center = footprintOf(p.type, p.site);
    const tile = { x: center.x + Math.floor(center.w / 2), y: center.y + Math.floor(center.h / 2) };
    p.site = centeredSite(p.type, tile, p.site.rot === 0 ? 1 : 0);
  }

  private confirmPlacement(): void {
    if (!this.placing) return;
    const r = placeBuilding(this.state, this.placing.type, this.placing.site);
    if (!r.ok) toast(t(r.reason), 'error');
  }

  private updatePlacement(): void {
    const p = this.placing!;
    const problem = !canAfford(this.state, p.type)
      ? 'cmd.notEnoughMaterials'
      : placementProblem(this.state, p.type, p.site);
    this.renderer.showGhost(p.type, p.site, problem === null);
    this.placementBar.show(p.type, problem);
  }

  private onKey(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement) return;
    if (!this.playing) return;
    if (e.code === 'Space') {
      this.speed = this.speed === 0 ? 1 : 0;
      e.preventDefault();
    } else if (e.code === 'Digit1') this.speed = 1;
    else if (e.code === 'Digit2') this.speed = 2;
    else if (e.code === 'Digit3') this.speed = 4;
    else if (e.code === 'KeyR' && this.placing) this.rotatePlacement();
    else if (e.code === 'Enter' && this.placing) this.confirmPlacement();
    else if (e.code === 'Escape') {
      if (this.placing) this.stopPlacing();
      else if (this.card.selected !== null) this.selectBuilding(null);
      else if (this.gameMenu.isOpen) this.gameMenu.close();
      else this.openGameMenu();
    } else if (e.code === 'KeyB') this.buildMenu.toggle();
  }

  // ---------- Geliştirici ----------

  /** Konsoldan erişim (yalnızca geliştirme sürümünde). */
  devHandle(): unknown {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const app = this;
    return {
      get state() {
        return app.state;
      },
      renderer: this.renderer,
      /** surgun.advance(12) → 12 ay ileri sar ve ekranı çiz. */
      advance: (months: number) => {
        for (let m = 0; m < months; m++) {
          this.runSteward();
          runTicks(this.state, TICKS_PER_MONTH);
        }
        this.renderer.render(this.state, 5, 1);
        this.hud.update(this.state, this.speed);
      },
      tap: (x: number, y: number) => this.onTap(x, y),
    };
  }
}

function centeredSite(type: BuildingType, tile: { x: number; y: number }, rot: 0 | 1): Site {
  const r = footprintOf(type, { x: 0, y: 0, rot });
  return { x: tile.x - Math.floor(r.w / 2), y: tile.y - Math.floor(r.h / 2), rot };
}

function seasonKey(state: GameState): number {
  const d = dateFromTick(state.tick);
  return d.year * 4 + Math.floor(d.month / 3);
}

function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31); // Tohum seçimi simülasyon dışında yapılır.
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
