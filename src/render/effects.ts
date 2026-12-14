import * as THREE from 'three';
import type { BuildingType } from '../data/buildings';
import { TICKS_PER_DAY, TICKS_PER_MONTH } from '../data/calendar';
import { dateFromTick } from '../sim/calendar';
import { occupancyByHome } from '../sim/queries';
import type { GameState } from '../sim/state';
import type { SmokeSource } from './buildings-view';
import { tileHash } from './coords';
import { GEO, lambert, shared } from './kit';

/**
 * Görsel efektler (M7): baca dumanı ve hava (kar, yağmur, düşen yapraklar).
 * Yalnızca görseldir; rastgelelik Math.random ile yapılır ve simülasyonu etkilemez.
 */

/** Ateşle çalışan atölyeler: içeride işçi varken tüter. */
const FIRE_WORKSHOPS: ReadonlySet<BuildingType> = new Set<BuildingType>([
  'bakery',
  'smelter',
  'charcoal_kiln',
  'blacksmith',
  'brewery',
  'smokehouse',
  'brick_kiln',
  'bathhouse',
  'healer_hut',
  'tavern',
  'monastery',
]);

const SMOKE_CAP = 600;
const PARTICLE_CAP = 1600;

interface Puff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
  life: number;
  size: number;
}

interface Emitter {
  pos: THREE.Vector3;
  /** Saniyede çıkan duman topağı. */
  rate: number;
  acc: number;
  heavy: boolean;
}

export type Weather = 'clear' | 'snow' | 'rain' | 'leaves';

/** Yağış parçacığı. u ve v ekrandaki yeri (-1…1: soldan sağa, yukarıdan aşağı), y yükseklik. */
interface Drop {
  u: number;
  y: number;
  v: number;
  vy: number;
  phase: number;
}

/** Yağışın tam başlaması ya da dinmesi (gerçek saniye). */
const WEATHER_FADE_SECONDS = 5;
/** Parçacık boyu ve düşme kutusu bu görünüm yüksekliğinde 1'dir. */
const WEATHER_REFERENCE_VIEW = 24;

export class EffectsView {
  readonly group = new THREE.Group();
  private readonly smoke: THREE.InstancedMesh;
  private readonly puffs: Puff[] = [];
  private emitters: Emitter[] = [];
  private emittersKey = '';

  private readonly snowMesh: THREE.InstancedMesh;
  private readonly rainMesh: THREE.InstancedMesh;
  private readonly leafMesh: THREE.InstancedMesh;
  private readonly drops: Drop[] = [];
  weather: Weather = 'clear';
  /** Şu an ekranda olan yağış ve yoğunluğu (0…1); hava değişince eskisi dinip yenisi başlar. */
  private falling: Weather = 'clear';
  private strength = 0;
  private lastFocus: THREE.Vector3 | null = null;
  /** Parçacık bütçesi çarpanı (kalite ayarı). */
  private budget = 1;

  private readonly m = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly e = new THREE.Euler();

