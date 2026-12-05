import * as THREE from 'three';
import { BUILDINGS, type BuildingType } from '../data/buildings';
import { TERRAIN } from '../data/map';
import { inBounds, tileIndex, type WorldMap } from '../sim/map';
import { buildingRect, type Rect } from '../sim/placement';
import type { Building, GameState } from '../sim/state';
import { tileToWorldX, tileToWorldZ } from './coords';

/**
 * Binaların yer tutucu modelleri (GDD 19: grafikler M7'de gelişecek).
 * Her bina basit kutu ve koni parçalarından kurulur. Durum değişince
 * (inşaat ilerlemesi, tarla evresi) model yeniden kurulur; bina sayısı az olduğundan ucuzdur.
 */

const mat = (color: number, extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color, ...extra });

const M = {
  wall: mat(0xcdb68b),
  wallDark: mat(0xa8865a),
  roof: mat(0x8a4b2a),
  thatch: mat(0xb89a5a),
  wood: mat(0x6b4a2b),
  canvas: mat(0xe0d2ad),
  stone: mat(0x9c9a92),
  plaza: mat(0xb8a98c),
  soil: mat(0x7a5a3a),
  soilFallow: mat(0x8a6a48),
  fire: new THREE.MeshBasicMaterial({ color: 0xffa040 }),
  green: mat(0x5f8f3a),
  wheatGrowing: mat(0x8fb850),
  wheatRipe: mat(0xd9b648),
  vegGrowing: mat(0x4f9a45),
  vegRipe: mat(0x3d7f35),
  scaffold: mat(0xe2c48f, { transparent: true, opacity: 0.55 }),
  foundation: mat(0x9b7b55),
  dark: mat(0x2b2622),
  iron: mat(0x55585c),
  glow: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
  leather: mat(0x8b5a33),
  cloth: mat(0x7d8fb0),
  crate: mat(0x9a7448),
  sapling: mat(0x6aa043),
  water: mat(0x3f7fb0),
  whitewash: mat(0xe8e1cf),
  grave: mat(0x8d8a82),
  barrel: mat(0x7a5230),
  charred: mat(0x2e2620),
  flame: new THREE.MeshBasicMaterial({ color: 0xff6a1a }),
  flameCore: new THREE.MeshBasicMaterial({ color: 0xffd060 }),
  selection: new THREE.LineBasicMaterial({ color: 0xfbbf24 }),
  // M6
  barleyGrowing: mat(0xa7b860),
  barleyRipe: mat(0xc9a95a),
  brick: mat(0xa4553a),
  lumber: mat(0xc8a06a),
  clay: mat(0x9a6b4a),
  sheep: mat(0xf1ece0),
  cow: mat(0x6a4a34),
  chicken: mat(0xf4f0e6),
  apple: mat(0xc0392b),
  slate: mat(0x5b6470),
  steam: mat(0xe6eef2, { transparent: true, opacity: 0.6 }),
};

const box = new THREE.BoxGeometry(1, 1, 1);
box.translate(0, 0.5, 0);
const pyramid = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
pyramid.rotateY(Math.PI / 4);
pyramid.translate(0, 0.5, 0);
const cone = new THREE.ConeGeometry(0.5, 1, 8);
cone.translate(0, 0.5, 0);
const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
cyl.translate(0, 0.5, 0);
const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

