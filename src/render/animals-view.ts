import * as THREE from 'three';
import type { AnimalId } from '../data/livestock';
import { FISH_SCHOOL, type WildAnimal } from '../data/wildlife';
import { buildingRect } from '../sim/placement';
import type { GameState } from '../sim/state';
import { tileToWorldX, tileToWorldZ } from './coords';
import { coloredMerge, GEO } from './kit';

/**
 * Otlak hayvanları (M7, M10): koyun, inek, tavuk ve domuz, otlağın içinde otlayarak dolaşır.
 * Yalnızca görseldir; sürü büyüklüğü simülasyondaki `Building.herd`'den okunur.
 */

const MAX_PER_PASTURE = 10;
const CAP = 600;

function sheepGeometry(): THREE.BufferGeometry {
  const wool = 0xf1ece0;
  const face = 0x3a3330;
  return coloredMerge([
    { geo: GEO.ico, color: wool, s: [0.5, 0.36, 0.34], p: [0, 0.16, 0] },
    { geo: GEO.box, color: face, s: [0.14, 0.15, 0.13], p: [0.28, 0.26, 0] },
    { geo: GEO.box, color: face, s: [0.06, 0.18, 0.06], p: [0.15, 0, 0.09] },
    { geo: GEO.box, color: face, s: [0.06, 0.18, 0.06], p: [0.15, 0, -0.09] },
    { geo: GEO.box, color: face, s: [0.06, 0.18, 0.06], p: [-0.15, 0, 0.09] },
    { geo: GEO.box, color: face, s: [0.06, 0.18, 0.06], p: [-0.15, 0, -0.09] },
  ]);
}

function cowGeometry(): THREE.BufferGeometry {
  const hide = 0x7a5238;
  const patch = 0xefe6d8;
  const dark = 0x3a2a20;
  return coloredMerge([
    { geo: GEO.box, color: hide, s: [0.72, 0.36, 0.34], p: [0, 0.28, 0] },
    { geo: GEO.box, color: patch, s: [0.3, 0.3, 0.36], p: [-0.12, 0.31, 0] },
    { geo: GEO.box, color: hide, s: [0.22, 0.22, 0.22], p: [0.44, 0.42, 0] },
    { geo: GEO.box, color: patch, s: [0.1, 0.12, 0.18], p: [0.56, 0.4, 0] },
    { geo: GEO.box, color: patch, s: [0.04, 0.08, 0.04], p: [0.44, 0.62, 0.09] },
    { geo: GEO.box, color: patch, s: [0.04, 0.08, 0.04], p: [0.44, 0.62, -0.09] },
    { geo: GEO.box, color: dark, s: [0.08, 0.3, 0.08], p: [0.26, 0, 0.12] },
    { geo: GEO.box, color: dark, s: [0.08, 0.3, 0.08], p: [0.26, 0, -0.12] },
    { geo: GEO.box, color: dark, s: [0.08, 0.3, 0.08], p: [-0.26, 0, 0.12] },
    { geo: GEO.box, color: dark, s: [0.08, 0.3, 0.08], p: [-0.26, 0, -0.12] },
  ]);
}

function chickenGeometry(): THREE.BufferGeometry {
  return coloredMerge([
    { geo: GEO.ico, color: 0xf4f0e6, s: [0.16, 0.14, 0.12], p: [0, 0.05, 0] },
    { geo: GEO.box, color: 0xf4f0e6, s: [0.07, 0.08, 0.07], p: [0.07, 0.15, 0] },
    { geo: GEO.box, color: 0xc0392b, s: [0.03, 0.04, 0.03], p: [0.08, 0.23, 0] },
    { geo: GEO.box, color: 0xe0a030, s: [0.04, 0.02, 0.02], p: [0.12, 0.17, 0] },
    { geo: GEO.box, color: 0xe0a030, s: [0.015, 0.06, 0.015], p: [0, 0, 0.03] },
    { geo: GEO.box, color: 0xe0a030, s: [0.015, 0.06, 0.015], p: [0, 0, -0.03] },
  ]);
}

