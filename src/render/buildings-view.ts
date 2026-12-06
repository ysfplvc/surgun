import * as THREE from 'three';
import { BUILDINGS, type BuildingType } from '../data/buildings';
import { TERRAIN } from '../data/map';
import { inBounds, tileIndex, type WorldMap } from '../sim/map';
import { buildingRect, type Rect } from '../sim/placement';
import type { Building, GameState } from '../sim/state';
import { tileToWorldX, tileToWorldZ } from './coords';
import { disposeGroup, GEO, ModelBuilder } from './kit';
import { M, SEASONAL } from './materials';

/**
 * Bina modelleri (M7: kodla kurulan low-poly modeller).
 *
 * Her bina takımdaki parçalardan kurulur ve malzemeye göre birleştirilir.
 * Durum değişince (inşaat ilerlemesi, tarla evresi, yangın) model yeniden kurulur;
 * bina sayısı az olduğundan ucuzdur. Değirmen kanadı ve alevler canlandırılır,
 * baca noktaları duman efektine verilir.
 */

type B = ModelBuilder;
type Mat = THREE.Material;

// ---------- Ortak parçalar ----------

interface CottageOpts {
  w: number;
  d: number;
  wallH: number;
  roofH: number;
  wall?: Mat;
  roof?: Mat;
  /** Ahşap iskelet çizgileri (Fachwerk). */
  frame?: boolean;
  door?: boolean;
  windows?: boolean;
  /** Baca (yerel x, z). */
  chimney?: [number, number] | null;
  x?: number;
  z?: number;
  y?: number;
  /** Sırtın yönü; verilmezse uzun kenar boyunca. */
  ridge?: 'x' | 'z';
  /** Taş temel yüksekliği. */
  plinth?: number;
}

/** Duvar + beşik çatı: köyün temel yapı taşı. Çatının tepe yüksekliğini döndürür. */
function cottage(b: B, o: CottageOpts): number {
  const x = o.x ?? 0;
  const z = o.z ?? 0;
  const y0 = o.y ?? 0;
  const wall = o.wall ?? M.plaster;
  const plinth = o.plinth ?? 0.12;
  if (plinth > 0) b.add(GEO.box, M.stoneDark, [o.w + 0.06, plinth, o.d + 0.06], [x, y0, z]);
  b.add(GEO.box, wall, [o.w, o.wallH, o.d], [x, y0, z]);
  const top = y0 + o.wallH;
  const ridgeX = (o.ridge ?? (o.w >= o.d ? 'x' : 'z')) === 'x';
  const along = ridgeX ? o.w : o.d;
  const across = ridgeX ? o.d : o.w;
  b.add(GEO.prism, o.roof ?? M.roofTile, [along + 0.3, o.roofH, across + 0.36], [x, top - 0.02, z], ridgeX ? 0 : Math.PI / 2);
  // Sırt mertebesi
  b.add(GEO.box, M.timber, [ridgeX ? along + 0.34 : 0.07, 0.07, ridgeX ? 0.07 : along + 0.34], [x, top + o.roofH - 0.05, z]);
  // Duvarın üst ucu ile çatı arasında alınlık: prizma zaten kapatır.
  if (o.frame) {
    const t = 0.07;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) b.add(GEO.box, M.timber, [t, o.wallH, t], [x + (sx * o.w) / 2, y0, z + (sz * o.d) / 2]);
    }
    for (const sz of [-1, 1]) {
      b.add(GEO.box, M.timber, [o.w + t, t, t], [x, top - t, z + (sz * o.d) / 2]);
      b.add(GEO.box, M.timber, [o.w + t, t * 0.8, t * 0.6], [x, y0 + o.wallH * 0.45, z + (sz * o.d) / 2]);
    }
    for (const sx of [-1, 1]) b.add(GEO.box, M.timber, [t, t, o.d + t], [x + (sx * o.w) / 2, top - t, z]);
  }
  if (o.door ?? true) {
    const dw = Math.min(0.34, o.w * 0.3);
    b.add(GEO.box, M.door, [dw, Math.min(0.62, o.wallH * 0.75), 0.06], [x - o.w * 0.12, y0 + plinth * 0.5, z + o.d / 2 + 0.01]);
  }
  if (o.windows ?? true) {
    const wy = y0 + o.wallH * 0.5;
    const add = (px: number, pz: number, rot: number) => {
      b.add(GEO.box, M.windowFrame, [0.26, 0.26, 0.04], [px, wy - 0.02, pz], rot);
      b.add(GEO.box, M.window, [0.18, 0.18, 0.06], [px, wy + 0.02, pz], rot);
    };
    if (o.w > 1.1) add(x + o.w * 0.26, z + o.d / 2 + 0.01, 0);
    if (o.d > 1.1) add(x + o.w / 2 + 0.01, z, Math.PI / 2);
    if (o.d > 1.1) add(x - o.w / 2 - 0.01, z, Math.PI / 2);
    if (o.w > 1.6) add(x - o.w * 0.26, z - o.d / 2 - 0.01, 0);
  }
  if (o.chimney) {
    const [cx, cz] = o.chimney;
    const h = o.wallH + o.roofH * 0.95;
    b.add(GEO.box, M.stone, [0.26, h, 0.26], [x + cx, y0, z + cz]);
    b.add(GEO.box, M.stoneDark, [0.32, 0.08, 0.32], [x + cx, y0 + h, z + cz]);
    b.addSmoke(x + cx, y0 + h + 0.1, z + cz);
  }
  return top + o.roofH;
}

function logPile(b: B, x: number, z: number, n: number, len = 0.9, rotY = 0): void {
  let k = 0;
  for (let row = 0; k < n; row++) {
    for (let i = 0; i < n - row * 2 && k < n; i++, k++) {
      const off = (i - (n - row * 2 - 1) / 2) * 0.2;
      const px = x + Math.sin(rotY) * off;
      const pz = z + Math.cos(rotY) * off;
      b.add(GEO.log, M.wood, [len, 0.18, 0.18], [px, row * 0.16, pz], rotY);
    }
    if (row > 4) break;
  }
}

function crate(b: B, x: number, z: number, s = 0.4, y = 0, rot = 0): void {
  b.add(GEO.box, M.crate, [s, s, s], [x, y, z], rot);
  b.add(GEO.box, M.woodDark, [s + 0.02, 0.05, s + 0.02], [x, y + s * 0.45, z], rot);
}

function barrel(b: B, x: number, z: number, s = 0.36, y = 0): void {
  b.add(GEO.cyl, M.barrel, [s, s * 1.25, s], [x, y, z]);
  b.add(GEO.cyl, M.iron, [s * 1.04, 0.04, s * 1.04], [x, y + s * 0.3, z]);
  b.add(GEO.cyl, M.iron, [s * 1.04, 0.04, s * 1.04], [x, y + s * 0.9, z]);
}

