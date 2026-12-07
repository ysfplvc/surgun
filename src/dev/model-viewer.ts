/**
 * Model vitrini (yalnızca geliştirme: http://localhost:5173/models.html).
 * Bir binanın modelini oyunla aynı ışıkta büyük gösterir; sürükleyerek döndürülür,
 * tekerlek/iki parmakla yakınlaştırılır. Üretim derlemesine girmez (vite yalnızca index.html'i derler).
 */
import * as THREE from 'three';
import { BUILDINGS, type BuildingType } from '../data/buildings';
import { createBuilding } from '../sim/entities';
import { generateMap } from '../sim/map';
import type { GameState } from '../sim/state';
import { previewModel } from '../render/buildings-view';
import { disposeGroup, shared } from '../render/kit';
import { broadleafModels, bushModels, coniferModels, flowerGeometry, hillConiferGeometry, NATURE, rockModels, stumpModels, tuftGeometry } from '../render/nature-models';
import { PALETTES } from '../render/terrain-view';
import type { SeasonId } from '../data/calendar';

const view = document.getElementById('view')!;
const bar = document.getElementById('bar')!;
const info = document.getElementById('info')!;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
view.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc4e0f0);
scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x5a6a38, 1.2));
const sun = new THREE.DirectionalLight(0xffe6b8, 2.7);
sun.position.set(34, 46, 22);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 120 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);

// Zemin: çimen ve karo çizgileri (binanın taban izi görünsün).
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x709c42 }));
ground.receiveShadow = true;
scene.add(ground);
const grid = new THREE.GridHelper(40, 40, 0x5a7d34, 0x5a7d34);
grid.position.y = 0.002;
(grid.material as THREE.Material).transparent = true;
(grid.material as THREE.Material).opacity = 0.35;
scene.add(grid);

// Boy ölçüsü: köylü kadar bir direk.
const person = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.55, 4, 8), new THREE.MeshLambertMaterial({ color: 0x8a5a3a }));
person.position.set(0, 0.4, 0);
person.castShadow = true;
scene.add(person);

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
let yaw = Math.PI / 4;
let elevation = Math.atan(1 / Math.SQRT2);
let viewH = 7;
let spin = true;

