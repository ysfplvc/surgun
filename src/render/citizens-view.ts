import * as THREE from 'three';
import { BUILDINGS } from '../data/buildings';
import { MAP_SIZE, TERRAIN } from '../data/map';
import { AGE_CHILD, AGE_WORK } from '../data/population';
import { inBounds, tileIndex, type WorldMap } from '../sim/map';
import { findPath, type Tile } from '../sim/pathfinding';
import { buildingRect, doorTile, isWalkable, layoutGrids, villageCenter, type Grids } from '../sim/placement';
import { ageOf } from '../sim/queries';
import type { Building, Citizen, GameState } from '../sim/state';
import { canWork } from '../sim/systems/workforce';
import { tileToWorldX, tileToWorldZ } from './coords';

/**
 * Köylülerin yürüyüşü (yer tutucu modeller).
 *
 * Bu YALNIZCA görseldir: köylüler evleriyle iş yerleri arasında gidip gelir,
 * çocuklar evin çevresinde oynar, boştakiler şantiyelere gider. Üretim hâlâ
 * simülasyonda soyut hesaplanır; yürüme süresinin üretime etkisi (lojistik) M3'te gelir.
 * Görsel rastgelelik Math.random ile yapılır; simülasyonu etkilemez.
 */

const WALK_SPEED = 1.4; // karo / saniye (1x hızda)
const MAX_PATHS_PER_FRAME = 6;
const CAPACITY = 2048;

type Phase = 'idle' | 'walking' | 'staying';

interface Agent {
  id: number;
  x: number;
  z: number;
  path: Tile[];
  pathIndex: number;
  phase: Phase;
  stayLeft: number;
  /** Varınca görünmez olsun mu (eve / atölyeye girdi). */
  hideOnArrive: boolean;
  hidden: boolean;
  /** Sıradaki varış yeri ve orada kalma süresi. */
  goal: { tile: Tile; stay: number; hide: boolean } | null;
  wentToWork: boolean;
  bob: number;
}

const BODY_COLORS = {
  M: [0x5a6f8c, 0x6b5a45, 0x4f6b4a, 0x7a4f3a],
  F: [0xa04a3c, 0x8c6a3a, 0x6a4a7a, 0xb07a48],
};

export class CitizensView {
  readonly group = new THREE.Group();
  private readonly agents = new Map<number, Agent>();
  private readonly bodies: THREE.InstancedMesh;
  private readonly heads: THREE.InstancedMesh;
  private grids: Grids = {
    occupancy: new Int32Array(MAP_SIZE * MAP_SIZE),
    blocking: new Int32Array(MAP_SIZE * MAP_SIZE),
    road: new Uint8Array(MAP_SIZE * MAP_SIZE),
  };
  private buildingsKey = '';
  private pathBudget = 0;

