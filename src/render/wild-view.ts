import * as THREE from 'three';
import { WILD } from '../data/wild';
import { TICKS_PER_MONTH } from '../data/calendar';
import { dateFromTick } from '../sim/calendar';
import { layoutGrids } from '../sim/placement';
import type { GameState } from '../sim/state';
import { isRipe, wildLeft, wildSpots } from '../sim/wild';
import { tileHash, tileToWorldX, tileToWorldZ } from './coords';
import { coloredMerge, GEO, lambert } from './kit';
import { broadleafModels, bushModels, NATURE, rockModels } from './nature-models';

/**
 * Toplanabilir harita nesneleri ve topla / kes emirleri (M10 aşama 2). Durumu OKUR:
 * böğürtlen çalısı (olgunken meyveli), yabani elma ağacı (olgunken elmalı), mantar ve şifalı
 * ot (yalnızca olgunken), taş yığını (kalan miktarla küçülür). Emir alanları sarı çerçeve.
 */

const FRUIT = lambert(0xffffff, { vertexColors: true });
const ORDER_LINE = new THREE.LineBasicMaterial({ color: 0xf5c542, transparent: true, opacity: 0.9, depthTest: false });

function berryGeometry(): THREE.BufferGeometry {
  // Çalının üstüne serpilen koyu kırmızı meyve öbekleri.
  const dot = (x: number, y: number, z: number) => ({ geo: GEO.pyramid, color: 0x6a1838, s: [0.09, 0.08, 0.09] as [number, number, number], p: [x, y, z] as [number, number, number] });
  return coloredMerge([dot(0.2, 0.22, 0.12), dot(-0.18, 0.2, 0.1), dot(0.04, 0.34, -0.12), dot(-0.06, 0.26, -0.2), dot(0.16, 0.12, -0.18)]);
}

function appleGeometry(): THREE.BufferGeometry {
  const a = (x: number, y: number, z: number) => ({ geo: GEO.ico, color: 0xc0342a, s: [0.12, 0.12, 0.12] as [number, number, number], p: [x, y, z] as [number, number, number] });
  return coloredMerge([a(0.35, 1.25, 0.1), a(-0.3, 1.35, 0.2), a(0.1, 1.55, -0.3), a(-0.15, 1.1, -0.32), a(0.28, 1.45, 0.3), a(-0.38, 1.2, -0.05)]);
}

function mushroomGeometry(): THREE.BufferGeometry {
  const m = (x: number, z: number, k: number) => [
    { geo: GEO.cyl6, color: 0xe8dcc0, s: [0.05 * k, 0.1 * k, 0.05 * k] as [number, number, number], p: [x, 0, z] as [number, number, number] },
    { geo: GEO.dome, color: 0x9a5a2c, s: [0.2 * k, 0.1 * k, 0.2 * k] as [number, number, number], p: [x, 0.09 * k, z] as [number, number, number] },
  ];
  return coloredMerge([...m(0, 0, 1), ...m(0.18, 0.12, 0.7), ...m(-0.14, 0.16, 0.8)]);
}

function herbGeometry(): THREE.BufferGeometry {
  const leaf = (x: number, z: number, r: number) => ({ geo: GEO.cone4, color: 0x4f7a34, s: [0.12, 0.2, 0.12] as [number, number, number], p: [x, 0, z] as [number, number, number], rotY: r });
  const bloom = (x: number, z: number) => ({ geo: GEO.ico, color: 0x9a6ad0, s: [0.08, 0.08, 0.08] as [number, number, number], p: [x, 0.18, z] as [number, number, number] });
  return coloredMerge([leaf(0, 0, 0), leaf(0.14, 0.08, 1), leaf(-0.12, 0.1, 2), leaf(0.04, -0.14, 3), bloom(0, 0), bloom(0.14, 0.08), bloom(-0.12, 0.1)]);
}

export class WildView {
  readonly group = new THREE.Group();
  private readonly bushes: THREE.InstancedMesh;
  private readonly berries: THREE.InstancedMesh;
  private readonly appleTrunks: THREE.InstancedMesh;
  private readonly appleCrowns: THREE.InstancedMesh;
  private readonly apples: THREE.InstancedMesh;
  private readonly mushrooms: THREE.InstancedMesh;
  private readonly herbs: THREE.InstancedMesh;
  private readonly stones: THREE.InstancedMesh[];
  private readonly orders = new THREE.Group();
  private key = '';
  private orderKey = '';