function part(
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  [sx, sy, sz]: [number, number, number],
  [x, y, z]: [number, number, number] = [0, 0, 0],
  rotY = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Duvar + çatı: w × d tabanlı ev gövdesi. */
function house(g: THREE.Group, w: number, d: number, wallH: number, roofH: number, roofMat: THREE.Material): void {
  g.add(part(box, M.wall, [w, wallH, d]));
  // Çatı: uzun kenar boyunca sırtı olan piramit.
  g.add(part(pyramid, roofMat, [w * 1.12, roofH, d * 1.15], [0, wallH, 0]));
}

function modelFor(type: BuildingType, r: Rect, b: Building, map: WorldMap): THREE.Group {
  const g = new THREE.Group();
  const w = r.w;
  const d = r.h;
  switch (type) {
    case 'town_square':
      g.add(part(box, M.plaza, [w - 0.2, 0.06, d - 0.2]));
      g.add(part(cyl, M.stone, [0.9, 0.18, 0.9], [0, 0.06, 0]));
      g.add(part(cone, M.fire, [0.45, 0.55, 0.45], [0, 0.24, 0]));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        g.add(part(box, M.wood, [0.9, 0.18, 0.25], [Math.cos(a) * 1.2, 0.06, Math.sin(a) * 1.2], -a));
      }
      break;
    case 'tent':
      g.add(part(pyramid, M.canvas, [w * 0.8, 1.3, d * 0.8]));
      g.add(part(box, M.wood, [0.06, 1.45, 0.06]));
      break;
    case 'house':
      house(g, w * 0.86, d * 0.82, 1.1, 1.0, M.roof);
      g.add(part(box, M.wood, [0.35, 0.65, 0.05], [0, 0, (d * 0.82) / 2 + 0.01]));
      break;
    case 'gatherer_hut':
      house(g, w * 0.7, d * 0.7, 0.8, 0.9, M.thatch);
      g.add(part(cyl, M.green, [0.4, 0.3, 0.4], [w * 0.32, 0, d * 0.32]));
      break;
    case 'hunter_cabin':
      house(g, w * 0.75, d * 0.7, 0.85, 0.85, M.roof);
      g.add(part(box, M.wallDark, [0.7, 0.6, 0.06], [w * 0.1, 0, d * 0.42]));
      break;
    case 'fishing_dock': {
      house(g, Math.min(w, d) * 0.7, Math.min(w, d) * 0.7, 0.8, 0.7, M.thatch);
      // İskele: suya bakan kenardan dışarı uzanır.
      const dir = waterSide(map, r);
      const len = 2.4;
      g.add(part(box, M.wood, [dir.x ? len : 0.8, 0.12, dir.x ? 0.8 : len], [dir.x * (w / 2 + len / 2 - 0.3), 0.05, dir.z * (d / 2 + len / 2 - 0.3)]));
      break;
    }
    case 'woodcutter_camp':
      house(g, w * 0.6, d * 0.6, 0.8, 0.7, M.thatch);
      for (let i = 0; i < 3; i++) {
        g.add(part(cyl, M.wood, [0.22, 0.9, 0.22], [w * 0.3 - i * 0.24, 0.11, -d * 0.32], 0).rotateZ(Math.PI / 2));
      }
      break;
    case 'firewood_splitter':
      g.add(part(box, M.wood, [w * 0.7, 0.05, d * 0.7]));
      g.add(part(cyl, M.wallDark, [0.45, 0.4, 0.45], [-w * 0.15, 0, 0]));
      g.add(part(box, M.wood, [0.7, 0.5, 0.5], [w * 0.2, 0, d * 0.15]));
      g.add(part(pyramid, M.thatch, [w * 0.8, 0.5, d * 0.8], [0, 1.0, 0]));
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        g.add(part(box, M.wood, [0.08, 1.0, 0.08], [x * w * 0.35, 0, z * d * 0.35]));
      }
      break;
    case 'quarry':
      g.add(part(box, M.wood, [w * 0.45, 0.7, d * 0.4], [-w * 0.2, 0, -d * 0.2]));
      g.add(part(pyramid, M.stone, [w * 0.55, 0.7, d * 0.55], [w * 0.15, 0, d * 0.15]));
      g.add(part(box, M.stone, [0.5, 0.35, 0.5], [w * 0.32, 0, -d * 0.25]));
      break;
    case 'granary':
      g.add(part(box, M.stone, [w * 0.85, 0.4, d * 0.85]));
      house(g, w * 0.8, d * 0.8, 1.6, 1.2, M.thatch);
      g.children[g.children.length - 2]!.position.y = 0.4;
      g.children[g.children.length - 1]!.position.y = 2.0;
      break;
    case 'field':
      fieldModel(g, w, d, b);
      break;
    case 'mill': {
      // Yel değirmeni: taş gövde, ahşap başlık, dört kanat.
      g.add(part(cyl, M.stone, [w * 0.6, 1.8, d * 0.6]));
      g.add(part(cone, M.roof, [w * 0.65, 0.9, d * 0.65], [0, 1.8, 0]));
      const hub = new THREE.Group();
      hub.position.set(0, 1.9, d * 0.33);
      for (let i = 0; i < 4; i++) {
        const blade = part(box, M.canvas, [0.28, 1.5, 0.04], [0, 0, 0]);
        blade.geometry = box;
        blade.rotation.z = (i * Math.PI) / 2 + 0.3;
        hub.add(blade);
      }
      g.add(hub);
      break;
    }
    case 'bakery':
      house(g, w * 0.8, d * 0.75, 0.9, 0.8, M.roof);
      g.add(part(box, M.stone, [0.3, 1.9, 0.3], [w * 0.25, 0, -d * 0.2]));
      g.add(part(cyl, M.stone, [0.6, 0.45, 0.6], [-w * 0.32, 0, d * 0.38]));
      break;
    case 'forester_lodge':
      house(g, w * 0.65, d * 0.65, 0.8, 0.8, M.thatch);
      for (let i = 0; i < 3; i++) g.add(part(cone, M.sapling, [0.25, 0.55, 0.25], [-w * 0.35 + i * 0.35, 0, d * 0.4]));
      break;
    case 'iron_mine':
      g.add(part(pyramid, M.stone, [w * 0.95, 1.2, d * 0.95]));
      g.add(part(box, M.dark, [0.8, 0.75, 0.2], [0, 0, d * 0.42]));
      g.add(part(box, M.wood, [1.0, 0.12, 0.25], [0, 0.75, d * 0.45]));
      for (const x of [-0.45, 0.45]) g.add(part(box, M.wood, [0.12, 0.8, 0.12], [x, 0, d * 0.47]));
      g.add(part(box, M.iron, [0.5, 0.25, 0.4], [w * 0.3, 0, d * 0.3]));
      break;
    case 'smelter':
      g.add(part(cyl, M.stone, [w * 0.6, 1.2, d * 0.6]));
      g.add(part(cyl, M.stone, [0.35, 1.0, 0.35], [0, 1.2, 0]));
      g.add(part(box, M.glow, [0.35, 0.3, 0.05], [0, 0.15, d * 0.31]));
      break;
    case 'blacksmith':
      house(g, w * 0.8, d * 0.7, 0.85, 0.75, M.roof);
      g.add(part(box, M.iron, [0.35, 0.3, 0.2], [-w * 0.25, 0, d * 0.42]));
      g.add(part(box, M.stone, [0.25, 1.7, 0.25], [w * 0.28, 0, -d * 0.2]));
      break;
    case 'tannery':
      house(g, w * 0.6, d * 0.6, 0.75, 0.7, M.thatch);
      for (let i = 0; i < 2; i++) g.add(part(box, M.leather, [0.6, 0.5, 0.04], [-w * 0.15 + i * 0.7, 0.2, d * 0.42]));
      break;
    case 'tailor':
      house(g, w * 0.78, d * 0.72, 0.9, 0.8, M.thatch);
      g.add(part(box, M.cloth, [0.5, 0.45, 0.04], [w * 0.2, 0.2, d * 0.37]));
      break;
    case 'stockpile': {
      g.add(part(box, M.foundation, [w - 0.2, 0.05, d - 0.2]));
      // Köşelerde çit kazıkları, ortada kütük, taş ve sandık yığınları.
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        g.add(part(box, M.wood, [0.1, 0.5, 0.1], [(x * (w - 0.4)) / 2, 0, (z * (d - 0.4)) / 2]));
      }
      for (let i = 0; i < 3; i++) g.add(part(cyl, M.wood, [0.25, 1.4, 0.25], [-w * 0.2, 0.15 + i * 0.22, -d * 0.18]).rotateZ(Math.PI / 2));
      g.add(part(pyramid, M.stone, [0.9, 0.5, 0.9], [w * 0.2, 0, -d * 0.15]));
      g.add(part(box, M.crate, [0.5, 0.5, 0.5], [w * 0.15, 0, d * 0.22]));
      g.add(part(box, M.crate, [0.45, 0.45, 0.45], [-w * 0.18, 0, d * 0.22]));
      break;
    }
    case 'storehouse':
      house(g, w * 0.9, d * 0.85, 1.4, 1.1, M.roof);
      g.add(part(box, M.wood, [0.8, 0.9, 0.05], [0, 0, (d * 0.85) / 2 + 0.01]));
      break;
    // ---------- M5: hizmet binaları ----------
    case 'well':
      g.add(part(cyl, M.stone, [1.1, 0.55, 1.1]));
      g.add(part(cyl, M.water, [0.8, 0.02, 0.8], [0, 0.5, 0]));
      for (const x of [-0.5, 0.5]) g.add(part(box, M.wood, [0.08, 1.2, 0.08], [x, 0.4, 0]));
      g.add(part(pyramid, M.roof, [1.4, 0.45, 0.9], [0, 1.5, 0]));
      break;
    case 'healer_hut':
      house(g, w * 0.72, d * 0.72, 0.85, 0.85, M.thatch);
      for (let i = 0; i < 3; i++) g.add(part(cyl, M.green, [0.3, 0.25, 0.3], [-w * 0.3 + i * 0.3, 0, d * 0.42]));
      break;
    case 'chapel': {
      house(g, w * 0.55, d * 0.85, 1.6, 1.3, M.roof);
      for (const o of g.children.slice(-2)) if (o instanceof THREE.Mesh && o.material === M.wall) o.material = M.whitewash;
      // Çan kulesi
      g.add(part(box, M.whitewash, [0.7, 2.6, 0.7], [0, 0, -d * 0.32]));
      g.add(part(pyramid, M.roof, [0.95, 1.1, 0.95], [0, 2.6, -d * 0.32]));
      g.add(part(box, M.wood, [0.06, 0.5, 0.06], [0, 3.7, -d * 0.32]));
      g.add(part(box, M.wood, [0.3, 0.06, 0.06], [0, 3.85, -d * 0.32]));
      break;
    }
    case 'cemetery':
      g.add(part(box, M.green, [w - 0.3, 0.03, d - 0.3]));
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        g.add(part(box, M.stone, [0.15, 0.45, 0.15], [(x * (w - 0.4)) / 2, 0, (z * (d - 0.4)) / 2]));
      }
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 2; j++) g.add(part(box, M.grave, [0.35, 0.45, 0.1], [-w * 0.25 + i * w * 0.25, 0, -d * 0.15 + j * d * 0.3]));
      }
      break;
    case 'brewery':
      house(g, w * 0.8, d * 0.75, 0.95, 0.8, M.roof);
      for (let i = 0; i < 2; i++) g.add(part(cyl, M.barrel, [0.4, 0.5, 0.4], [-w * 0.2 + i * 0.5, 0, d * 0.45]));
      g.add(part(box, M.stone, [0.25, 1.7, 0.25], [-w * 0.28, 0, -d * 0.2]));
      break;
    case 'tavern':
      house(g, w * 0.86, d * 0.8, 1.2, 1.0, M.roof);
      g.add(part(box, M.wood, [0.06, 0.9, 0.06], [w * 0.42, 0.6, d * 0.42]));
      g.add(part(box, M.barrel, [0.4, 0.3, 0.05], [w * 0.42, 1.2, d * 0.44]));
      g.add(part(cyl, M.barrel, [0.4, 0.5, 0.4], [-w * 0.35, 0, d * 0.45]));
      break;
    case 'trading_post':
      house(g, w * 0.6, d * 0.6, 1.0, 0.9, M.roof);
      // Pazar tezgâhı ve sandıklar
      g.add(part(box, M.wood, [w * 0.5, 0.45, 0.4], [w * 0.15, 0, d * 0.38]));
      g.add(part(pyramid, M.cloth, [w * 0.55, 0.35, 0.6], [w * 0.15, 0.9, d * 0.38]));
      g.add(part(box, M.crate, [0.45, 0.45, 0.45], [-w * 0.35, 0, d * 0.35]));
      g.add(part(box, M.crate, [0.4, 0.4, 0.4], [-w * 0.35, 0, -d * 0.35]));
      break;
    // ---------- M6 (yer tutucu modeller; M7'de çizimler gelecek) ----------
    case 'builder_hut':
      house(g, w * 0.65, d * 0.65, 0.8, 0.7, M.thatch);
      g.add(part(box, M.lumber, [0.9, 0.3, 0.5], [w * 0.15, 0, d * 0.38]));
      g.add(part(box, M.wood, [0.06, 1.6, 0.06], [-w * 0.38, 0, d * 0.38]));
      break;
    case 'market':
      g.add(part(box, M.plaza, [w - 0.2, 0.05, d - 0.2]));
      for (let i = 0; i < 3; i++) {
        const x = -w * 0.3 + i * w * 0.3;
        g.add(part(box, M.wood, [0.9, 0.45, 0.5], [x, 0, 0]));
        g.add(part(pyramid, i % 2 ? M.cloth : M.canvas, [1.1, 0.4, 0.8], [x, 0.9, 0]));
      }
      g.add(part(box, M.crate, [0.4, 0.4, 0.4], [w * 0.35, 0, d * 0.32]));
      break;
    case 'school':
      house(g, w * 0.85, d * 0.7, 1.2, 1.0, M.roof);
      for (const o of g.children.slice(-2)) if (o instanceof THREE.Mesh && o.material === M.wall) o.material = M.whitewash;
      g.add(part(box, M.wood, [0.05, 0.8, 0.05], [w * 0.4, 1.2, 0]));
      g.add(part(box, M.wood, [0.3, 0.3, 0.05], [w * 0.4, 1.9, 0]));
      break;
    case 'pasture': {
      g.add(part(plane, M.green, [w - 0.2, 1, d - 0.2], [0, 0.02, 0]));
      for (let i = 0; i <= 4; i++) {
        const t = -0.5 + i / 4;
        for (const [x, z] of [[t * (w - 0.4), -(d - 0.4) / 2], [t * (w - 0.4), (d - 0.4) / 2], [-(w - 0.4) / 2, t * (d - 0.4)], [(w - 0.4) / 2, t * (d - 0.4)]] as const) {
          g.add(part(box, M.wood, [0.08, 0.45, 0.08], [x, 0, z]));
        }
      }
      const herd = b.herd;
      if (herd && b.complete) {
        const shown = Math.min(8, Math.ceil(herd.count / (herd.kind === 'chicken' ? 4 : 1)));
        const material = herd.kind === 'sheep' ? M.sheep : herd.kind === 'cow' ? M.cow : M.chicken;
        const size: [number, number, number] = herd.kind === 'cow' ? [0.8, 0.55, 0.4] : herd.kind === 'sheep' ? [0.55, 0.4, 0.35] : [0.2, 0.2, 0.2];
        for (let i = 0; i < shown; i++) {
          const a = i * 2.4;
          const rr = 0.6 + (i % 3) * 0.7;
          g.add(part(box, material, size, [Math.cos(a) * rr, 0, Math.sin(a) * rr], a));
        }
      }
      break;
    }
    case 'orchard': {
      g.add(part(plane, M.green, [w - 0.2, 1, d - 0.2], [0, 0.02, 0]));
      const grow = b.complete ? 0.4 + 0.6 * b.stock : 0.3;
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          const x = (i - 1) * (w / 3);
          const z = (j - 1) * (d / 3);
          g.add(part(cyl, M.wood, [0.12, 0.6 * grow, 0.12], [x, 0, z]));
          g.add(part(cone, M.green, [0.8 * grow, 0.9 * grow, 0.8 * grow], [x, 0.5 * grow, z]));
          if (b.stock > 0.6) g.add(part(box, M.apple, [0.12, 0.12, 0.12], [x + 0.2, 0.8 * grow, z + 0.15]));
        }
      }
      break;
    }
    case 'clay_pit':
      g.add(part(box, M.clay, [w - 0.4, 0.06, d - 0.4]));
      g.add(part(pyramid, M.clay, [1.0, 0.5, 1.0], [-w * 0.2, 0, -d * 0.2]));
      g.add(part(box, M.wood, [0.6, 0.3, 0.4], [w * 0.25, 0, d * 0.25]));
      break;
    case 'sawmill':
      house(g, w * 0.6, d * 0.7, 1.0, 0.8, M.roof);
      g.add(part(box, M.lumber, [w * 0.35, 0.35, d * 0.5], [w * 0.3, 0, 0]));
      for (let i = 0; i < 2; i++) g.add(part(cyl, M.wood, [0.25, 1.2, 0.25], [w * 0.3, 0.12 + i * 0.25, -d * 0.35]).rotateZ(Math.PI / 2));
      break;
    case 'brick_kiln':
      g.add(part(box, M.brick, [w * 0.55, 1.1, d * 0.7], [-w * 0.15, 0, 0]));
      g.add(part(cyl, M.brick, [0.45, 2.0, 0.45], [-w * 0.15, 0, 0]));
      g.add(part(box, M.brick, [0.8, 0.4, 0.6], [w * 0.3, 0, d * 0.15]));
      g.add(part(box, M.glow, [0.3, 0.3, 0.05], [-w * 0.15, 0.1, d * 0.36]));
      break;
    case 'stone_house':
      g.add(part(box, M.stone, [w * 0.86, 1.3, d * 0.82]));
      g.add(part(pyramid, M.slate, [w * 0.96, 1.0, d * 0.94], [0, 1.3, 0]));
      g.add(part(box, M.wood, [0.35, 0.7, 0.05], [0, 0, (d * 0.82) / 2 + 0.01]));
      g.add(part(box, M.stone, [0.3, 0.6, 0.3], [w * 0.3, 1.9, 0]));
      break;
    case 'weaver':
      house(g, w * 0.75, d * 0.7, 0.9, 0.8, M.thatch);
      g.add(part(box, M.sheep, [0.5, 0.4, 0.04], [w * 0.15, 0.2, d * 0.37]));
      break;
    case 'smokehouse':
      house(g, w * 0.7, d * 0.7, 1.0, 0.8, M.roof);
      g.add(part(box, M.stone, [0.25, 1.9, 0.25], [w * 0.25, 0, -d * 0.2]));
      g.add(part(cone, M.steam, [0.35, 0.5, 0.35], [w * 0.25, 2.0, -d * 0.2]));
      break;
    case 'cheesery':
      house(g, w * 0.75, d * 0.72, 0.95, 0.8, M.roof);
      g.add(part(cyl, M.wheatRipe, [0.4, 0.2, 0.4], [-w * 0.25, 0, d * 0.42]));
      g.add(part(cyl, M.wheatRipe, [0.35, 0.18, 0.35], [-w * 0.25, 0.2, d * 0.42]));
      break;
    case 'church':
      g.add(part(box, M.stone, [w * 0.55, 2.0, d * 0.85]));
      g.add(part(pyramid, M.slate, [w * 0.62, 1.4, d * 0.95], [0, 2.0, 0]));
      g.add(part(box, M.stone, [0.9, 3.6, 0.9], [0, 0, -d * 0.36]));
      g.add(part(pyramid, M.slate, [1.1, 1.6, 1.1], [0, 3.6, -d * 0.36]));
      g.add(part(box, M.wood, [0.06, 0.6, 0.06], [0, 5.2, -d * 0.36]));
      g.add(part(box, M.wood, [0.35, 0.06, 0.06], [0, 5.4, -d * 0.36]));
      break;
    case 'monastery':
      g.add(part(box, M.stone, [w * 0.85, 1.4, 0.8], [0, 0, -d * 0.3]));
      g.add(part(box, M.stone, [0.8, 1.4, d * 0.85], [-w * 0.3, 0, 0]));
      g.add(part(pyramid, M.roof, [w * 0.95, 0.8, 1.0], [0, 1.4, -d * 0.3]));
      g.add(part(pyramid, M.roof, [1.0, 0.8, d * 0.95], [-w * 0.3, 1.4, 0]));
      g.add(part(plane, M.green, [w * 0.5, 1, d * 0.5], [w * 0.15, 0.03, d * 0.15]));
      break;
    case 'bathhouse':
      g.add(part(box, M.whitewash, [w * 0.8, 1.1, d * 0.8]));
      g.add(part(cyl, M.stone, [w * 0.6, 0.6, d * 0.6], [0, 1.1, 0]));
      g.add(part(cone, M.steam, [0.5, 0.6, 0.5], [0, 1.8, 0]));
      break;
  }
  return g;
}