function resize(): void {
  const w = view.clientWidth;
  const h = view.clientHeight;
  renderer.setSize(w, h);
  const a = w / Math.max(1, h);
  camera.top = viewH / 2;
  camera.bottom = -viewH / 2;
  camera.left = (-viewH / 2) * a;
  camera.right = (viewH / 2) * a;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

const fakeState = { nextId: 1, buildings: [], layoutVersion: 0 } as unknown as GameState;
const map = generateMap(1);
let current: THREE.Group | null = null;
let currentType: BuildingType | 'nature' = (new URLSearchParams(location.search).get('b') as BuildingType) ?? 'house';

function clear(): void {
  if (!current) return;
  scene.remove(current);
  // Doğa vitrini nature-models geometrilerini kendisi üretir; malzemeler paylaşılır, atılmaz.
  if (currentType === 'nature') current.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
  else disposeGroup(current);
  current = null;
}

function triCount(g: THREE.BufferGeometry): number {
  return Math.round(g.index ? g.index.count / 3 : g.getAttribute('position').count / 3);
}

/**
 * Doğa vitrini (?b=nature): nature-models.ts'teki bütün çeşitler yan yana.
 * Sıralar: iğne yapraklılar, geniş yapraklılar (fidan → genç → tam boy), tepe ağacı,
 * kütükler, kayalar, çalılar, ot ve çiçek. Mevsim düğmeleri renkleri oyundaki gibi boyar.
 */
function showNature(): void {
  clear();
  currentType = 'nature';
  const g = new THREE.Group();
  const lines: string[] = [];
  const place = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, z: number, k = 1, color?: THREE.Color) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0, z);
    mesh.scale.setScalar(k);
    mesh.castShadow = mesh.receiveShadow = true;
    if (color) {
      // Örnek rengini taklit et: tek örnekli InstancedMesh.
      const inst = new THREE.InstancedMesh(geo, mat, 1);
      inst.setMatrixAt(0, mesh.matrix.compose(mesh.position, mesh.quaternion, mesh.scale));
      inst.setColorAt(0, color);
      inst.castShadow = inst.receiveShadow = true;
      g.add(inst);
      return;
    }
    g.add(mesh);
  };
  const row = (z: number, label: string, models: { trunk: THREE.BufferGeometry; crown: THREE.BufferGeometry }[], crown: THREE.Material) => {
    models.forEach((md, v) => {
      [0.35, 0.65, 1].forEach((k, j) => {
        const x = -5 + v * 3.4 + j * 1.1;
        place(md.trunk, NATURE.bark, x, z, k);
        place(md.crown, crown, x, z, k);
      });
      lines.push(`${label} ${v + 1}: ${triCount(md.trunk) + triCount(md.crown)}`);
    });
  };
  row(-4, 'iğne', coniferModels(), NATURE.needles);
  row(-1.5, 'geniş', broadleafModels(), NATURE.leaves);
  const hill = hillConiferGeometry();
  place(hill, NATURE.needles, 5.5, -4);
  lines.push(`tepe: ${triCount(hill)}`);
  stumpModels().forEach((geo, v) => {
    place(geo, NATURE.stump, -5 + v * 0.8, 1);
    lines.push(`kütük ${v + 1}: ${triCount(geo)}`);
  });
  rockModels().forEach((geo, v) => {
    place(geo, NATURE.rock, -1.5 + v * 1.5, 1.2, 0.9);
    lines.push(`kaya ${v + 1}: ${triCount(geo)}`);
  });
  place(rockModels()[0]!, NATURE.rock, 4.5, 1.2, 0.9, new THREE.Color(0xa48a78));
  bushModels().forEach((geo, v) => {
    place(geo, NATURE.bush, -5 + v * 1.2, 3.5);
    lines.push(`çalı ${v + 1}: ${triCount(geo)}`);
  });
  const tuft = tuftGeometry();
  const flower = flowerGeometry();
  for (let i = 0; i < 12; i++) place(tuft, NATURE.tuft, 1 + (i % 4) * 0.35, 3.2 + Math.floor(i / 4) * 0.35, 0.8 + (i % 3) * 0.25);
  const fc = [0xf2e6a0, 0xe8a0b8, 0xffffff, 0xb8a0e8, 0xf0c060];
  for (let i = 0; i < 10; i++) place(flower, NATURE.flower, 3.2 + (i % 5) * 0.3, 3.4 + Math.floor(i / 5) * 0.3 + 0.06, 1, new THREE.Color(fc[i % 5]!));
  lines.push(`ot: ${triCount(tuft)} · çiçek: ${triCount(flower)}`);
  current = g;
  scene.add(g);
  person.position.set(-6.2, 0.4, 2.5);
  info.textContent = 'doğa · ' + lines.join(' · ');
  for (const b of bar.querySelectorAll('button')) b.classList.toggle('active', b.dataset.type === 'nature');
  history.replaceState(null, '', '?b=nature');
}

/** Doğa malzemelerini bir mevsimin renklerine boyar (kış: kar). */
function season(id: SeasonId): void {
  const p = PALETTES[id];
  NATURE.leaves.color.setHex(p.leaves);
  NATURE.needles.color.setHex(p.needles);
  NATURE.tuft.color.setHex(p.tuft);
  NATURE.bush.color.setHex(p.tuft).lerp(new THREE.Color(p.leaves), 0.5);
  ground.material.color.setHex(p.grass);
  scene.background = new THREE.Color(p.sky);
  shared.snow.value = id === 'winter' ? 0.8 : 0;
}

