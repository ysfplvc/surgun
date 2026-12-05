import * as THREE from 'three';
import { BUILDINGS, type BuildingType } from '../data/buildings';
import { MAP_SIZE, TERRAIN } from '../data/map';
import { AGE_CHILD, AGE_WORK } from '../data/population';
import { dateFromTick } from '../sim/calendar';
import { inBounds, tileIndex, type WorldMap } from '../sim/map';
import { findPath, type Tile } from '../sim/pathfinding';
import { buildingRect, doorTile, isWalkable, layoutGrids, villageCenter, type Grids } from '../sim/placement';
import { ageOf } from '../sim/queries';
import type { Building, Citizen, GameState } from '../sim/state';
import { canWork } from '../sim/systems/workforce';
import { tileToWorldX, tileToWorldZ } from './coords';
import { coloredMerge, GEO } from './kit';

/**
 * Köylülerin görünen yaşamı (M7, iş görünümü M8).
 *
 * Köylüler rollerine göre görev zinciri izler: oduncu ormanda balta sallar ve kütüğü
 * depoya taşır, çiftçi tarlada çapa vurur, inşaatçı depodan malzeme alıp şantiyede
 * çekiç sallar, ev halkı kuyudan su ve depodan erzak taşır, çocuklar evin çevresinde oynar.
 *
 * Bu YALNIZCA görseldir (GDD 7.4: malların tek tek taşındığı tam lojistik yok). Üretim
 * simülasyonda hesaplanır; yürüme mesafesinin üretime etkisi `sim/systems/logistics.ts`'te.
 * Görsel rastgelelik Math.random ile yapılır; simülasyonu etkilemez.
 */

const WALK_SPEED = 1.4; // karo / saniye (1x hızda)
/** Yük taşırken biraz daha yavaş. */
const CARRY_SPEED = 1.1;
const MAX_PATHS_PER_FRAME = 8;
const CAPACITY = 2048;

/** Elde/sırtta taşınan yük. */
type Carry = 'log' | 'sack' | 'stone' | 'bucket' | 'basket' | 'bundle';
/** Varınca yapılan iş (alet ve gövde hareketi). */
type Act = 'chop' | 'hammer' | 'dig' | 'mine' | 'gather' | 'fish' | 'none';

interface Leg {
  tile: Tile;
  /** Varınca kalma süresi (oyun saniyesi). */
  stay: number;
  /** Varınca binaya girip görünmez olsun mu. */
  hide: boolean;
  /** Bu yolu yürürken taşınan yük. */
  carry?: Carry;
  /** Varınca yapılan iş. */
  act?: Act;
}

type Phase = 'idle' | 'walking' | 'staying';

interface Agent {
  id: number;
  x: number;
  z: number;
  path: Tile[];
  pathIndex: number;
  phase: Phase;
  stayLeft: number;
  hidden: boolean;
  /** Sıradaki ayaklar (görev zinciri). */
  legs: Leg[];
  /** Şu anki ayak (yürünen ya da varılıp kalınan). */
  leg: Leg | null;
  /** Ev ile iş arasında gidip gelme sırası. */
  cycle: number;
  bob: number;
  /** İş hareketinin evresi (alet sallama). */
  work: number;
  /** Baktığı yön (radyan, y ekseni çevresinde). */
  heading: number;
}

const BODY_COLORS = {
  M: [0x5a6f8c, 0x6b5a45, 0x4f6b4a, 0x7a4f3a, 0x8a7a5a, 0x4a5a6a],
  F: [0xa04a3c, 0x8c6a3a, 0x6a4a7a, 0xb07a48, 0x5a7a6a, 0x9a5a6a],
};
const HAIR = [0x3a2a1e, 0x5a3c22, 0x8a6a3a, 0x2a2420, 0xb08850];
const HIP = 0.24;
/** Aletin tutulduğu omuz noktası (gövde koordinatı; model +x yönüne bakar). */
const SHOULDER = new THREE.Vector3(0.02, 0.3, 0.14);

