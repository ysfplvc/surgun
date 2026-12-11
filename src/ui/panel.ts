import { TICKS_PER_DAY } from '../data/calendar';
import type { GameState } from '../sim/state';
import { button, el } from './dom';

export type PanelId = 'build' | 'jobs' | 'village' | 'economy' | 'progress' | 'alerts' | 'trade' | 'guide';

/**
 * Yan / alt panel tabanı (GDD 18).
 *  - Telefonda alttan açılan çekmece, masaüstünde sağa yaslanmış sütun (styles.css).
 *  - Aynı anda tek panel açıktır; açma/kapama App'te yönetilir.
 *  - İçerik yalnızca panel açıkken ve `key()` değişince yeniden çizilir
 *    (varsayılan: günde bir). Etkileşimden sonra `invalidate()` çağrılır.
 */
export abstract class Panel {
  readonly box = el('div', 'parchment-card side-panel');
  protected readonly head = el('div', 'panel-head');
  protected readonly body = el('div', 'panel-body');
  private lastKey = '';

  constructor(root: HTMLElement, title: string, onClose: () => void) {
    this.head.append(el('span', 'font-medieval', title), button('✕', onClose, 'btn btn-close'));
    this.box.append(this.head, this.body);
    this.box.hidden = true;
    root.append(this.box);
  }

  get isOpen(): boolean {
    return !this.box.hidden;
  }

  setOpen(open: boolean): void {
    if (open === this.isOpen) return;
    this.box.hidden = !open;
    this.invalidate();
  }

  invalidate(): void {
    this.lastKey = '';
  }

  update(state: GameState): void {
    if (!this.isOpen) return;
    const key = this.key(state);
    if (key === this.lastKey) return;
    this.lastKey = key;
    // Yeniden çizim kaydırmayı başa almasın (ör. takas listesinde + / −).
    const top = this.body.scrollTop;
    const boxTop = this.box.scrollTop;
    this.render(state);
    this.body.scrollTop = top;
    this.box.scrollTop = boxTop;
  }

  /** Değişince yeniden çizim tetiklenen anahtar. */
  protected key(state: GameState): string {
    return String(Math.floor(state.tick / TICKS_PER_DAY));
  }

  protected abstract render(state: GameState): void;
}

/** Bölüm başlığı. */
export function section(title: string): HTMLElement {
  return el('div', 'panel-section', title);
}

/** "Etiket ··· değer" satırı. */
export function statRow(label: string, value: string, className = ''): HTMLElement {
  const row = el('div', `stat-row ${className}`.trim());
  row.append(el('span', 'stat-label', label), el('span', 'stat-value', value));
  return row;
}

/** Sekme / süzgeç düğmeleri. Seçim değişince onChange çağrılır. */
export function segmented<T extends string>(
  options: readonly { id: T; label: string }[],
  selected: T,
  onChange: (id: T) => void,
): HTMLElement {
  const box = el('div', 'segmented');
  for (const o of options) {
    const b = button(o.label, () => onChange(o.id), `btn seg${o.id === selected ? ' active' : ''}`);
    box.append(b);
  }
  return box;
}