function show(type: BuildingType | 'nature'): void {
  if (type === 'nature') return showNature();
  if (!(type in BUILDINGS)) type = 'house';
  clear();
  currentType = type;
  const bd = createBuilding(fakeState, type, true, { x: 40, y: 40, rot: 0 });
  current = previewModel(bd, map);
  scene.add(current);
  const s = BUILDINGS[type].size;
  person.position.set(s.w / 2 + 0.4, 0.4, -s.h / 2 + 0.2);
  let tris = 0;
  let calls = 0;
  current.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      calls++;
      tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.getAttribute('position').count / 3;
    }
  });
  info.textContent = `${type} · ${s.w}×${s.h} karo · ${calls} çizim · ${Math.round(tris)} üçgen`;
  for (const b of bar.querySelectorAll('button')) b.classList.toggle('active', b.dataset.type === type);
  history.replaceState(null, '', `?b=${type}`);
}

const spinBtn = document.createElement('button');
spinBtn.textContent = '⟳ dönüş';
spinBtn.onclick = () => {
  spin = !spin;
  spinBtn.classList.toggle('active', spin);
};
spinBtn.classList.add('active');
bar.append(spinBtn);
const natureBtn = document.createElement('button');
natureBtn.textContent = '🌲 doğa';
natureBtn.dataset.type = 'nature';
natureBtn.onclick = () => show('nature');
bar.append(natureBtn);
for (const id of ['spring', 'summer', 'autumn', 'winter'] as SeasonId[]) {
  const b = document.createElement('button');
  b.textContent = { spring: 'ilkbahar', summer: 'yaz', autumn: 'sonbahar', winter: 'kış' }[id];
  b.onclick = () => season(id);
  bar.append(b);
}
for (const type of Object.keys(BUILDINGS) as BuildingType[]) {
  if (type === 'field' || type === 'pasture' || type === 'orchard') continue;
  const b = document.createElement('button');
  b.textContent = type;
  b.dataset.type = type;
  b.onclick = () => show(type);
  bar.append(b);
}

// Sürükle: döndür (yatay) ve eğ (dikey); tekerlek: yakınlaştır.
let drag: { x: number; y: number } | null = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY };
  spin = false;
  spinBtn.classList.remove('active');
});
window.addEventListener('pointerup', () => (drag = null));
window.addEventListener('pointermove', (e) => {
  if (!drag) return;
  yaw -= (e.clientX - drag.x) * 0.01;
  elevation = THREE.MathUtils.clamp(elevation + (e.clientY - drag.y) * 0.006, 0.15, 1.45);
  drag = { x: e.clientX, y: e.clientY };
});
renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    viewH = THREE.MathUtils.clamp(viewH * Math.exp(e.deltaY * 0.001), 2, 30);
    resize();
  },
  { passive: false },
);

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (spin) yaw += dt * 0.35;
  const d = 60;
  camera.position.set(Math.sin(yaw) * Math.cos(elevation) * d, 0.8 + Math.sin(elevation) * d, Math.cos(yaw) * Math.cos(elevation) * d);
  camera.lookAt(0, 0.8, 0);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

resize();
show(currentType);
requestAnimationFrame(frame);

season('spring');

/** Konsoldan açı ayarı: viewer.set(yawDerece, eğimDerece, görünenYükseklik). */
(window as unknown as { viewer: unknown }).viewer = {
  /** Bina düğmelerini gizler/gösterir (ekran görüntüsü için). */
  bar(on: boolean): void {
    bar.style.display = on ? '' : 'none';
  },
  show,
  /** Mevsim: viewer.season('autumn'). */
  season,
  set(yawDeg: number, elevDeg: number, h = viewH): void {
    spin = false;
    spinBtn.classList.remove('active');
    yaw = (yawDeg * Math.PI) / 180;
    elevation = (elevDeg * Math.PI) / 180;
    viewH = h;
    resize();
  },
};