function fieldModel(g: THREE.Group, w: number, d: number, b: Building): void {
  const f = b.field;
  const soil = part(plane, f && f.stage !== 'fallow' ? M.soil : M.soilFallow, [w - 0.2, 1, d - 0.2], [0, 0.02, 0]);
  soil.castShadow = false;
  g.add(soil);
  if (!f || !b.complete) return;
  const tiles = w * d;
  // Ekilmiş ve henüz hasat edilmemiş kısım, satır satır gösterilir.
  const standing = f.sownTiles - f.harvestedTiles;
  const share = Math.max(0, Math.min(1, standing / tiles));
  if (share <= 0) return;
  const ripe = f.stage === 'ripe';
  const material =
    f.crop === 'wheat'
      ? ripe ? M.wheatRipe : M.wheatGrowing
      : f.crop === 'barley'
        ? ripe ? M.barleyRipe : M.barleyGrowing
        : ripe ? M.vegRipe : M.vegGrowing;
  const height = f.stage === 'fallow' ? 0.05 : ripe ? 0.45 : 0.25;
  const rows = Math.max(1, Math.round((d - 0.6) * share * 2));
  for (let i = 0; i < rows; i++) {
    const z = -d / 2 + 0.4 + i * 0.5;
    g.add(part(box, material, [w - 0.6, height, 0.3], [0, 0.02, z]));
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

/** İnşaat hâlindeki model: yarı saydam iskelet, ilerledikçe yükselir. */
function asConstruction(g: THREE.Group, r: Rect, progress: number): void {
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.material = M.scaffold;
  });
  g.scale.y = 0.15 + 0.85 * progress;
  const base = part(plane, M.foundation, [r.w - 0.1, 1, r.h - 0.1], [0, 0.015, 0]);
  base.castShadow = false;
  base.scale.y = 1 / g.scale.y;
  g.add(base);
}

