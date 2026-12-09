import * as THREE from 'three';
import type { AnimalId } from '../data/livestock';
import type { WildAnimal } from '../data/wildlife';
import { coloredMerge, GEO } from './kit';

/**
 * Hayvan ve harita nesnesi modelleri: yalnızca ŞEKİLLER.
 *
 * Hareket (yürürken bacak sallanması, tavşan sıçraması, balık kavisi) burada DEĞİL,
 * `animals-view.ts`'te. Her hayvan iki parçadır: bacaksız GÖVDE (baş, kuyruk, boynuz
 * dahil) ve tek bir BACAK. Bacak, `hips` listesindeki her kalça noktasına bir kez
 * konur ve oradan ileri-geri sallanır.
 *
 * Koordinatlar: 1 birim = 1 karo, y yukarı, hayvan **+x yönüne bakar**, +z sağ yanı,
 * ayak tabanı y = 0. Ölçek için: yetişkin köylü ~0,66 birim boyunda.
 * Renk köşe rengidir (`coloredMerge`); örnek rengi yoktur.
 */

export interface AnimalModel {
  /** Bacaksız gövde (baş, boyun, kuyruk, boynuz, yele dahil); yere göre koordinat. */
  body: THREE.BufferGeometry;
  /** Tek bacak: orijin KALÇA, -y yönünde `legLength` kadar iner (toynak/pençe dahil). */
  leg: THREE.BufferGeometry;
  /** Kalça noktaları (gövde koordinatı). Sıra: ön sol, ön sağ, arka sol, arka sağ (iki ayaklıda sol, sağ). */
  hips: [number, number, number][];
}

export type AnimalKind = AnimalId | WildAnimal;
export const ANIMAL_KINDS: AnimalKind[] = ['sheep', 'cow', 'pig', 'chicken', 'deer', 'boar', 'rabbit'];

export interface AnimalModels extends Record<AnimalKind, AnimalModel> {
  /** Sıçrayan balık: orijin gövde ortası, +x baş. */
  fish: THREE.BufferGeometry;
}

/** Harita nesneleri (toplanabilir; wild-view.ts yerleştirir). */
export interface WildModels {
  /** Böğürtlen öbekleri: `bushModels()[2]` çalısının üstüne aynı ölçekle oturur (çalı ~0,5 birim yüksek). */
  berries: THREE.BufferGeometry;
  /** Elmalar: `broadleafModels()[0]` ağacının tacına (y ≈ 1,0–1,6) oturur. */
  apples: THREE.BufferGeometry;
  /** Mantar öbeği (orman zemininde, karonun ortasında). */
  mushrooms: THREE.BufferGeometry;
  /** Şifalı ot öbeği (çayırda, çiçekli). */
  herbs: THREE.BufferGeometry;
}

// ---------- Şekiller (Antigravity bu bölümü yeniden tasarlayacak) ----------

type Part = Parameters<typeof coloredMerge>[0][number];
const leg = (color: number, w: number, len: number): THREE.BufferGeometry =>
  coloredMerge([{ geo: GEO.box, color, s: [w, len, w], p: [0, -len, 0] }]);
const quad = (x: number, z: number, y: number): [number, number, number][] => [
  [x, y, -z],
  [x, y, z],
  [-x, y, -z],
  [-x, y, z],
];

function sheep(): AnimalModel {
  const wool = 0xf1ece0;
  const face = 0x3a3330;
  return {
    body: coloredMerge([
      { geo: GEO.ico, color: wool, s: [0.5, 0.36, 0.34], p: [0, 0.16, 0] },
      { geo: GEO.box, color: face, s: [0.14, 0.15, 0.13], p: [0.28, 0.26, 0] },
    ]),
    leg: leg(face, 0.06, 0.18),
    hips: quad(0.15, 0.09, 0.18),
  };
}

function cow(): AnimalModel {
  const hide = 0x7a5238;
  const patch = 0xefe6d8;
  const dark = 0x3a2a20;
  return {
    body: coloredMerge([
      { geo: GEO.box, color: hide, s: [0.72, 0.36, 0.34], p: [0, 0.28, 0] },
      { geo: GEO.box, color: patch, s: [0.3, 0.3, 0.36], p: [-0.12, 0.31, 0] },
      { geo: GEO.box, color: hide, s: [0.22, 0.22, 0.22], p: [0.44, 0.42, 0] },
      { geo: GEO.box, color: patch, s: [0.1, 0.12, 0.18], p: [0.56, 0.4, 0] },
      { geo: GEO.box, color: patch, s: [0.04, 0.08, 0.04], p: [0.44, 0.62, 0.09] },
      { geo: GEO.box, color: patch, s: [0.04, 0.08, 0.04], p: [0.44, 0.62, -0.09] },
    ]),
    leg: leg(dark, 0.08, 0.3),
    hips: quad(0.26, 0.12, 0.3),
  };
}