/** Çevre çiti: köşe ve ara kazıklar, iki sıra kuşak. */
function fence(b: B, w: number, d: number, step = 1, h = 0.45): void {
  const hw = w / 2;
  const hd = d / 2;
  const nx = Math.max(1, Math.round(w / step));
  const nz = Math.max(1, Math.round(d / step));
  for (let i = 0; i <= nx; i++) {
    const px = -hw + (i / nx) * w;
    b.add(GEO.box, M.woodDark, [0.08, h, 0.08], [px, 0, -hd]);
    b.add(GEO.box, M.woodDark, [0.08, h, 0.08], [px, 0, hd]);
  }
  for (let i = 1; i < nz; i++) {
    const pz = -hd + (i / nz) * d;
    b.add(GEO.box, M.woodDark, [0.08, h, 0.08], [-hw, 0, pz]);
    b.add(GEO.box, M.woodDark, [0.08, h, 0.08], [hw, 0, pz]);
  }
  for (const y of [h * 0.45, h * 0.85]) {
    b.add(GEO.box, M.wood, [w, 0.05, 0.04], [0, y, -hd]);
    b.add(GEO.box, M.wood, [w, 0.05, 0.04], [0, y, hd]);
    b.add(GEO.box, M.wood, [0.04, 0.05, d], [-hw, y, 0]);
    b.add(GEO.box, M.wood, [0.04, 0.05, d], [hw, y, 0]);
  }
}

/** Basit yapraklı ağaç (bahçe, meydan). */
function tree(b: B, x: number, z: number, s: number, fruit: Mat | null = null): void {
  b.add(GEO.cyl6, M.woodDark, [0.14 * s, 0.7 * s, 0.14 * s], [x, 0, z]);
  b.add(GEO.ico, SEASONAL.leaves, [0.85 * s, 0.75 * s, 0.85 * s], [x, 0.55 * s, z]);
  if (fruit) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + x;
      b.add(GEO.box, fruit, [0.1, 0.1, 0.1], [x + Math.cos(a) * 0.35 * s, 0.75 * s, z + Math.sin(a) * 0.35 * s]);
    }
  }
}

function plaza(b: B, w: number, d: number, mat: Mat = M.cobble): void {
  b.add(GEO.box, mat, [w, 0.05, d]);
}

// ---------- Binalar ----------

