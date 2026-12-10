import * as THREE from 'three';
import { coloredMerge, GEO, lambert } from './kit';

/**
 * Doğa modelleri: arazide yüzlerce/binlerce kez örneklenen (InstancedMesh) şekiller.
 *
 * Bu dosya yalnızca GEOMETRİ üretir; yerleştirme, mevsim rengi ve büyüme `terrain-view.ts`'tedir.
 * Kurallar:
 * - Her geometri köşe rengi (`color` özniteliği) taşır; `coloredMerge` bunu kendisi ekler.
 *   Taç ve ot geometrilerinde köşe rengi mevsim rengiyle ÇARPILIR: beyaz = tam mevsim rengi,
 *   koyu gri = gölgeli iç kısım. Gövde, kütük ve kayada köşe rengi gerçek renktir.
 * - Model tabanı y = 0'da, merkezi (0, 0)'dadır; boyutlar tam büyümüş hal için (1 birim = 1 karo).
 *   Büyüme ve çeşitlilik ölçekle yapılır (fidan ~0,3 kat).
 * - Çeşit dizileri boş olamaz; terrain-view her karoya karo karmasıyla bir çeşit seçer
 *   (her çeşit ayrı bir çizim çağrısıdır, o yüzden türe 2–4 çeşit yeter).
 * - Üçgen bütçeleri (örnek başına): ağaç (gövde + taç) ≤ 150, uzak tepe ağacı ≤ 16,
 *   kütük ≤ 40, kaya ≤ 60, çalı ≤ 80, ot tutamı ≤ 12, çiçek ≤ 20.
 */

export interface TreeModel {
  /** Gövde ve dallar: gerçek renkli, mevsimle değişmez. */
  trunk: THREE.BufferGeometry;
  /** Taç: köşe rengi mevsim rengiyle çarpılır, rüzgârda sallanır. */
  crown: THREE.BufferGeometry;
}

const BARK = 0x6b4a2b;
const BARK_DARK = 0x52361f;
const PINE_BARK = 0x7c4e30;
const BIRCH_BARK = 0xb8afa0;

/**
 * İğne yapraklı ağaç çeşitleri (her biri gövde + taç ≤ 150 üçgen):
 * 1) Sivri ladin (4 katlı dar külah), 2) Katmanlı köknar (geniş, 5 katlı), 3) Seyrek/uzun çam (yüksek gövde + üst öbekler).
 */
