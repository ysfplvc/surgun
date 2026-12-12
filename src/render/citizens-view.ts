import * as THREE from 'three';
import { TICKS_PER_REAL_SECOND_AT_1X } from '../data/calendar';
import { mapSize } from '../sim/map';
import { type WorldMap } from '../sim/map';
import { findPath, stepCost, type Tile } from '../sim/pathfinding';
import { layoutGrids, type Grids } from '../sim/placement';
import { walkGrid, type WalkGrid } from '../sim/walkgrid';
import type { Act, AgentLeg, AgentPoint, Carry, GameState } from '../sim/state';
import { tileToWorldX, tileToWorldZ } from './coords';
import { citizenMaterial, citizenModels, LOOKS, type Look, type Torso } from './citizen-models';
import { appearanceOf, CitizenRig } from './citizen-rig';

/**
 * Köylülerin görünen yaşamı (M7; M9'dan beri simülasyondaki köylülerin kendisi).
 *
 * Köylünün nereye gittiği, ne zaman varacağı, orada ne yaptığı ve ne taşıdığı
 * simülasyondadır (`Citizen.agent`, sim/systems/agents.ts). Burada yalnızca çizilir:
 * yolculuk için ekrandaki karo yolu A* ile bulunur ve köylü bu yolu, simülasyonun
 * verdiği çıkış-varış süresine sığacak hızla yürür. Render durumu değiştirmez.
 */

