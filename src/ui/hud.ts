import { SEASONS } from '../data/calendar';
import { t } from '../i18n';
import { dateFromTick, monthDef } from '../sim/calendar';
import { SPEEDS, type GameState, type Speed } from '../sim/state';

export interface HudActions {
  setSpeed(speed: Speed): void;
  rotateCamera(direction: 1 | -1): void;
  zoomCamera(factor: number): void;
  resetCamera(): void;
}

/** Küçük yardımcı: öğe oluşturur. */
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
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
  private lastDateText = '';

  constructor(root: HTMLElement, actions: HudActions) {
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
      const btn = el('button', 'btn', speed === 0 ? '⏸' : `${speed}x`);
      btn.title = speed === 0 ? t('hud.pause') : t('hud.speed', { speed });
      btn.addEventListener('click', () => actions.setSpeed(speed));
      this.speedButtons.set(speed, btn);
      speeds.append(btn);
    }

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
      cam.append(btn);
    }

    const notice = el('div', 'hud-glass notice', t('m0.notice'));

    root.append(top, cam, notice);
  }

  update(state: GameState, speed: Speed): void {
    const d = dateFromTick(state.tick);
    const dateText = t('hud.date', { day: d.day + 1, month: t(monthDef(d.month).nameKey) });
    if (dateText !== this.lastDateText) {
      this.lastDateText = dateText;
      this.date.textContent = dateText;
      this.year.textContent = t('hud.year', { year: d.year });
      const season = SEASONS[d.season];
      this.icon.textContent = season.icon;
      this.icon.title = t(season.nameKey);
      this.progressBar.style.width = `${(d.seasonProgress * 100).toFixed(1)}%`;
    }
    for (const [s, btn] of this.speedButtons) btn.classList.toggle('active', s === speed);
  }
}