export function coniferModels(): TreeModel[] {
  // 1. Sivri ladin (90 üçgen: gövde 34 + taç 56)
  const spruce: TreeModel = {
    trunk: coloredMerge([
      { geo: GEO.cyl6, color: BARK, s: [0.18, 0.68, 0.18], p: [0, 0, 0] },
      { geo: GEO.cone4, color: BARK_DARK, s: [0.28, 0.22, 0.28], p: [0, 0, 0] },
    ]),
    crown: coloredMerge([
      { geo: GEO.cone, color: 0x9e9e9e, s: [1.12, 0.72, 1.12], p: [0, 0.42, 0], rotY: 0 },
      { geo: GEO.cone, color: 0xbcbcbc, s: [0.92, 0.68, 0.92], p: [0, 0.84, 0], rotY: 0.45 },
      { geo: GEO.cone, color: 0xdedede, s: [0.7, 0.62, 0.7], p: [0, 1.24, 0], rotY: 0.9 },
      { geo: GEO.cone, color: 0xffffff, s: [0.46, 0.64, 0.46], p: [0, 1.6, 0], rotY: 1.35 },
    ]),
  };

  // 2. Katmanlı köknar (104 üçgen: gövde 34 + taç 70)
  const fir: TreeModel = {
    trunk: coloredMerge([
      { geo: GEO.cyl6, color: 0x5e4026, s: [0.22, 0.78, 0.22], p: [0, 0, 0] },
      { geo: GEO.cone4, color: BARK_DARK, s: [0.32, 0.24, 0.32], p: [0, 0, 0] },
    ]),
    crown: coloredMerge([
      { geo: GEO.cone, color: 0x989898, s: [1.32, 0.56, 1.32], p: [0, 0.44, 0], rotY: 0.1 },
      { geo: GEO.cone, color: 0xb8b8b8, s: [1.1, 0.54, 1.1], p: [0, 0.78, 0], rotY: 0.6 },
      { geo: GEO.cone, color: 0xd8d8d8, s: [0.84, 0.52, 0.84], p: [0, 1.12, 0], rotY: 1.1 },
      { geo: GEO.cone, color: 0xf0f0f0, s: [0.58, 0.48, 0.58], p: [0, 1.44, 0], rotY: 0.3 },
      { geo: GEO.cone, color: 0xffffff, s: [0.34, 0.4, 0.34], p: [0, 1.72, 0], rotY: 0.8 },
    ]),
  };

  // 3. Seyrek / uzun çam (132 üçgen: gövde 58 + taç 74)
  const pine: TreeModel = {
    trunk: coloredMerge([
      { geo: GEO.cyl6, color: PINE_BARK, s: [0.18, 1.32, 0.18], p: [0, 0, 0], rotZ: 0.04 },
      { geo: GEO.cone4, color: BARK_DARK, s: [0.28, 0.22, 0.28], p: [0, 0, 0] },
      { geo: GEO.box, color: BARK, s: [0.06, 0.44, 0.06], p: [-0.04, 0.96, 0.03], rotY: 0.3, rotZ: 0.75 },
      { geo: GEO.box, color: BARK, s: [0.06, 0.42, 0.06], p: [0.04, 1.12, -0.04], rotY: -0.4, rotZ: -0.7 },
    ]),
    crown: coloredMerge([
      { geo: GEO.ico, color: 0xa4a4a4, s: [0.66, 0.34, 0.62], p: [-0.34, 1.12, 0.12], rotY: 0.4 },
      { geo: GEO.ico, color: 0xc8c8c8, s: [0.68, 0.36, 0.64], p: [0.32, 1.32, -0.14], rotY: 1.2 },
      { geo: GEO.ico, color: 0xe6e6e6, s: [0.92, 0.44, 0.88], p: [0, 1.54, 0.02], rotY: 0.7 },
      { geo: GEO.cone, color: 0xffffff, s: [0.68, 0.36, 0.68], p: [0.02, 1.8, 0] },
    ]),
  };

  return [spruce, fir, pine];
}

/**
 * Geniş yapraklı ağaç çeşitleri (her biri gövde + taç ≤ 150 üçgen):
 * 1) Yuvarlak meşe, 2) Uzun kavak / huş, 3) Geniş ıhlamur.
 */