/** Bir karede yol bulmaya ayrılan en çok süre (ms) ve yol sayısı; telefon takılmasın. */
const PATH_MS_PER_FRAME = 4;
const MAX_PATHS_PER_FRAME = 24;
const CAPACITY = 2048;
/** Çarpışma: bu yakınlıktaki (karo) yürüyen köylüler yana kayar; en fazla kayma. */
const PERSONAL_SPACE = 0.42;
const MAX_SIDESTEP = 0.3;
/** Yetişkin bir köylünün tek adımda (π radyan) kat ettiği fiziksel mesafe (karo). */
const ADULT_STRIDE = 0.26;
/** Yaşlının adımı: bacağı daha az açılır (citizen-rig: 0,44 / 0,58), adımı da o oranda kısa. */
const ELDER_STRIDE = 0.2;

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
  private readonly models = citizenModels();
  private readonly rig = new CitizenRig();
  private readonly batches: Batch[] = [];
  private readonly torsos = {} as Record<Torso, Batch>;
  private readonly heads = {} as Record<Look, Batch>;
  private readonly skirts: Batch;
  private readonly armsR: Batch;
  private readonly armsL: Batch;
  private readonly legsR: Batch;
  private readonly legsL: Batch;
  private readonly tools = {} as Record<Act, Batch>;
  private readonly carries = {} as Record<Carry, Batch>;
  private readonly barrows: Batch;
  private readonly barrowLoads: Batch;
  private walk: WalkGrid | undefined;
  private walkKey = '';
  private grids: Grids = {
    occupancy: new Int32Array(mapSize() * mapSize()),
    blocking: new Int32Array(mapSize() * mapSize()),
    nonField: new Int32Array(mapSize() * mapSize()),
    road: new Uint8Array(mapSize() * mapSize()),
  };
  private layoutVersion = -1;
  private seed = -1;
  private pathBudget = 0;
  private pathDeadline = 0;
  /** Yumuşatılmış simülasyon zamanı (tick, kesirli): tick'ler arasında akıcı yürüyüş için. */
  private now = 0;
  /** Seçili köylü (ayağının altında halka). */
  selectedId: number | null = null;
  private readonly ring = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.32, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9, depthWrite: false }),
  );

  constructor(private readonly map: WorldMap) {
    const mat = citizenMaterial();
    const md = this.models;
    const add = (geo: THREE.BufferGeometry, colored: boolean): Batch => {
      const b = new Batch(new THREE.InstancedMesh(geo, mat, CAPACITY), colored);
      this.batches.push(b);
      return b;
    };
    for (const k of Object.keys(md.torso) as Torso[]) this.torsos[k] = add(md.torso[k], true);
    for (const k of LOOKS) this.heads[k] = add(md.head[k], true);
    this.skirts = add(md.skirt, true);
    this.armsR = add(md.arm, true);
    this.armsL = add(md.arm, true);
    this.legsR = add(md.leg, false);
    this.legsL = add(md.leg, false);
    for (const k of Object.keys(md.tools) as Act[]) this.tools[k] = add(md.tools[k], false);
    for (const k of Object.keys(md.carries) as Carry[]) this.carries[k] = add(md.carries[k], false);
    this.barrows = add(md.barrow, false);
    this.barrowLoads = add(md.barrowLoad, true);
    for (const { mesh: m } of this.batches) {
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
    this.pathDeadline = performance.now() + PATH_MS_PER_FRAME;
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
    if (v.pathFor !== depart && this.pathBudget > 0 && performance.now() < this.pathDeadline) {
      this.pathBudget--;
      v.pathFor = depart;
      // Engeller pahalı olduğundan arama geniştir; bulunamazsa engelsiz yol (düz çizgi binalardan geçerdi).
      v.path = findPath(this.map, this.grids, from, leg.to, 25000, this.walk) ?? findPath(this.map, this.grids, from, leg.to, 25000);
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
    } else if (v.pathFor !== depart) {
      // Yol bu karede bulunamadı (sıra bekliyor): düz çizgi binaların içinden geçerdi, beklesin.
      nx = v.x;
      nz = v.z;
    } else {
      // Hiç yol yok (çok nadir): düz çizgi.
      nx = from.x + 0.5 + (leg.to.x - from.x) * p;
      nz = from.y + 0.5 + (leg.to.y - from.y) * p;
    }
    const dx = nx - v.x;
    const dz = nz - v.z;
    const moved = Math.hypot(dx, dz);
    if (moved > 1e-4) {
      this.turnTo(v, Math.atan2(-dz, dx), gameDt);
      // Adım evresi kat edilen gerçek mesafeye bağlı ilerler (kaymayı önler).
      v.bob += (Math.min(moved, 0.6) * Math.PI) / ADULT_STRIDE;
    }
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

  private readonly base = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  private draw(state: GameState): void {
    for (const b of this.batches) b.n = 0;
    const rig = this.rig;
    const citizenById = new Map(state.citizens.map((c) => [c.id, c]));
    let n = 0;
    for (const a of this.agents.values()) {
      if (a.hidden || n >= CAPACITY) continue;
      const c = citizenById.get(a.id);
      if (!c) continue;
      const app = appearanceOf(state, c);
      const walking = a.walking;
      const act = a.working ? (a.leg?.act ?? null) : null;
      const carry: Carry | null = walking && !app.child ? (a.leg?.carry ?? null) : null;
      // El arabası: boştaki taşıyıcı ve şantiyeye malzeme götüren önünde iter.
      const barrow = !!carry && (c.jobBuildingId === null || a.leg?.kind === 'site');
      const sx = a.side ? Math.sin(a.heading) * a.side : 0;
      const sz = a.side ? Math.cos(a.heading) * a.side : 0;
      this.p.set(tileToWorldX(a.x + sx), 0, tileToWorldZ(a.z + sz));
      this.q.setFromAxisAngle(this.up, a.heading);
      this.s.setScalar(app.scale);
      this.base.compose(this.p, this.q, this.s);
      rig.pose(this.base, app, { walking, step: (app.elder ? (a.bob * ADULT_STRIDE) / ELDER_STRIDE : a.bob) / app.scale, act, work: a.work, carry, barrow });

      this.torsos[app.torso].add(rig.torso, app.cloth);
      if (app.torso === 'female') this.skirts.add(rig.skirt, app.cloth);
      this.heads[app.look].add(rig.head, app.hair);
      this.armsR.add(rig.armR, app.cloth);
      this.armsL.add(rig.armL, app.cloth);
      this.legsR.add(rig.legR);
      this.legsL.add(rig.legL);
      if (act) this.tools[act].add(rig.tool);
      if (barrow) {
        this.barrows.add(rig.base);
        this.barrowLoads.add(rig.base, LOAD_COLOR[carry!]);
      } else if (carry) this.carries[carry].add(rig.torso);
      n++;
    }
    const sel = this.selectedId !== null ? this.agents.get(this.selectedId) : undefined;
    this.ring.visible = !!sel && !sel.hidden;
    if (sel) this.ring.position.set(tileToWorldX(sel.x + Math.sin(sel.heading) * sel.side), 0.03, tileToWorldZ(sel.z + Math.cos(sel.heading) * sel.side));
    for (const b of this.batches) b.flush();
  }
}

/** Bir parça türünün örnekli çizimi: her karede baştan doldurulur. */
class Batch {
  n = 0;
  private readonly color = new THREE.Color();
  constructor(
    readonly mesh: THREE.InstancedMesh,
    colored: boolean,
  ) {
    if (colored) mesh.setColorAt(0, this.color.setHex(0xffffff));
  }

  add(m: THREE.Matrix4, color?: number): void {
    if (this.n >= CAPACITY) return;
    this.mesh.setMatrixAt(this.n, m);
    if (color !== undefined) this.mesh.setColorAt(this.n, this.color.setHex(color));
    this.n++;
  }

  flush(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/** Yol boyunca biriken yürüme maliyeti (pathfinding.ts ile aynı kural: yol, patika, engel). */
function cumulative(path: Tile[], grids: Grids, walk: WalkGrid | undefined): number[] {
  const out = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    // Süre yalnızca uzunluk ve yol/patika hızıyla: engel maliyeti yol seçimi içindir, köylü
    // ağacın yanında yavaşlamaz.
    const ia = a.y * mapSize() + a.x;
    const ib = b.y * mapSize() + b.x;
    const diagonal = a.x !== b.x && a.y !== b.y;
    const step = stepCost(grids, walk, ia, ib, diagonal) / (walk && !(grids.road[ia] && grids.road[ib]) ? walk.enter[ib]! : 1);
    out.push(out[i - 1]! + step);
  }
  return out;
}