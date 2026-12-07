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

/** İğne yapraklı ağaç çeşitleri. */
export function coniferModels(): TreeModel[] {
  const trunk = coloredMerge([{ geo: GEO.cyl6, color: BARK, s: [0.2, 0.7, 0.2], p: [0, 0, 0] }]);
  const crown = coloredMerge([
    { geo: GEO.cone, color: 0xd8d8d8, s: [1.1, 1.0, 1.1], p: [0, 0.45, 0] },
    { geo: GEO.cone, color: 0xffffff, s: [0.8, 0.9, 0.8], p: [0, 1.05, 0] },
  ]);
  return [{ trunk, crown }];
}

/** Geniş yapraklı ağaç çeşitleri. */
export function broadleafModels(): TreeModel[] {
  const trunk = coloredMerge([{ geo: GEO.cyl6, color: BARK, s: [0.2, 0.7, 0.2], p: [0, 0, 0] }]);
  const crown = coloredMerge([{ geo: GEO.ico, color: 0xffffff, s: [1.2, 1.15, 1.2], p: [0, 0.55, 0] }]);
  return [{ trunk, crown }];
}

/** Vadiyi çevreleyen tepelerdeki uzak orman: tek parça, çok sade (binlercesi çizilir). */
export function hillConiferGeometry(): THREE.BufferGeometry {
  return coloredMerge([{ geo: GEO.cone, color: 0xffffff, s: [1.1, 1.6, 1.1], p: [0, 0.72, 0] }]);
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

