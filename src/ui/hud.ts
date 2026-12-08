import { SEASONS } from '../data/calendar';
import { t } from '../i18n';
import { dateFromTick, monthDef } from '../sim/calendar';
import { ageOf, averageHealth, foodMonthsLeft, totalFood } from '../sim/queries';
import { averageHappiness } from '../sim/systems/happiness';
import { TICKS_PER_DAY } from '../data/calendar';
import { FAST_SPEEDS, SPEEDS, type GameState, type Speed } from '../sim/state';
import { storageUse } from '../sim/storage';
import type { Alert } from '../sim/forecast';
import { loadCameraMode } from '../render/camera-config';
import { button, el } from './dom';
import type { PanelId } from './panel';

export interface HudActions {
  setSpeed(speed: Speed): void;
  rotateCamera(direction: 1 | -1): void;
  zoomCamera(factor: number): void;
  resetCamera(): void;
  openPanel(panel: PanelId): void;
}


/**
 * Üst çubuk (tarih, mevsim, hız) ve kamera düğmeleri.
 * Sadece metin değiştiğinde DOM'a dokunur; her karede çağrılması ucuzdur.
 */
export class Hud {
  private readonly icon = el('span', 'icon');
  private readonly year = el('span', 'year');
  private readonly date = el('span', 'date');
  private readonly progressBar = el('div');
  private readonly speedButtons = new Map<Speed, HTMLButtonElement>();
  private readonly fastButton = el('button', 'btn', `${FAST_SPEEDS[0]}x`);
  private shownSpeed: Speed = 1;
  private lastDateText = '';
  private readonly rotateButtons: HTMLButtonElement[] = [];

  constructor(root: HTMLElement, actions: HudActions) {
    this.actions = actions;
    const top = el('div', 'top-bar');

    const pill = el('div', 'hud-glass date-pill');
    const textCol = el('div');
    const line = el('div');
    line.append(this.year, el('span', 'sep', '•'), this.date);
    const progress = el('div', 'progress');
    progress.append(this.progressBar);
    textCol.append(line, progress);
    pill.append(this.icon, textCol);

    const speeds = el('div', 'hud-glass speed-group');
    for (const speed of SPEEDS) {
      if (FAST_SPEEDS.includes(speed)) continue;
      const btn = el('button', 'btn', speed === 0 ? '⏸' : `${speed}x`);
      btn.title = speed === 0 ? t('hud.pause') : t('hud.speed', { speed });
      btn.addEventListener('click', () => actions.setSpeed(speed));
      this.speedButtons.set(speed, btn);
      speeds.append(btn);
    }
    // 8x / 16x tek düğmede: dokundukça sıradaki deneme hızına geçer (telefonda yer dar).
    this.fastButton.title = t('hud.fast');
    this.fastButton.addEventListener('click', () => {
      const i = FAST_SPEEDS.indexOf(this.shownSpeed);
      actions.setSpeed(FAST_SPEEDS[(i + 1) % FAST_SPEEDS.length]!);
    });
    speeds.append(this.fastButton);

    top.append(pill, speeds);

    const cam = el('div', 'hud-glass camera-controls');
    const camButtons: [string, string, () => void][] = [
      ['↺', t('camera.rotateLeft'), () => actions.rotateCamera(-1)],
      ['↻', t('camera.rotateRight'), () => actions.rotateCamera(1)],
      ['+', t('camera.zoomIn'), () => actions.zoomCamera(0.8)],
      ['−', t('camera.zoomOut'), () => actions.zoomCamera(1.25)],
      ['⌂', t('camera.reset'), () => actions.resetCamera()],
    ];
    for (const [label, title, onClick] of camButtons) {
      const btn = el('button', 'btn', label);
      btn.title = title;
      btn.addEventListener('click', onClick);
      if (label === '↺' || label === '↻') this.rotateButtons.push(btn);
      cam.append(btn);
    }
    this.setCameraRotation(loadCameraMode() !== 'fixed');

    this.banner = button('', () => actions.openPanel('alerts'), 'alert-banner');
    this.banner.hidden = true;
    root.append(top, this.resourceBar, this.banner, cam, this.logBox);
  }

  private readonly banner: HTMLButtonElement;

  /** Kamera döndürme düğmeleri yalnızca döndürme açıkken görünür (Ayarlar → Kamera). */
  setCameraRotation(on: boolean): void {
    for (const b of this.rotateButtons) b.hidden = !on;
  }

  private readonly actions: HudActions;

  /** Kritik uyarı şeridi: ilk kritik uyarı ve toplam sayısı. */
  setAlerts(alerts: readonly Alert[]): void {
    const critical = alerts.filter((a) => a.level === 'critical');
    const first = critical[0];
    this.banner.hidden = !first;
    if (first) this.banner.textContent = `⛔ ${t(first.key, first.params)}${critical.length > 1 ? ` (+${critical.length - 1})` : ''}`;
  }

  private readonly resourceBar = el('div', 'resource-bar');
  private readonly logBox = el('div', 'hud-glass log-box');
  private readonly chips = new Map<string, { box: HTMLElement; value: HTMLElement; sub: HTMLElement }>();
  private lastLogTick = -1;

  /** Yeni oyun / kayıt yüklemede günlüğün yeniden çizilmesi için. */
  reset(): void {
    this.lastLogTick = -1;
    this.lastDateText = '';
  }