function modelFor(type: BuildingType, r: Rect, bd: Building, map: WorldMap, b: B): void {
  const w = r.w;
  const d = r.h;
  switch (type) {
    case 'town_square': {
      plaza(b, w - 0.2, d - 0.2);
      // Ateş çukuru
      b.add(GEO.cyl, M.stone, [1.0, 0.22, 1.0], [0, 0.05, 0]);
      b.add(GEO.cyl, M.charred, [0.75, 0.05, 0.75], [0, 0.25, 0]);
      const flame = new THREE.Mesh(GEO.cone, M.fire);
      flame.scale.set(0.45, 0.6, 0.45);
      flame.position.set(0, 0.28, 0);
      flame.userData.anim = 'flame';
      flame.userData.sharedGeometry = true;
      b.addObject(flame);
      b.addSmoke(0, 1.0, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        b.add(GEO.log, M.wood, [0.9, 0.22, 0.22], [Math.cos(a) * 1.25, 0.05, Math.sin(a) * 1.25], -a + Math.PI / 2);
      }
      // Köşede direk ve sancak
      b.add(GEO.box, M.woodDark, [0.08, 2.4, 0.08], [w * 0.38, 0, -d * 0.38]);
      b.add(GEO.box, M.canvasRed, [0.5, 0.35, 0.03], [w * 0.38 + 0.27, 1.95, -d * 0.38]);
      break;
    }
    case 'tent':
      b.add(GEO.prism, M.canvas, [w * 0.75, 1.1, d * 0.8], [0, 0, 0], Math.PI / 2);
      b.add(GEO.box, M.woodDark, [0.05, 1.2, 0.05], [0, 0, d * 0.4]);
      b.add(GEO.box, M.woodDark, [0.05, 1.2, 0.05], [0, 0, -d * 0.4]);
      b.add(GEO.box, M.door, [0.3, 0.5, 0.02], [0, 0, d * 0.41]);
      b.add(GEO.cyl, M.stone, [0.3, 0.1, 0.3], [w * 0.38, 0, d * 0.38]);
      break;
    case 'house':
      cottage(b, { w: w * 0.84, d: d * 0.72, wallH: 0.95, roofH: 0.85, roof: M.thatch, frame: true, chimney: [w * 0.22, -d * 0.12] });
      logPile(b, -w * 0.38, -d * 0.36, 3, 0.5, Math.PI / 2);
      break;
    case 'stone_house':
      cottage(b, { w: w * 0.86, d: d * 0.76, wallH: 1.25, roofH: 0.95, wall: M.stone, roof: M.slate, plinth: 0.18, chimney: [w * 0.28, 0] });
      b.add(GEO.box, M.stoneDark, [w * 0.88, 0.08, d * 0.78], [0, 0.62, 0]);
      break;
    case 'gatherer_hut':
      cottage(b, { w: w * 0.62, d: d * 0.62, wallH: 0.7, roofH: 0.8, roof: M.thatch, wall: M.plasterWarm, windows: false, x: -w * 0.08, z: -d * 0.08 });
      for (let i = 0; i < 3; i++) b.add(GEO.cyl, M.wood, [0.32, 0.22, 0.32], [w * 0.3 - i * 0.3, 0, d * 0.38]);
      b.add(GEO.ico, M.apple, [0.2, 0.12, 0.2], [w * 0.3, 0.2, d * 0.38]);
      b.add(GEO.ico, M.vegGreen, [0.2, 0.12, 0.2], [w * 0.0, 0.2, d * 0.38]);
      break;
    case 'hunter_cabin':
      cottage(b, { w: w * 0.7, d: d * 0.62, wallH: 0.8, roofH: 0.75, wall: M.plank, roof: M.roofTileDark, windows: false, x: -w * 0.05, z: -d * 0.1 });
      // Kurutma çerçevesi ve post
      b.add(GEO.box, M.woodDark, [0.06, 0.9, 0.06], [w * 0.15, 0, d * 0.4]);
      b.add(GEO.box, M.woodDark, [0.06, 0.9, 0.06], [w * 0.42, 0, d * 0.4]);
      b.add(GEO.box, M.woodDark, [0.36, 0.05, 0.05], [w * 0.285, 0.85, d * 0.4]);
      b.add(GEO.box, M.leather, [0.26, 0.42, 0.03], [w * 0.285, 0.4, d * 0.4]);
      break;
    case 'fishing_dock': {
      cottage(b, { w: Math.min(w, d) * 0.62, d: Math.min(w, d) * 0.55, wallH: 0.75, roofH: 0.65, wall: M.plank, roof: M.thatch, windows: false });
      const dir = waterSide(map, r);
      const len = 2.4;
      const px = dir.x * (w / 2 + len / 2 - 0.3);
      const pz = dir.z * (d / 2 + len / 2 - 0.3);
      b.add(GEO.box, M.plank, [dir.x ? len : 0.8, 0.08, dir.x ? 0.8 : len], [px, 0.08, pz]);
      for (const t of [0.15, 0.85]) {
        for (const s of [-1, 1]) {
          const ox = dir.x ? dir.x * (w / 2 - 0.3 + len * t) : s * 0.35;
          const oz = dir.x ? s * 0.35 : dir.z * (d / 2 - 0.3 + len * t);
          b.add(GEO.cyl6, M.woodDark, [0.1, 0.6, 0.1], [ox, -0.45, oz]);
        }
      }
      // Kurutma rafı ve ağ
      b.add(GEO.box, M.woodDark, [0.05, 0.7, 0.05], [-w * 0.35, 0, d * 0.35]);
      b.add(GEO.box, M.canvas, [0.04, 0.4, 0.5], [-w * 0.35, 0.25, d * 0.35 - 0.25]);
      barrel(b, w * 0.3, d * 0.3, 0.28);
      break;
    }
    case 'woodcutter_camp':
      cottage(b, { w: w * 0.55, d: d * 0.5, wallH: 0.7, roofH: 0.6, wall: M.plank, roof: M.thatchDark, windows: false, x: -w * 0.18, z: -d * 0.2 });
      logPile(b, w * 0.18, d * 0.3, 6, 1.0);
      b.add(GEO.cyl, M.wood, [0.36, 0.3, 0.36], [w * 0.32, 0, -d * 0.25]);
      b.add(GEO.box, M.iron, [0.18, 0.06, 0.04], [w * 0.32, 0.34, -d * 0.25], 0.5);
      break;
    case 'firewood_splitter':
      plaza(b, w * 0.8, d * 0.8, M.foundation);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.add(GEO.box, M.woodDark, [0.08, 1.05, 0.08], [x * w * 0.36, 0, z * d * 0.36]);
      b.add(GEO.prism, M.thatch, [w * 0.9, 0.45, d * 0.9], [0, 1.0, 0]);
      b.add(GEO.cyl, M.wood, [0.42, 0.34, 0.42], [-w * 0.15, 0.05, 0.1]);
      // Yakacak istifi
      for (let i = 0; i < 3; i++) b.add(GEO.box, M.wood, [0.8, 0.2, 0.3], [w * 0.15, 0.05 + i * 0.2, -d * 0.2]);
      b.add(GEO.box, M.lumber, [0.78, 0.04, 0.28], [w * 0.15, 0.66, -d * 0.2]);
      break;
    case 'quarry':
      plaza(b, w - 0.4, d - 0.4, M.stoneDark);
      b.add(GEO.dodeca, M.stone, [1.2, 0.9, 1.2], [w * 0.15, 0, d * 0.1]);
      b.add(GEO.dodeca, M.stone, [0.6, 0.5, 0.6], [-w * 0.25, 0, d * 0.25]);
      for (let i = 0; i < 4; i++) b.add(GEO.box, M.stone, [0.32, 0.3, 0.32], [-w * 0.3 + (i % 2) * 0.36, Math.floor(i / 2) * 0.3, -d * 0.25], 0.1 * i);
      // Vinç
      b.add(GEO.box, M.woodDark, [0.1, 1.8, 0.1], [w * 0.32, 0, -d * 0.32]);
      b.add(GEO.box, M.woodDark, [0.08, 0.08, 1.2], [w * 0.32, 1.72, -d * 0.1], 0, 0.3);
      break;
    case 'granary':
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.add(GEO.cyl, M.stone, [0.32, 0.4, 0.32], [x * w * 0.3, 0, z * d * 0.3]);
      b.add(GEO.box, M.plank, [w * 0.85, 0.1, d * 0.85], [0, 0.4, 0]);
      cottage(b, { w: w * 0.78, d: d * 0.72, wallH: 1.4, roofH: 1.1, wall: M.plank, roof: M.thatch, y: 0.5, plinth: 0, frame: true });
      b.add(GEO.box, M.woodDark, [0.6, 0.06, 0.4], [0, 0.42, d * 0.5]);
      break;
    case 'field':
      fieldModel(b, w, d, bd);
      break;
    case 'mill': {
      b.add(GEO.cyl, M.stone, [w * 0.62, 0.25, d * 0.62]);
      b.add(GEO.cyl6, M.plaster, [w * 0.52, 2.0, d * 0.52], [0, 0.2, 0]);
      b.add(GEO.cone, M.roofTile, [w * 0.62, 1.0, d * 0.62], [0, 2.2, 0]);
      b.add(GEO.box, M.door, [0.34, 0.6, 0.06], [0, 0.2, d * 0.27]);
      b.add(GEO.box, M.window, [0.18, 0.2, 0.06], [0, 1.4, d * 0.27]);
      const hub = new THREE.Group();
      hub.position.set(0, 2.15, d * 0.36);
      hub.userData.anim = 'spin';
      const blade = new THREE.Mesh(GEO.box, M.canvas);
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.z = (i * Math.PI) / 2;
        const spar = new THREE.Mesh(GEO.box, M.woodDark);
        spar.scale.set(0.07, 1.6, 0.05);
        spar.userData.sharedGeometry = true;
        const sail = blade.clone();
        sail.scale.set(0.32, 1.25, 0.03);
        sail.position.set(0.19, 0.35, 0);
        sail.userData.sharedGeometry = true;
        spar.castShadow = sail.castShadow = true;
        arm.add(spar, sail);
        hub.add(arm);
      }
      b.addObject(hub);
      break;
    }
    case 'bakery':
      cottage(b, { w: w * 0.78, d: d * 0.66, wallH: 0.9, roofH: 0.8, roof: M.roofTile, frame: true, chimney: [w * 0.25, -d * 0.1], z: -d * 0.08 });
      b.add(GEO.dome, M.brick, [0.75, 0.7, 0.75], [-w * 0.28, 0, d * 0.32]);
      b.add(GEO.box, M.charred, [0.2, 0.18, 0.05], [-w * 0.28, 0.02, d * 0.32 + 0.36]);
      b.addSmoke(-w * 0.28, 0.45, d * 0.32);
      break;
    case 'forester_lodge':
      cottage(b, { w: w * 0.6, d: d * 0.55, wallH: 0.75, roofH: 0.7, wall: M.plank, roof: M.thatchDark, windows: false, z: -d * 0.15 });
      for (let i = 0; i < 4; i++) b.add(GEO.cone, SEASONAL.needles, [0.24, 0.45, 0.24], [-w * 0.36 + i * 0.24, 0.05, d * 0.36]);
      b.add(GEO.box, M.soil, [w * 0.9, 0.05, 0.4], [0, 0, d * 0.36]);
      break;
    case 'iron_mine':
      b.add(GEO.dodeca, M.stoneDark, [w * 1.0, 1.3, d * 0.9], [0, 0, -d * 0.1]);
      b.add(GEO.box, M.charred, [0.7, 0.75, 0.3], [0, 0, d * 0.32]);
      b.add(GEO.box, M.woodDark, [0.95, 0.12, 0.16], [0, 0.75, d * 0.45]);
      for (const x of [-0.42, 0.42]) b.add(GEO.box, M.woodDark, [0.12, 0.8, 0.12], [x, 0, d * 0.45]);
      // Maden arabası ve cevher
      b.add(GEO.box, M.woodDark, [0.42, 0.22, 0.3], [w * 0.3, 0.08, d * 0.35]);
      b.add(GEO.ico, M.iron, [0.36, 0.18, 0.26], [w * 0.3, 0.26, d * 0.35]);
      b.add(GEO.box, M.iron, [0.04, 0.03, 1.0], [w * 0.22, 0, d * 0.2]);
      b.add(GEO.box, M.iron, [0.04, 0.03, 1.0], [w * 0.38, 0, d * 0.2]);
      break;
    case 'smelter':
      b.add(GEO.cyl6, M.stone, [w * 0.6, 1.2, d * 0.6]);
      b.add(GEO.cyl6, M.stoneDark, [w * 0.45, 0.8, d * 0.45], [0, 1.2, 0]);
      b.add(GEO.cyl6, M.stone, [0.32, 0.6, 0.32], [0, 2.0, 0]);
      b.add(GEO.box, M.glow, [0.36, 0.3, 0.06], [0, 0.15, d * 0.3]);
      b.addSmoke(0, 2.7, 0);
      b.add(GEO.box, M.charred, [0.5, 0.3, 0.4], [w * 0.32, 0, d * 0.32]);
      break;
    case 'charcoal_kiln':
      // Toprakla örtülü kömür yığını, yanında kütük istifi.
      b.add(GEO.dome, M.soil, [w * 0.62, 0.75, d * 0.62], [-w * 0.1, 0, -d * 0.08]);
      b.add(GEO.dome, M.charred, [w * 0.3, 0.35, d * 0.3], [-w * 0.1, 0.55, -d * 0.08]);
      b.addSmoke(-w * 0.1, 0.95, -d * 0.08);
      for (let i = 0; i < 3; i++) b.add(GEO.cyl, M.wood, [0.12, 0.7, 0.12], [w * 0.3, 0.06 + i * 0.13, d * 0.32 - i * 0.02], 0, Math.PI / 2);
      b.add(GEO.box, M.charred, [0.4, 0.15, 0.3], [-w * 0.32, 0, d * 0.36]);
      break;
    case 'blacksmith':
      cottage(b, { w: w * 0.62, d: d * 0.6, wallH: 0.85, roofH: 0.7, wall: M.stone, roof: M.roofTileDark, windows: false, x: -w * 0.15, z: -d * 0.15, chimney: [w * 0.18, -d * 0.12] });
      // Açık atölye saçağı
      for (const x of [0.15, 0.45]) b.add(GEO.box, M.woodDark, [0.07, 0.85, 0.07], [w * x, 0, d * 0.42]);
      b.add(GEO.prism, M.roofTileDark, [w * 0.45, 0.3, 0.75], [w * 0.3, 0.85, d * 0.25], Math.PI / 2);
      b.add(GEO.box, M.iron, [0.3, 0.2, 0.14], [w * 0.3, 0.25, d * 0.28]);
      b.add(GEO.cyl, M.wood, [0.2, 0.25, 0.2], [w * 0.3, 0, d * 0.28]);
      b.add(GEO.box, M.glow, [0.2, 0.08, 0.2], [w * 0.05, 0.35, d * 0.3]);
      break;
    case 'tannery':
      cottage(b, { w: w * 0.55, d: d * 0.55, wallH: 0.7, roofH: 0.65, roof: M.thatch, windows: false, x: -w * 0.18, z: -d * 0.18 });
      b.add(GEO.cyl, M.barrel, [0.42, 0.3, 0.42], [w * 0.25, 0, -d * 0.25]);
      b.add(GEO.cyl, M.leather, [0.36, 0.02, 0.36], [w * 0.25, 0.29, -d * 0.25]);
      for (let i = 0; i < 2; i++) {
        b.add(GEO.box, M.woodDark, [0.05, 0.75, 0.05], [-w * 0.3 + i * 0.75, 0, d * 0.4]);
        b.add(GEO.box, M.leather, [0.6, 0.42, 0.03], [-w * 0.3 + i * 0.75 + 0.33, 0.25, d * 0.4]);
      }
      b.add(GEO.box, M.woodDark, [0.05, 0.75, 0.05], [w * 0.45, 0, d * 0.4]);
      break;
    case 'tailor':
      cottage(b, { w: w * 0.78, d: d * 0.64, wallH: 0.9, roofH: 0.8, roof: M.roofTile, frame: true });
      b.add(GEO.box, M.cloth, [0.42, 0.36, 0.03], [w * 0.28, 0.25, d * 0.37]);
      b.add(GEO.box, M.canvasRed, [0.05, 0.4, 0.3], [-w * 0.43, 0.6, 0]);
      break;
    case 'stockpile': {
      plaza(b, w - 0.2, d - 0.2, M.foundation);
      fence(b, w - 0.3, d - 0.3, 1.4, 0.35);
      logPile(b, -w * 0.2, -d * 0.18, 6, 1.1, Math.PI / 2);
      b.add(GEO.pyramid, M.stone, [0.9, 0.5, 0.9], [w * 0.22, 0, -d * 0.15]);
      crate(b, w * 0.18, d * 0.22, 0.45);
      crate(b, -w * 0.15, d * 0.24, 0.4, 0, 0.3);
      crate(b, -w * 0.15, d * 0.24, 0.32, 0.4, 0.1);
      barrel(b, w * 0.32, d * 0.3, 0.3);
      break;
    }
    case 'storehouse':
      cottage(b, { w: w * 0.88, d: d * 0.78, wallH: 1.35, roofH: 1.05, wall: M.plank, roof: M.roofTile, frame: true, windows: false });
      b.add(GEO.box, M.door, [0.8, 0.9, 0.06], [0, 0.1, d * 0.39 + 0.01]);
      crate(b, w * 0.36, d * 0.45, 0.35);
      barrel(b, -w * 0.36, d * 0.45, 0.3);
      break;
    // ---------- M5: hizmet binaları ----------
    case 'well':
      b.add(GEO.cyl, M.stone, [1.05, 0.55, 1.05]);
      b.add(GEO.cyl, M.water, [0.8, 0.02, 0.8], [0, 0.5, 0]);
      for (const x of [-0.48, 0.48]) b.add(GEO.box, M.woodDark, [0.08, 1.25, 0.08], [x, 0.3, 0]);
      b.add(GEO.log, M.wood, [1.0, 0.1, 0.1], [0, 1.05, 0]);
      b.add(GEO.prism, M.roofTile, [1.25, 0.45, 0.9], [0, 1.45, 0]);
      b.add(GEO.cyl, M.barrel, [0.2, 0.2, 0.2], [0.1, 0.65, 0]);
      break;
    case 'healer_hut':
      cottage(b, { w: w * 0.68, d: d * 0.6, wallH: 0.8, roofH: 0.8, roof: M.thatch, wall: M.whitewash, frame: true, z: -d * 0.1, chimney: [-w * 0.2, -d * 0.2] });
      for (let i = 0; i < 4; i++) {
        b.add(GEO.box, M.soil, [0.34, 0.06, 0.34], [-w * 0.36 + i * 0.24, 0, d * 0.4]);
        b.add(GEO.ico, i % 2 ? M.vegGreen : M.blossom, [0.2, 0.18, 0.2], [-w * 0.36 + i * 0.24, 0.05, d * 0.4]);
      }
      break;
    case 'chapel': {
      cottage(b, { w: w * 0.52, d: d * 0.78, wallH: 1.5, roofH: 1.2, wall: M.whitewash, roof: M.roofTile, z: d * 0.05, ridge: 'z' });
      const tz = -d * 0.36;
      b.add(GEO.box, M.whitewash, [0.75, 2.6, 0.75], [0, 0, tz]);
      b.add(GEO.box, M.window, [0.2, 0.32, 0.8], [0, 1.95, tz]);
      b.add(GEO.pyramid, M.roofTile, [0.95, 1.2, 0.95], [0, 2.6, tz]);
      b.add(GEO.box, M.gold, [0.05, 0.45, 0.05], [0, 3.75, tz]);
      b.add(GEO.box, M.gold, [0.26, 0.05, 0.05], [0, 4.0, tz]);
      break;
    }
    case 'cemetery':
      b.add(GEO.box, SEASONAL.grass, [w - 0.3, 0.04, d - 0.3]);
      fence(b, w - 0.3, d - 0.3, 0.75, 0.35);
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 2; j++) {
          const x = -w * 0.25 + i * w * 0.25;
          const z = -d * 0.15 + j * d * 0.32;
          b.add(GEO.box, M.grave, [0.28, 0.4, 0.08], [x, 0, z]);
          b.add(GEO.box, M.soilFallow, [0.3, 0.06, 0.5], [x, 0, z + 0.3]);
        }
      }
      tree(b, w * 0.36, -d * 0.36, 0.8);
      break;
    case 'brewery':
      cottage(b, { w: w * 0.78, d: d * 0.62, wallH: 0.95, roofH: 0.8, roof: M.roofTile, wall: M.plasterWarm, frame: true, z: -d * 0.12, chimney: [-w * 0.25, -d * 0.12] });
      for (let i = 0; i < 3; i++) barrel(b, -w * 0.25 + i * 0.4, d * 0.38, 0.32);
      barrel(b, w * 0.05, d * 0.38, 0.28, 0.38);
      break;
    case 'tavern':
      cottage(b, { w: w * 0.86, d: d * 0.7, wallH: 1.15, roofH: 0.95, roof: M.roofTile, frame: true, chimney: [-w * 0.3, -d * 0.1], z: -d * 0.06 });
      b.add(GEO.box, M.woodDark, [0.05, 0.05, 0.4], [w * 0.36, 1.05, d * 0.42]);
      b.add(GEO.box, M.barrel, [0.32, 0.26, 0.04], [w * 0.36, 0.78, d * 0.6]);
      // Önde masa ve sıra
      b.add(GEO.box, M.wood, [0.7, 0.32, 0.32], [-w * 0.05, 0, d * 0.42]);
      b.add(GEO.box, M.woodDark, [0.7, 0.16, 0.14], [-w * 0.05, 0, d * 0.62]);
      barrel(b, w * 0.4, d * 0.48, 0.3);
      break;
    case 'trading_post':
      cottage(b, { w: w * 0.6, d: d * 0.55, wallH: 1.0, roofH: 0.85, roof: M.roofTileDark, wall: M.plank, frame: true, x: -w * 0.15, z: -d * 0.18 });
      b.add(GEO.box, M.wood, [w * 0.45, 0.45, 0.38], [w * 0.2, 0, d * 0.32]);
      for (const x of [0.0, 0.42]) b.add(GEO.box, M.woodDark, [0.05, 1.0, 0.05], [w * x, 0, d * 0.45]);
      b.add(GEO.prism, M.canvasBlue, [w * 0.5, 0.3, 0.6], [w * 0.2, 0.95, d * 0.32]);
      crate(b, -w * 0.38, d * 0.36, 0.4);
      barrel(b, w * 0.4, -d * 0.3, 0.32);
      break;
    // ---------- M6 ----------
    case 'builder_hut':
      cottage(b, { w: w * 0.6, d: d * 0.55, wallH: 0.75, roofH: 0.65, wall: M.plank, roof: M.thatch, windows: false, x: -w * 0.15, z: -d * 0.15 });
      for (let i = 0; i < 3; i++) b.add(GEO.box, M.lumber, [0.9, 0.08, 0.5], [w * 0.15, i * 0.08, d * 0.35]);
      b.add(GEO.box, M.stone, [0.3, 0.25, 0.3], [-w * 0.35, 0, d * 0.38]);
      b.add(GEO.box, M.woodDark, [0.05, 1.5, 0.05], [w * 0.4, 0, -d * 0.4]);
      b.add(GEO.box, M.woodDark, [0.6, 0.05, 0.05], [w * 0.25, 1.45, -d * 0.4]);
      break;
    case 'market': {
      plaza(b, w - 0.2, d - 0.2);
      const awnings = [M.canvasRed, M.canvas, M.canvasBlue, M.canvas];
      for (let i = 0; i < 4; i++) {
        const x = (i % 2 ? 1 : -1) * w * 0.25;
        const z = (i < 2 ? -1 : 1) * d * 0.22;
        b.add(GEO.box, M.wood, [0.9, 0.42, 0.5], [x, 0, z]);
        for (const sx of [-1, 1]) b.add(GEO.box, M.woodDark, [0.05, 0.95, 0.05], [x + sx * 0.45, 0, z + 0.25]);
        b.add(GEO.prism, awnings[i]!, [1.05, 0.32, 0.8], [x, 0.92, z]);
        b.add(GEO.ico, i % 2 ? M.apple : M.vegGreen, [0.3, 0.12, 0.2], [x, 0.42, z]);
      }
      crate(b, 0, 0, 0.35);
      barrel(b, w * 0.4, d * 0.42, 0.28);
      break;
    }
    case 'school':
      cottage(b, { w: w * 0.84, d: d * 0.64, wallH: 1.15, roofH: 0.95, wall: M.whitewash, roof: M.roofTile, frame: true, z: -d * 0.08 });
      b.add(GEO.box, M.whitewash, [0.4, 0.5, 0.4], [w * 0.28, 2.0, -d * 0.08]);
      b.add(GEO.pyramid, M.roofTile, [0.5, 0.45, 0.5], [w * 0.28, 2.5, -d * 0.08]);
      b.add(GEO.box, M.wood, [0.6, 0.25, 0.3], [-w * 0.25, 0, d * 0.4]);
      break;
    case 'pasture': {
      b.add(GEO.box, SEASONAL.grass, [w - 0.2, 0.03, d - 0.2]);
      fence(b, w - 0.3, d - 0.3, 1.2);
      // Yalak ve barınak
      b.add(GEO.box, M.wood, [0.9, 0.22, 0.3], [w * 0.3, 0, d * 0.38]);
      b.add(GEO.box, M.water, [0.8, 0.02, 0.22], [w * 0.3, 0.2, d * 0.38]);
      b.add(GEO.box, M.plank, [1.2, 0.8, 0.9], [-w * 0.3, 0, -d * 0.32]);
      b.add(GEO.prism, M.thatch, [1.4, 0.45, 1.1], [-w * 0.3, 0.78, -d * 0.32]);
      b.add(GEO.cyl, M.hay, [0.5, 0.42, 0.5], [-w * 0.05, 0, -d * 0.35]);
      break;
    }
    case 'orchard': {
      b.add(GEO.box, SEASONAL.grass, [w - 0.2, 0.03, d - 0.2]);
      const grow = bd.complete ? 0.45 + 0.55 * bd.stock : 0.3;
      const fruit = bd.stock > 0.6 ? M.apple : null;
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) tree(b, (i - 1) * (w / 3), (j - 1) * (d / 3), 1.1 * grow, fruit);
      }
      break;
    }
    case 'clay_pit':
      b.add(GEO.box, M.clay, [w - 0.4, 0.04, d - 0.4]);
      b.add(GEO.cyl6, M.water, [w * 0.35, 0.03, d * 0.3], [w * 0.15, 0.02, -d * 0.15]);
      b.add(GEO.pyramid, M.clay, [0.9, 0.45, 0.9], [-w * 0.22, 0, -d * 0.2]);
      for (let i = 0; i < 4; i++) b.add(GEO.box, M.clay, [0.22, 0.16, 0.32], [w * 0.15 + (i % 2) * 0.26, Math.floor(i / 2) * 0.16, d * 0.28]);
      b.add(GEO.box, M.woodDark, [0.5, 0.25, 0.35], [-w * 0.25, 0, d * 0.28]);
      break;
    case 'sawmill':
      cottage(b, { w: w * 0.55, d: d * 0.62, wallH: 0.95, roofH: 0.8, wall: M.plank, roof: M.roofTileDark, windows: false, x: -w * 0.2 });
      // Açık tezgâh
      b.add(GEO.box, M.woodDark, [w * 0.35, 0.35, 0.3], [w * 0.28, 0, 0]);
      b.add(GEO.box, M.iron, [0.04, 0.4, 0.3], [w * 0.28, 0.3, 0]);
      logPile(b, w * 0.3, -d * 0.35, 3, 1.0);
      for (let i = 0; i < 3; i++) b.add(GEO.box, M.lumber, [0.9, 0.06, 0.45], [w * 0.28, i * 0.06, d * 0.35]);
      break;
    case 'brick_kiln':
      b.add(GEO.dome, M.brick, [w * 0.6, 1.1, d * 0.65], [-w * 0.12, 0, 0]);
      b.add(GEO.cyl6, M.brick, [0.4, 2.0, 0.4], [-w * 0.12, 0, -d * 0.15]);
      b.addSmoke(-w * 0.12, 2.1, -d * 0.15);
      b.add(GEO.box, M.glow, [0.3, 0.26, 0.06], [-w * 0.12, 0.05, d * 0.33]);
      for (let i = 0; i < 6; i++) b.add(GEO.box, M.brick, [0.3, 0.12, 0.6], [w * 0.3, i * 0.12, d * 0.1], i % 2 ? Math.PI / 2 : 0);
      break;
    case 'weaver':
      cottage(b, { w: w * 0.74, d: d * 0.64, wallH: 0.9, roofH: 0.8, roof: M.thatch, frame: true, chimney: null });
      b.add(GEO.box, M.wool, [0.42, 0.36, 0.03], [w * 0.22, 0.25, d * 0.33]);
      b.add(GEO.cyl, M.wool, [0.25, 0.2, 0.25], [-w * 0.38, 0, d * 0.4]);
      break;
    case 'smokehouse':
      cottage(b, { w: w * 0.66, d: d * 0.62, wallH: 1.0, roofH: 0.75, wall: M.plank, roof: M.roofTileDark, windows: false, chimney: [w * 0.18, -d * 0.12] });
      b.addSmoke(0, 1.8, 0);
      for (let i = 0; i < 3; i++) b.add(GEO.box, M.leather, [0.08, 0.3, 0.08], [-w * 0.3 + i * 0.2, 0.4, d * 0.4]);
      b.add(GEO.box, M.woodDark, [0.6, 0.05, 0.05], [-w * 0.1, 0.75, d * 0.4]);
      break;
    case 'cheesery':
      cottage(b, { w: w * 0.74, d: d * 0.64, wallH: 0.95, roofH: 0.8, wall: M.whitewash, roof: M.roofTile, frame: true });
      b.add(GEO.cyl, M.cheese, [0.36, 0.18, 0.36], [-w * 0.28, 0, d * 0.42]);
      b.add(GEO.cyl, M.cheese, [0.3, 0.16, 0.3], [-w * 0.28, 0.18, d * 0.42]);
      barrel(b, w * 0.3, d * 0.42, 0.28);
      break;
    case 'church': {
      const nave = cottage(b, { w: w * 0.5, d: d * 0.72, wallH: 2.0, roofH: 1.5, wall: M.stone, roof: M.slate, ridge: 'z', z: d * 0.1, windows: false, door: false, plinth: 0.2 });
      void nave;
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 3; i++) b.add(GEO.box, M.window, [0.06, 0.6, 0.22], [sx * (w * 0.25 + 0.01), 0.8, -d * 0.1 + i * 0.8]);
      }
      const tz = -d * 0.34;
      b.add(GEO.box, M.stone, [1.0, 3.6, 1.0], [0, 0, tz]);
      b.add(GEO.box, M.stoneDark, [1.08, 0.12, 1.08], [0, 3.6, tz]);
      b.add(GEO.box, M.window, [0.25, 0.45, 1.04], [0, 2.8, tz]);
      b.add(GEO.box, M.door, [0.5, 0.8, 0.06], [0, 0, tz + 0.51]);
      b.add(GEO.pyramid, M.slate, [1.15, 2.0, 1.15], [0, 3.7, tz]);
      b.add(GEO.box, M.gold, [0.06, 0.6, 0.06], [0, 5.6, tz]);
      b.add(GEO.box, M.gold, [0.32, 0.06, 0.06], [0, 5.95, tz]);
      break;
    }
    case 'monastery':
      cottage(b, { w: w * 0.86, d: 0.9, wallH: 1.4, roofH: 0.8, wall: M.stone, roof: M.roofTile, z: -d * 0.36, windows: true, ridge: 'x', chimney: [w * 0.3, 0] });
      cottage(b, { w: 0.9, d: d * 0.62, wallH: 1.4, roofH: 0.8, wall: M.stone, roof: M.roofTile, x: -w * 0.38, z: d * 0.12, ridge: 'z', door: false });
      // Avlu: bostan ve kuyu
      b.add(GEO.box, SEASONAL.grass, [w * 0.55, 0.03, d * 0.5], [w * 0.12, 0, d * 0.15]);
      for (let i = 0; i < 3; i++) b.add(GEO.box, M.soil, [w * 0.45, 0.05, 0.25], [w * 0.12, 0.02, d * 0.02 + i * 0.4]);
      for (let i = 0; i < 3; i++) b.add(GEO.ico, M.vegGreen, [w * 0.4, 0.12, 0.18], [w * 0.12, 0.05, d * 0.02 + i * 0.4]);
      b.add(GEO.box, M.stone, [w * 0.86, 0.5, 0.15], [0, 0, d * 0.45]);
      b.add(GEO.box, M.stone, [0.15, 0.5, d * 0.86], [w * 0.45, 0, 0]);
      break;
    case 'bathhouse':
      b.add(GEO.box, M.stone, [w * 0.84, 0.2, d * 0.84]);
      b.add(GEO.box, M.whitewash, [w * 0.76, 1.1, d * 0.76], [0, 0.2, 0]);
      b.add(GEO.dome, M.roofTile, [w * 0.6, 0.8, d * 0.6], [0, 1.3, 0]);
      b.add(GEO.box, M.door, [0.4, 0.6, 0.06], [0, 0.2, d * 0.38 + 0.01]);
      b.addSmoke(0, 2.0, 0);
      break;
  }
}

