import { TICKS_PER_MONTH, TICKS_PER_YEAR } from '../data/calendar';
import { FOOD_IDS, FOODS, MATERIAL_IDS, MATERIALS, type FoodId, type ResourceId } from '../data/resources';
import { t } from '../i18n';
import { dateFromTick, monthDef } from '../sim/calendar';
import { forecast } from '../sim/forecast';
import { totalFood } from '../sim/queries';
import type { GameState, HistorySample } from '../sim/state';
import { storageUse } from '../sim/storage';
import { MATERIAL_ICONS } from './build-menu';
import { lineChart, type LinePoint } from './chart';
import { button, el } from './dom';
import { Panel, section, segmented } from './panel';

export interface EconomyPanelActions {
  close(): void;
  /** Rehberin üretim ağacını açar. */
  openTree(): void;
  /** Takas panelini açar (tüccar yokken de: itibar görünür). */
  openTrade(): void;
}

type Tab = 'stocks' | 'forecast' | 'charts';
type Range = 'decade' | 'all';
type Series = 'population' | 'food' | 'firewood' | 'logs' | 'stone' | 'tools' | 'clothes' | 'health' | 'happiness';
const SERIES: readonly Series[] = ['population', 'food', 'firewood', 'logs', 'stone', 'tools', 'clothes', 'health', 'happiness'];

export const FOOD_ICONS: Record<FoodId, string> = {
  smoked: '🥓',
  milk: '🥛',
  eggs: '🥚',
  cheese: '🧀',
  wheat: '🌾',
  bread: '🍞',
  vegetable: '🥕',
  fruit: '🫐',
  meat: '🍖',
  fish: '🐟',
};

/** Geçmişte izlenen kaynaklar (12 aylık değişim için). */
const TRACKED: Partial<Record<ResourceId, keyof HistorySample>> = {
  firewood: 'firewood',
  logs: 'logs',
  stone: 'stone',
  tools: 'tools',
  clothes: 'clothes',
};

const num = (x: number) => Math.round(x).toLocaleString('tr-TR');

/**
 * Ekonomi paneli (GDD 17.3, 18): stoklar ve 12 aylık değişim, tahminler,
 * geçmiş grafikleri.
 */
export class EconomyPanel extends Panel {
  private tab: Tab = 'stocks';
  private range: Range = 'decade';
  private series: Series = 'population';
  private readonly tabs = el('div');
  private readonly content = el('div');

  constructor(root: HTMLElement, actions: EconomyPanelActions) {
    super(root, t('economy.title'), () => actions.close());
    this.body.append(this.tabs, button(`🌳 ${t('economy.tree')}`, () => actions.openTree(), 'btn btn-wide tree-btn'), button(`⚖️ ${t('economy.trade')}`, () => actions.openTrade(), 'btn btn-wide tree-btn'), this.content);
  }

  protected override key(state: GameState): string {
    // Grafikler ayda bir değişir; diğer sekmeler günde bir.
    const time = this.tab === 'charts' ? Math.floor(state.tick / TICKS_PER_MONTH) : super.key(state);
    return `${this.tab}|${this.range}|${this.series}|${time}`;
  }

  private select(patch: Partial<{ tab: Tab; range: Range; series: Series }>): void {
    Object.assign(this, patch);
    this.invalidate();
  }

  protected render(state: GameState): void {
    this.tabs.replaceChildren(
      segmented<Tab>(
        [
          { id: 'stocks', label: t('economy.tab.stocks') },
          { id: 'forecast', label: t('economy.tab.forecast') },
          { id: 'charts', label: t('economy.tab.charts') },
        ],
        this.tab,
        (tab) => this.select({ tab }),
      ),
    );
    if (this.tab === 'stocks') this.renderStocks(state);
    else if (this.tab === 'forecast') this.renderForecast(state);
    else this.renderCharts(state);
  }

  private renderStocks(state: GameState): void {
    const monthly = state.history.monthly;
    const yearAgo = monthly.length > 12 ? monthly[monthly.length - 13] : undefined;
    const now = monthly[monthly.length - 1];
    const row = (icon: string, nameKey: string, value: number, change?: number) => {
      const r = el('div', 'stock-row');
      r.append(el('span', 'stock-icon', icon), el('span', 'stock-name', t(nameKey)), el('span', 'stock-value', num(value)));
      const delta = el('span', 'stock-delta');
      if (change !== undefined && Math.round(change) !== 0) {
        delta.textContent = `${change > 0 ? '▲' : '▼'} ${num(Math.abs(change))}`;
        delta.classList.add(change > 0 ? 'up' : 'down');
        delta.title = t('economy.change', { change: num(change) });
      }
      r.append(delta);
      return r;
    };
    const use = storageUse(state);
    const capacity = use.capacity.general + use.capacity.food + use.capacity.goods;
    const fill = capacity > 0 ? Math.min(1, (use.food + use.goods) / capacity) : 1;
    const bar = el('div', 'meter');
    const inner = el('div');
    inner.style.width = `${(fill * 100).toFixed(1)}%`;
    inner.classList.toggle('warn', fill >= 0.95);
    bar.append(inner);

    const food = el('div', 'stock-list');
    for (const id of FOOD_IDS) food.append(row(FOOD_ICONS[id], FOODS[id].nameKey, state.resources[id]));
    const materials = el('div', 'stock-list');
    const goods = el('div', 'stock-list');
    for (const id of MATERIAL_IDS) {
      const field = TRACKED[id];
      const change = field && yearAgo && now ? (now[field] as number) - (yearAgo[field] as number) : undefined;
      (MATERIALS[id].kind === 'goods' ? goods : materials).append(row(MATERIAL_ICONS[id], MATERIALS[id].nameKey, state.resources[id], change));
    }
    const foodChange = yearAgo && now ? now.food - yearAgo.food : undefined;
    this.content.replaceChildren(
      section(t('economy.storage')),
      bar,
      el(
        'div',
        'panel-hint',
        t('economy.storageValue', { food: num(use.food), goods: num(use.goods), free: num(Math.max(0, capacity - use.food - use.goods)) }),
      ),
      section(t('economy.group.food')),
      row('🍽️', 'hud.food', totalFood(state), foodChange),
      food,
      section(t('economy.group.materials')),
      materials,
      section(t('economy.group.goods')),
      goods,
    );
  }