export function broadleafModels(): TreeModel[] {
  // 1. Yuvarlak meşe (138 üçgen: gövde 58 + taç 80)
  const oak: TreeModel = {
    trunk: coloredMerge([
      { geo: GEO.cyl6, color: 0x66462a, s: [0.24, 0.88, 0.24], p: [0, 0, 0] },
      { geo: GEO.cone4, color: BARK_DARK, s: [0.36, 0.24, 0.36], p: [0, 0, 0] },
      { geo: GEO.box, color: 0x5a3d24, s: [0.08, 0.46, 0.08], p: [-0.04, 0.56, 0.04], rotY: 0.4, rotZ: 0.62 },
      { geo: GEO.box, color: 0x5a3d24, s: [0.08, 0.46, 0.08], p: [0.04, 0.62, -0.04], rotY: -0.5, rotZ: -0.58 },
    ]),
    crown: coloredMerge([
      { geo: GEO.ico, color: 0x9c9c9c, s: [0.92, 0.68, 0.9], p: [0, 0.62, 0] },
      { geo: GEO.ico, color: 0xc8c8c8, s: [0.76, 0.64, 0.74], p: [-0.3, 0.82, 0.22], rotY: 0.7 },
      { geo: GEO.ico, color: 0xdcdcdc, s: [0.78, 0.66, 0.76], p: [0.3, 0.88, -0.18], rotY: 1.9 },
      { geo: GEO.ico, color: 0xffffff, s: [0.86, 0.68, 0.84], p: [0.02, 1.12, 0.04], rotY: 0.3 },
    ]),
  };

  // 2. Uzun kavak / huş (118 üçgen: gövde 58 + taç 60)
  const birch: TreeModel = {
    trunk: coloredMerge([
      { geo: GEO.cyl6, color: BIRCH_BARK, s: [0.15, 0.96, 0.15], p: [0, 0, 0] },
      { geo: GEO.cone4, color: 0x5c5348, s: [0.22, 0.22, 0.22], p: [0, 0, 0] },
      { geo: GEO.box, color: 0x9c9284, s: [0.055, 0.42, 0.055], p: [0.02, 0.66, -0.02], rotZ: -0.35 },
      { geo: GEO.box, color: 0x9c9284, s: [0.055, 0.38, 0.055], p: [-0.02, 0.72, 0.02], rotZ: 0.35 },
    ]),
    crown: coloredMerge([
      { geo: GEO.ico, color: 0xa4a4a4, s: [0.74, 0.84, 0.72], p: [0, 0.64, 0] },
      { geo: GEO.ico, color: 0xd4d4d4, s: [0.7, 0.86, 0.68], p: [0.06, 1.12, -0.05], rotY: 1.1 },
      { geo: GEO.ico, color: 0xffffff, s: [0.52, 0.74, 0.52], p: [-0.04, 1.56, 0.04], rotY: 2.3 },
    ]),
  };

  // 3. Geniş ıhlamur (138 üçgen: gövde 58 + taç 80)
  const linden: TreeModel = {
    trunk: coloredMerge([
      { geo: GEO.cyl6, color: 0x704e32, s: [0.21, 0.92, 0.21], p: [0, 0, 0] },
      { geo: GEO.cone4, color: BARK_DARK, s: [0.32, 0.22, 0.32], p: [0, 0, 0] },
      { geo: GEO.box, color: 0x634328, s: [0.075, 0.44, 0.075], p: [0.04, 0.6, 0.04], rotY: 0.6, rotZ: -0.55 },
      { geo: GEO.box, color: 0x634328, s: [0.075, 0.44, 0.075], p: [-0.04, 0.64, -0.04], rotY: -0.6, rotZ: 0.55 },
    ]),
    crown: coloredMerge([
      { geo: GEO.ico, color: 0x9a9a9a, s: [1.08, 0.64, 1.04], p: [0, 0.66, 0] },
      { geo: GEO.ico, color: 0xc6c6c6, s: [0.76, 0.6, 0.74], p: [0.28, 0.84, 0.24], rotY: 0.9 },
      { geo: GEO.ico, color: 0xd6d6d6, s: [0.78, 0.62, 0.76], p: [-0.26, 0.88, -0.22], rotY: 2.1 },
      { geo: GEO.ico, color: 0xffffff, s: [0.82, 0.64, 0.8], p: [0, 1.16, 0], rotY: 0.4 },
    ]),
  };

  return [oak, birch, linden];
}

/** Vadiyi çevreleyen tepelerdeki uzak orman: üç katlı basık piramit, 24 üçgen (binlercesi çizilir). */
export function hillConiferGeometry(): THREE.BufferGeometry {
  return coloredMerge([
    // Vadi içindeki iğne yapraklılarla aynı parlaklıkta; basık katlar kışın kar tutar.
    { geo: GEO.pyramid, color: 0xc8c8c8, s: [1.15, 0.75, 1.15], p: [0, 0.35, 0] },
    { geo: GEO.pyramid, color: 0xe6e6e6, s: [0.92, 0.72, 0.92], p: [0, 0.8, 0], rotY: Math.PI / 4 },
    { geo: GEO.pyramid, color: 0xffffff, s: [0.66, 0.75, 0.66], p: [0, 1.25, 0] },
  ]);
}

