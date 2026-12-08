import * as THREE from 'three';
import { TICKS_PER_REAL_SECOND_AT_1X } from '../data/calendar';
import { mapSize } from '../sim/map';
import { AGE_WORK } from '../data/population';
import { type WorldMap } from '../sim/map';
import { findPath, stepCost, type Tile } from '../sim/pathfinding';
import { layoutGrids, type Grids } from '../sim/placement';
import { ageOf } from '../sim/queries';
import { walkGrid, type WalkGrid } from '../sim/walkgrid';
import type { Act, AgentLeg, AgentPoint, Carry, GameState } from '../sim/state';
import { tileToWorldX, tileToWorldZ } from './coords';
import { coloredMerge, GEO } from './kit';

/**
 * Köylülerin görünen yaşamı (M7; M9'dan beri simülasyondaki köylülerin kendisi).
 *
 * Köylünün nereye gittiği, ne zaman varacağı, orada ne yaptığı ve ne taşıdığı
 * simülasyondadır (`Citizen.agent`, sim/systems/agents.ts). Burada yalnızca çizilir:
 * yolculuk için ekrandaki karo yolu A* ile bulunur ve köylü bu yolu, simülasyonun
 * verdiği çıkış-varış süresine sığacak hızla yürür. Render durumu değiştirmez.
 */

const MAX_PATHS_PER_FRAME = 8;
const CAPACITY = 2048;
/** Çarpışma: bu yakınlıktaki (karo) yürüyen köylüler yana kayar; en fazla kayma. */
const PERSONAL_SPACE = 0.42;
const MAX_SIDESTEP = 0.3;

/** Bir köylünün ekrandaki hâli (simülasyondan türetilir, durumda saklanmaz). */
interface View {
  id: number;
  x: number;
  z: number;
  hidden: boolean;
  walking: boolean;
  working: boolean;
  leg: AgentLeg | null;
  /** Yolu bulunmuş yolculuğun çıkış tick'i (-1: yok). */
  pathFor: number;
  path: Tile[] | null;
  /** Yol düğümlerine kadar biriken yürüme maliyeti. */
  cum: number[];
  bob: number;
  work: number;
  heading: number;
  /** Çarpışmadan kaçış: yürüme yönüne dik yana kayma (yalnızca görüntü). */
  side: number;
  sideWant: number;
}

const BODY_COLORS = {
  M: [0x5a6f8c, 0x6b5a45, 0x4f6b4a, 0x7a4f3a, 0x8a7a5a, 0x4a5a6a],
  F: [0xa04a3c, 0x8c6a3a, 0x6a4a7a, 0xb07a48, 0x5a7a6a, 0x9a5a6a],
};
const HAIR = [0x3a2a1e, 0x5a3c22, 0x8a6a3a, 0x2a2420, 0xb08850];
const HIP = 0.24;
/** Aletin tutulduğu omuz noktası (gövde koordinatı; model +x yönüne bakar). */
const SHOULDER = new THREE.Vector3(0.02, 0.3, 0.14);

// ---------- Geometriler ----------

/** Gövde: köylü tuniği ve kollar (renk örnek başına verilir). */
function bodyGeometry(): THREE.BufferGeometry {
  return coloredMerge([
    { geo: GEO.cyl6, color: 0xffffff, s: [0.22, 0.3, 0.17], p: [0, 0.2, 0] },
    { geo: GEO.box, color: 0xffffff, s: [0.24, 0.05, 0.19], p: [0, 0.2, 0] },
    { geo: GEO.box, color: 0xe8e0d0, s: [0.06, 0.24, 0.06], p: [0, 0.25, 0.13] },
    { geo: GEO.box, color: 0xe8e0d0, s: [0.06, 0.24, 0.06], p: [0, 0.25, -0.13] },
    { geo: GEO.box, color: 0x5a4030, s: [0.23, 0.035, 0.18], p: [0, 0.32, 0] },
  ]);
}

/** Etek (kadınlar): gövdeyle aynı renkte, dizlere iner. */
function skirtGeometry(): THREE.BufferGeometry {
  return coloredMerge([{ geo: GEO.cone, color: 0xffffff, s: [0.3, 0.42, 0.26], p: [0, 0.06, 0] }]);
}

