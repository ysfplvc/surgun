import './ui/styles.css';
import { GameRenderer } from './render/renderer';
import { createInitialState, FixedStepClock } from './sim/simulation';
import type { Speed } from './sim/state';
import { Hud } from './ui/hud';

/**
 * Giriş noktası: simülasyonu, görselleştirmeyi ve arayüzü birbirine bağlar.
 * Mantık burada yaşamaz; burası yalnızca bir "kablolama" dosyasıdır.
 */

const canvasHost = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');
if (!canvasHost || !uiRoot) throw new Error('index.html içinde #game-canvas veya #ui-root bulunamadı.');

const seed = Math.floor(Math.random() * 2 ** 31); // Tohum seçimi simülasyon dışında yapılır.
const state = createInitialState(seed);
const clock = new FixedStepClock();
let speed: Speed = 1;

const renderer = new GameRenderer(canvasHost, seed);
const hud = new Hud(uiRoot, {
  setSpeed: (s) => (speed = s),
  rotateCamera: (dir) => renderer.isoCamera.rotate(dir),
  zoomCamera: (factor) => renderer.isoCamera.zoomBy(factor),
  resetCamera: () => renderer.isoCamera.reset(),
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') speed = speed === 0 ? 1 : 0;
  else if (e.code === 'Digit1') speed = 1;
  else if (e.code === 'Digit2') speed = 2;
  else if (e.code === 'Digit3') speed = 4;
});

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  clock.update(state, dt, speed);
  renderer.render(state, dt);
  hud.update(state, speed);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Geliştirme sırasında konsoldan duruma bakabilmek için.
if (import.meta.env.DEV) {
  (window as unknown as { surgun: unknown }).surgun = { state, renderer };
}