function fieldModel(b: B, w: number, d: number, bd: Building): void {
  const f = bd.field;
  b.add(GEO.box, f && f.stage !== 'fallow' ? M.soil : M.soilFallow, [w - 0.15, 0.04, d - 0.15]);
  // Sınır taşları
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.add(GEO.box, M.stone, [0.18, 0.2, 0.18], [(x * (w - 0.2)) / 2, 0, (z * (d - 0.2)) / 2]);
  if (!f || !bd.complete) return;
  const rowsTotal = Math.max(1, Math.floor((d - 0.6) / 0.5) + 1);
  // Karık izleri (sürülmüş toprak)
  if (f.stage !== 'fallow') for (let i = 0; i < rowsTotal; i++) b.add(GEO.box, M.furrow, [w - 0.5, 0.05, 0.12], [0, 0.02, -d / 2 + 0.4 + i * 0.5]);
  const tiles = w * d;
  const standing = f.sownTiles - f.harvestedTiles;
  const share = Math.max(0, Math.min(1, standing / tiles));
  if (share <= 0) return;
  const ripe = f.stage === 'ripe';
  const height = f.stage === 'fallow' ? 0.05 : ripe ? 0.5 : 0.28;
  const rows = Math.max(1, Math.round(rowsTotal * share));
  if (f.crop === 'wheat' || f.crop === 'barley') {
    const mat = f.crop === 'wheat' ? (ripe ? M.wheatRipe : M.wheatGreen) : ripe ? M.barleyRipe : M.barleyGreen;
    for (let i = 0; i < rows; i++) b.add(GEO.prism, mat, [w - 0.55, height, 0.34], [0, 0.03, -d / 2 + 0.4 + i * 0.5]);
  } else {
    const mat = ripe ? M.vegRipe : M.vegGreen;
    const per = Math.max(2, Math.floor((w - 0.6) / 0.5));
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < per; j++) {
        const s = ripe ? 0.36 : 0.24;
        b.add(GEO.ico, mat, [s, s * 0.7, s], [-w / 2 + 0.5 + j * ((w - 1) / Math.max(1, per - 1)), 0.03, -d / 2 + 0.4 + i * 0.5]);
      }
    }
  }
}