/** Pembe domuz: tıknaz gövde, burun, kıvrık kuyruk. */
function pigGeometry(): THREE.BufferGeometry {
  const skin = 0xe8a8a0;
  const dark = 0xc77f78;
  return coloredMerge([
    { geo: GEO.ico, color: skin, s: [0.56, 0.34, 0.36], p: [0, 0.12, 0] },
    { geo: GEO.box, color: skin, s: [0.18, 0.18, 0.2], p: [0.3, 0.2, 0] },
    { geo: GEO.box, color: dark, s: [0.06, 0.08, 0.1], p: [0.41, 0.17, 0] },
    { geo: GEO.pyramid, color: dark, s: [0.06, 0.07, 0.05], p: [0.3, 0.29, 0.07] },
    { geo: GEO.pyramid, color: dark, s: [0.06, 0.07, 0.05], p: [0.3, 0.29, -0.07] },
    { geo: GEO.box, color: dark, s: [0.05, 0.05, 0.05], p: [-0.3, 0.24, 0] },
    { geo: GEO.box, color: dark, s: [0.07, 0.13, 0.07], p: [0.15, 0, 0.1] },
    { geo: GEO.box, color: dark, s: [0.07, 0.13, 0.07], p: [0.15, 0, -0.1] },
    { geo: GEO.box, color: dark, s: [0.07, 0.13, 0.07], p: [-0.15, 0, 0.1] },
    { geo: GEO.box, color: dark, s: [0.07, 0.13, 0.07], p: [-0.15, 0, -0.1] },
  ]);
}

/** Geyik: ince bacaklı, kahverengi, küçük boynuzlu. */
function deerGeometry(): THREE.BufferGeometry {
  const hide = 0x9a6a3e;
  const light = 0xd8c0a0;
  const dark = 0x4a3020;
  return coloredMerge([
    { geo: GEO.box, color: hide, s: [0.56, 0.24, 0.22], p: [0, 0.4, 0] },
    { geo: GEO.box, color: light, s: [0.08, 0.1, 0.16], p: [-0.3, 0.46, 0] },
    { geo: GEO.box, color: hide, s: [0.1, 0.26, 0.1], p: [0.28, 0.56, 0] },
    { geo: GEO.box, color: hide, s: [0.2, 0.12, 0.12], p: [0.36, 0.74, 0] },
    { geo: GEO.box, color: dark, s: [0.02, 0.16, 0.02], p: [0.32, 0.86, 0.05] },
    { geo: GEO.box, color: dark, s: [0.02, 0.16, 0.02], p: [0.32, 0.86, -0.05] },
    { geo: GEO.box, color: dark, s: [0.05, 0.4, 0.05], p: [0.2, 0, 0.08] },
    { geo: GEO.box, color: dark, s: [0.05, 0.4, 0.05], p: [0.2, 0, -0.08] },
    { geo: GEO.box, color: dark, s: [0.05, 0.4, 0.05], p: [-0.2, 0, 0.08] },
    { geo: GEO.box, color: dark, s: [0.05, 0.4, 0.05], p: [-0.2, 0, -0.08] },
  ]);
}

/** Tavşan: küçük, gri-kahve, uzun kulaklı. */
function rabbitGeometry(): THREE.BufferGeometry {
  const fur = 0x8a7a68;
  return coloredMerge([
    { geo: GEO.ico, color: fur, s: [0.2, 0.14, 0.13], p: [0, 0.02, 0] },
    { geo: GEO.ico, color: fur, s: [0.1, 0.1, 0.1], p: [0.1, 0.1, 0] },
    { geo: GEO.box, color: fur, s: [0.02, 0.1, 0.03], p: [0.09, 0.2, 0.025] },
    { geo: GEO.box, color: fur, s: [0.02, 0.1, 0.03], p: [0.09, 0.2, -0.025] },
    { geo: GEO.ico, color: 0xf0ece4, s: [0.05, 0.05, 0.05], p: [-0.1, 0.06, 0] },
  ]);
}

/** Yaban domuzu: koyu, kıllı sırtlı, dişli. */
function boarGeometry(): THREE.BufferGeometry {
  const fur = 0x4a3a2e;
  const dark = 0x2a201a;
  return coloredMerge([
    { geo: GEO.ico, color: fur, s: [0.6, 0.36, 0.34], p: [0, 0.14, 0] },
    { geo: GEO.box, color: dark, s: [0.4, 0.08, 0.06], p: [0, 0.36, 0] },
    { geo: GEO.box, color: fur, s: [0.2, 0.2, 0.2], p: [0.34, 0.2, 0] },
    { geo: GEO.box, color: dark, s: [0.08, 0.08, 0.12], p: [0.46, 0.16, 0] },
    { geo: GEO.box, color: 0xeee8d8, s: [0.02, 0.06, 0.02], p: [0.46, 0.2, 0.07] },
    { geo: GEO.box, color: 0xeee8d8, s: [0.02, 0.06, 0.02], p: [0.46, 0.2, -0.07] },
    { geo: GEO.box, color: dark, s: [0.07, 0.14, 0.07], p: [0.17, 0, 0.1] },
    { geo: GEO.box, color: dark, s: [0.07, 0.14, 0.07], p: [0.17, 0, -0.1] },
    { geo: GEO.box, color: dark, s: [0.07, 0.14, 0.07], p: [-0.17, 0, 0.1] },
    { geo: GEO.box, color: dark, s: [0.07, 0.14, 0.07], p: [-0.17, 0, -0.1] },
  ]);
}