  constructor(private readonly map: WorldMap) {
    const bodyGeo = new THREE.CylinderGeometry(0.1, 0.15, 0.5, 6);
    bodyGeo.translate(0, 0.25, 0);
    const headGeo = new THREE.SphereGeometry(0.1, 6, 5);
    headGeo.translate(0, 0.6, 0);
    this.bodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), CAPACITY);
    this.heads = new THREE.InstancedMesh(headGeo, new THREE.MeshLambertMaterial({ color: 0xe8c6a0 }), CAPACITY);
    this.bodies.castShadow = this.heads.castShadow = true;
    this.bodies.count = this.heads.count = 0;
    this.bodies.frustumCulled = this.heads.frustumCulled = false;
    this.group.add(this.bodies, this.heads);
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

    const byId = new Map(state.buildings.map((b) => [b.id, b]));
    const homeOf = new Map(state.households.map((h) => [h.id, h.homeId]));
    const seen = new Set<number>();
    for (const c of state.citizens) {
      if (ageOf(state, c) < AGE_CHILD) continue; // bebekler evde
      seen.add(c.id);
      let a = this.agents.get(c.id);
      if (!a) {
        const start = this.homeTile(state, c, byId, homeOf);
        a = {
          id: c.id,
          x: start.x + 0.5,
          z: start.y + 0.5,
          path: [],
          pathIndex: 0,
          phase: 'idle',
          stayLeft: Math.random() * 3,
          hideOnArrive: false,
          hidden: false,
          goal: null,
          wentToWork: Math.random() < 0.5,
          bob: Math.random() * 10,
        };
        this.agents.set(c.id, a);
      }
      if (gameDt > 0) this.step(state, a, c, gameDt, byId, homeOf);
    }
    for (const id of this.agents.keys()) if (!seen.has(id)) this.agents.delete(id);
    this.draw(state);
  }

  private step(
    state: GameState,
    a: Agent,
    c: Citizen,
    dt: number,
    byId: Map<number, Building>,
    homeOf: Map<number, number | null>,
  ): void {
    if (a.phase === 'staying') {
      a.stayLeft -= dt;
      if (a.stayLeft <= 0) {
        a.phase = 'idle';
        a.hidden = false;
      }
      return;
    }
    if (a.phase === 'idle') {
      if (!a.goal) a.goal = this.chooseGoal(state, a, c, byId, homeOf);
      if (this.pathBudget <= 0) return;
      this.pathBudget--;
      const from = { x: Math.floor(a.x), y: Math.floor(a.z) };
      const path = findPath(this.map, this.grids, from, a.goal.tile, 6000);
      a.hideOnArrive = a.goal.hide;
      a.stayLeft = a.goal.stay;
      a.goal = null;
      if (!path || path.length < 2) {
        a.phase = 'staying';
        a.hidden = a.hideOnArrive;
        return;
      }
      a.path = path;
      a.pathIndex = 1;
      a.phase = 'walking';
      return;
    }
    // Yürüyüş
    let move = WALK_SPEED * dt;
    a.bob += dt * 12;
    while (move > 0 && a.pathIndex < a.path.length) {
      const t = a.path[a.pathIndex]!;
      const tx = t.x + 0.5;
      const tz = t.y + 0.5;
      const dx = tx - a.x;
      const dz = tz - a.z;
      const dist = Math.hypot(dx, dz);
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
      a.hidden = a.hideOnArrive;
    }
  }

  /** Köylünün sıradaki gideceği yer (rolüne göre). */
  private chooseGoal(
    state: GameState,
    a: Agent,
    c: Citizen,
    byId: Map<number, Building>,
    homeOf: Map<number, number | null>,
  ): { tile: Tile; stay: number; hide: boolean } {
    const home = this.homeTile(state, c, byId, homeOf);
    const homeIsBuilding = c.householdId !== null && homeOf.get(c.householdId) != null;
    const age = ageOf(state, c);
    const rest = { tile: home, stay: 4 + Math.random() * 4, hide: homeIsBuilding };

    if (age < AGE_WORK) return { tile: this.near(home, 5), stay: 1 + Math.random() * 3, hide: false };

    const job = c.jobBuildingId !== null ? byId.get(c.jobBuildingId) : undefined;
    if (job && job.complete) {
      a.wentToWork = !a.wentToWork;
      if (!a.wentToWork) return rest;
      return this.workSpot(job);
    }

    if (canWork(state, c)) {
      const sites = state.buildings.filter((b) => !b.complete);
      if (sites.length > 0) {
        a.wentToWork = !a.wentToWork;
        if (!a.wentToWork) return rest;
        const site = sites[c.id % sites.length]!;
        const door = doorTile(site, this.map, this.grids);
        if (door) return { tile: door, stay: 8 + Math.random() * 6, hide: false };
      }
      // Boştaki işçi: meydanda dolaşır.
      return { tile: this.near(villageCenter(state, this.map), 6), stay: 2 + Math.random() * 4, hide: false };
    }
    // Yaşlılar ve hastalar: çoğunlukla evde, arada bir kapı önünde.
    a.wentToWork = !a.wentToWork;
    return a.wentToWork ? { tile: this.near(home, 3), stay: 3 + Math.random() * 3, hide: false } : { ...rest, stay: 10 + Math.random() * 6 };
  }

  private workSpot(job: Building): { tile: Tile; stay: number; hide: boolean } {
    const stay = 10 + Math.random() * 8;
    const r = buildingRect(job);
    const door = doorTile(job, this.map, this.grids) ?? { x: r.x, y: r.y + r.h };
    switch (job.type) {
      case 'field':
        return {
          tile: { x: r.x + Math.floor(Math.random() * r.w), y: r.y + Math.floor(Math.random() * r.h) },
          stay,
          hide: false,
        };
      case 'woodcutter_camp':
      case 'gatherer_hut':
      case 'hunter_cabin': {
        const rule = BUILDINGS[job.type].placement;
        const radius = rule && rule.kind === 'nearForest' ? rule.distance + 3 : 8;
        const spot = this.randomTile(door, radius, (i) => this.map.forest[i] === 1);
        return { tile: spot ?? door, stay, hide: !spot };
      }
      case 'quarry': {
        const spot = this.randomTile(door, 6, (_i, x, y) => this.touches(x, y, TERRAIN.rock));
        return { tile: spot ?? door, stay, hide: false };
      }
      case 'fishing_dock':
        return { tile: door, stay, hide: false };
      default:
        return { tile: door, stay, hide: true };
    }
  }

  private homeTile(
    state: GameState,
    c: Citizen,
    byId: Map<number, Building>,
    homeOf: Map<number, number | null>,
  ): Tile {
    const homeId = c.householdId !== null ? homeOf.get(c.householdId) : null;
    const home = homeId != null ? byId.get(homeId) : undefined;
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

  private readonly m = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly color = new THREE.Color();

  private draw(state: GameState): void {
    let n = 0;
    const citizenById = new Map(state.citizens.map((c) => [c.id, c]));
    for (const a of this.agents.values()) {
      if (a.hidden || n >= CAPACITY) continue;
      const c = citizenById.get(a.id);
      if (!c) continue;
      const child = ageOf(state, c) < AGE_WORK;
      const k = child ? 0.7 : 1;
      const bounce = a.phase === 'walking' ? Math.abs(Math.sin(a.bob)) * 0.06 : 0;
      this.p.set(tileToWorldX(a.x), bounce, tileToWorldZ(a.z));
      this.s.set(k, k, k);
      this.m.compose(this.p, this.q, this.s);
      this.bodies.setMatrixAt(n, this.m);
      this.heads.setMatrixAt(n, this.m);
      const palette = BODY_COLORS[c.gender];
      this.bodies.setColorAt(n, this.color.setHex(palette[c.id % palette.length]!));
      n++;
    }
    this.bodies.count = this.heads.count = n;
    this.bodies.instanceMatrix.needsUpdate = this.heads.instanceMatrix.needsUpdate = true;
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
  }
}
