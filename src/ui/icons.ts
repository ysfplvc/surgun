import type { AnimalId } from '../data/livestock';
import type { MaterialId, ResourceId } from '../data/resources';

/**
 * Arayüz düğmeleri için tek renkli (madalyon/kurdele uyumlu),
 * kaynaklar, gıdalar, hayvanlar ve rozetler için renkli-konturlu oyun SVG ikonları.
 */
const SVGS = {
  // ---------- Kırmızı madalyon & kontrol düğmeleri (currentColor) ----------
  build: `<svg viewBox="0 0 24 24"><path d="M14.5 3.5l6 6-2.5 2.5-6-6 2.5-2.5z" fill="currentColor"/><path d="M12 6L9.5 3.5 7 6l2.5 2.5"/><path d="M13 10.5L4.2 19.3a1.4 1.4 0 0 0 2 2L15 12.5"/></svg>`,
  jobs: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/></svg>`,
  village: `<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></svg>`,
  economy: `<svg viewBox="0 0 24 24"><path d="M4 19h16M7 16v-5M12 16V7M17 16v-8"/></svg>`,
  progress: `<svg viewBox="0 0 24 24"><path d="M4 9l4 3 4-6 4 6 4-3v9H4V9zM4 18h16"/></svg>`,
  alerts: `<svg viewBox="0 0 24 24"><path d="M18 15V10a6 6 0 1 0-12 0v5l-2 2h16l-2-2zM10 20a2 2 0 0 0 4 0"/></svg>`,
  menu: `<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>`,
  pause: `<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>`,
  play: `<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7V5z" fill="currentColor" stroke="none"/></svg>`,
  fast: `<svg viewBox="0 0 24 24"><path d="M5 6l7 6-7 6V6zm8 0l7 6-7 6V6z" fill="currentColor" stroke="none"/></svg>`,
  rotL: `<svg viewBox="0 0 24 24"><path d="M9 5L5 9l4 4"/><path d="M5 9h8a6 6 0 1 1-4.2 10.2"/></svg>`,
  rotR: `<svg viewBox="0 0 24 24"><path d="M15 5l4 4-4 4"/><path d="M19 9h-8a6 6 0 1 0 4.2 10.2"/></svg>`,
  plus: `<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>`,
  minus: `<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>`,
  home: `<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9H4v-9z"/></svg>`,
  check: `<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
  close: `<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
  book: `<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5z"/><path d="M8 7h8M8 11h6"/></svg>`,
  trash: `<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>`,
  pin: `<svg viewBox="0 0 24 24"><path d="M14 4l6 6-4 2-2 4-4-4-6 6M10 10l4 4"/></svg>`,
  user: `<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M5 20c0-3.8 3.1-6.5 7-6.5s7 2.7 7 6.5"/></svg>`,
  arrowUp: `<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>`,
  ban: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>`,
  road: `<svg viewBox="0 0 24 24"><path d="M8 3L4 21M16 3l4 18M12 6v3M12 12v3M12 18v2"/></svg>`,
  axe: `<svg viewBox="0 0 24 24"><path d="M14 4l6 4-4 5-5-4 3-5zM13 10L5 20"/></svg>`,
  broom: `<svg viewBox="0 0 24 24"><path d="M17 3l-6 9M7 14l7 4-3 3-7-4 3-3zM11 12l3 2"/></svg>`,
  storage: `<svg viewBox="0 0 24 24"><path d="M3 8l9-4 9 4v8l-9 4-9-4V8zM3 8l9 4 9-4M12 12v8"/></svg>`,
  service: `<svg viewBox="0 0 24 24"><path d="M12 3v4M10 5h4M5 12l7-5 7 5v9H5v-9zM10 21v-5h4v5"/></svg>`,
  crafts: `<svg viewBox="0 0 24 24"><path d="M4 18h16v-3H4v3zM6 15l2-6h8l2 6M9 9V6h6v3"/></svg>`,
  tree: `<svg viewBox="0 0 24 24"><path d="M12 3l6 8h-3l4 6H5l4-6H6l6-8zM12 17v4"/></svg>`,

  // ---------- Renkli & Gölgeli Oyun İkonları ----------
  pop: `<svg viewBox="0 0 24 24" stroke="#3b2313" stroke-width="1.3">
    <circle cx="16.5" cy="8.5" r="2.7" fill="#f3c596"/>
    <path d="M12.8 19.5c.3-3 1.9-4.8 4-4.8 2 0 3.3 1.6 3.7 4.8z" fill="#46729c"/>
    <circle cx="9.2" cy="7.5" r="3.4" fill="#f7cfa4"/>
    <path d="M3.2 20c.3-3.7 2.6-5.8 6-5.8s5.7 2.1 6 5.8z" fill="#b83b24"/>
  </svg>`,

  food: `<svg viewBox="0 0 24 24" stroke="#4a2c0c" stroke-width="1.2">
    <path d="M12 21V6" stroke="#8c5a18" stroke-width="1.8"/>
    <path d="M12 8C8.5 5 6 6.2 5.5 7.8c1.6 2 4.3 2.5 6.5.2z" fill="#f2c44c"/>
    <path d="M12 10.5C15.5 7.5 18 8.7 18.5 10.3c-1.6 2-4.3 2.5-6.5.2z" fill="#e5ab2e"/>
    <path d="M12 13.5C8.5 10.5 6 11.7 5.5 13.3c1.6 2 4.3 2.5 6.5.2z" fill="#f2c44c"/>
    <path d="M12 16C15.5 13 18 14.2 18.5 15.8c-1.6 2-4.3 2.5-6.5.2z" fill="#e5ab2e"/>
    <path d="M12 6.5c-1.3-2.5-.4-4 0-4.5.5.5 1.3 2 0 4.5z" fill="#f7d56e"/>
  </svg>`,

  fire: `<svg viewBox="0 0 24 24" stroke="#4d1d0c" stroke-width="1.2">
    <path d="M12.5 2.5c2 3.6 6 6.1 6 11a6.5 6.5 0 0 1-13 0c0-3 1.8-5.6 3.5-7.2-.2 1.8.8 3.2 2 3.5-.6-2.5.2-5.3 1.5-7.3z" fill="#e84f1d"/>
    <path d="M12 9.5c1.2 2 3.2 3.5 3.2 6a3.2 3.2 0 0 1-6.4 0c0-1.6.9-3 1.8-4-.1 1 .4 1.6 1 1.8-.3-1.2.1-2.6.4-3.8z" fill="#ffd24d" stroke="none"/>
  </svg>`,

  mood: `<svg viewBox="0 0 24 24" stroke="#52320e" stroke-width="1.3">
    <circle cx="12" cy="12" r="9.2" fill="#f7c948"/>
    <circle cx="8.8" cy="9.8" r="1.3" fill="#3d220c" stroke="none"/>
    <circle cx="15.2" cy="9.8" r="1.3" fill="#3d220c" stroke="none"/>
    <path d="M8 14.2c1.1 2 2.4 2.7 4 2.7s2.9-.7 4-2.7" fill="none" stroke="#3d220c" stroke-width="1.6"/>
  </svg>`,

  trade: `<svg viewBox="0 0 24 24" stroke="#4a2b0d" stroke-width="1.3">
    <path d="M12 3v17M7.5 20.5h9M5.5 7h13" stroke="#9e6d22" stroke-width="1.8"/>
    <path d="M5.5 7l-2.8 6h5.6z" fill="#e6b84c"/>
    <path d="M18.5 7l-2.8 6h5.6z" fill="#e6b84c"/>
    <circle cx="12" cy="6.8" r="1.6" fill="#f7d56e"/>
  </svg>`,

  lock: `<svg viewBox="0 0 24 24" stroke="#4a2e10" stroke-width="1.4">
    <path d="M8 11V7.8a4 4 0 0 1 8 0V11" fill="none" stroke="#858c94" stroke-width="2.2"/>
    <rect x="5" y="10.5" width="14" height="10" rx="2.2" fill="#d9a441"/>
    <rect x="6.5" y="11.8" width="11" height="2.4" rx="1" fill="#f7d577" stroke="none"/>
    <circle cx="12" cy="15.5" r="1.4" fill="#4a2e10" stroke="none"/>
  </svg>`,

  warn: `<svg viewBox="0 0 24 24" stroke="#4d2608" stroke-width="1.3">
    <path d="M12 3L2.4 20h19.2z" fill="#f2b830"/>
    <path d="M12 9v5.2" stroke="#3d1e06" stroke-width="2"/>
    <circle cx="12" cy="17" r="1.2" fill="#3d1e06" stroke="none"/>
  </svg>`,

  danger: `<svg viewBox="0 0 24 24" stroke="#4d100c" stroke-width="1.3">
    <circle cx="12" cy="12" r="9.2" fill="#d43528"/>
    <path d="M12 7v6" stroke="#fff6e0" stroke-width="2.2"/>
    <circle cx="12" cy="16.5" r="1.3" fill="#fff6e0" stroke="none"/>
  </svg>`,

  star: `<svg viewBox="0 0 24 24" stroke="#5c380c" stroke-width="1.2">
    <path d="M12 2.8l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.6l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z" fill="#f5c542"/>
  </svg>`,

  scroll: `<svg viewBox="0 0 24 24" stroke="#4f3216" stroke-width="1.3">
    <path d="M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="#f2dfb8"/>
    <path d="M8 9h7M8 13h7M8 16.5h4" stroke="#7d532b" stroke-width="1.4"/>
  </svg>`,

  trophy: `<svg viewBox="0 0 24 24" stroke="#52320c" stroke-width="1.3">
    <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" fill="#f2bf3c"/>
    <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" fill="none" stroke="#c98e20" stroke-width="1.8"/>
    <path d="M12 14v5M8 20h8" stroke="#c98e20" stroke-width="2"/>
  </svg>`,

  castle: `<svg viewBox="0 0 24 24" stroke="#3c332c" stroke-width="1.3">
    <path d="M4 20V8h3v3h3V6h4v5h3V8h3v12H4z" fill="#b5b2aa"/>
    <path d="M10 20v-5a2 2 0 0 1 4 0v5z" fill="#6b3e1f"/>
  </svg>`,

  snowflake: `<svg viewBox="0 0 24 24" stroke="#5da8d9" stroke-width="1.8">
    <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"/>
    <circle cx="12" cy="12" r="2.2" fill="#d9f1ff" stroke="#4287b5" stroke-width="1.2"/>
  </svg>`,

  bag: `<svg viewBox="0 0 24 24" stroke="#4a2b12" stroke-width="1.3">
    <path d="M8 8V6a4 4 0 0 1 8 0v2" fill="none" stroke="#784b26" stroke-width="1.8"/>
    <path d="M4.5 8.5h15l-1.3 11.5H5.8z" fill="#b8763e"/>
    <path d="M4.5 11.5h15" stroke="#784b26" stroke-width="1.4"/>
  </svg>`,

  // ---------- Kaynaklar & Malzemeler (Renkli, Dolgulu, Konturlu) ----------
  logs: `<svg viewBox="0 0 24 24" stroke="#3d210e" stroke-width="1.3">
    <path d="M5.5 7.5h12.2c1.6 0 2.8 2 2.8 4.5s-1.2 4.5-2.8 4.5H5.5z" fill="#9c5e2b"/>
    <path d="M7.5 10.2h9.5M8.5 13.8h8" stroke="#6b3b16" stroke-width="1.1"/>
    <ellipse cx="5.8" cy="12" rx="2.7" ry="4.5" fill="#e6be8a"/>
    <ellipse cx="5.8" cy="12" rx="1.1" ry="2" fill="none" stroke="#9c5e2b" stroke-width="1"/>
  </svg>`,

  stone: `<svg viewBox="0 0 24 24" stroke="#2f363b" stroke-width="1.3">
    <path d="M3.5 16.5L6.5 8l6.2-3.5 7 3.8 1 7.7-5.5 3.2H7.2z" fill="#8f9aa3"/>
    <path d="M6.5 8l6.2-3.5 4.2 3.2-4.6 3.8-5.8-1z" fill="#c7d0d6" stroke="none"/>
    <path d="M12.3 11.5l7.4-3.2 1 7.7-5.5 3.2-3.5-2.2z" fill="#6b767f" stroke="none"/>
  </svg>`,

  flour: `<svg viewBox="0 0 24 24" stroke="#5c4628" stroke-width="1.3">
    <path d="M8.5 6.5h7l2.5 13.5H6z" fill="#f5ecd6"/>
    <path d="M9 6.5l1.2-3h3.6l1.2 3" fill="#e0cda6"/>
    <path d="M8.2 7.2h7.6" stroke="#b57c3a" stroke-width="1.8"/>
  </svg>`,

  iron_ore: `<svg viewBox="0 0 24 24" stroke="#2c3036" stroke-width="1.3">
    <path d="M3.5 17.5L7.5 7l5.5-2.5 7.5 5-1 8.5-6 2.5H7z" fill="#68707a"/>
    <path d="M9 10.5l3-1.8 2 2.4-2.8 2z" fill="#d98a4a" stroke="none"/>
    <path d="M14.5 14l2.8-1.2.8 2.6-2.8 1.2z" fill="#c97236" stroke="none"/>
  </svg>`,

  coal: `<svg viewBox="0 0 24 24" stroke="#18191c" stroke-width="1.3">
    <path d="M5 16l2.5-8 5.8-3 6.2 4.5-1.2 7.5-6.3 2.5z" fill="#3a3d42"/>
    <path d="M7.5 8l5.8-3 3.2 2.6-4.2 3.2z" fill="#5e646e" stroke="none"/>
  </svg>`,

  iron: `<svg viewBox="0 0 24 24" stroke="#2b333b" stroke-width="1.3">
    <path d="M4 17.5l3.2-7.5h9.6l3.2 7.5z" fill="#8fa0ad"/>
    <path d="M7.2 10l2-3h5.6l2 3z" fill="#cdd9e3"/>
  </svg>`,

  hide: `<svg viewBox="0 0 24 24" stroke="#4a2b14" stroke-width="1.3">
    <path d="M6 4.8l3.2 2.2h5.6L18 4.8l-1 5.2 2.2 4.2-3.2 5-4-2-4 2-3.2-5L7 10z" fill="#b87b4b"/>
    <path d="M9.2 9.5h5.6v5H9.2z" fill="#996136" stroke="none" opacity="0.5"/>
  </svg>`,

  leather: `<svg viewBox="0 0 24 24" stroke="#3d200d" stroke-width="1.3">
    <rect x="4" y="6" width="16" height="12" rx="2.5" fill="#8f4f22"/>
    <path d="M8.5 6v12M15.5 6v12" stroke="#5e3011" stroke-width="1.3"/>
  </svg>`,

  tools: `<svg viewBox="0 0 24 24" stroke="#332214" stroke-width="1.3">
    <path d="M13 10.5L4.5 19a1.6 1.6 0 0 0 2.2 2.2L15.2 12.7" fill="#a86934"/>
    <path d="M13.5 4l6.5 6.5-3 3-6.5-6.5z" fill="#97a4ad"/>
    <path d="M12.5 5.5L9.5 3 7.2 5.3l2.8 2.8z" fill="#6f7c85"/>
  </svg>`,

  clothes: `<svg viewBox="0 0 24 24" stroke="#362418" stroke-width="1.3">
    <path d="M8 4.5l4 2.2 4-2.2 4.2 4-3 3.2V20H6.8v-8.3l-3-3.2z" fill="#4f7ba3"/>
    <path d="M10.5 6.5h3V20h-3z" fill="#3a5e80" stroke="none"/>
  </svg>`,

  beer: `<svg viewBox="0 0 24 24" stroke="#47280e" stroke-width="1.3">
    <path d="M15 10h3a2.2 2.2 0 0 1 0 4.4h-3" fill="none" stroke="#8c5824" stroke-width="2"/>
    <path d="M6 8.5h9v10.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" fill="#d98c2b"/>
    <path d="M5.5 8.5a3 3 0 0 1 3-3.2c1 0 1.8.4 2.5 1a3 3 0 0 1 4.5 2.2z" fill="#fff7e0"/>
  </svg>`,

  herbs: `<svg viewBox="0 0 24 24" stroke="#1f4722" stroke-width="1.3">
    <path d="M12 21V8" stroke="#2d6630" stroke-width="1.8"/>
    <path d="M12 13.5C6.8 13.5 4.8 9.2 4.8 5c4.2 0 7.2 2.2 7.2 8.5z" fill="#5da649"/>
    <path d="M12 15.5c5.2 0 7.2-4.3 7.2-8.5-4.2 0-7.2 2.2-7.2 8.5z" fill="#468c37"/>
  </svg>`,

  wool: `<svg viewBox="0 0 24 24" stroke="#52463a" stroke-width="1.3">
    <circle cx="12" cy="12" r="7.5" fill="#f0e8d8"/>
    <path d="M6.8 9.2c3.2 1.2 7.2 1.2 10.4 0M5.8 13.2c4.2 1.2 8.2 1.2 12.4 0M8 17c3-1 5-1 8 0" fill="none" stroke="#b5a692" stroke-width="1.2"/>
  </svg>`,

  cloth: `<svg viewBox="0 0 24 24" stroke="#472c21" stroke-width="1.3">
    <rect x="4.5" y="6" width="15" height="12" rx="1.5" fill="#d96b4e"/>
    <path d="M4.5 10h15M4.5 14h15M9.5 6v12M14.5 6v12" stroke="#a6432b" stroke-width="1.1"/>
  </svg>`,

  lumber: `<svg viewBox="0 0 24 24" stroke="#4a2b12" stroke-width="1.3">
    <rect x="4" y="14" width="16" height="4.2" rx="0.8" fill="#c78b4a"/>
    <rect x="3" y="9.8" width="18" height="4.2" rx="0.8" fill="#deb073"/>
    <rect x="5" y="5.6" width="14" height="4.2" rx="0.8" fill="#ecc791"/>
  </svg>`,

  clay: `<svg viewBox="0 0 24 24" stroke="#4a2614" stroke-width="1.3">
    <path d="M3.5 16.5c0-4.2 3.2-7.5 8.5-7.5s8.5 3.3 8.5 7.5c0 2.2-2.4 3.2-8.5 3.2s-8.5-1-8.5-3.2z" fill="#b5673d"/>
    <path d="M7.5 12.2c1.5-1.2 4.5-1.5 7-.5" fill="none" stroke="#d98e62" stroke-width="1.4"/>
  </svg>`,

  bricks: `<svg viewBox="0 0 24 24" stroke="#4a1d12" stroke-width="1.3">
    <rect x="3.5" y="12.5" width="8.5" height="5.5" rx="0.8" fill="#bf482c"/>
    <rect x="12" y="12.5" width="8.5" height="5.5" rx="0.8" fill="#a63820"/>
    <rect x="7.5" y="7" width="9" height="5.5" rx="0.8" fill="#d45a3b"/>
  </svg>`,

  silver: `<svg viewBox="0 0 24 24" stroke="#4d545c" stroke-width="1.3">
    <circle cx="12" cy="12" r="8.2" fill="#d5dde3"/>
    <circle cx="12" cy="12" r="5" fill="#eef4f7" stroke="#8f9aa3" stroke-width="1.1"/>
  </svg>`,

  // ---------- Gıdalar ----------
  bread: `<svg viewBox="0 0 24 24" stroke="#522c0f" stroke-width="1.3">
    <path d="M3.5 14.5c0-4.2 3.6-7.5 8.5-7.5s8.5 3.3 8.5 7.5v3.2h-17z" fill="#d9933b"/>
    <path d="M8.5 9.2l1.2 3.2M13.5 9.2l1.2 3.2" stroke="#8f531a" stroke-width="1.5"/>
  </svg>`,

  vegetable: `<svg viewBox="0 0 24 24" stroke="#4a260c" stroke-width="1.3">
    <path d="M15.5 4.5l3.5-1M16.5 7.2l3.5 1.2M13.5 4.2l1.5-2.5" stroke="#49913b" stroke-width="1.8"/>
    <path d="M14 5.5l4.2 4.2-9.5 10.8-3.8-3.8z" fill="#e87924"/>
  </svg>`,

  fruit: `<svg viewBox="0 0 24 24" stroke="#3b1628" stroke-width="1.3">
    <circle cx="8.8" cy="14.5" r="4.2" fill="#6b3fa0"/>
    <circle cx="15.2" cy="14.5" r="4.2" fill="#58308a"/>
    <circle cx="12" cy="9.5" r="4" fill="#7f52b8"/>
    <path d="M12 5.5c1-2 2.8-2.5 4-2.2" fill="none" stroke="#49913b" stroke-width="1.8"/>
  </svg>`,

  meat: `<svg viewBox="0 0 24 24" stroke="#471a14" stroke-width="1.3">
    <path d="M4.5 13.8c0-4 3.6-7.2 7.8-7.2 3.8 0 7.2 2.6 7.2 6.4s-3 6.4-7.2 6.4c-4.2 0-7.8-2.2-7.8-5.6z" fill="#bf3f30"/>
    <circle cx="13.2" cy="12.8" r="2.2" fill="#f5e6cc" stroke="#8c2b20" stroke-width="1"/>
  </svg>`,

  fish: `<svg viewBox="0 0 24 24" stroke="#243c4d" stroke-width="1.3">
    <path d="M3 12c3.2-4.2 8.2-5.2 12.2-2.2l5.8-3v10.4l-5.8-3C11.2 17.2 6.2 16.2 3 12z" fill="#6aa3c7"/>
    <circle cx="8.2" cy="11.2" r="1" fill="#1e2d38" stroke="none"/>
  </svg>`,

  milk: `<svg viewBox="0 0 24 24" stroke="#3b4d5c" stroke-width="1.3">
    <path d="M9 4h6v3l2.2 4.2v8.8H6.8v-8.8L9 7z" fill="#f7fafc"/>
    <path d="M6.8 12.5h10.4v7.5H6.8z" fill="#d9eaf5" stroke="none"/>
    <path d="M8.5 4h7" stroke="#5b7a94" stroke-width="1.8"/>
  </svg>`,

  eggs: `<svg viewBox="0 0 24 24" stroke="#5c4732" stroke-width="1.3">
    <path d="M12 4.2c3.6 0 6.2 5.6 6.2 10.2a6.2 6.2 0 0 1-12.4 0c0-4.6 2.6-10.2 6.2-10.2z" fill="#f7ebd2"/>
  </svg>`,

  cheese: `<svg viewBox="0 0 24 24" stroke="#5c3b0e" stroke-width="1.3">
    <path d="M3 12.5L16 5.8l5 5.2v7.2H3z" fill="#f5c542"/>
    <path d="M3 12.5h18" stroke="#c98e1e" stroke-width="1.3"/>
    <circle cx="8.8" cy="15.5" r="1.2" fill="#c98e1e" stroke="none"/>
    <circle cx="15" cy="15.2" r="1.5" fill="#c98e1e" stroke="none"/>
  </svg>`,

  // ---------- Hayvanlar ----------
  sheep: `<svg viewBox="0 0 24 24" stroke="#3d342b" stroke-width="1.3">
    <path d="M8.5 16.5v3.5M14 16.5v3.5" stroke="#4a3c30" stroke-width="1.8"/>
    <circle cx="11" cy="12" r="5.5" fill="#f5efe2"/>
    <circle cx="17.5" cy="10.5" r="2.5" fill="#4a3c30"/>
  </svg>`,

  cow: `<svg viewBox="0 0 24 24" stroke="#36271c" stroke-width="1.3">
    <path d="M7.5 15.5v4.5M15 15.5v4.5" stroke="#4a3525" stroke-width="1.8"/>
    <rect x="4.8" y="8.8" width="12.2" height="7.4" rx="2.2" fill="#f2ece1"/>
    <circle cx="9.2" cy="12" r="2" fill="#593c26" stroke="none"/>
    <path d="M17 10l3.2-1v4.2L17 14.2z" fill="#c79e79"/>
  </svg>`,

  chicken: `<svg viewBox="0 0 24 24" stroke="#472814" stroke-width="1.3">
    <path d="M10 17v3M13 17v3" stroke="#d48824" stroke-width="1.6"/>
    <circle cx="11" cy="13" r="4.6" fill="#f5ecd8"/>
    <circle cx="15.5" cy="8.8" r="2.3" fill="#f5ecd8"/>
    <path d="M17.5 8.5l2.2.6-2.2 1.1z" fill="#e68a1e"/>
    <path d="M14.5 6.5c.3-1 1.5-1 1.8 0" fill="#cf2e22" stroke="none"/>
  </svg>`,

  pig: `<svg viewBox="0 0 24 24" stroke="#5c2d34" stroke-width="1.3">
    <path d="M8.2 16.5v3.5M15 16.5v3.5" stroke="#a65b68" stroke-width="1.8"/>
    <ellipse cx="11.5" cy="12.5" rx="6.6" ry="4.6" fill="#f2a7b3"/>
    <circle cx="18.6" cy="12.5" r="2" fill="#e08495"/>
  </svg>`,
} as const;

export type UiIconId = keyof typeof SVGS;

const RESOURCE_ICON: Record<ResourceId, UiIconId> = {
  logs: 'logs',
  firewood: 'fire',
  stone: 'stone',
  flour: 'flour',
  iron_ore: 'iron_ore',
  coal: 'coal',
  iron: 'iron',
  hide: 'hide',
  leather: 'leather',
  tools: 'tools',
  clothes: 'clothes',
  beer: 'beer',
  herbs: 'herbs',
  barley: 'food',
  wool: 'wool',
  cloth: 'cloth',
  lumber: 'lumber',
  clay: 'clay',
  bricks: 'bricks',
  silver: 'silver',
  wheat: 'food',
  bread: 'bread',
  vegetable: 'vegetable',
  fruit: 'fruit',
  meat: 'meat',
  fish: 'fish',
  smoked: 'meat',
  milk: 'milk',
  eggs: 'eggs',
  cheese: 'cheese',
};

const ANIMAL_ICON: Record<AnimalId, UiIconId> = {
  sheep: 'sheep',
  cow: 'cow',
  chicken: 'chicken',
  pig: 'pig',
};

export function svgIcon(id: UiIconId, className = 'ui-svg'): HTMLElement {
  const span = document.createElement('span');
  span.className = className;
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = SVGS[id];
  return span;
}

export function resourceSvg(res: ResourceId, className = 'ui-svg res-svg'): HTMLElement {
  return svgIcon(RESOURCE_ICON[res], className);
}

export function animalSvg(kind: AnimalId, className = 'ui-svg res-svg'): HTMLElement {
  return svgIcon(ANIMAL_ICON[kind], className);
}

/** Malzeme maliyetini renkli SVG ikon + sayı listesi olarak kurar. */
export function materialsEl(cost: Partial<Record<MaterialId, number>>): HTMLElement {
  const wrap = document.createElement('span');
  wrap.className = 'cost-list';
  const keys = Object.keys(cost) as MaterialId[];
  if (keys.length === 0) {
    wrap.textContent = '—';
    return wrap;
  }
  for (const k of keys) {
    const item = document.createElement('span');
    item.className = 'cost-item';
    item.append(resourceSvg(k, 'ui-svg cost-svg'), document.createTextNode(String(cost[k] ?? 0)));
    wrap.append(item);
  }
  return wrap;
}