  private renderForecast(state: GameState): void {
    const f = forecast(state);
    const line = (ok: boolean, text: string) => {
      const r = el('div', `forecast-row ${ok ? 'ok' : 'bad'}`);
      r.append(el('span', 'forecast-icon', ok ? '✔' : '⚠'), el('span', '', text));
      return r;
    };
    const rows: HTMLElement[] = [];
    rows.push(
      Number.isFinite(f.foodMonths)
        ? line(f.foodMonths >= 6, t('forecast.food', { months: f.foodMonths.toFixed(1) }))
        : line(true, t('forecast.foodInfinite')),
    );
    if (f.firewoodNeeded > 0) {
      const percent = Math.floor(f.firewoodCoverage * 100);
      rows.push(line(f.firewoodCoverage >= 1, t('forecast.firewood', { need: num(f.firewoodNeeded), percent: percent > 999 ? '999+' : percent })));
    } else rows.push(line(true, t('forecast.firewoodNone')));
    if (state.weather.harshWinter && state.weather.winterForecastDone) rows.push(line(false, t('forecast.harshWinter')));
    const toolPercent = f.toolHolders > 0 ? Math.round((f.toolsExpiring / f.toolHolders) * 100) : 0;
    rows.push(
      line(state.resources.tools >= f.toolsExpiring, t('forecast.tools', { percent: toolPercent, count: f.toolsExpiring, stock: Math.floor(state.resources.tools) })),
      line(state.resources.clothes >= f.clothesExpiring, t('forecast.clothes', { count: f.clothesExpiring, stock: Math.floor(state.resources.clothes) })),
      line(true, t('forecast.workforce', { count: f.workforce })),
      line(f.joiningSoon >= f.retiringSoon, t('forecast.retiring', { count: f.retiringSoon })),
      line(true, t('forecast.joining', { count: f.joiningSoon })),
    );
    const box = el('div', 'forecast-list');
    box.append(...rows);
    this.content.replaceChildren(box);
  }

  private renderCharts(state: GameState): void {
    const samples = this.range === 'decade' ? state.history.monthly : [...state.history.yearly, ...state.history.monthly.slice(-1)];
    const series = this.series;
    const unit = series === 'health' || series === 'happiness' ? '%' : '';
    const points: LinePoint[] = samples.filter((s) => s[series] !== undefined).map((s) => {
      const d = dateFromTick(s.tick);
      return {
        x: s.tick / TICKS_PER_YEAR,
        y: s[series] ?? 0,
        label: `${t(monthDef(d.month).nameKey)} ${t('hud.year', { year: d.year })}`,
      };
    });
    const chips = el('div', 'chip-row');
    for (const s of SERIES) {
      const b = el('button', `btn seg${s === series ? ' active' : ''}`, t(`series.${s}`));
      b.addEventListener('click', () => this.select({ series: s }));
      chips.append(b);
    }
    const ranges = segmented<Range>(
      [
        { id: 'decade', label: t('economy.range.decade') },
        { id: 'all', label: t('economy.range.all') },
      ],
      this.range,
      (range) => this.select({ range }),
    );
    const parts: HTMLElement[] = [chips, ranges, section(t(`series.${series}`))];
    if (points.length < 2) parts.push(el('p', 'panel-empty', t('economy.noData')));
    else {
      const fmt = (y: number) => `${unit}${num(y)}`;
      parts.push(
        lineChart(points, {
          format: fmt,
          tooltip: (p) => t('economy.chartTip', { date: p.label, value: fmt(p.y) }),
          xLabel: (x) => t('hud.year', { year: Math.floor(x) + 1 }),
        }),
        el(
          'div',
          'panel-hint',
          t('economy.chartMinMax', { min: fmt(Math.min(...points.map((p) => p.y))), max: fmt(Math.max(...points.map((p) => p.y))) }),
        ),
      );
    }
    this.content.replaceChildren(...parts);
  }
}