function fishGeometry(): THREE.BufferGeometry {
  return coloredMerge([
    { geo: GEO.ico, color: 0xb8c4cc, s: [0.26, 0.09, 0.07], p: [0, 0, 0] },
    { geo: GEO.pyramid, color: 0x8894a0, s: [0.1, 0.08, 0.02], p: [-0.16, -0.03, 0], rotZ: Math.PI / 2 },
  ]);
}

/** Ekranda bir yabani sürüden en çok kaç hayvan görünür ve kaç hayvana bir tane çizilir. */
const WILD_SHOWN: Record<WildAnimal, { max: number; per: number; speed: number }> = {
  deer: { max: 6, per: 4, speed: 0.6 },
  rabbit: { max: 6, per: 12, speed: 1.1 },
  boar: { max: 5, per: 3, speed: 0.4 },
};
/** Sıçrayan balık: konum, yön, yaş (sn). */
interface Jump {
  x: number;
  z: number;
  dx: number;
  dz: number;
  age: number;
}
const WATER_Y = -0.14;
const JUMP_TIME = 0.9;

interface Animal {
  x: number;
  z: number;
  heading: number;
  tx: number;
  tz: number;
  wait: number;
  speed: number;
}

interface Flock {
  kind: AnimalId | WildAnimal;
  animals: Animal[];
  rect: { x0: number; z0: number; x1: number; z1: number };
}