function chicken(): AnimalModel {
  return {
    body: coloredMerge([
      { geo: GEO.ico, color: 0xf4f0e6, s: [0.16, 0.14, 0.12], p: [0, 0.05, 0] },
      { geo: GEO.box, color: 0xf4f0e6, s: [0.07, 0.08, 0.07], p: [0.07, 0.15, 0] },
      { geo: GEO.box, color: 0xc0392b, s: [0.03, 0.04, 0.03], p: [0.08, 0.23, 0] },
      { geo: GEO.box, color: 0xe0a030, s: [0.04, 0.02, 0.02], p: [0.12, 0.17, 0] },
    ]),
    leg: leg(0xe0a030, 0.015, 0.06),
    hips: [
      [0, 0.06, -0.03],
      [0, 0.06, 0.03],
    ],
  };
}

function pig(): AnimalModel {
  const skin = 0xe8a8a0;
  const dark = 0xc77f78;
  return {
    body: coloredMerge([
      { geo: GEO.ico, color: skin, s: [0.56, 0.34, 0.36], p: [0, 0.12, 0] },
      { geo: GEO.box, color: skin, s: [0.18, 0.18, 0.2], p: [0.3, 0.2, 0] },
      { geo: GEO.box, color: dark, s: [0.06, 0.08, 0.1], p: [0.41, 0.17, 0] },
      { geo: GEO.pyramid, color: dark, s: [0.06, 0.07, 0.05], p: [0.3, 0.29, 0.07] },
      { geo: GEO.pyramid, color: dark, s: [0.06, 0.07, 0.05], p: [0.3, 0.29, -0.07] },
      { geo: GEO.box, color: dark, s: [0.05, 0.05, 0.05], p: [-0.3, 0.24, 0] },
    ]),
    leg: leg(dark, 0.07, 0.13),
    hips: quad(0.15, 0.1, 0.13),
  };
}

function deer(): AnimalModel {
  const hide = 0x9a6a3e;
  const light = 0xd8c0a0;
  const dark = 0x4a3020;
  return {
    body: coloredMerge([
      { geo: GEO.box, color: hide, s: [0.56, 0.24, 0.22], p: [0, 0.4, 0] },
      { geo: GEO.box, color: light, s: [0.08, 0.1, 0.16], p: [-0.3, 0.46, 0] },
      { geo: GEO.box, color: hide, s: [0.1, 0.26, 0.1], p: [0.28, 0.56, 0] },
      { geo: GEO.box, color: hide, s: [0.2, 0.12, 0.12], p: [0.36, 0.74, 0] },
      { geo: GEO.box, color: dark, s: [0.02, 0.16, 0.02], p: [0.32, 0.86, 0.05] },
      { geo: GEO.box, color: dark, s: [0.02, 0.16, 0.02], p: [0.32, 0.86, -0.05] },
    ]),
    leg: leg(dark, 0.05, 0.4),
    hips: quad(0.2, 0.08, 0.4),
  };
}

function rabbit(): AnimalModel {
  const fur = 0x8a7a68;
  return {
    body: coloredMerge([
      { geo: GEO.ico, color: fur, s: [0.2, 0.14, 0.13], p: [0, 0.03, 0] },
      { geo: GEO.ico, color: fur, s: [0.1, 0.1, 0.1], p: [0.1, 0.11, 0] },
      { geo: GEO.box, color: fur, s: [0.02, 0.1, 0.03], p: [0.09, 0.21, 0.025] },
      { geo: GEO.box, color: fur, s: [0.02, 0.1, 0.03], p: [0.09, 0.21, -0.025] },
      { geo: GEO.ico, color: 0xf0ece4, s: [0.05, 0.05, 0.05], p: [-0.1, 0.07, 0] },
    ]),
    // Tavşan yürümez, sıçrar: kısa ön ve arka ayaklar.
    leg: leg(fur, 0.035, 0.03),
    hips: quad(0.06, 0.04, 0.03),
  };
}