const STORAGE_TYPES: readonly BuildingType[] = ['town_square', 'stockpile', 'granary', 'storehouse'];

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
const TOOL_GEOMETRY: Record<Exclude<Act, 'none' | 'gather'>, () => THREE.BufferGeometry> = {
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

// ---------- Görünüm ----------

export class CitizensView {
  readonly group = new THREE.Group();
  private readonly agents = new Map<number, Agent>();
  private readonly bodies: THREE.InstancedMesh;
  private readonly skirts: THREE.InstancedMesh;
  private readonly heads: THREE.InstancedMesh;
  private readonly hair: THREE.InstancedMesh;
  private readonly legsL: THREE.InstancedMesh;
  private readonly legsR: THREE.InstancedMesh;
  private readonly tools = {} as Record<keyof typeof TOOL_GEOMETRY, THREE.InstancedMesh>;
  private readonly carries = {} as Record<Carry, THREE.InstancedMesh>;
  private grids: Grids = {
    occupancy: new Int32Array(MAP_SIZE * MAP_SIZE),
    blocking: new Int32Array(MAP_SIZE * MAP_SIZE),
    road: new Uint8Array(MAP_SIZE * MAP_SIZE),
  };
  private buildingsKey = '';
  private pathBudget = 0;
  /** Bu karede kullanılan durum özetleri. */
  private byId = new Map<number, Building>();
  private homeOf = new Map<number, number | null>();
  private autumn = false;
  private cold = false;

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
    for (const m of this.meshes()) {
      m.castShadow = true;
      m.count = 0;
      m.frustumCulled = false;
      this.group.add(m);
    }
  }

  /** `dt`: gerçek saniye; `speed`: oyun hızı (0 = duraklatıldı). */
  update(state: GameState, dt: number, speed: number): void {
    const key = state.buildings.map((b) => `${b.id}:${b.x}:${b.y}:${b.rot}`).join(',');
    if (key !== this.buildingsKey) {
      this.buildingsKey = key;
      this.grids = layoutGrids(state);
    }
    this.pathBudget = MAX_PATHS_PER_FRAME;
    const gameDt = dt * speed;
    const d = dateFromTick(state.tick);
    this.autumn = d.season === 'autumn';
    this.cold = d.season === 'winter' || d.season === 'autumn';

    this.byId = new Map(state.buildings.map((b) => [b.id, b]));
    this.homeOf = new Map(state.households.map((h) => [h.id, h.homeId]));
    const seen = new Set<number>();
    for (const c of state.citizens) {
      if (ageOf(state, c) < AGE_CHILD) continue; // bebekler evde
      seen.add(c.id);
      let a = this.agents.get(c.id);
      if (!a) {
        const start = this.homeTile(state, c);
        a = {
          id: c.id,
          x: start.x + 0.5,
          z: start.y + 0.5,
          path: [],
          pathIndex: 0,
          phase: 'idle',
          stayLeft: Math.random() * 3,
          hidden: false,
          legs: [],
          leg: null,
          cycle: Math.floor(Math.random() * 4),
          bob: Math.random() * 10,
          work: Math.random() * 10,
          heading: Math.random() * Math.PI * 2,
        };
        this.agents.set(c.id, a);
      }
      if (gameDt > 0) this.step(state, a, c, gameDt);
    }
    for (const id of this.agents.keys()) if (!seen.has(id)) this.agents.delete(id);
    this.draw(state);
  }

  private step(state: GameState, a: Agent, c: Citizen, dt: number): void {
    if (a.phase === 'staying') {
      a.stayLeft -= dt;
      if (a.leg?.act && a.leg.act !== 'none') a.work += dt;
      if (a.stayLeft <= 0) {
        a.phase = 'idle';
        a.hidden = false;
      }
      return;
    }
    if (a.phase === 'idle') {
      if (a.legs.length === 0) a.legs = this.plan(state, a, c);
      if (this.pathBudget <= 0) return;
      this.pathBudget--;
      const leg = a.legs.shift()!;
      a.leg = leg;
      const from = { x: Math.floor(a.x), y: Math.floor(a.z) };
      const path = findPath(this.map, this.grids, from, leg.tile, 6000);
      a.stayLeft = leg.stay;
      if (!path || path.length < 2) {
        a.phase = 'staying';
        a.hidden = leg.hide;
        return;
      }
      a.path = path;
      a.pathIndex = 1;
      a.phase = 'walking';
      return;
    }
    // Yürüyüş
    let move = (a.leg?.carry ? CARRY_SPEED : WALK_SPEED) * dt;
    a.bob += dt * 12;
    while (move > 0 && a.pathIndex < a.path.length) {
      const t = a.path[a.pathIndex]!;
      const tx = t.x + 0.5;
      const tz = t.y + 0.5;
      const dx = tx - a.x;
      const dz = tz - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-4) this.turnTo(a, Math.atan2(-dz, dx), dt);
      if (dist <= move) {
        a.x = tx;
        a.z = tz;
        move -= dist;
        a.pathIndex++;
      } else {
        a.x += (dx / dist) * move;
        a.z += (dz / dist) * move;
        move = 0;
      }
    }
    if (a.pathIndex >= a.path.length) {
      a.phase = 'staying';
      a.hidden = a.leg?.hide ?? false;
    }
  }

  private turnTo(a: Agent, want: number, dt: number): void {
    let diff = want - a.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    a.heading += diff * Math.min(1, dt * 8);
  }

  // ---------- Görev zincirleri ----------

  /** Köylünün sıradaki görev zinciri (rolüne göre). */
  private plan(state: GameState, a: Agent, c: Citizen): Leg[] {
    const home = this.homeTile(state, c);
    const homeIsBuilding = c.householdId !== null && this.homeOf.get(c.householdId) != null;
    const age = ageOf(state, c);
    const rest: Leg = { tile: home, stay: 4 + Math.random() * 4, hide: homeIsBuilding };
    a.cycle++;

    // Çocuklar evin çevresinde oynar; büyükçe olanlar arada anneyle suya gider.
    if (age < AGE_WORK) return [{ tile: this.near(home, 5), stay: 1 + Math.random() * 3, hide: false }];

    const job = c.jobBuildingId !== null ? this.byId.get(c.jobBuildingId) : undefined;
    if (job && job.complete && canWork(state, c)) {
      // Dört turdan biri ev molası; geri kalanı iş.
      if (a.cycle % 4 === 0) return [rest];
      return this.workChain(state, job);
    }

    if (canWork(state, c)) {
      // Boştaki işçi inşaata gider: depodan malzeme al, şantiyeye taşı, çekiç salla.
      const sites = state.buildings.filter((b) => (!b.complete || b.upgrade) && b.burning === 0);
      if (sites.length > 0) {
        if (a.cycle % 5 === 0) return [rest];
        const site = sites[(c.id + Math.floor(a.cycle / 3)) % sites.length]!;
        return this.buildChain(state, site);
      }
      // İş yoksa ev işleri.
      return this.choreChain(state, c, home, homeIsBuilding);
    }
    // Yaşlılar ve hastalar: çoğunlukla evde, arada kapı önünde ya da ev işinde.
    if (age >= AGE_WORK && !c.illness && a.cycle % 3 === 0) return this.choreChain(state, c, home, homeIsBuilding);
    return a.cycle % 2 ? [{ tile: this.near(home, 2), stay: 3 + Math.random() * 3, hide: false }] : [{ ...rest, stay: 10 + Math.random() * 6 }];
  }

  /** İş yerinde çalışma ve ürünü depoya taşıma. */
  private workChain(state: GameState, job: Building): Leg[] {
    const r = buildingRect(job);
    const door = doorTile(job, this.map, this.grids) ?? { x: r.x, y: r.y + r.h };
    const stay = 8 + Math.random() * 6;
    const food = BUILDINGS[job.type].category === 'food';
    const toStore = (carry: Carry): Leg => ({ tile: this.storageNear(state, door, food ? 'food' : 'goods'), stay: 1.2, hide: false, carry });
    const back = (): Leg => ({ tile: door, stay: 0.5, hide: false });

    switch (job.type) {
      case 'woodcutter_camp': {
        const spot = this.forestSpot(job, door) ?? door;
        return [{ tile: spot, stay, hide: false, act: 'chop' }, toStore('log')];
      }
      case 'forester_lodge': {
        const spot = this.forestSpot(job, door) ?? this.near(door, 4);
        return [{ tile: spot, stay, hide: false, act: 'dig' }, back()];
      }
      case 'gatherer_hut': {
        const spot = this.forestSpot(job, door) ?? this.near(door, 5);
        return [{ tile: spot, stay, hide: false, act: 'gather' }, toStore('basket')];
      }
      case 'hunter_cabin': {
        const spot = this.forestSpot(job, door) ?? this.near(door, 6);
        return [{ tile: spot, stay: stay * 1.3, hide: false }, toStore('sack')];
      }
      case 'fishing_dock':
        return [{ tile: door, stay: stay * 1.4, hide: false, act: 'fish' }, toStore('basket')];
      case 'field':
      case 'orchard': {
        const tile = { x: r.x + Math.floor(Math.random() * r.w), y: r.y + Math.floor(Math.random() * r.h) };
        const work: Leg = { tile, stay, hide: false, act: job.type === 'field' ? 'dig' : 'gather' };
        // Hasat mevsiminde ürünü ambara taşır.
        return this.autumn ? [work, toStore(job.type === 'field' ? 'sack' : 'basket')] : [work];
      }
      case 'pasture': {
        const tile = { x: r.x + Math.floor(Math.random() * r.w), y: r.y + Math.floor(Math.random() * r.h) };
        return [{ tile, stay, hide: false }];
      }
      case 'quarry':
      case 'iron_mine':
      case 'clay_pit': {
        const spot = this.randomTile(door, 6, (_i, x, y) => this.touches(x, y, TERRAIN.rock)) ?? door;
        return [{ tile: spot, stay, hide: false, act: job.type === 'clay_pit' ? 'dig' : 'mine' }, toStore('stone')];
      }
      case 'firewood_splitter':
        return [{ tile: door, stay, hide: false, act: 'chop' }, toStore('bundle')];
      case 'builder_hut': {
        const sites = state.buildings.filter((b) => (!b.complete || b.upgrade) && b.burning === 0);
        if (sites.length) return this.buildChain(state, sites[Math.floor(Math.random() * sites.length)]!);
        return [{ tile: door, stay, hide: true }];
      }
      default: {
        // Atölye ve hizmet binaları: içeride çalışır; üretenler arada malı depoya götürür ve girdi getirir.
        const cat = BUILDINGS[job.type].category;
        const producer = cat === 'crafts' || cat === 'materials' || cat === 'food';
        if (!producer || Math.random() < 0.5) return [{ tile: door, stay, hide: true }];
        return [{ tile: door, stay, hide: true }, toStore('sack'), { tile: door, stay: 0.5, hide: false, carry: 'sack' }];
      }
    }
  }

  /** İnşaat: depodan malzeme al, şantiyeye taşı, şantiyenin kenarında çekiç salla. */
  private buildChain(state: GameState, site: Building): Leg[] {
    const r = buildingRect(site);
    const door = doorTile(site, this.map, this.grids) ?? { x: r.x, y: r.y + r.h };
    const spot = this.edgeTile(site) ?? door;
    const store = this.storageNear(state, door, 'goods');
    const carry: Carry = Math.random() < 0.6 ? 'log' : 'stone';
    return [
      { tile: store, stay: 1, hide: false },
      { tile: spot, stay: 6 + Math.random() * 6, hide: false, carry, act: 'hammer' },
    ];
  }

  /** Ev işleri: kuyudan su, depodan erzak, soğukta yakacak. */
  private choreChain(state: GameState, c: Citizen, home: Tile, homeIsBuilding: boolean): Leg[] {
    const r = Math.random();
    const atHome: Leg = { tile: home, stay: 3 + Math.random() * 3, hide: homeIsBuilding };
    if (r < 0.4) {
      const water = this.waterNear(state, home);
      if (water) return [{ tile: water, stay: 1.5, hide: false }, { ...atHome, carry: 'bucket' }];
    }
    if (r < 0.75) {
      const store = this.storageNear(state, home, 'food');
      return [{ tile: store, stay: 1.2, hide: false }, { ...atHome, carry: c.gender === 'F' ? 'basket' : 'sack' }];
    }
    if (this.cold) {
      const store = this.storageNear(state, home, 'goods');
      return [{ tile: store, stay: 1, hide: false }, { ...atHome, carry: 'bundle' }];
    }
    return [{ tile: this.near(villageCenter(state, this.map), 5), stay: 2 + Math.random() * 3, hide: false }, atHome];
  }

  // ---------- Yer bulma ----------

  /** En yakın uygun deponun kapısı (gıda için ambar, mal için depo; yoksa genel depo / meydan). */
  private storageNear(state: GameState, from: Tile, kind: 'food' | 'goods'): Tile {
    let best: Tile | null = null;
    let bestScore = Infinity;
    for (const b of state.buildings) {
      if (!b.complete || !STORAGE_TYPES.includes(b.type)) continue;
      const sk = BUILDINGS[b.type].storage?.kind;
      if (sk && sk !== 'general' && sk !== kind) continue;
      const r = buildingRect(b);
      const dist = Math.abs(r.x + r.w / 2 - from.x) + Math.abs(r.y + r.h / 2 - from.y);
      // Türüne uygun depoyu genel depoya tercih et.
      const score = dist * (sk === kind ? 0.7 : 1);
      if (score < bestScore) {
        const door = doorTile(b, this.map, this.grids);
        if (!door) continue;
        best = door;
        bestScore = score;
      }
    }
    return best ?? this.near(villageCenter(state, this.map), 3);
  }

  /** Kuyu varsa en yakını, yoksa en yakın nehir kıyısı. */
  private waterNear(state: GameState, from: Tile): Tile | null {
    let best: Tile | null = null;
    let bestDist = Infinity;
    for (const b of state.buildings) {
      if (b.type !== 'well' || !b.complete) continue;
      const door = doorTile(b, this.map, this.grids);
      if (!door) continue;
      const dist = Math.abs(door.x - from.x) + Math.abs(door.y - from.y);
      if (dist < bestDist) {
        best = door;
        bestDist = dist;
      }
    }
    if (best) return best;
    return this.map.distWater[tileIndex(from.x, from.y)]! <= 14
      ? this.randomTile(from, 14, (_i, x, y) => this.touches(x, y, TERRAIN.water))
      : null;
  }

  private forestSpot(job: Building, door: Tile): Tile | null {
    const rule = BUILDINGS[job.type].placement;
    const radius = rule && rule.kind === 'nearForest' ? rule.distance + 3 : 8;
    return this.randomTile(door, radius, (i) => this.map.forest[i] === 1);
  }

  /** Binanın kenarına bitişik yürünebilir bir karo (şantiyede çalışma yeri). */
  private edgeTile(b: Building): Tile | null {
    const r = buildingRect(b);
    const ring: Tile[] = [];
    for (let x = r.x - 1; x <= r.x + r.w; x++) ring.push({ x, y: r.y - 1 }, { x, y: r.y + r.h });
    for (let y = r.y; y < r.y + r.h; y++) ring.push({ x: r.x - 1, y }, { x: r.x + r.w, y });
    for (let k = 0; k < 8; k++) {
      const t = ring[Math.floor(Math.random() * ring.length)]!;
      if (isWalkable(this.map, this.grids, t.x, t.y)) return t;
    }
    return null;
  }

  private homeTile(state: GameState, c: Citizen): Tile {
    const homeId = c.householdId !== null ? this.homeOf.get(c.householdId) : null;
    const home = homeId != null ? this.byId.get(homeId) : undefined;
    const door = home ? doorTile(home, this.map, this.grids) : null;
    return door ?? this.near(villageCenter(state, this.map), 3);
  }

  /** Merkezin çevresinde rastgele yürünebilir karo. */
  private near(center: Tile, radius: number): Tile {
    return this.randomTile(center, radius, () => true) ?? center;
  }

  private randomTile(center: Tile, radius: number, ok: (i: number, x: number, y: number) => boolean): Tile | null {
    for (let k = 0; k < 24; k++) {
      const x = center.x + Math.round((Math.random() * 2 - 1) * radius);
      const y = center.y + Math.round((Math.random() * 2 - 1) * radius);
      if (!isWalkable(this.map, this.grids, x, y)) continue;
      if (ok(tileIndex(x, y), x, y)) return { x, y };
    }
    return null;
  }

  private touches(x: number, y: number, terrain: number): boolean {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (inBounds(x + dx, y + dy) && this.map.terrain[tileIndex(x + dx, y + dy)] === terrain) return true;
    }
    return false;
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
    return [this.bodies, this.skirts, this.heads, this.hair, this.legsL, this.legsR, ...Object.values(this.tools), ...Object.values(this.carries)];
  }

  /** İş hareketi: aletin omuzdan dönüş açısı ve gövdenin öne eğilmesi. */
  private pose(act: Act | undefined, phase: number): { tool: number; bend: number } {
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
    const toolCount: Record<string, number> = {};
    const carryCount: Record<string, number> = {};
    const citizenById = new Map(state.citizens.map((c) => [c.id, c]));
    for (const a of this.agents.values()) {
      if (a.hidden || n >= CAPACITY) continue;
      const c = citizenById.get(a.id);
      if (!c) continue;
      const child = ageOf(state, c) < AGE_WORK;
      const k = child ? 0.68 : 1;
      const walking = a.phase === 'walking';
      const working = a.phase === 'staying' && !!a.leg?.act && a.leg.act !== 'none';
      const pose = working ? this.pose(a.leg!.act, a.work) : { tool: 0, bend: 0 };
      const bounce = walking ? Math.abs(Math.sin(a.bob)) * 0.035 : 0;
      this.p.set(tileToWorldX(a.x), bounce, tileToWorldZ(a.z));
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
      const carry = walking ? a.leg?.carry : undefined;
      if (carry && !child) {
        const i = carryCount[carry] ?? 0;
        if (i < CAPACITY) {
          this.carries[carry].setMatrixAt(i, upper);
          carryCount[carry] = i + 1;
        }
      }
      n++;
    }
    for (const m of [this.bodies, this.heads, this.hair, this.legsL, this.legsR]) m.count = n;
    this.skirts.count = nf;
    for (const [kind, mesh] of Object.entries(this.tools)) mesh.count = toolCount[kind] ?? 0;
    for (const [kind, mesh] of Object.entries(this.carries)) mesh.count = carryCount[kind] ?? 0;
    for (const m of this.meshes()) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