  constructor() {
    const mk = (g: THREE.BufferGeometry, mat: THREE.Material, n: number, shadow = true) => {
      const m = new THREE.InstancedMesh(g, mat, n);
      m.count = 0;
      m.castShadow = shadow;
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    this.bushes = mk(bushModels()[2]!, NATURE.bush, 1500);
    this.berries = mk(berryGeometry(), FRUIT, 1500, false);
    const tree = broadleafModels()[0]!;
    this.appleTrunks = mk(tree.trunk, NATURE.bark, 400);
    this.appleCrowns = mk(tree.crown, NATURE.leaves, 400);
    this.apples = mk(appleGeometry(), FRUIT, 400, false);
    this.mushrooms = mk(mushroomGeometry(), FRUIT, 2500, false);
    this.herbs = mk(herbGeometry(), FRUIT, 800, false);
    this.stones = rockModels().map((g) => mk(g, NATURE.rock, 200));
    this.orders.renderOrder = 5;
    this.group.add(this.orders);
  }

  setVisible(on: boolean): void {
    this.group.visible = on;
  }

  /** Ucuz anahtarla yalnızca toplama, ay ya da yerleşim değişince yeniden kurulur. */
  sync(state: GameState): void {
    this.syncOrders(state);
    const key = `${state.wild?.rev ?? 0}|${Math.floor(state.tick / TICKS_PER_MONTH)}|${state.layoutVersion}|${Object.keys(state.trees.felled).length}`;
    if (key === this.key) return;
    this.key = key;
    const month = dateFromTick(state.tick).month;
    const grids = layoutGrids(state);
    const all = [this.bushes, this.berries, this.appleTrunks, this.appleCrowns, this.apples, this.mushrooms, this.herbs, ...this.stones];
    for (const m of all) m.count = 0;
    const mat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const put = (mesh: THREE.InstancedMesh, x: number, y: number, s: number) => {
      if (mesh.count >= mesh.instanceMatrix.count) return;
      pos.set(tileToWorldX(x + 0.3 + tileHash(x, y, 71) * 0.4), 0, tileToWorldZ(y + 0.3 + tileHash(x, y, 72) * 0.4));
      q.setFromAxisAngle(up, tileHash(x, y, 73) * Math.PI * 2);
      sc.setScalar(s);
      mesh.setMatrixAt(mesh.count++, mat.compose(pos, q, sc));
    };
    for (const sp of wildSpots(state)) {
      if (grids.occupancy[sp.i] !== 0 || grids.road[sp.i]) continue;
      const left = wildLeft(state, sp.i, month);
      const ripe = isRipe(sp.kind, month) && left > 0;
      const size = 0.85 + tileHash(sp.x, sp.y, 74) * 0.35;
      switch (sp.kind) {
        case 'berry':
          put(this.bushes, sp.x, sp.y, size);
          if (ripe) put(this.berries, sp.x, sp.y, size);
          break;
        case 'apple':
          put(this.appleTrunks, sp.x, sp.y, size * 0.75);
          put(this.appleCrowns, sp.x, sp.y, size * 0.75);
          if (ripe) put(this.apples, sp.x, sp.y, size * 0.75);
          break;
        case 'mushroom':
          if (ripe) put(this.mushrooms, sp.x, sp.y, size);
          break;
        case 'herb':
          if (ripe) put(this.herbs, sp.x, sp.y, size);
          break;
        case 'stones': {
          if (left <= 0) break;
          // Yığın azaldıkça küçülür.
          const k = 0.45 + 0.55 * (left / WILD.stones.amount);
          const set = this.stones[Math.floor(tileHash(sp.x, sp.y, 75) * this.stones.length)]!;
          put(set, sp.x, sp.y, 0.7 * k);
          break;
        }
      }
    }
    for (const m of all) {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }

  /** Emir alanlarının çerçevesi. */
  private syncOrders(state: GameState): void {
    const list = state.orders ?? [];
    const key = list.map((o) => o.id).join(',');
    if (key === this.orderKey) return;
    this.orderKey = key;
    for (const c of [...this.orders.children]) {
      this.orders.remove(c);
      (c as THREE.LineSegments).geometry.dispose();
    }
    for (const o of list) {
      const x0 = tileToWorldX(o.x);
      const x1 = tileToWorldX(o.x + o.w);
      const z0 = tileToWorldZ(o.y);
      const z1 = tileToWorldZ(o.y + o.h);
      const y = 0.12;
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x0, y, z0), new THREE.Vector3(x1, y, z0),
        new THREE.Vector3(x1, y, z0), new THREE.Vector3(x1, y, z1),
        new THREE.Vector3(x1, y, z1), new THREE.Vector3(x0, y, z1),
        new THREE.Vector3(x0, y, z1), new THREE.Vector3(x0, y, z0),
      ]);
      const line = new THREE.LineSegments(g, ORDER_LINE);
      line.renderOrder = 5;
      this.orders.add(line);
    }
  }

  dispose(): void {
    for (const c of this.orders.children) (c as THREE.LineSegments).geometry.dispose();
  }
}