function boar(): AnimalModel {
  const fur = 0x4a3a2e;
  const dark = 0x2a201a;
  return {
    body: coloredMerge([
      { geo: GEO.ico, color: fur, s: [0.6, 0.36, 0.34], p: [0, 0.14, 0] },
      { geo: GEO.box, color: dark, s: [0.4, 0.08, 0.06], p: [0, 0.36, 0] },
      { geo: GEO.box, color: fur, s: [0.2, 0.2, 0.2], p: [0.34, 0.2, 0] },
      { geo: GEO.box, color: dark, s: [0.08, 0.08, 0.12], p: [0.46, 0.16, 0] },
      { geo: GEO.box, color: 0xeee8d8, s: [0.02, 0.06, 0.02], p: [0.46, 0.2, 0.07] },
      { geo: GEO.box, color: 0xeee8d8, s: [0.02, 0.06, 0.02], p: [0.46, 0.2, -0.07] },
    ]),
    leg: leg(dark, 0.07, 0.14),
    hips: quad(0.17, 0.1, 0.14),
  };
}

function fish(): THREE.BufferGeometry {
  return coloredMerge([
    { geo: GEO.ico, color: 0xb8c4cc, s: [0.26, 0.09, 0.07], p: [0, 0, 0] },
    { geo: GEO.pyramid, color: 0x8894a0, s: [0.1, 0.08, 0.02], p: [-0.16, -0.03, 0], rotZ: Math.PI / 2 },
  ]);
}

/** Bütün hayvan geometrileri (bir kez kurulur, örnekli çizimde paylaşılır). */
export function animalModels(): AnimalModels {
  return { sheep: sheep(), cow: cow(), pig: pig(), chicken: chicken(), deer: deer(), boar: boar(), rabbit: rabbit(), fish: fish() };
}

// ---------- Harita nesneleri ----------

function berries(): THREE.BufferGeometry {
  // Çalının üstüne serpilen koyu kırmızı meyve öbekleri.
  const dot = (x: number, y: number, z: number): Part => ({ geo: GEO.pyramid, color: 0x6a1838, s: [0.09, 0.08, 0.09], p: [x, y, z] });
  return coloredMerge([dot(0.2, 0.22, 0.12), dot(-0.18, 0.2, 0.1), dot(0.04, 0.34, -0.12), dot(-0.06, 0.26, -0.2), dot(0.16, 0.12, -0.18)]);
}

function apples(): THREE.BufferGeometry {
  const a = (x: number, y: number, z: number): Part => ({ geo: GEO.ico, color: 0xc0342a, s: [0.12, 0.12, 0.12], p: [x, y, z] });
  return coloredMerge([a(0.35, 1.25, 0.1), a(-0.3, 1.35, 0.2), a(0.1, 1.55, -0.3), a(-0.15, 1.1, -0.32), a(0.28, 1.45, 0.3), a(-0.38, 1.2, -0.05)]);
}

function mushrooms(): THREE.BufferGeometry {
  const m = (x: number, z: number, k: number): Part[] => [
    { geo: GEO.cyl6, color: 0xe8dcc0, s: [0.05 * k, 0.1 * k, 0.05 * k], p: [x, 0, z] },
    { geo: GEO.dome, color: 0x9a5a2c, s: [0.2 * k, 0.1 * k, 0.2 * k], p: [x, 0.09 * k, z] },
  ];
  return coloredMerge([...m(0, 0, 1), ...m(0.18, 0.12, 0.7), ...m(-0.14, 0.16, 0.8)]);
}

function herbs(): THREE.BufferGeometry {
  const leaf = (x: number, z: number, r: number): Part => ({ geo: GEO.cone4, color: 0x4f7a34, s: [0.12, 0.2, 0.12], p: [x, 0, z], rotY: r });
  const bloom = (x: number, z: number): Part => ({ geo: GEO.ico, color: 0x9a6ad0, s: [0.08, 0.08, 0.08], p: [x, 0.18, z] });
  return coloredMerge([leaf(0, 0, 0), leaf(0.14, 0.08, 1), leaf(-0.12, 0.1, 2), leaf(0.04, -0.14, 3), bloom(0, 0), bloom(0.14, 0.08), bloom(-0.12, 0.1)]);
}

export function wildModels(): WildModels {
  return { berries: berries(), apples: apples(), mushrooms: mushrooms(), herbs: herbs() };
}