/** Yanan bina: kararmış gövde, üstünde alevler. */
function asBurning(g: THREE.Group, r: Rect): void {
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.material = M.charred;
  });
  const n = Math.max(2, Math.round((r.w * r.h) / 2));
  for (let i = 0; i < n; i++) {
    const x = ((i % 2) - 0.5) * r.w * 0.4 + (i * 0.37) % 0.3;
    const z = (Math.floor(i / 2) / Math.max(1, Math.ceil(n / 2) - 1) - 0.5) * r.h * 0.5;
    const h = 1.1 + ((i * 0.53) % 0.6);
    g.add(part(cone, M.flame, [0.6, h, 0.6], [x, 0.9, z]));
    g.add(part(cone, M.flameCore, [0.3, h * 0.6, 0.3], [x, 0.9, z]));
  }
}

interface Entry {
  group: THREE.Group;
  signature: string;
}

export class BuildingsView {
  readonly group = new THREE.Group();
  private readonly entries = new Map<number, Entry>();
  private readonly selection: THREE.LineLoop;
  private selectedId: number | null = null;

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
    for (const b of state.buildings) {
      seen.add(b.id);
      const sig = signature(b);
      const entry = this.entries.get(b.id);
      if (entry && entry.signature === sig) continue;
      if (entry) this.group.remove(entry.group);
      const r = buildingRect(b);
      const g = modelFor(b.type, r, b, this.map);
      if (!b.complete) asConstruction(g, r, b.buildProgress / Math.max(1, BUILDINGS[b.type].buildWork));
      else if (b.burning > 0) asBurning(g, r);
      g.position.set(tileToWorldX(r.x + r.w / 2), 0, tileToWorldZ(r.y + r.h / 2));
      g.userData.buildingId = b.id;
      this.group.add(g);
      this.entries.set(b.id, { group: g, signature: sig });
    }
    for (const [id, entry] of this.entries) {
      if (!seen.has(id)) {
        this.group.remove(entry.group);
        this.entries.delete(id);
      }
    }

    const sel = this.selectedId !== null ? state.buildings.find((b) => b.id === this.selectedId) : undefined;
    this.selection.visible = !!sel;
    if (sel) {
      const r = buildingRect(sel);
      this.selection.position.set(tileToWorldX(r.x + r.w / 2), 0.08, tileToWorldZ(r.y + r.h / 2));
      this.selection.scale.set(r.w + 0.2, 1, r.h + 0.2);
    }
  }
}

function signature(b: Building): string {
  const progress = b.complete ? 'done' : Math.floor((b.buildProgress / Math.max(1, BUILDINGS[b.type].buildWork)) * 10);
  const f = b.field;
  const field = f ? `${f.crop}|${f.stage}|${Math.round(f.sownTiles / 4)}|${Math.round(f.harvestedTiles / 4)}` : '';
  const herd = b.herd ? `${b.herd.kind}${Math.ceil(b.herd.count)}` : '';
  const grown = b.type === 'orchard' ? Math.round(b.stock * 5) : '';
  return `${b.type}|${b.x}|${b.y}|${b.w}|${b.h}|${b.rot}|${progress}|${field}|${b.burning > 0 ? 'fire' : ''}|${herd}|${grown}|${b.upgrade ? 'up' : ''}`;
}
