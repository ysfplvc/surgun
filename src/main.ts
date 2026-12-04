import './ui/styles.css';
import { App } from './app';

/**
 * Giriş noktası: uygulamayı sayfaya bağlar. Mantık burada yaşamaz.
 */

const canvasHost = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');
if (!canvasHost || !uiRoot) throw new Error('index.html içinde #game-canvas veya #ui-root bulunamadı.');

const app = new App(canvasHost, uiRoot);
app.start();

// Geliştirme sırasında konsoldan duruma bakabilmek için: surgun.state, surgun.advance(12)
if (import.meta.env.DEV) {
  (window as unknown as { surgun: unknown }).surgun = app.devHandle();
}
