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
import { disposeGroup } from '../render/kit';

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
let currentType: BuildingType = (new URLSearchParams(location.search).get('b') as BuildingType) ?? 'house';

function show(type: BuildingType): void {
  if (!(type in BUILDINGS)) type = 'house';
  currentType = type;
  if (current) {
    scene.remove(current);
    disposeGroup(current);
  }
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

/** Konsoldan açı ayarı: viewer.set(yawDerece, eğimDerece, görünenYükseklik). */
(window as unknown as { viewer: unknown }).viewer = {
  /** Bina düğmelerini gizler/gösterir (ekran görüntüsü için). */
  bar(on: boolean): void {
    bar.style.display = on ? '' : 'none';
  },
  show,
  set(yawDeg: number, elevDeg: number, h = viewH): void {
    spin = false;
    spinBtn.classList.remove('active');
    yaw = (yawDeg * Math.PI) / 180;
    elevation = (elevDeg * Math.PI) / 180;
    viewH = h;
    resize();
  },
};
