import * as THREE from 'three';
import { FISH_SCHOOL, type WildAnimal } from '../data/wildlife';
import { buildingRect } from '../sim/placement';
import type { GameState } from '../sim/state';
import { tileToWorldX, tileToWorldZ } from './coords';
import { animalModels, ANIMAL_KINDS, type AnimalKind, type AnimalModel } from './animal-models';

/**
 * Otlak hayvanları (M7, M10): koyun, inek, tavuk ve domuz, otlağın içinde otlayarak dolaşır.
 * Yalnızca görseldir; sürü büyüklüğü simülasyondaki `Building.herd`'den okunur.
 * Şekiller `animal-models.ts`'te (gövde + tek bacak); yürürken bacaklar çapraz çiftler
 * hâlinde sallanır, tavşan sıçrar (`poseAnimal`).
 */

/** Yürüyüş: kalça yüksekliği başına adım evresi ve bacak salınımı (radyan). */
const LEG_SWING = 0.5;
const RABBIT_HOP = 0.09;

/**
 * Bir hayvanın gövde ve bacak matrisleri. `base`: yerdeki konum ve yön.
 * Dört ayaklıda ön sol ile arka sağ, ön sağ ile arka sol birlikte adım atar.
 */
export function poseAnimal(kind: AnimalKind, md: AnimalModel, base: THREE.Matrix4, phase: number, moving: boolean, body: THREE.Matrix4, legs: THREE.Matrix4[]): void {
  body.copy(base);
  let swing = 0;
  if (moving) {
    if (kind === 'rabbit') body.multiply(T.makeTranslation(0, Math.abs(Math.sin(phase)) * RABBIT_HOP, 0));
    else {
      swing = Math.sin(phase) * LEG_SWING;
      body.multiply(T.makeTranslation(0, Math.abs(Math.cos(phase)) * 0.012, 0));
    }
  }
  md.hips.forEach((h, i) => {
    const sign = md.hips.length === 2 ? (i === 0 ? 1 : -1) : i === 0 || i === 3 ? 1 : -1;
    legs[i]!.copy(body).multiply(T.makeTranslation(h[0], h[1], h[2])).multiply(R.makeRotationZ(sign * swing));
  });
}
const T = new THREE.Matrix4();
const R = new THREE.Matrix4();

/** Adım evresinin ilerleyişi: kat edilen yol başına (kısa bacak daha sık adım atar). */
export function stridePhase(kind: AnimalKind, md: AnimalModel, distance: number): number {
  const hip = md.hips[0]?.[1] ?? 0.1;
  return (distance * Math.PI) / (kind === 'rabbit' ? 0.22 : 0.6 * hip + 0.05);
}

const MAX_PER_PASTURE = 10;
const CAP = 600;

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
  phase: number;
  moving: boolean;
}

interface Flock {
  kind: AnimalKind;
  animals: Animal[];
  rect: { x0: number; z0: number; x1: number; z1: number };
}

export class AnimalsView {
  readonly group = new THREE.Group();
  private readonly models = animalModels();
  private readonly bodies = {} as Record<AnimalKind, THREE.InstancedMesh>;
  private readonly legs = {} as Record<AnimalKind, THREE.InstancedMesh>;
  private readonly body = new THREE.Matrix4();
  private readonly legMats = [0, 1, 2, 3].map(() => new THREE.Matrix4());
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
    const cap = (k: AnimalKind) => (k === 'deer' || k === 'rabbit' ? 300 : k === 'boar' ? 200 : CAP);
    for (const k of ANIMAL_KINDS) {
      const md = this.models[k];
      this.bodies[k] = new THREE.InstancedMesh(md.body, mat, cap(k));
      this.legs[k] = new THREE.InstancedMesh(md.leg, mat, cap(k) * md.hips.length);
    }
    this.fish = new THREE.InstancedMesh(this.models.fish, mat, 64);
    this.fish.count = 0;
    this.fish.frustumCulled = false;
    this.group.add(this.fish);
    for (const mesh of [...Object.values(this.bodies), ...Object.values(this.legs)]) {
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
        flock.animals.push({ x, z, heading: Math.random() * 6.28, tx: x, tz: z, wait: Math.random() * 4, speed: b.herd.kind === 'chicken' ? 0.7 : 0.35, phase: Math.random() * 6, moving: false });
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
        flock.animals.push({ x, z, heading: Math.random() * 6.28, tx: x, tz: z, wait: Math.random() * 4, speed: cfg.speed, phase: Math.random() * 6, moving: false });
      }
      flock.animals.length = shown;
    }
    for (const id of this.flocks.keys()) if (!seen.has(id)) this.flocks.delete(id);

    const step = Math.min(dt, 0.1) * (speed > 0 ? Math.min(speed, 2) : 0);
    const counts: Record<AnimalKind, number> = { sheep: 0, cow: 0, chicken: 0, pig: 0, deer: 0, rabbit: 0, boar: 0 };
    const legCounts: Record<AnimalKind, number> = { sheep: 0, cow: 0, chicken: 0, pig: 0, deer: 0, rabbit: 0, boar: 0 };
    for (const flock of this.flocks.values()) {
      const kind = flock.kind;
      const md = this.models[kind];
      const bodies = this.bodies[kind];
      const legs = this.legs[kind];
      const { x0, z0, x1, z1 } = flock.rect;
      for (const a of flock.animals) {
        if (step > 0) {
          a.moving = false;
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
              a.phase += stridePhase(kind, md, mv);
              a.moving = true;
              const want = Math.atan2(-dz, dx);
              let diff = want - a.heading;
              diff = Math.atan2(Math.sin(diff), Math.cos(diff));
              a.heading += diff * Math.min(1, step * 5);
            }
          }
        }
        if (counts[kind] >= bodies.instanceMatrix.count) continue;
        this.p.set(a.x, 0.02, a.z);
        this.q.setFromAxisAngle(this.up, a.heading);
        poseAnimal(kind, md, this.m.compose(this.p, this.q, this.s), a.phase, a.moving, this.body, this.legMats);
        bodies.setMatrixAt(counts[kind]++, this.body);
        for (let i = 0; i < md.hips.length; i++) legs.setMatrixAt(legCounts[kind]++, this.legMats[i]!);
      }
    }
    this.updateFish(state, step);
    for (const kind of ANIMAL_KINDS) {
      this.bodies[kind].count = counts[kind];
      this.legs[kind].count = legCounts[kind];
      this.bodies[kind].instanceMatrix.needsUpdate = true;
      this.legs[kind].instanceMatrix.needsUpdate = true;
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