  private chip(id: string, icon: string, label: string, panel: PanelId): { box: HTMLElement; value: HTMLElement; sub: HTMLElement } {
    let c = this.chips.get(id);
    if (!c) {
      const box = button('', () => this.actions.openPanel(panel), 'hud-glass chip');
      const value = el('span', 'chip-value');
      const sub = el('span', 'chip-sub');
      const text = el('div');
      text.append(el('span', 'chip-label', label), value, sub);
      box.title = label;
      box.append(el('span', 'chip-icon', icon), text);
      this.resourceBar.append(box);
      c = { box, value, sub };
      this.chips.set(id, c);
    }
    return c;
  }

  private updateResources(state: GameState): void {
    let children = 0;
    let adults = 0;
    let elders = 0;
    for (const c of state.citizens) {
      const a = ageOf(state, c);
      if (a < 16) children++;
      else if (a < 55) adults++;
      else elders++;
    }
    const pop = this.chip('pop', '👪', t('hud.population'), 'village');
    pop.value.textContent = String(state.citizens.length);
    pop.sub.textContent = t('hud.populationDetail', { children, adults, elders });

    const food = this.chip('food', '🌾', t('hud.food'), 'economy');
    food.value.textContent = Math.round(totalFood(state)).toLocaleString('tr-TR');
    const months = foodMonthsLeft(state);
    food.sub.textContent = t('hud.foodMonths', { months: Number.isFinite(months) ? months.toFixed(1) : '∞' });

    const wood = this.chip('wood', '🔥', t('hud.firewood'), 'economy');
    wood.value.textContent = Math.round(state.resources.firewood).toLocaleString('tr-TR');
    wood.sub.textContent = `${t('hud.logs')} ${Math.round(state.resources.logs)} · ${t('hud.stone')} ${Math.round(state.resources.stone)}`;

    const use = storageUse(state);
    const capacity = use.capacity.general + use.capacity.food + use.capacity.goods;
    const store = this.chip('storage', '📦', t('hud.storage'), 'economy');
    const full = capacity > 0 ? (use.food + use.goods) / capacity : 1;
    store.value.textContent = `%${Math.min(999, Math.round(full * 100))}`;
    store.sub.textContent = t('hud.storageDetail', {
      food: Math.round(use.food),
      goods: Math.round(use.goods),
      free: Math.round(Math.max(0, capacity - use.food - use.goods)),
    });
    store.value.classList.toggle('warn', full >= 0.95);

    const noTools = state.citizens.filter((c) => c.jobBuildingId !== null && c.tool <= 0).length;
    const noClothes = state.citizens.filter((c) => c.clothes <= 0).length;
    const goods = this.chip('goods', '🔨', `${t('hud.tools')} / ${t('hud.clothes')}`, 'economy');
    goods.value.textContent = `${Math.floor(state.resources.tools)} / ${Math.floor(state.resources.clothes)}`;
    goods.sub.textContent = t('hud.goodsDetail', { tools: noTools, clothes: noClothes });
    goods.value.classList.toggle('warn', noTools + noClothes > 0);

    const health = this.chip('health', '❤️', t('hud.health'), 'village');
    health.value.textContent = `%${Math.round(averageHealth(state))}`;
    health.sub.textContent = '';

    const sick = state.citizens.filter((c) => c.illness).length;
    const mood = averageHappiness(state);
    const happy = this.chip('happy', mood >= 60 ? '😊' : mood >= 40 ? '😐' : '😞', t('hud.happiness'), 'village');
    happy.value.textContent = `%${Math.round(mood)}`;
    happy.sub.textContent = sick > 0 ? t('hud.happinessDetail', { sick }) : '';
    happy.value.classList.toggle('warn', mood < 40 || sick >= 3);

    // Tüccar köydeyken görünür; dokununca takas paneli açılır.
    const m = state.merchant;
    const merchant = this.chip('merchant', '⚖️', t('nav.trade'), 'trade');
    merchant.box.hidden = !m;
    if (m) {
      merchant.value.textContent = t(`merchant.${m.kind}`);
      merchant.sub.textContent = t('trade.leaves', { days: Math.max(0, Math.ceil((m.leavesTick - state.tick) / TICKS_PER_DAY)) });
      merchant.value.classList.toggle('warn', m.plague);
    }
  }

  private updateLog(state: GameState): void {
    const last = state.log[state.log.length - 1];
    if (!last || last.tick === this.lastLogTick) return;
    this.lastLogTick = last.tick;
    this.logBox.replaceChildren(
      ...state.log.slice(-5).reverse().map((entry) => {
        const d = dateFromTick(entry.tick);
        const row = el('div', `log-row ${entry.severity}`);
        row.append(
          el('span', 'log-date', `${t(monthDef(d.month).nameKey)} ${d.year}`),
          el('span', '', t(entry.key, entry.params)),
        );
        return row;
      }),
    );
  }

  update(state: GameState, speed: Speed): void {
    this.updateResources(state);
    this.updateLog(state);
    const d = dateFromTick(state.tick);
    const dateText = t('hud.date', { day: d.day + 1, month: t(monthDef(d.month).nameKey) });
    const dateKey = `${d.year}|${dateText}`;
    if (dateKey !== this.lastDateText) {
      this.lastDateText = dateKey;
      this.date.textContent = dateText;
      this.year.textContent = t('hud.year', { year: d.year });
      const season = SEASONS[d.season];
      this.icon.textContent = season.icon;
      this.icon.title = t(season.nameKey);
      this.progressBar.style.width = `${(d.seasonProgress * 100).toFixed(1)}%`;
    }
    for (const [s, btn] of this.speedButtons) btn.classList.toggle('active', s === speed);
    if (speed !== this.shownSpeed) {
      this.shownSpeed = speed;
      const fast = FAST_SPEEDS.includes(speed);
      this.fastButton.classList.toggle('active', fast);
      this.fastButton.textContent = `${fast ? speed : FAST_SPEEDS[0]}x`;
    }
  }
}