/** Binanın suya değen kenarının yönü (iskele için). */
function waterSide(map: WorldMap, r: Rect): { x: number; z: number } {
  const water = (x: number, y: number) => inBounds(x, y) && map.terrain[tileIndex(x, y)] === TERRAIN.water;
  const count = (xs: number[], ys: number[]) => xs.reduce((n, x, i) => n + (water(x, ys[i]!) ? 1 : 0), 0);
  const sides = [
    { x: 0, z: -1, n: count([...Array(r.w)].map((_, i) => r.x + i), Array(r.w).fill(r.y - 1)) },
    { x: 0, z: 1, n: count([...Array(r.w)].map((_, i) => r.x + i), Array(r.w).fill(r.y + r.h)) },
    { x: -1, z: 0, n: count(Array(r.h).fill(r.x - 1), [...Array(r.h)].map((_, i) => r.y + i)) },
    { x: 1, z: 0, n: count(Array(r.h).fill(r.x + r.w), [...Array(r.h)].map((_, i) => r.y + i)) },
  ];
  sides.sort((a, b) => b.n - a.n);
  return sides[0]!;
}

/** İskele: köşe direkleri, iki kat kuşak, kalas yığını ve temel. */
function scaffold(r: Rect, height: number): THREE.Group {
  const b = new ModelBuilder();
  const w = r.w - 0.2;
  const d = r.h - 0.2;
  b.add(GEO.box, M.foundation, [r.w - 0.1, 0.04, r.h - 0.1]);
  const h = Math.max(1.0, height);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.add(GEO.box, M.scaffold, [0.07, h, 0.07], [(x * w) / 2, 0, (z * d) / 2]);
  for (const y of [h * 0.45, h * 0.92]) {
    b.add(GEO.box, M.scaffold, [w, 0.05, 0.05], [0, y, -d / 2]);
    b.add(GEO.box, M.scaffold, [w, 0.05, 0.05], [0, y, d / 2]);
    b.add(GEO.box, M.scaffold, [0.05, 0.05, d], [-w / 2, y, 0]);
    b.add(GEO.box, M.scaffold, [0.05, 0.05, d], [w / 2, y, 0]);
  }
  b.add(GEO.box, M.scaffold, [0.05, 0.05, Math.hypot(d, h * 0.45)], [-w / 2, h * 0.22, 0], 0, Math.atan2(h * 0.45, d));
  for (let i = 0; i < 3; i++) b.add(GEO.box, M.lumber, [0.8, 0.06, 0.3], [w / 2 + 0.25, i * 0.06, d / 2 - 0.2], Math.PI / 2);
  return b.build();
}