/** Baş: ten ve saç (saç rengi örnek başına çarpılır, ten sabit kalsın diye ayrı ağ). */
function headGeometry(): THREE.BufferGeometry {
  return coloredMerge([
    { geo: GEO.ico, color: 0xe8c6a0, s: [0.15, 0.16, 0.15], p: [0, 0.5, 0] },
    { geo: GEO.box, color: 0xd8b088, s: [0.03, 0.03, 0.03], p: [0.075, 0.57, 0] },
  ]);
}

function hairGeometry(): THREE.BufferGeometry {
  return coloredMerge([
    { geo: GEO.dome, color: 0xffffff, s: [0.17, 0.12, 0.17], p: [-0.01, 0.6, 0] },
    { geo: GEO.box, color: 0xffffff, s: [0.05, 0.08, 0.14], p: [-0.07, 0.53, 0] },
  ]);
}

function legGeometry(): THREE.BufferGeometry {
  return coloredMerge([
    { geo: GEO.box, color: 0x4a3e34, s: [0.07, HIP, 0.07], p: [0, -HIP, 0] },
    { geo: GEO.box, color: 0x2e2620, s: [0.09, 0.04, 0.08], p: [0.015, -HIP, 0] },
  ]);
}

const WOOD = 0x8a6038;
const IRON = 0x7a7e84;

/** Aletler omuzdan aşağı sarkacak biçimde kurulur (sap -y yönünde, uç öne bakar). */
const TOOL_GEOMETRY: Record<Exclude<Act, 'gather'>, () => THREE.BufferGeometry> = {
  chop: () =>
    coloredMerge([
      { geo: GEO.box, color: WOOD, s: [0.03, 0.36, 0.03], p: [0, -0.32, 0] },
      { geo: GEO.box, color: IRON, s: [0.1, 0.07, 0.025], p: [0.05, -0.47, 0] },
    ]),
  hammer: () =>
    coloredMerge([
      { geo: GEO.box, color: WOOD, s: [0.03, 0.26, 0.03], p: [0, -0.24, 0] },
      { geo: GEO.box, color: IRON, s: [0.1, 0.06, 0.06], p: [0.02, -0.36, 0] },
    ]),
  dig: () =>
    coloredMerge([
      { geo: GEO.box, color: WOOD, s: [0.03, 0.46, 0.03], p: [0, -0.36, 0] },
      { geo: GEO.box, color: IRON, s: [0.12, 0.03, 0.06], p: [0.06, -0.58, 0] },
    ]),
  mine: () =>
    coloredMerge([
      { geo: GEO.box, color: WOOD, s: [0.03, 0.38, 0.03], p: [0, -0.32, 0] },
      { geo: GEO.box, color: IRON, s: [0.04, 0.03, 0.22], p: [0.02, -0.5, 0] },
    ]),
  fish: () =>
    coloredMerge([
      { geo: GEO.box, color: WOOD, s: [0.02, 0.7, 0.02], p: [0, -0.35, 0] },
      { geo: GEO.box, color: 0xd8d0c0, s: [0.005, 0.4, 0.005], p: [0, -0.9, 0] },
    ]),
};

/** Yükler gövdeye göre yerleştirilir. */
const CARRY_GEOMETRY: Record<Carry, () => THREE.BufferGeometry> = {
  // Omuzda kütük
  log: () => coloredMerge([{ geo: GEO.log, color: 0x7a5232, s: [0.6, 0.11, 0.11], p: [0, 0.36, 0.1] }]),
  // Sırtta çuval
  sack: () => coloredMerge([{ geo: GEO.ico, color: 0xd8c49a, s: [0.2, 0.22, 0.18], p: [-0.13, 0.33, 0] }]),
  // Kucakta taş
  stone: () => coloredMerge([{ geo: GEO.dodeca, color: 0xa8a49a, s: [0.15, 0.13, 0.15], p: [0.13, 0.25, 0] }]),
  // Elde kova
  bucket: () =>
    coloredMerge([
      { geo: GEO.cyl, color: 0x8a6038, s: [0.1, 0.1, 0.1], p: [0, 0.06, 0.17] },
      { geo: GEO.cyl, color: 0x4a86b0, s: [0.085, 0.01, 0.085], p: [0, 0.15, 0.17] },
    ]),
  // Başta sepet
  basket: () =>
    coloredMerge([
      { geo: GEO.cyl6, color: 0xb08850, s: [0.2, 0.08, 0.2], p: [0, 0.64, 0] },
      { geo: GEO.ico, color: 0x6aa04a, s: [0.15, 0.06, 0.15], p: [0, 0.69, 0] },
    ]),
  // Omuzda yakacak demeti
  bundle: () =>
    coloredMerge([
      { geo: GEO.log, color: 0x9a7048, s: [0.4, 0.06, 0.06], p: [-0.06, 0.36, 0.13] },
      { geo: GEO.log, color: 0x8a6038, s: [0.4, 0.06, 0.06], p: [-0.06, 0.36, 0.07] },
      { geo: GEO.log, color: 0x9a7048, s: [0.4, 0.06, 0.06], p: [-0.06, 0.41, 0.1] },
    ]),
};

