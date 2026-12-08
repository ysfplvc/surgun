import { t } from '../i18n';
import { button, el } from './dom';
import type { PanelId } from './panel';

export interface NavActions {
  toggle(panel: PanelId): void;
  openMenu(): void;
}

/** Klavye kısayolları (masaüstü). Menü: Esc. */
export const PANEL_SHORTCUTS: Record<PanelId, { code: string; key: string }> = {
  build: { code: 'KeyB', key: 'B' },
  jobs: { code: 'KeyJ', key: 'J' },
  village: { code: 'KeyK', key: 'K' },
  economy: { code: 'KeyG', key: 'G' },
  progress: { code: 'KeyP', key: 'P' },
  alerts: { code: 'KeyN', key: 'N' },
  trade: { code: 'KeyT', key: 'T' },
  guide: { code: 'KeyH', key: 'H' },
};

const ITEMS: { id: PanelId; icon: string; label: string }[] = [
  { id: 'build', icon: '🔨', label: 'nav.build' },
  { id: 'jobs', icon: '👷', label: 'nav.jobs' },
  { id: 'village', icon: '👪', label: 'nav.village' },
  { id: 'economy', icon: '📊', label: 'nav.economy' },
  { id: 'progress', icon: '🏰', label: 'nav.progress' },
  { id: 'alerts', icon: '🔔', label: 'nav.alerts' },
];

/**
 * Alt gezinme çubuğu (GDD 18): telefonda ekranın altına yayılır, masaüstünde
 * ortada durur ve kısayolları ipucunda gösterir.
 */
export class NavBar {
  private readonly bar = el('nav', 'hud-glass nav-bar');
  private readonly buttons = new Map<PanelId, HTMLButtonElement>();
  private readonly badge = el('span', 'nav-badge');

  constructor(root: HTMLElement, actions: NavActions) {
    for (const item of ITEMS) {
      const label = t(item.label);
      const b = button('', () => actions.toggle(item.id), 'nav-btn', t('nav.shortcut', { label, key: PANEL_SHORTCUTS[item.id].key }));
      b.append(el('span', 'nav-icon', item.icon), el('span', 'nav-label', label));
      if (item.id === 'alerts') b.append(this.badge);
      this.buttons.set(item.id, b);
      this.bar.append(b);
    }
    const menu = button('', () => actions.openMenu(), 'nav-btn', t('nav.shortcut', { label: t('nav.menu'), key: 'Esc' }));
    menu.append(el('span', 'nav-icon', '☰'), el('span', 'nav-label', t('nav.menu')));
    this.bar.append(menu);
    this.badge.hidden = true;
    root.append(this.bar);
  }

  setVisible(visible: boolean): void {
    this.bar.hidden = !visible;
  }

  /** Öğreticinin gösterdiği düğme parlar. */
  setHint(panel: PanelId | null): void {
    for (const [id, b] of this.buttons) b.classList.toggle('hint', id === panel);
  }

  setActive(panel: PanelId | null): void {
    for (const [id, b] of this.buttons) b.classList.toggle('active', id === panel);
  }

  /** Bildirim rozeti: uyarı sayısı, kritik varsa kırmızı. */
  setBadge(count: number, critical: boolean): void {
    this.badge.hidden = count === 0;
    this.badge.textContent = count > 9 ? '9+' : String(count);
    this.badge.classList.toggle('critical', critical);
  }
}
