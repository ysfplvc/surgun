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

/** Vadiyi çevreleyen tepelerdeki uzak orman: iki katlı piramit, tam 16 üçgen (binlercesi çizilir). */
export function hillConiferGeometry(): THREE.BufferGeometry {
  return coloredMerge([
    { geo: GEO.pyramid, color: 0xb8b8b8, s: [1.05, 1.05, 1.05], p: [0, 0.4, 0] },
    { geo: GEO.pyramid, color: 0xffffff, s: [0.76, 1.05, 0.76], p: [0, 1.05, 0], rotY: Math.PI / 4 },
  ]);
}

/** Kesilmiş ağaç kütükleri. */
export function stumpModels(): THREE.BufferGeometry[] {
  return [coloredMerge([{ geo: GEO.cyl6, color: 0x7a5a3a, s: [0.22, 0.16, 0.22], p: [0, 0, 0] }])];
}

/**
 * Kaya karolarındaki kayalar (yaklaşık 1 karo genişliğinde). Örnek rengi (demirli kayada pas tonu)
 * köşe rengiyle çarpılır.
 */
export function rockModels(): THREE.BufferGeometry[] {
  return [coloredMerge([{ geo: GEO.dodeca, color: 0x9a968e, s: [1.1, 1.1, 1.1], p: [0, -0.4, 0] }])];
}

/** Çalılar: orman kenarı ve kıyıda seyrek. Köşe rengi mevsim (ot) rengiyle çarpılır. */
export function bushModels(): THREE.BufferGeometry[] {
  return [
    coloredMerge([
      { geo: GEO.ico, color: 0xc8c8c8, s: [0.5, 0.36, 0.5], p: [0, 0, 0] },
      { geo: GEO.ico, color: 0xffffff, s: [0.36, 0.3, 0.36], p: [0.12, 0.12, 0.06] },
    ]),
  ];
}

/** Ot tutamı: üç ince yaprak. Köşe rengi mevsim rengiyle çarpılır (dipte koyu, uçta açık). */
export function tuftGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const lean = 0.08;
    const w = 0.05;
    pos.push(-w * sa, 0, w * ca, w * sa, 0, -w * ca, ca * lean, 0.28, sa * lean);
    pos.push(w * sa, 0, -w * ca, -w * sa, 0, w * ca, ca * lean, 0.28, sa * lean);
    for (let v = 0; v < 2; v++) col.push(0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 1, 1, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Çiçek: rengi örnek renginden gelir (köşe rengi beyaz kalmalı). */
export function flowerGeometry(): THREE.BufferGeometry {
  return coloredMerge([{ geo: GEO.ico, color: 0xffffff, s: [0.09, 0.07, 0.09], p: [0, 0, 0] }]);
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