/** Model yüksekliği (iskele boyu için kabaca). */
function modelHeight(g: THREE.Object3D): number {
  const box = new THREE.Box3().setFromObject(g);
  return Number.isFinite(box.max.y) ? box.max.y : 1;
}

function flames(r: Rect): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const n = Math.max(2, Math.round((r.w * r.h) / 2));
  for (let i = 0; i < n; i++) {
    const x = ((i % 2) - 0.5) * r.w * 0.4 + ((i * 0.37) % 0.3);
    const z = (Math.floor(i / 2) / Math.max(1, Math.ceil(n / 2) - 1) - 0.5) * r.h * 0.5;
    const h = 1.1 + ((i * 0.53) % 0.6);
    for (const [mat, k] of [[M.flame, 1], [M.flameCore, 0.55]] as const) {
      const f = new THREE.Mesh(GEO.cone, mat);
      f.scale.set(0.6 * k, h * k, 0.6 * k);
      f.position.set(x, 0.8, z);
      f.userData.anim = 'flame';
      f.userData.phase = i * 1.3 + k;
      f.userData.sharedGeometry = true;
      out.push(f);
    }
  }
  return out;
}

interface Entry {
  group: THREE.Group;
  signature: string;
  /** Duman noktaları (dünya koordinatı). */
  smoke: THREE.Vector3[];
  animated: THREE.Object3D[];
}

