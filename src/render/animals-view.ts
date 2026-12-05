import * as THREE from 'three';
import type { AnimalId } from '../data/livestock';
import { buildingRect } from '../sim/placement';
import type { GameState } from '../sim/state';
import { tileToWorldX, tileToWorldZ } from './coords';
import { coloredMerge, GEO } from './kit';

/**
 * Otlak hayvanları (M7): koyun, inek ve tavuk, otlağın içinde otlayarak dolaşır.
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
  kind: AnimalId;
  animals: Animal[];
  rect: { x0: number; z0: number; x1: number; z1: number };
}

export class AnimalsView {
  readonly group = new THREE.Group();
  private readonly meshes: Record<AnimalId, THREE.InstancedMesh>;
  private readonly flocks = new Map<number, Flock>();
  private readonly m = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3(1, 1, 1);
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor() {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.meshes = {
      sheep: new THREE.InstancedMesh(sheepGeometry(), mat, CAP),
      cow: new THREE.InstancedMesh(cowGeometry(), mat, CAP),
      chicken: new THREE.InstancedMesh(chickenGeometry(), mat, CAP),
    };
    for (const mesh of Object.values(this.meshes)) {
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  update(state: GameState, dt: number, speed: number): void {
    const seen = new Set<number>();
    for (const b of state.buildings) {
      if (b.type !== 'pasture' || !b.complete || !b.herd || b.burning > 0) continue;
      seen.add(b.id);
      const r = buildingRect(b);
      const shown = Math.min(MAX_PER_PASTURE, Math.ceil(b.herd.count / (b.herd.kind === 'chicken' ? 3 : 1)));
      let flock = this.flocks.get(b.id);
      const rect = { x0: tileToWorldX(r.x) + 0.5, z0: tileToWorldZ(r.y) + 0.5, x1: tileToWorldX(r.x + r.w) - 0.5, z1: tileToWorldZ(r.y + r.h) - 0.5 };
      if (!flock || flock.kind !== b.herd.kind) {
        flock = { kind: b.herd.kind, animals: [], rect };
        this.flocks.set(b.id, flock);
      }
      flock.rect = rect;
      while (flock.animals.length < shown) {
        const x = rect.x0 + Math.random() * (rect.x1 - rect.x0);
        const z = rect.z0 + Math.random() * (rect.z1 - rect.z0);
        flock.animals.push({ x, z, heading: Math.random() * 6.28, tx: x, tz: z, wait: Math.random() * 4, speed: b.herd.kind === 'chicken' ? 0.7 : 0.35 });
      }
      flock.animals.length = shown;
    }
    for (const id of this.flocks.keys()) if (!seen.has(id)) this.flocks.delete(id);

    const step = Math.min(dt, 0.1) * (speed > 0 ? Math.min(speed, 2) : 0);
    const counts: Record<AnimalId, number> = { sheep: 0, cow: 0, chicken: 0 };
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
    for (const kind of Object.keys(this.meshes) as AnimalId[]) {
      const mesh = this.meshes[kind];
      mesh.count = counts[kind];
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