export class AnimalsView {
  readonly group = new THREE.Group();
  private readonly meshes: Record<AnimalId | WildAnimal, THREE.InstancedMesh>;
  private readonly flocks = new Map<string, Flock>();
  private readonly fish: THREE.InstancedMesh;
  private jumps: Jump[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3(1, 1, 1);
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly e = new THREE.Euler();

  constructor() {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.meshes = {
      sheep: new THREE.InstancedMesh(sheepGeometry(), mat, CAP),
      cow: new THREE.InstancedMesh(cowGeometry(), mat, CAP),
      chicken: new THREE.InstancedMesh(chickenGeometry(), mat, CAP),
      pig: new THREE.InstancedMesh(pigGeometry(), mat, CAP),
      deer: new THREE.InstancedMesh(deerGeometry(), mat, 300),
      rabbit: new THREE.InstancedMesh(rabbitGeometry(), mat, 300),
      boar: new THREE.InstancedMesh(boarGeometry(), mat, 200),
    };
    this.fish = new THREE.InstancedMesh(fishGeometry(), mat, 64);
    this.fish.count = 0;
    this.fish.frustumCulled = false;
    this.group.add(this.fish);
    for (const mesh of Object.values(this.meshes)) {
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  update(state: GameState, dt: number, speed: number): void {
    const seen = new Set<string>();
    for (const b of state.buildings) {
      if (b.type !== 'pasture' || !b.complete || !b.herd || b.burning > 0) continue;
      const key = `p${b.id}`;
      seen.add(key);
      const r = buildingRect(b);
      const shown = Math.min(MAX_PER_PASTURE, Math.ceil(b.herd.count / (b.herd.kind === 'chicken' ? 3 : 1)));
      let flock = this.flocks.get(key);
      const rect = { x0: tileToWorldX(r.x) + 0.5, z0: tileToWorldZ(r.y) + 0.5, x1: tileToWorldX(r.x + r.w) - 0.5, z1: tileToWorldZ(r.y + r.h) - 0.5 };
      if (!flock || flock.kind !== b.herd.kind) {
        flock = { kind: b.herd.kind, animals: [], rect };
        this.flocks.set(key, flock);
      }
      flock.rect = rect;
      while (flock.animals.length < shown) {
        const x = rect.x0 + Math.random() * (rect.x1 - rect.x0);
        const z = rect.z0 + Math.random() * (rect.z1 - rect.z0);
        flock.animals.push({ x, z, heading: Math.random() * 6.28, tx: x, tz: z, wait: Math.random() * 4, speed: b.herd.kind === 'chicken' ? 0.7 : 0.35 });
      }
      flock.animals.length = shown;
    }
    // Yabani sürüler: sürünün karosu çevresinde (göçünce yeni yere yürürler).
    for (const h of state.wildlife?.herds ?? []) {
      const key = `w${h.id}`;
      seen.add(key);
      const cfg = WILD_SHOWN[h.kind];
      const shown = Math.max(1, Math.min(cfg.max, Math.ceil(h.n / cfg.per)));
      const cx = tileToWorldX(h.x + 0.5);
      const cz = tileToWorldZ(h.y + 0.5);
      const rect = { x0: cx - 2.5, z0: cz - 2.5, x1: cx + 2.5, z1: cz + 2.5 };
      let flock = this.flocks.get(key);
      if (!flock) {
        flock = { kind: h.kind, animals: [], rect };
        this.flocks.set(key, flock);
      }
      if (flock.rect.x0 !== rect.x0 || flock.rect.z0 !== rect.z0) {
        // Göç: herkes yeni alana yürür.
        flock.rect = rect;
        for (const a of flock.animals) {
          a.tx = rect.x0 + Math.random() * 5;
          a.tz = rect.z0 + Math.random() * 5;
          a.wait = Math.random();
        }
      }
      while (flock.animals.length < shown) {
        const x = rect.x0 + Math.random() * 5;
        const z = rect.z0 + Math.random() * 5;
        flock.animals.push({ x, z, heading: Math.random() * 6.28, tx: x, tz: z, wait: Math.random() * 4, speed: cfg.speed });
      }
      flock.animals.length = shown;
    }
    for (const id of this.flocks.keys()) if (!seen.has(id)) this.flocks.delete(id);

    const step = Math.min(dt, 0.1) * (speed > 0 ? Math.min(speed, 2) : 0);
    const counts: Record<AnimalId | WildAnimal, number> = { sheep: 0, cow: 0, chicken: 0, pig: 0, deer: 0, rabbit: 0, boar: 0 };
    for (const flock of this.flocks.values()) {
      const mesh = this.meshes[flock.kind];
      const { x0, z0, x1, z1 } = flock.rect;
      for (const a of flock.animals) {
        if (step > 0) {
          if (a.wait > 0) a.wait -= step;
          else {
            const dx = a.tx - a.x;
            const dz = a.tz - a.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.05) {
              // Otlama molası, sonra yakında yeni bir nokta.
              a.wait = 2 + Math.random() * 6;
              a.tx = THREE.MathUtils.clamp(a.x + (Math.random() - 0.5) * 3, x0, x1);
              a.tz = THREE.MathUtils.clamp(a.z + (Math.random() - 0.5) * 3, z0, z1);
            } else {
              const mv = Math.min(dist, a.speed * step);
              a.x += (dx / dist) * mv;
              a.z += (dz / dist) * mv;
              const want = Math.atan2(-dz, dx);
              let diff = want - a.heading;
              diff = Math.atan2(Math.sin(diff), Math.cos(diff));
              a.heading += diff * Math.min(1, step * 5);
            }
          }
        }
        if (counts[flock.kind] >= CAP) continue;
        this.p.set(a.x, 0.02, a.z);
        this.q.setFromAxisAngle(this.up, a.heading);
        mesh.setMatrixAt(counts[flock.kind]++, this.m.compose(this.p, this.q, this.s));
      }
    }
    this.updateFish(state, step);
    for (const kind of Object.keys(this.meshes) as (AnimalId | WildAnimal)[]) {
      const mesh = this.meshes[kind];
      mesh.count = counts[kind];
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Balık sürülerinin üstünde ara sıra sıçrayan balıklar (sürü büyüdükçe sık). */
  private updateFish(state: GameState, step: number): void {
    if (step > 0) {
      for (const s of state.wildlife?.fish ?? []) {
        if (this.jumps.length >= this.fish.instanceMatrix.count) break;
        if (Math.random() > step * 0.35 * (s.n / FISH_SCHOOL.capacity)) continue;
        const a = Math.random() * Math.PI * 2;
        this.jumps.push({
          x: tileToWorldX(s.x + 0.2 + Math.random() * 0.6),
          z: tileToWorldZ(s.y + 0.2 + Math.random() * 0.6),
          dx: Math.cos(a),
          dz: Math.sin(a),
          age: 0,
        });
      }
      for (const j of this.jumps) j.age += step;
      this.jumps = this.jumps.filter((j) => j.age < JUMP_TIME);
    }
    let n = 0;
    for (const j of this.jumps) {
      const t = j.age / JUMP_TIME;
      this.p.set(j.x + j.dx * t * 0.7, WATER_Y + Math.sin(t * Math.PI) * 0.45, j.z + j.dz * t * 0.7);
      // Kavis boyunca baş önce yukarı, sonra aşağı.
      this.e.set(0, Math.atan2(-j.dz, j.dx), (0.5 - t) * 2.2, 'YXZ');
      this.q.setFromEuler(this.e);
      this.fish.setMatrixAt(n++, this.m.compose(this.p, this.q, this.s));
    }
    this.fish.count = n;
    this.fish.instanceMatrix.needsUpdate = true;
  }
}