/** El arabası (M10): köylünün önünde, saplar ellerde. Model +x yönüne bakar. */
function barrowGeometry(): THREE.BufferGeometry {
  return coloredMerge([
    { geo: GEO.box, color: 0x9a7048, s: [0.34, 0.03, 0.26], p: [0.42, 0.17, 0] },
    { geo: GEO.box, color: 0x8a6038, s: [0.34, 0.1, 0.03], p: [0.42, 0.21, 0.13] },
    { geo: GEO.box, color: 0x8a6038, s: [0.34, 0.1, 0.03], p: [0.42, 0.21, -0.13] },
    { geo: GEO.box, color: 0x8a6038, s: [0.03, 0.12, 0.26], p: [0.6, 0.21, 0] },
    { geo: GEO.box, color: 0x5a4030, s: [0.42, 0.025, 0.025], p: [0.3, 0.2, 0.11] },
    { geo: GEO.box, color: 0x5a4030, s: [0.42, 0.025, 0.025], p: [0.3, 0.2, -0.11] },
    { geo: GEO.cyl, color: 0x4a3a2a, s: [0.16, 0.035, 0.16], p: [0.62, 0.08, 0], rotX: Math.PI / 2 },
  ]);
}

/** El arabasındaki yük yığını (renk yük türünden). */
function barrowLoadGeometry(): THREE.BufferGeometry {
  return coloredMerge([{ geo: GEO.dome, color: 0xffffff, s: [0.3, 0.14, 0.22], p: [0.42, 0.22, 0] }]);
}

const LOAD_COLOR: Record<Carry, number> = {
  log: 0x7a5232,
  sack: 0xd8c49a,
  stone: 0xa8a49a,
  bucket: 0x4a86b0,
  basket: 0x6aa04a,
  bundle: 0x9a7048,
};

// ---------- Görünüm ----------