  constructor() {
    this.smoke = new THREE.InstancedMesh(GEO.ico.clone().translate(0, -0.5, 0), lambert(0xcfcac2, { transparent: true, opacity: 0.72 }), SMOKE_CAP);
    this.smoke.count = 0;
    this.smoke.frustumCulled = false;
    this.group.add(this.smoke);

    const flake = new THREE.OctahedronGeometry(0.05, 0);
    this.snowMesh = new THREE.InstancedMesh(flake, new THREE.MeshBasicMaterial({ color: 0xffffff }), PARTICLE_CAP);
    const drop = new THREE.BoxGeometry(0.02, 0.45, 0.02);
    this.rainMesh = new THREE.InstancedMesh(drop, new THREE.MeshBasicMaterial({ color: 0x9fb4c6, transparent: true, opacity: 0.55 }), PARTICLE_CAP);
    const leaf = new THREE.PlaneGeometry(0.14, 0.09);
    this.leafMesh = new THREE.InstancedMesh(leaf, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), 300);
    const c = new THREE.Color();
    const leafColors = [0xd2782c, 0xb5522a, 0xe0a83a, 0x9a6a2a];
    for (let i = 0; i < 300; i++) this.leafMesh.setColorAt(i, c.setHex(leafColors[i % leafColors.length]!));
    for (const mesh of [this.snowMesh, this.rainMesh, this.leafMesh]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  setBudget(k: number): void {
    this.budget = k;
  }

  /** Hangi bacaların tüttüğünü belirler (ayda bir ya da bina değişince). */
  private updateEmitters(state: GameState, sources: SmokeSource[], version: number): void {
    const month = Math.floor(state.tick / TICKS_PER_MONTH);
    const key = `${version}|${month}|${state.citizens.length}`;
    if (key === this.emittersKey) return;
    this.emittersKey = key;
    const { season } = dateFromTick(state.tick);
    const cold = season === 'winter' || season === 'autumn';
    const occupied = occupancyByHome(state);
    const workers = new Map<number, number>();
    for (const c of state.citizens) if (c.jobBuildingId !== null) workers.set(c.jobBuildingId, (workers.get(c.jobBuildingId) ?? 0) + 1);
    this.emitters = [];
    for (const src of sources) {
      let rate = 0;
      let heavy = false;
      if (src.burning) {
        rate = 6;
        heavy = true;
      } else if (src.type === 'house' || src.type === 'stone_house' || src.type === 'tent') {
        if ((occupied.get(src.buildingId) ?? 0) > 0) rate = cold ? 1.4 : 0.45;
      } else if (src.type === 'town_square') rate = 0.8;
      else if (FIRE_WORKSHOPS.has(src.type)) {
        if ((workers.get(src.buildingId) ?? 0) > 0) rate = 1.6;
      } else rate = 0.6;
      if (rate > 0) this.emitters.push({ pos: src.pos, rate, acc: Math.random(), heavy });
    }
  }

  update(state: GameState, sources: SmokeSource[], version: number, dt: number, focus: THREE.Vector3, camera: THREE.OrthographicCamera): void {
    const viewHeight = camera.top - camera.bottom;
    this.updateEmitters(state, sources, version);
    const wind = shared.wind.value;
    // Duman: oyun durunca da süzülmeye devam eder (canlı görünsün).
    const step = Math.min(dt, 0.1);
    const reach = viewHeight * 1.4;
    for (const e of this.emitters) {
      if (Math.abs(e.pos.x - focus.x) > reach || Math.abs(e.pos.z - focus.z) > reach) continue;
      e.acc += e.rate * step * this.budget;
      while (e.acc >= 1 && this.puffs.length < SMOKE_CAP) {
        e.acc -= 1;
        this.puffs.push({
          x: e.pos.x + (Math.random() - 0.5) * 0.1,
          y: e.pos.y,
          z: e.pos.z + (Math.random() - 0.5) * 0.1,
          vx: 0.25 * wind + (Math.random() - 0.5) * 0.1,
          vz: 0.12 * wind + (Math.random() - 0.5) * 0.1,
          age: 0,
          life: (e.heavy ? 3.5 : 4.5) + Math.random() * 1.5,
          size: e.heavy ? 0.6 : 0.3,
        });
      }
      if (e.acc > 1) e.acc = 1;
    }
    let n = 0;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const pf = this.puffs[i]!;
      pf.age += step;
      if (pf.age >= pf.life) {
        this.puffs[i] = this.puffs[this.puffs.length - 1]!;
        this.puffs.pop();
        continue;
      }
      const t = pf.age / pf.life;
      pf.y += step * (0.55 - t * 0.2);
      pf.x += pf.vx * step * (0.3 + t);
      pf.z += pf.vz * step * (0.3 + t);
      const k = pf.size * (0.7 + t * 2.4) * (t > 0.75 ? (1 - t) / 0.25 : 1);
      this.p.set(pf.x, pf.y, pf.z);
      this.e.set(t * 2, t * 3, 0);
      this.q.setFromEuler(this.e);
      this.smoke.setMatrixAt(n++, this.m.compose(this.p, this.q, this.s.set(k, k, k)));
    }
    this.smoke.count = n;
    this.smoke.instanceMatrix.needsUpdate = true;

    this.updateWeather(step, focus, camera);
  }