/** Altıgen düz kesit diski (6 üçgen): kütük üstü açık kesit halkası için. */
function makeDisk6(): THREE.BufferGeometry {
  const verts: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2;
    const a1 = ((i + 1) / 6) * Math.PI * 2;
    verts.push(0, 0, 0, Math.cos(a1) * 0.5, 0, Math.sin(a1) * 0.5, Math.cos(a0) * 0.5, 0, Math.sin(a0) * 0.5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((verts.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

const DISK6 = makeDisk6();

/**
 * Kesilmiş ağaç kütükleri (her biri ≤ 40 üçgen):
 * 1) Düz kesik kütük (kök genişlemeli, açık kesit halkalı), 2) Kırık / çentikli kütük.
 */
export function stumpModels(): THREE.BufferGeometry[] {
  // 1. Düz kesik kütük (40 üçgen: 24 + 10 + 6)
  const clean = coloredMerge([
    { geo: GEO.cyl6, color: BARK, s: [0.24, 0.16, 0.24], p: [0, 0, 0] },
    { geo: GEO.cone4, color: BARK_DARK, s: [0.34, 0.1, 0.34], p: [0, 0, 0] },
    { geo: DISK6, color: 0xd2ac74, s: [0.21, 1, 0.21], p: [0, 0.162, 0] },
  ]);

  // 2. Kırık / çentikli kütük (38 üçgen: 24 + 6 + 8)
  const jagged = coloredMerge([
    { geo: GEO.cyl6, color: 0x5e4026, s: [0.23, 0.14, 0.23], p: [0, 0, 0] },
    { geo: DISK6, color: 0xc8a068, s: [0.2, 1, 0.2], p: [0, 0.142, 0] },
    { geo: GEO.pyramid, color: 0xbc945e, s: [0.13, 0.15, 0.12], p: [0.04, 0.13, 0.02], rotY: 0.4, rotZ: -0.25 },
  ]);

  return [clean, jagged];
}

/**
 * Kaya karolarındaki kayalar (her biri ≤ 60 üçgen, ~1 karo genişliğinde).
 * Örnek rengi (demirli kayada pas tonu) köşe rengiyle çarpılır.
 * 1) Yassı kaya, 2) İri köşeli blok, 3) 3 taşlık küme.
 */
export function rockModels(): THREE.BufferGeometry[] {
  // 1. Yassı kaya (56 üçgen: 36 + 20)
  const flat = coloredMerge([
    { geo: GEO.dodeca, color: 0x96928a, s: [1.18, 0.62, 1.02], p: [0, -0.18, 0] },
    { geo: GEO.ico, color: 0xa6a29a, s: [0.72, 0.42, 0.64], p: [0.14, 0.06, -0.08], rotY: 0.7 },
  ]);

  // 2. İri köşeli blok (56 üçgen: 36 + 20)
  const boulder = coloredMerge([
    { geo: GEO.dodeca, color: 0x8c8880, s: [1.02, 1.08, 0.94], p: [0, -0.28, 0], rotY: 0.4 },
    { geo: GEO.ico, color: 0x7c7870, s: [0.66, 0.68, 0.62], p: [-0.28, -0.18, 0.18], rotY: 1.5 },
  ]);

  // 3. 3 taşlık küme (60 üçgen: 20 + 20 + 20)
  const cluster = coloredMerge([
    { geo: GEO.ico, color: 0x96928a, s: [0.78, 0.74, 0.72], p: [-0.16, -0.18, -0.1], rotY: 0.2 },
    { geo: GEO.ico, color: 0x827e76, s: [0.58, 0.54, 0.56], p: [0.28, -0.14, 0.16], rotY: 1.4 },
    { geo: GEO.ico, color: 0xa4a098, s: [0.42, 0.36, 0.4], p: [-0.22, -0.08, 0.32], rotY: 2.3 },
  ]);

  return [flat, boulder, cluster];
}

/**
 * Çalılar (her biri ≤ 80 üçgen): orman kenarı ve kıyıda seyrek.
 * Köşe rengi mevsim (ot/yaprak) rengiyle çarpılır:
 * 1) Yuvarlak çalı, 2) Yayvan çalı, 3) Böğürtlenli çalı (koyu meyve noktalarıyla).
 */
export function bushModels(): THREE.BufferGeometry[] {
  // 1. Yuvarlak çalı (60 üçgen)
  const round = coloredMerge([
    { geo: GEO.ico, color: 0x9e9e9e, s: [0.54, 0.38, 0.52], p: [0, 0, 0] },
    { geo: GEO.ico, color: 0xd4d4d4, s: [0.38, 0.32, 0.38], p: [-0.14, 0.08, 0.1], rotY: 0.8 },
    { geo: GEO.ico, color: 0xffffff, s: [0.4, 0.34, 0.38], p: [0.12, 0.14, -0.06], rotY: 1.9 },
  ]);

  // 2. Yayvan çalı (60 üçgen)
  const wide = coloredMerge([
    { geo: GEO.ico, color: 0x9a9a9a, s: [0.72, 0.28, 0.64], p: [0, -0.02, 0] },
    { geo: GEO.ico, color: 0xd0d0d0, s: [0.44, 0.26, 0.42], p: [0.22, 0.04, 0.14], rotY: 0.5 },
    { geo: GEO.ico, color: 0xffffff, s: [0.46, 0.28, 0.44], p: [-0.1, 0.1, -0.06], rotY: 1.6 },
  ]);

  // 3. Böğürtlenli çalı (72 üçgen: 40 yaprak + 32 meyve noktası)
  const berry = coloredMerge([
    { geo: GEO.ico, color: 0xa4a4a4, s: [0.58, 0.38, 0.56], p: [0, 0, 0] },
    { geo: GEO.ico, color: 0xf2f2f2, s: [0.42, 0.32, 0.42], p: [0.08, 0.12, 0.04], rotY: 1.1 },
    { geo: GEO.pyramid, color: 0x782048, s: [0.09, 0.08, 0.09], p: [0.18, 0.2, 0.16] },
    { geo: GEO.pyramid, color: 0x782048, s: [0.08, 0.07, 0.08], p: [-0.16, 0.18, 0.14], rotY: 0.7 },
    { geo: GEO.pyramid, color: 0x782048, s: [0.08, 0.07, 0.08], p: [0.06, 0.34, -0.1], rotY: 1.4 },
    { geo: GEO.pyramid, color: 0x782048, s: [0.08, 0.07, 0.08], p: [-0.08, 0.24, -0.18], rotY: 2.1 },
  ]);

  return [round, wide, berry];
}

/** Ot tutamı (10 üçgen ≤ 12): boyları farklı 5 ince yaprak; dipte koyu, uçta açık. */
export function tuftGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const heights = [0.28, 0.23, 0.31, 0.25, 0.2];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const lean = 0.07 + (k % 2) * 0.03;
    const w = 0.042;
    const h = heights[k]!;
    pos.push(-w * sa, 0, w * ca, w * sa, 0, -w * ca, ca * lean, h, sa * lean);
    pos.push(w * sa, 0, -w * ca, -w * sa, 0, w * ca, ca * lean, h, sa * lean);
    for (let v = 0; v < 2; v++) col.push(0.68, 0.68, 0.68, 0.68, 0.68, 0.68, 1, 1, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Çiçek (18 üçgen ≤ 20): yeşil çanak + beyaz taç (renk örnek renginden gelir). */
export function flowerGeometry(): THREE.BufferGeometry {
  return coloredMerge([
    { geo: GEO.pyramid, color: 0x709840, s: [0.06, 0.05, 0.06], p: [0, -0.02, 0] },
    { geo: GEO.cone4, color: 0xffffff, s: [0.11, 0.06, 0.11], p: [0, 0.05, 0], rotX: Math.PI },
  ]);
}

/**
 * Arazinin doğa malzemeleri: hepsi köşe renkli. Mevsimlik olanların rengini TerrainView
 * (ve vitrin) her karede ayarlar; bina modellerindeki `SEASONAL` malzemelerinden ayrıdır
 * çünkü onlar köşe rengi kullanmaz.
 */
export const NATURE = {
  leaves: lambert(0x5d9a3e, { snow: true, vertexColors: true, wind: { amp: 0.035, base: 0.5 } }),
  needles: lambert(0x3f6f3a, { snow: true, vertexColors: true, wind: { amp: 0.025, base: 0.4 } }),
  bush: lambert(0x6a9a40, { snow: true, vertexColors: true, wind: { amp: 0.04, base: 0.1 } }),
  tuft: lambert(0x6a9a40, { snow: true, vertexColors: true, wind: { amp: 0.25, base: 0.0, speed: 2.2 } }),
  bark: lambert(0xffffff, { vertexColors: true }),
  stump: lambert(0xffffff, { snow: true, vertexColors: true }),
  rock: lambert(0xffffff, { snow: true, vertexColors: true }),
  flower: lambert(0xffffff, { vertexColors: true }),
};

