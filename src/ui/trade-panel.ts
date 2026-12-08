import { TICKS_PER_DAY } from '../data/calendar';
import { RESOURCE_IDS, type ResourceId } from '../data/resources';
import { TRADE_VALUE, BUY_RATIO } from '../data/trade';
import { t } from '../i18n';
import type { GameState } from '../sim/state';
import { bundleBuyValue, bundleSellValue, reputation, tradeProblem, unitSellPrice, type Bundle } from '../sim/trade';
import { REPUTATION } from '../data/trade';
import { MATERIAL_ICONS } from './build-menu';
import { FOOD_ICONS } from './economy-panel';
import { button, el } from './dom';
import { Panel, section } from './panel';

export interface TradePanelActions {
  trade(give: Bundle, take: Bundle): boolean;
  close(): void;
}

/** Bir dokunuşta eklenen miktarlar: kısa dokunuş küçük, uzun liste için büyük adım. */
const STEPS = [1, 10, 50];

function icon(res: ResourceId): string {
  return (FOOD_ICONS as Record<string, string>)[res] ?? (MATERIAL_ICONS as Record<string, string>)[res] ?? '•';
}

/**
 * Takas paneli (GDD 15). Solda köyün verebileceği mallar, sağda tüccarın
 * malları. Her satırda − / + ile miktar seçilir; alt çubuk iki tarafın
 * değerini gösterir. Takas yalnızca verilen değer alınanı karşılarsa yapılır.
 */
export class TradePanel extends Panel {
  private give: Bundle = {};
  private take: Bundle = {};
  private step = 10;

  constructor(root: HTMLElement, private readonly actions: TradePanelActions) {
    super(root, t('nav.trade'), () => actions.close());
  }

  override setOpen(open: boolean): void {
    if (!open) {
      this.give = {};
      this.take = {};
    }
    super.setOpen(open);
  }

  protected override key(state: GameState): string {
    const m = state.merchant;
    return `${super.key(state)}|${m ? m.leavesTick : 0}|${Math.round(reputation(state))}|${JSON.stringify(this.give)}|${JSON.stringify(this.take)}|${this.step}`;
  }

  private adjust(side: 'give' | 'take', res: ResourceId, delta: number, max: number): void {
    const bundle = side === 'give' ? this.give : this.take;
    const v = Math.max(0, Math.min(Math.floor(max), (bundle[res] ?? 0) + delta));
    if (v > 0) bundle[res] = v;
    else delete bundle[res];
    this.invalidate();
  }

  private row(side: 'give' | 'take', res: ResourceId, have: number, price: number): HTMLElement {
    const bundle = side === 'give' ? this.give : this.take;
    const amount = bundle[res] ?? 0;
    const box = el('div', 'job-row trade-row');
    const name = el('div', 'job-name');
    name.append(
      el('span', '', t(`res.${res}`)),
      el('span', 'job-sub', `${t(side === 'give' ? 'trade.yourStock' : 'trade.theirStock', { amount: Math.floor(have) })} · ${t('trade.price', { price: price.toFixed(1) })}`),
    );
    const minus = button('−', () => this.adjust(side, res, -this.step, have), 'btn btn-lg');
    const plus = button('+', () => this.adjust(side, res, this.step, have), 'btn btn-lg');
    minus.disabled = amount <= 0;
    plus.disabled = amount >= Math.floor(have);
    box.append(el('span', 'job-icon', icon(res)), name, minus, el('span', 'job-count', String(amount)), plus);
    return box;
  }

  /** Ticaret itibarı ve etkileri (M11 aşama 4). */
  private reputationLine(state: GameState): HTMLElement {
    const rep = reputation(state);
    const k = rep / 100;
    return el('p', 'panel-hint', t('trade.reputation', {
      rep: Math.round(rep),
      stock: Math.round(k * REPUTATION.stockBonus * 100),
      price: Math.round(k * REPUTATION.priceBonus * 100),
      volume: Math.round(state.trade?.volume ?? 0),
    }));
  }

  protected render(state: GameState): void {
    const m = state.merchant;
    if (!m) {
      const hasPost = state.buildings.some((b) => b.type === 'trading_post' && b.complete);
      this.body.replaceChildren(el('p', 'panel-empty', t(hasPost ? 'trade.waiting' : 'trade.noPost')), this.reputationLine(state), el('p', 'panel-hint', t('trade.reputationHint')));
      return;
    }
    const days = Math.max(0, Math.ceil((m.leavesTick - state.tick) / TICKS_PER_DAY));
    const head = el('div', 'panel-summary', `${t('trade.title', { kind: `merchant.${m.kind}` })} · ${t('trade.leaves', { days })}`);
    const parts: HTMLElement[] = [head, this.reputationLine(state)];
    if (m.plague) parts.push(el('p', 'panel-hint warn', t('trade.sick')));

    // Adım seçimi
    const steps = el('div', 'segmented');
    for (const s of STEPS) {
      steps.append(button(`×${s}`, () => {
        this.step = s;
        this.invalidate();
      }, `btn seg${s === this.step ? ' active' : ''}`));
    }
    parts.push(steps);

    parts.push(section(t('trade.take')));
    for (const res of RESOURCE_IDS) {
      const have = m.stock[res] ?? 0;
      if (have >= 1) parts.push(this.row('take', res, have, TRADE_VALUE[res] * BUY_RATIO));
    }

    parts.push(section(t('trade.give')));
    for (const res of RESOURCE_IDS) {
      const have = state.resources[res];
      if (have >= 1) parts.push(this.row('give', res, have, unitSellPrice(state, res)));
    }

    const giveValue = bundleSellValue(state, this.give);
    const takeValue = bundleBuyValue(this.take);
    const problem = tradeProblem(state, this.give, this.take);
    const footer = el('div', 'trade-footer');
    const balance = el('div', `trade-balance${giveValue + 1e-9 >= takeValue ? '' : ' warn'}`, t('trade.balance', { give: giveValue.toFixed(1), take: takeValue.toFixed(1) }));
    const doBtn = button(t('trade.do'), () => {
      if (this.actions.trade(this.give, this.take)) {
        this.give = {};
        this.take = {};
      }
      this.invalidate();
    }, 'btn btn-ok btn-lg');
    doBtn.disabled = problem !== null;
    if (problem && problem !== 'trade.empty') doBtn.title = t(problem);
    const clear = button(t('trade.clear'), () => {
      this.give = {};
      this.take = {};
      this.invalidate();
    });
    const buttons = el('div', 'trade-buttons');
    buttons.append(clear, doBtn);
    footer.append(balance, ...(problem && problem !== 'trade.empty' ? [el('div', 'panel-hint warn', t(problem))] : []), buttons);
    parts.push(el('p', 'panel-hint', t('trade.hint')), footer);
    this.body.replaceChildren(...parts);
  }
}