  /**
   * Hava: parçacıklar ekrana göre dağılır, böylece her yakınlıkta aynı sıklıkta görünür
   * (yakınlaştırırken ortada yığılma ya da boş köşe olmaz).
   */
  private updateWeather(dt: number, focus: THREE.Vector3, camera: THREE.OrthographicCamera): void {
    // Hava değişince önce eskisi diner, sonra yenisi yavaşça başlar.
    const fade = dt / WEATHER_FADE_SECONDS;
    if (this.falling === this.weather) this.strength = Math.min(1, this.strength + fade);
    else {
      this.strength = Math.max(0, this.strength - fade);
      if (this.strength === 0) {
        this.falling = this.weather;
        this.drops.length = 0;
      }
    }
    const kind = this.falling;
    const mesh = kind === 'snow' ? this.snowMesh : kind === 'rain' ? this.rainMesh : kind === 'leaves' ? this.leafMesh : null;
    for (const x of [this.snowMesh, this.rainMesh, this.leafMesh]) if (x !== mesh) x.count = 0;

    // Kameranın yere izdüşen "ekranda sağ" ve "ekranda aşağı" yönleri.
    const axes = camera.matrixWorld.elements;
    const rx = axes[0]!;
    const rz = axes[2]!;
    const dx = -rz;
    const dz = rx;
    const sinEl = Math.max(0.3, axes[9]!);
    const cosEl = Math.sqrt(1 - Math.min(1, sinEl * sinEl));

    const viewHeight = camera.top - camera.bottom;
    const zoom = THREE.MathUtils.clamp(viewHeight / WEATHER_REFERENCE_VIEW, 0.2, 2);
    const top = 9 * Math.min(1.5, zoom);
    const halfW = (camera.right - camera.left) * 0.55;
    // Yüksekteki parçacık ekranda yukarıda görünür: alt ve üst kenar boş kalmasın diye pay.
    const lift = (top / 2) * (cosEl / sinEl);
    const halfD = (viewHeight * 0.55) / sinEl + lift;

    // Kamera kaydırılınca yağış yerinde kalır (dünyayla birlikte kayar).
    const last = this.lastFocus;
    const moveX = last ? focus.x - last.x : 0;
    const moveZ = last ? focus.z - last.z : 0;
    if (last) last.copy(focus);
    else this.lastFocus = focus.clone();
    if (!mesh) return;

    const cap = Math.floor((kind === 'leaves' ? 120 : kind === 'rain' ? 900 : 1100) * this.budget);
    while (this.drops.length < cap) {
      this.drops.push({
        u: Math.random() * 2 - 1,
        y: Math.random(),
        v: Math.random() * 2 - 1,
        vy: kind === 'rain' ? 9 + Math.random() * 3 : kind === 'snow' ? 0.7 + Math.random() * 0.5 : 0.5 + Math.random() * 0.4,
        phase: Math.random() * 6.28,
      });
    }
    if (this.drops.length > cap) this.drops.length = cap;
    const count = Math.floor(cap * this.strength);
    const wind = shared.wind.value;
    const time = shared.time.value;
    const shiftU = (moveX * rx + moveZ * rz) / halfW;
    const shiftV = (moveX * dx + moveZ * dz) / halfD;
    const size = THREE.MathUtils.clamp(Math.pow(zoom, 0.7), 0.3, 1.6);
    // Yakınken düşüş yavaşlatılır ki ekranda uçup gitmesin.
    const speed = THREE.MathUtils.clamp(Math.sqrt(zoom), 0.45, 1);
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i]!;
      let driftX = 0;
      let driftZ = 0;
      if (kind === 'rain') driftX = wind * 1.2;
      else {
        driftX = Math.sin(time * 0.8 + d.phase) * 0.35 + wind * 0.4;
        driftZ = Math.cos(time * 0.6 + d.phase) * 0.25;
      }
      // y 0…1 arası tutulur; gerçek yükseklik kutu boyuyla çarpılır.
      d.y -= (d.vy * speed * dt) / top;
      d.u += ((driftX * rx + driftZ * rz) * speed * dt) / halfW - shiftU;
      d.v += ((driftX * dx + driftZ * dz) * speed * dt) / halfD - shiftV;
      if (d.y < 0) {
        d.y += 1;
        d.u = Math.random() * 2 - 1;
        d.v = Math.random() * 2 - 1;
      }
      // Ekrandan çıkan parçacık karşı kenardan yeniden girer.
      d.u = ((((d.u + 1) % 2) + 2) % 2) - 1;
      d.v = ((((d.v + 1) % 2) + 2) % 2) - 1;
      if (i >= count) continue;
      const right = d.u * halfW;
      const down = d.v * halfD + lift;
      this.p.set(focus.x + rx * right + dx * down, d.y * top, focus.z + rz * right + dz * down);
      if (kind === 'leaves') {
        this.e.set(time * 2 + d.phase, time * 1.3 + d.phase, time + d.phase);
        this.q.setFromEuler(this.e);
      } else if (kind === 'rain') {
        this.e.set(0, 0, -wind * 0.12);
        this.q.setFromEuler(this.e);
      } else this.q.identity();
      mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s.set(size, size, size)));
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  }
}

/**
 * Günün havası: takvimden ve yıl karakterinden, gün başına sabit (aynı gün hep aynı görünür).
 * Yalnızca görseldir; hasat ve sağlık simülasyonda hesaplanır.
 */
export function weatherFor(state: GameState, snow: number): Weather {
  const date = dateFromTick(state.tick);
  const day = Math.floor(state.tick / TICKS_PER_DAY);
  const roll = tileHash(day, state.seed & 0xffff, 71);
  // Yağış bir süre sürsün: 10 günlük bloklar (1x hızda ~20 sn).
  const block = tileHash(Math.floor(day / 10), state.seed & 0xffff, 72);
  const wet = state.weather.yearType === 'wet';
  const dry = state.weather.yearType === 'dry';
  if (date.season === 'winter' || snow > 0.6) return block < (state.weather.harshWinter ? 0.6 : 0.42) ? 'snow' : 'clear';
  if (date.season === 'autumn') {
    if (block < (wet ? 0.35 : 0.2)) return 'rain';
    return roll < 0.5 ? 'leaves' : 'clear';
  }
  const rainChance = wet ? 0.3 : dry ? 0.04 : 0.14;
  return block < rainChance ? 'rain' : 'clear';
}