export class CitizensView {
  readonly group = new THREE.Group();
  private readonly agents = new Map<number, View>();
  private readonly bodies: THREE.InstancedMesh;
  private readonly skirts: THREE.InstancedMesh;
  private readonly heads: THREE.InstancedMesh;
  private readonly hair: THREE.InstancedMesh;
  private readonly legsL: THREE.InstancedMesh;
  private readonly legsR: THREE.InstancedMesh;
  private readonly tools = {} as Record<keyof typeof TOOL_GEOMETRY, THREE.InstancedMesh>;
  private readonly carries = {} as Record<Carry, THREE.InstancedMesh>;
  private readonly barrows: THREE.InstancedMesh;
  private readonly barrowLoads: THREE.InstancedMesh;
  private walk: WalkGrid | undefined;
  private walkKey = '';
  private grids: Grids = {
    occupancy: new Int32Array(mapSize() * mapSize()),
    blocking: new Int32Array(mapSize() * mapSize()),
    road: new Uint8Array(mapSize() * mapSize()),
  };
  private layoutVersion = -1;
  private seed = -1;
  private pathBudget = 0;
  /** Yumuşatılmış simülasyon zamanı (tick, kesirli): tick'ler arasında akıcı yürüyüş için. */
  private now = 0;
  /** Seçili köylü (ayağının altında halka). */
  selectedId: number | null = null;
  private readonly ring = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.32, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9, depthWrite: false }),
  );

  constructor(private readonly map: WorldMap) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.bodies = new THREE.InstancedMesh(bodyGeometry(), mat, CAPACITY);
    this.skirts = new THREE.InstancedMesh(skirtGeometry(), mat, CAPACITY);
    this.heads = new THREE.InstancedMesh(headGeometry(), mat, CAPACITY);
    this.hair = new THREE.InstancedMesh(hairGeometry(), mat, CAPACITY);
    this.legsL = new THREE.InstancedMesh(legGeometry(), mat, CAPACITY);
    this.legsR = new THREE.InstancedMesh(legGeometry(), mat, CAPACITY);
    for (const k of Object.keys(TOOL_GEOMETRY) as (keyof typeof TOOL_GEOMETRY)[]) {
      // Uzaktan okunsun diye gerçek boyundan biraz iri.
      this.tools[k] = new THREE.InstancedMesh(TOOL_GEOMETRY[k]().scale(1.35, 1.35, 1.35), mat, CAPACITY);
    }
    for (const k of Object.keys(CARRY_GEOMETRY) as Carry[]) {
      this.carries[k] = new THREE.InstancedMesh(CARRY_GEOMETRY[k](), mat, CAPACITY);
    }
    this.barrows = new THREE.InstancedMesh(barrowGeometry(), mat, CAPACITY);
    this.barrowLoads = new THREE.InstancedMesh(barrowLoadGeometry(), mat, CAPACITY);
    for (const m of this.meshes()) {
      m.castShadow = true;
      m.count = 0;
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.ring.visible = false;
    this.ring.renderOrder = 2;
    this.group.add(this.ring);
  }

  // ---------- Seçim ve köylü kartı ----------

  /** Görünen (binaya girmemiş) köylülerin dünya konumları. */
  visibleAgents(): { id: number; x: number; z: number }[] {
    const out: { id: number; x: number; z: number }[] = [];
    for (const a of this.agents.values()) if (!a.hidden) out.push({ id: a.id, x: tileToWorldX(a.x), z: tileToWorldZ(a.z) });
    return out;
  }

  /** Köylünün dünya konumu (binadaysa kapısında). */
  positionOf(id: number): { x: number; z: number; hidden: boolean } | null {
    const a = this.agents.get(id);
    return a ? { x: tileToWorldX(a.x), z: tileToWorldZ(a.z), hidden: a.hidden } : null;
  }

  /** `dt`: gerçek saniye; `speed`: oyun hızı (0 = duraklatıldı). */
  update(state: GameState, dt: number, speed: number): void {
    if (state.layoutVersion !== this.layoutVersion || state.seed !== this.seed) {
      this.layoutVersion = state.layoutVersion;
      this.seed = state.seed;
      this.grids = layoutGrids(state);
      // Yerleşim değişti: yollar yeniden bulunur.
      for (const a of this.agents.values()) a.pathFor = -1;
    }
    // Yürüme ızgarası (patikalar, ağaçlar) ayda bir değişir; yeni yollar onunla bulunur.
    const walk = walkGrid(state, 'view');
    if (walk.key !== this.walkKey) {
      this.walkKey = walk.key;
      this.walk = walk;
    }
    this.pathBudget = MAX_PATHS_PER_FRAME;
    // Saat tick'leri kesikli ilerletir; aradaki zamanı tahmin edip [tick, tick+1] içinde tutarız.
    this.now += dt * speed * TICKS_PER_REAL_SECOND_AT_1X;
    if (this.now < state.tick - 2 || this.now > state.tick + 2) this.now = state.tick;
    this.now = Math.min(Math.max(this.now, state.tick), state.tick + 1);
    const gameDt = dt * speed;

    const seen = new Set<number>();
    for (const c of state.citizens) {
      const ag = c.agent;
      if (!ag) continue; // bebekler evde
      seen.add(c.id);
      let v = this.agents.get(c.id);
      if (!v) {
        v = {
          id: c.id,
          x: ag.from.x + 0.5,
          z: ag.from.y + 0.5,
          hidden: false,
          walking: false,
          working: false,
          leg: null,
          pathFor: -1,
          path: null,
          cum: [],
          bob: Math.random() * 10,
          work: Math.random() * 10,
          heading: Math.random() * Math.PI * 2,
          side: 0,
          sideWant: 0,
        };
        this.agents.set(c.id, v);
      }
      this.place(v, ag.from, ag.leg, ag.depart, ag.arrive, gameDt);
    }
    for (const id of this.agents.keys()) if (!seen.has(id)) this.agents.delete(id);
    this.avoid(gameDt);
    this.draw(state);
  }

  /** Köylüyü simülasyondaki yolculuğuna göre konumlandırır. */
  private place(v: View, from: AgentPoint, leg: AgentLeg | null, depart: number, arrive: number, gameDt: number): void {
    v.leg = leg;
    if (!leg || this.now >= arrive || arrive <= depart) {
      const at = leg ? leg.to : from;
      const tx = at.x + 0.5;
      const tz = at.y + 0.5;
      // Yolun sonuna yumuşak oturma (yol ile kalış arasında sıçrama olmasın).
      const k = Math.min(1, gameDt * 6);
      v.x += (tx - v.x) * k;
      v.z += (tz - v.z) * k;
      if (Math.hypot(tx - v.x, tz - v.z) < 0.02 || gameDt === 0) {
        v.x = tx;
        v.z = tz;
      }
      v.walking = false;
      v.hidden = !!leg?.hide;
      v.working = !!leg?.act && !v.hidden;
      if (v.working) v.work += gameDt;
      return;
    }
    v.hidden = false;
    v.working = false;
    v.walking = true;
    v.bob += gameDt * 12;
    if (v.pathFor !== depart && this.pathBudget > 0) {
      this.pathBudget--;
      v.pathFor = depart;
      v.path = findPath(this.map, this.grids, from, leg.to, 6000, this.walk);
      v.cum = v.path ? cumulative(v.path, this.grids, this.walk) : [];
    }
    const p = Math.min(1, Math.max(0, (this.now - depart) / (arrive - depart)));
    let nx: number;
    let nz: number;
    const path = v.pathFor === depart ? v.path : null;
    if (path && path.length >= 2) {
      const total = v.cum[v.cum.length - 1]!;
      const want = p * total;
      let i = 1;
      while (i < path.length - 1 && v.cum[i]! < want) i++;
      const a = path[i - 1]!;
      const b = path[i]!;
      const seg = v.cum[i]! - v.cum[i - 1]!;
      const f = seg > 0 ? (want - v.cum[i - 1]!) / seg : 1;
      nx = a.x + 0.5 + (b.x - a.x) * f;
      nz = a.y + 0.5 + (b.y - a.y) * f;
    } else {
      // Yol henüz bulunmadı ya da yok: düz çizgi.
      nx = from.x + 0.5 + (leg.to.x - from.x) * p;
      nz = from.y + 0.5 + (leg.to.y - from.y) * p;
    }
    const dx = nx - v.x;
    const dz = nz - v.z;
    if (dx * dx + dz * dz > 1e-6) this.turnTo(v, Math.atan2(-dz, dx), gameDt);
    v.x = nx;
    v.z = nz;
  }

  /**
   * Çarpışma (GDD 7.8): yürüyen köylüler birbirine çok yaklaşınca yürüme yönüne dik
   * yana kayar. Yalnızca görüntüdür; ızgara kovalarıyla komşular bulunur (ucuz).
   */
  private readonly buckets = new Map<number, View[]>();
  private avoid(dt: number): void {
    const buckets = this.buckets;
    for (const list of buckets.values()) list.length = 0;
    for (const v of this.agents.values()) {
      v.sideWant = 0;
      if (!v.walking || v.hidden) continue;
      const k = Math.floor(v.x) * 4096 + Math.floor(v.z);
      let list = buckets.get(k);
      if (!list) buckets.set(k, (list = []));
      list.push(v);
    }
    for (const v of this.agents.values()) {
      if (!v.walking || v.hidden) continue;
      const bx = Math.floor(v.x);
      const bz = Math.floor(v.z);
      // Yürüme yönüne dik birim (sola): heading = atan2(-dz, dx).
      const px = Math.sin(v.heading);
      const pz = Math.cos(v.heading);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const list = buckets.get((bx + ox) * 4096 + bz + oz);
          if (!list) continue;
          for (const o of list) {
            if (o === v) continue;
            const dx = v.x - o.x;
            const dz = v.z - o.z;
            const d = Math.hypot(dx, dz);
            if (d >= PERSONAL_SPACE) continue;
            // Karşıdakinin hangi yanında? Tam üst üsteyse kimliğe göre yan seçilir.
            const s = dx * px + dz * pz;
            const dir = Math.abs(s) > 1e-3 ? Math.sign(s) : v.id < o.id ? 1 : -1;
            v.sideWant += dir * (PERSONAL_SPACE - d);
          }
        }
      }
      v.sideWant = Math.max(-MAX_SIDESTEP, Math.min(MAX_SIDESTEP, v.sideWant));
    }
    const k = Math.min(1, dt * 5);
    for (const v of this.agents.values()) {
      if (!v.walking) v.sideWant = 0;
      v.side += (v.sideWant - v.side) * k;
      if (Math.abs(v.side) < 1e-3) v.side = 0;
    }
  }

  private turnTo(a: View, want: number, dt: number): void {
    let diff = want - a.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    a.heading += diff * Math.min(1, dt * 8);
  }

  // ---------- Çizim ----------

  private readonly m = new THREE.Matrix4();
  private readonly base = new THREE.Matrix4();
  private readonly swing = new THREE.Matrix4();
  private readonly bend = new THREE.Matrix4();
  private readonly upper = new THREE.Matrix4();
  private readonly rot = new THREE.Matrix4();
  private readonly back = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly color = new THREE.Color();

  private meshes(): THREE.InstancedMesh[] {
    return [this.bodies, this.skirts, this.heads, this.hair, this.legsL, this.legsR, this.barrows, this.barrowLoads, ...Object.values(this.tools), ...Object.values(this.carries)];
  }

  /** İş hareketi: aletin omuzdan dönüş açısı ve gövdenin öne eğilmesi. */
  private pose(act: Act | null | undefined, phase: number): { tool: number; bend: number } {
    switch (act) {
      case 'chop':
      case 'mine': {
        // Kaldır (yavaş) - indir (hızlı)
        const t = (phase * 1.3) % 1;
        const lift = t < 0.7 ? t / 0.7 : 1 - (t - 0.7) / 0.3;
        return { tool: 0.9 + lift * 1.9, bend: 0.15 * (1 - lift) };
      }
      case 'hammer': {
        const t = (phase * 2.2) % 1;
        const lift = t < 0.6 ? t / 0.6 : 1 - (t - 0.6) / 0.4;
        return { tool: 0.9 + lift * 1.2, bend: 0.25 };
      }
      case 'dig': {
        const t = (phase * 0.9) % 1;
        const lift = Math.sin(t * Math.PI);
        return { tool: 0.6 + lift * 1.2, bend: 0.3 - lift * 0.15 };
      }
      case 'gather':
        return { tool: 0, bend: 0.55 + Math.sin(phase * 2) * 0.12 };
      case 'fish':
        return { tool: 1.9 + Math.sin(phase * 0.8) * 0.06, bend: 0 };
      default:
        return { tool: 0, bend: 0 };
    }
  }

  private draw(state: GameState): void {
    let n = 0;
    let nf = 0;
    let nb = 0;
    const toolCount: Record<string, number> = {};
    const carryCount: Record<string, number> = {};
    const citizenById = new Map(state.citizens.map((c) => [c.id, c]));
    for (const a of this.agents.values()) {
      if (a.hidden || n >= CAPACITY) continue;
      const c = citizenById.get(a.id);
      if (!c) continue;
      const child = ageOf(state, c) < AGE_WORK;
      const k = child ? 0.68 : 1;
      const walking = a.walking;
      const working = a.working;
      const pose = working ? this.pose(a.leg!.act, a.work) : { tool: 0, bend: 0 };
      const bounce = walking ? Math.abs(Math.sin(a.bob)) * 0.035 : 0;
      const sx = a.side ? Math.sin(a.heading) * a.side : 0;
      const sz = a.side ? Math.cos(a.heading) * a.side : 0;
      this.p.set(tileToWorldX(a.x + sx), bounce, tileToWorldZ(a.z + sz));
      this.q.setFromAxisAngle(this.up, a.heading);
      this.s.set(k, k, k);
      this.base.compose(this.p, this.q, this.s);
      // Bacaklar dik kalır; gövde kalçadan öne eğilir.
      const legBase = this.base;
      const upper = this.upper.copy(this.base);
      if (pose.bend) {
        this.bend.makeTranslation(0, HIP, 0).multiply(this.rot.makeRotationZ(-pose.bend)).multiply(this.back.makeTranslation(0, -HIP, 0));
        upper.multiply(this.bend);
      }
      this.bodies.setMatrixAt(n, upper);
      this.heads.setMatrixAt(n, upper);
      this.hair.setMatrixAt(n, upper);
      const palette = BODY_COLORS[c.gender];
      this.color.setHex(palette[c.id % palette.length]!);
      this.bodies.setColorAt(n, this.color);
      if (c.gender === 'F') {
        this.skirts.setMatrixAt(nf, legBase);
        this.skirts.setColorAt(nf++, this.color);
      }
      this.hair.setColorAt(n, this.color.setHex(HAIR[(c.id * 7) % HAIR.length]!));
      // Bacaklar: kalçadan sallanır.
      const sw = walking ? Math.sin(a.bob) * 0.6 : 0;
      for (const [mesh, side, dir] of [[this.legsL, 0.055, 1], [this.legsR, -0.055, -1]] as const) {
        this.m.copy(legBase).multiply(this.swing.makeTranslation(0, HIP, side)).multiply(this.rot.makeRotationZ(sw * dir));
        mesh.setMatrixAt(n, this.m);
      }
      // Alet (iş başında)
      const act = a.leg?.act;
      if (working && act && act in this.tools) {
        const mesh = this.tools[act as keyof typeof TOOL_GEOMETRY];
        const i = toolCount[act] ?? 0;
        if (i < CAPACITY) {
          this.m.copy(upper).multiply(this.swing.makeTranslation(SHOULDER.x, SHOULDER.y, SHOULDER.z)).multiply(this.rot.makeRotationZ(pose.tool));
          mesh.setMatrixAt(i, this.m);
          toolCount[act] = i + 1;
        }
      }
      // Yük (yürürken)
      const carry: Carry | null | undefined = walking ? a.leg?.carry : undefined;
      // El arabası: boştaki taşıyıcı ve şantiyeye malzeme götüren önünde iter.
      const barrow = !!carry && !child && (c.jobBuildingId === null || a.leg?.kind === 'site');
      if (barrow && nb < CAPACITY) {
        this.barrows.setMatrixAt(nb, legBase);
        this.barrowLoads.setMatrixAt(nb, legBase);
        this.barrowLoads.setColorAt(nb, this.color.setHex(LOAD_COLOR[carry!]));
        nb++;
      } else if (carry && !child) {
        const i = carryCount[carry] ?? 0;
        if (i < CAPACITY) {
          this.carries[carry].setMatrixAt(i, upper);
          carryCount[carry] = i + 1;
        }
      }
      n++;
    }
    const sel = this.selectedId !== null ? this.agents.get(this.selectedId) : undefined;
    this.ring.visible = !!sel && !sel.hidden;
    if (sel) this.ring.position.set(tileToWorldX(sel.x + Math.sin(sel.heading) * sel.side), 0.03, tileToWorldZ(sel.z + Math.cos(sel.heading) * sel.side));
    for (const m of [this.bodies, this.heads, this.hair, this.legsL, this.legsR]) m.count = n;
    this.skirts.count = nf;
    this.barrows.count = nb;
    this.barrowLoads.count = nb;
    for (const [kind, mesh] of Object.entries(this.tools)) mesh.count = toolCount[kind] ?? 0;
    for (const [kind, mesh] of Object.entries(this.carries)) mesh.count = carryCount[kind] ?? 0;
    for (const m of this.meshes()) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

/** Yol boyunca biriken yürüme maliyeti (pathfinding.ts ile aynı kural: yol, patika, engel). */
function cumulative(path: Tile[], grids: Grids, walk: WalkGrid | undefined): number[] {
  const out = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const step = stepCost(grids, walk, a.y * mapSize() + a.x, b.y * mapSize() + b.x, a.x !== b.x && a.y !== b.y);
    out.push(out[i - 1]! + step);
  }
  return out;
}