export interface SmokeSource {
  buildingId: number;
  type: BuildingType;
  pos: THREE.Vector3;
  burning: boolean;
}

export class BuildingsView {
  readonly group = new THREE.Group();
  private readonly entries = new Map<number, Entry>();
  private readonly selection: THREE.LineLoop;
  private selectedId: number | null = null;
  private time = 0;
  /** Duman kaynakları değişince artar (efektler yeniden toplar). */
  version = 0;

  constructor(private readonly map: WorldMap) {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.5, 0, -0.5),
      new THREE.Vector3(0.5, 0, -0.5),
      new THREE.Vector3(0.5, 0, 0.5),
      new THREE.Vector3(-0.5, 0, 0.5),
    ]);
    this.selection = new THREE.LineLoop(geo, M.selection);
    this.selection.visible = false;
    this.group.add(this.selection);
  }

  select(id: number | null): void {
    this.selectedId = id;
  }

  /** Bina listesindeki değişiklikleri sahneye yansıtır. */
  sync(state: GameState): void {
    const seen = new Set<number>();
    for (const bd of state.buildings) {
      seen.add(bd.id);
      const sig = signature(bd);
      const entry = this.entries.get(bd.id);
      if (entry && entry.signature === sig) continue;
      if (entry) this.remove(entry);
      this.entries.set(bd.id, this.create(bd, sig));
      this.version++;
    }
    for (const [id, entry] of this.entries) {
      if (!seen.has(id)) {
        this.remove(entry);
        this.entries.delete(id);
        this.version++;
      }
    }

    const sel = this.selectedId !== null ? state.buildings.find((x) => x.id === this.selectedId) : undefined;
    this.selection.visible = !!sel;
    if (sel) {
      const r = buildingRect(sel);
      this.selection.position.set(tileToWorldX(r.x + r.w / 2), 0.1, tileToWorldZ(r.y + r.h / 2));
      this.selection.scale.set(r.w + 0.2, 1, r.h + 0.2);
    }
  }

  private create(bd: Building, sig: string): Entry {
    const r = buildingRect(bd);
    const mb = new ModelBuilder();
    modelFor(bd.type, r, bd, this.map, mb);
    const burning = bd.complete && bd.burning > 0;
    if (burning) mb.remap((m) => (m instanceof THREE.MeshBasicMaterial ? m : M.charred));
    const model = mb.build();
    let smoke = burning ? [] : [...mb.smoke];
    const outer = new THREE.Group();
    if (!bd.complete) {
      // Yükselen yapı: model gerçek renkleriyle ilerledikçe boy atar, çevresinde iskele.
      const p = bd.buildProgress / Math.max(1, BUILDINGS[bd.type].buildWork);
      const h = modelHeight(model);
      model.scale.y = 0.08 + 0.92 * p;
      model.children.forEach((o) => {
        if (o.userData.anim) o.visible = false;
      });
      smoke = [];
      outer.add(model, scaffold(r, Math.min(h, 3) * 0.95));
    } else if (bd.upgrade) {
      outer.add(model, scaffold(r, modelHeight(model)));
    } else {
      outer.add(model);
    }
    if (burning) {
      for (const f of flames(r)) model.add(f);
      smoke = [new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(r.w * 0.2, 1.4, -r.h * 0.2)];
    }
    outer.position.set(tileToWorldX(r.x + r.w / 2), 0, tileToWorldZ(r.y + r.h / 2));
    outer.userData.buildingId = bd.id;
    this.group.add(outer);
    const animated: THREE.Object3D[] = [];
    outer.traverse((o) => {
      if (o.userData.anim && o.visible) animated.push(o);
    });
    return { group: outer, signature: sig, smoke: smoke.map((p) => p.clone().add(outer.position)), animated };
  }

  private remove(entry: Entry): void {
    this.group.remove(entry.group);
    disposeGroup(entry.group);
  }

  /** Canlandırmalar: değirmen kanadı (oyun hızıyla), alevler. */
  animate(dt: number, speed: number): void {
    this.time += dt;
    for (const e of this.entries.values()) {
      for (const o of e.animated) {
        if (o.userData.anim === 'spin') o.rotation.z -= dt * (speed > 0 ? 0.6 + speed * 0.25 : 0);
        else if (o.userData.anim === 'flame') {
          const ph = (o.userData.phase as number | undefined) ?? 0;
          const base = (o.userData.baseY as number | undefined) ?? (o.userData.baseY = o.scale.y);
          o.scale.y = base * (0.85 + 0.25 * Math.sin(this.time * 9 + ph) + 0.1 * Math.sin(this.time * 23 + ph * 2));
        }
      }
    }
  }

  smokeSources(state: GameState): SmokeSource[] {
    const out: SmokeSource[] = [];
    for (const bd of state.buildings) {
      const e = this.entries.get(bd.id);
      if (!e) continue;
      for (const p of e.smoke) out.push({ buildingId: bd.id, type: bd.type, pos: p, burning: bd.burning > 0 });
    }
    return out;
  }
}

function signature(b: Building): string {
  const progress = b.complete ? 'done' : Math.floor((b.buildProgress / Math.max(1, BUILDINGS[b.type].buildWork)) * 10);
  const f = b.field;
  const field = f ? `${f.crop}|${f.stage}|${Math.round(f.sownTiles / 4)}|${Math.round(f.harvestedTiles / 4)}` : '';
  const grown = b.type === 'orchard' ? Math.round(b.stock * 5) : '';
  return `${b.type}|${b.x}|${b.y}|${b.w}|${b.h}|${b.rot}|${progress}|${field}|${b.burning > 0 ? 'fire' : ''}|${grown}|${b.upgrade ? 'up' : ''}`;
}
