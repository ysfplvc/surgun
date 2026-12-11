import * as THREE from 'three';
import type { SeasonId } from '../data/calendar';
import { TICKS_PER_MONTH } from '../data/calendar';
import { DEPOSIT, SAPLING_YEARS } from '../data/economy';
import { TERRAIN } from '../data/map';
import { mapSize } from '../sim/map';
import { yearsToTicks } from '../sim/calendar';
import { tileIndex, type WorldMap } from '../sim/map';
import { layoutGrids } from '../sim/placement';
import type { GameState } from '../sim/state';
import { hasTree } from '../sim/trees';
import { tileCount, tileHash, tileToWorldX, tileToWorldZ, valueNoise } from './coords';
import { lambert, shared, SNOW_COLOR } from './kit';
import { SEASONAL } from './materials';
import {
  broadleafModels,
  bushModels,
  coniferModels,
  flowerGeometry,
  NATURE,
  rockModels,
  stumpModels,
  tuftGeometry,
  type TreeModel,
} from './nature-models';
import { buildHills } from './hills-view';
import { BRIDGE_MATERIAL, bridgeModels, bridgePieces, type BridgePieceId } from './bridge-models';
import { BED_Y, buildGroundGeometry, buildWaterMesh, depth01, groundMaterial, ShoreDecor, ShoreSurface, waterField, waterMaterial, WATER_Y, type WaterField } from './water-view';
import { WildView } from './wild-view';

/**
 * Arazi görünümü (M7): zemin dokusu ve nehir yatağı, hareketli su, vadiyi çevreleyen
 * tepeler, iki tür ağaç (iğne ve geniş yapraklı), ot tutamları, çiçekler, kütükler,
 * yollar ve köprüler.
 *
 * Harita tohumdan üretildiği için arazi yalnızca yeni oyun / kayıt yüklemede kurulur;
 * ağaçlar (kesilen, dikilen), yollar ve köprüler durum değiştikçe güncellenir.
 * Kar örtüsü `snow` (0..1) ile verilir: zemin dokusu ve gölgelendiricideki kar birlikte değişir.
 */

interface SeasonPalette {
  grass: number;
  forestFloor: number;
  leaves: number;
  needles: number;
  tuft: number;
  sky: number;
  water: number;
}

export const PALETTES: Record<SeasonId, SeasonPalette> = {
  spring: { grass: 0x7aa94e, forestFloor: 0x58833b, leaves: 0x6aa648, needles: 0x3f7040, tuft: 0x6fa645, sky: 0xbcd8ea, water: 0x4a8aac },
  summer: { grass: 0x709c42, forestFloor: 0x4e7632, leaves: 0x4f8a36, needles: 0x3a6838, tuft: 0x84a446, sky: 0xc4e0f0, water: 0x4687aa },
  autumn: { grass: 0x8e9248, forestFloor: 0x6e6e36, leaves: 0xc27a34, needles: 0x3e6236, tuft: 0xb39a52, sky: 0xe4d2bc, water: 0x4f809a },
  winter: { grass: 0x8a8a62, forestFloor: 0x6c6c4c, leaves: 0x76624e, needles: 0x395a3c, tuft: 0x9a9064, sky: 0xd6dee6, water: 0x7c9fb2 },
};

const SAND = new THREE.Color(0xcdb989);
const ROCK = new THREE.Color(0x8d8a84);
/** Nehir yatağı: kıyıda kumlu-yeşil, derinde koyu. */
const RIVERBED_SHALLOW = new THREE.Color(0x6f7a5a);
const RIVERBED = new THREE.Color(0x2f4c46);
const ROAD = new THREE.Color(0xa08058);
const SAPLING_TICKS = yearsToTicks(SAPLING_YEARS);
const SUMMER_GRASS = new THREE.Color(PALETTES.summer.grass);
const clampTint = (v: number) => Math.min(1.35, Math.max(0.65, v));
/** Geniş yapraklıların tek tek renk çarpanı: aynı mevsimde sarıya ve kızıla çalanlar olur. */
const CROWN_TINTS = [new THREE.Color(1, 1, 1), new THREE.Color(1.0, 1.28, 0.85), new THREE.Color(0.82, 0.68, 0.66), new THREE.Color(0.92, 1.05, 0.95)];
const FLOWER_COLORS = [0xf2e6a0, 0xe8a0b8, 0xffffff, 0xb8a0e8, 0xf0c060];

export class TerrainView {
  readonly group = new THREE.Group();

  private readonly texData: Uint8Array;
  private readonly texture: THREE.DataTexture;
  private readonly waterMat = waterMaterial(PALETTES.spring.water);
  private readonly water: WaterField;
  private readonly shore: ShoreDecor;
  /** Ağaç çeşitleri: her çeşidin gövde ve taç örnek ağları. */
  private readonly conifers: TreeSet[];
  private readonly broadleaves: TreeSet[];
  private readonly stumps: THREE.InstancedMesh[];
  private readonly bushes: THREE.InstancedMesh[];
  private readonly tufts: THREE.InstancedMesh;
  private readonly flowers: THREE.InstancedMesh;
  /** Köprü parçaları (bridge-models.ts), parça başına bir InstancedMesh. */
  private readonly bridges: Record<BridgePieceId, THREE.InstancedMesh>;
  /** Toplanabilir nesneler ve emir alanları (M10 aşama 2). */
  private readonly wild = new WildView();
  /** Görünüm durumu: 1 = yol (karada), 2 = kesilmiş orman. */
  private readonly ground = new Uint8Array(tileCount());
  private syncKey = '';
  private decoKey = '';

  private palette: Record<keyof SeasonPalette, THREE.Color>;
  private target: SeasonId = 'spring';
  private transitioning = true;
  private snow = 0;
  private paintedSnow = -1;
  /** Süsler (ot, çiçek) gösterilsin mi (kalite ayarı). */
  private decorations = true;
  /** Harita dışı kenar kuşağının ot ve çalıları. */
  private outerDecor: THREE.Group | null = null;
  readonly sky = new THREE.Color();

  constructor(private readonly map: WorldMap) {
    this.palette = toColors(PALETTES.spring);

    // Zemin: karo köşelerinde yükseklik (nehir yatağı) + karo başına renk dokusu.
    this.texData = new Uint8Array(mapSize() * mapSize() * 4);
    this.texture = new THREE.DataTexture(this.texData, mapSize(), mapSize(), THREE.RGBAFormat);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.water = waterField(map);
    const surface = new ShoreSurface(map, this.water);
    const ground = new THREE.Mesh(buildGroundGeometry(surface, BED_Y), groundMaterial(this.texture, WATER_Y));
    ground.receiveShadow = true;
    ground.name = 'ground';
    this.group.add(ground);

    this.shore = new ShoreDecor(map, this.water, WATER_Y);
    const hills = buildHills(map, this.hillsMat, this.waterMat, this.shore.reedMat, (px, py) => surface.waterAttrs(px, py));
    this.outerDecor = hills.userData.decor as THREE.Group;
    this.group.add(hills);
    this.group.add(buildWaterMesh(surface, this.waterMat, WATER_Y));
    this.group.add(this.shore.group);
    this.group.add(this.buildRocks());

    // Ağaçlar: çeşit başına gövde + taç (geometriler nature-models.ts'te).
    const treeSets = (models: TreeModel[], crownMat: THREE.Material): TreeSet[] =>
      models.map((md) => {
        const set = { trunk: new THREE.InstancedMesh(md.trunk, NATURE.bark, tileCount()), crown: new THREE.InstancedMesh(md.crown, crownMat, tileCount()) };
        for (const m of [set.trunk, set.crown]) this.addInstanced(m, true);
        return set;
      });
    this.conifers = treeSets(coniferModels(), NATURE.needles);
    this.broadleaves = treeSets(broadleafModels(), NATURE.leaves);
    this.stumps = stumpModels().map((g) => this.addInstanced(new THREE.InstancedMesh(g, NATURE.stump, tileCount()), false));
    this.bushes = bushModels().map((g) => this.addInstanced(new THREE.InstancedMesh(g, NATURE.bush, 2500), true));

    // Ot tutamları ve çiçekler.
    this.tufts = new THREE.InstancedMesh(tuftGeometry(), NATURE.tuft, 9000);
    this.flowers = new THREE.InstancedMesh(flowerGeometry(), NATURE.flower, 3000);
    this.tufts.count = this.flowers.count = 0;
    this.tufts.receiveShadow = true;
    this.group.add(this.tufts, this.flowers);

    // Köprüler: su üstündeki yol karolarına döşeme, köşe, köprü başı ve ayak parçaları.
    const bm = bridgeModels();
    const cap: Record<BridgePieceId, number> = { deck: 1024, corner: 256, end: 512, pier: 512 };
    this.bridges = {} as Record<BridgePieceId, THREE.InstancedMesh>;
    for (const id of Object.keys(cap) as BridgePieceId[]) {
      const mesh = new THREE.InstancedMesh(bm[id], BRIDGE_MATERIAL, cap[id]);
      mesh.count = 0;
      mesh.castShadow = mesh.receiveShadow = true;
      this.bridges[id] = mesh;
      this.group.add(mesh);
    }

    this.group.add(this.wild.group);
    this.setSeason('spring', true);
  }

  private addInstanced(m: THREE.InstancedMesh, shadow: boolean): THREE.InstancedMesh {
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.count = 0;
    this.group.add(m);
    return m;
  }

  setDecorations(on: boolean): void {
    this.decorations = on;
    this.tufts.visible = this.flowers.visible = on;
    for (const b of this.bushes) b.visible = on;
    if (this.outerDecor) this.outerDecor.visible = on;
    this.shore.setVisible(on);
  }

  /**
   * Ağaçları, yolları ve köprüleri durumla eşler. Ucuz bir anahtarla yalnızca
   * yerleşim, orman ya da ay değiştiğinde yeniden kurulur.
   */
  sync(state: GameState): void {
    this.wild.sync(state);
    this.syncRocks(state);
    const felled = Object.keys(state.trees.felled);
    const planted = Object.keys(state.trees.planted);
    const cleared = Object.keys(state.trees.cleared ?? {});
    const key = `${state.layoutVersion}|${felled.length}|${planted.length}|${cleared.length}|${Math.floor(state.tick / TICKS_PER_MONTH)}|${state.paths?.rev ?? 0}`;
    if (key === this.syncKey) return;
    this.syncKey = key;
    const map = this.map;
    const grids = layoutGrids(state);

    // Ağaçlar ve kütükler.
    const m = new THREE.Matrix4();
    const treeMeshes = [...this.conifers, ...this.broadleaves].flatMap((t) => [t.trunk, t.crown]);
    for (const mesh of [...treeMeshes, ...this.stumps]) mesh.count = 0;
    const put = (mesh: THREE.InstancedMesh) => mesh.setMatrixAt(mesh.count++, m);
    for (let i = 0; i < tileCount(); i++) {
      const x = i % mapSize();
      const y = (i - x) / mapSize();
      const p = state.trees.planted[i];
      let size = 0;
      if (p !== undefined) {
        if (grids.occupancy[i] !== 0 || grids.road[i]) continue;
        size = 0.3 + 0.7 * Math.min(1, (state.tick - p) / SAPLING_TICKS);
      } else if (hasTree(state, map, grids, i)) size = 1;
      else {
        if (state.trees.felled[i] !== undefined && grids.occupancy[i] === 0 && !grids.road[i]) {
          this.treeMatrix(i, 1, m);
          put(pick(this.stumps, x, y));
        }
        continue;
      }
      this.treeMatrix(i, size, m);
      if (isConifer(x, y)) {
        const set = pick(this.conifers, x, y);
        put(set.trunk);
        put(set.crown);
      } else {
        const set = pick(this.broadleaves, x, y);
        put(set.trunk);
        set.crown.setColorAt(set.crown.count, CROWN_TINTS[Math.floor(tileHash(x, y, 12) * CROWN_TINTS.length)]!);
        put(set.crown);
      }
    }
    for (const t of this.broadleaves) if (t.crown.instanceColor) t.crown.instanceColor.needsUpdate = true;
    for (const mesh of [...treeMeshes, ...this.stumps]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }

    // Zemin: yollar ve kesilmiş orman.
    this.ground.fill(0);
    for (const k of felled) this.ground[Number(k)] = 2;
    // Temizlenen yer orman zemini değil, açık çimen görünür.
    for (const k of cleared) this.ground[Number(k)] = 2;
    // Patikalar (M10): sık yürünen çimen toprağa döner.
    if (state.paths) for (const i of state.paths.on) if (i < this.ground.length) this.ground[i] = 3;
    const roadSet = new Set(state.roads);
    const waterRoads: [number, number][] = [];
    for (const i of state.roads) {
      if (map.terrain[i] !== TERRAIN.water) {
        this.ground[i] = 1;
        continue;
      }
      const x = i % mapSize();
      waterRoads.push([x, (i - x) / mapSize()]);
    }
    const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < mapSize() && y < mapSize();
    const pieces = bridgePieces(
      waterRoads,
      (x, y) => inMap(x, y) && roadSet.has(tileIndex(x, y)),
      (x, y) => !inMap(x, y) || map.terrain[tileIndex(x, y)] === TERRAIN.water,
    );
    for (const mesh of Object.values(this.bridges)) mesh.count = 0;
    const pos = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const q = new THREE.Quaternion();
    const yAxis = new THREE.Vector3(0, 1, 0);
    for (const p of pieces) {
      const mesh = this.bridges[p.piece];
      if (mesh.count >= mesh.instanceMatrix.count) continue;
      pos.set(tileToWorldX(p.x), 0, tileToWorldZ(p.y));
      q.setFromAxisAngle(yAxis, p.rotY);
      mesh.setMatrixAt(mesh.count++, m.compose(pos, q, one));
    }
    for (const mesh of Object.values(this.bridges)) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    this.paintGround();

    const decoKey = `${state.layoutVersion}|${felled.length}|${cleared.length}|${state.paths?.rev ?? 0}`;
    if (decoKey !== this.decoKey) {
      this.decoKey = decoKey;
      this.placeDecorations(grids.occupancy, grids.road);
      this.shore.update(grids.occupancy, grids.road);
    }
  }

  /** Ot tutamları ve çiçekler: boş çimen karolarına, karo karmasıyla sabit yerlerde. */
  private placeDecorations(occupancy: Int32Array, road: Uint8Array): void {
    const map = this.map;
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const c = new THREE.Color();
    let nt = 0;
    let nf = 0;
    const tCap = this.tufts.instanceMatrix.count;
    const fCap = this.flowers.instanceMatrix.count;
    for (const b of this.bushes) b.count = 0;
    const forestAt = (x: number, y: number) => x >= 0 && y >= 0 && x < mapSize() && y < mapSize() && map.forest[tileIndex(x, y)] === 1;
    for (let i = 0; i < tileCount(); i++) {
      if (map.terrain[i] !== TERRAIN.grass || occupancy[i] !== 0 || road[i] || this.ground[i] === 3) continue;
      const x = i % mapSize();
      const y = (i - x) / mapSize();
      const forest = map.forest[i] === 1 && this.ground[i] !== 2;
      const h = tileHash(x, y, 21);
      const fert = map.fertility[i]! / 100;
      // Çalılar: orman kenarında ve kıyıda, ağaçsız karolarda.
      if (!forest) {
        const edge = forestAt(x - 1, y) || forestAt(x + 1, y) || forestAt(x, y - 1) || forestAt(x, y + 1);
        const shore = map.distWater[i]! <= 2;
        const hb = tileHash(x, y, 41);
        if (hb < (edge ? 0.3 : shore ? 0.12 : 0.015)) {
          const mesh = pick(this.bushes, x + 7, y);
          if (mesh.count < mesh.instanceMatrix.count) {
            const sz = 0.75 + tileHash(x, y, 42) * 0.6;
            p.set(tileToWorldX(x + 0.2 + tileHash(x, y, 43) * 0.6), 0, tileToWorldZ(y + 0.2 + tileHash(x, y, 44) * 0.6));
            q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, tileHash(x, y, 45) * 6.28);
            mesh.setMatrixAt(mesh.count++, m.compose(p, q, s.set(sz, sz * (0.8 + tileHash(x, y, 46) * 0.4), sz)));
          }
        }
      }
      if (nt < tCap && h < (forest ? 0.12 : 0.1 + fert * 0.18)) {
        for (let k = 0; k < (h < 0.04 ? 2 : 1) && nt < tCap; k++) {
          const sz = 0.7 + tileHash(x, y, 22 + k) * 0.7;
          p.set(tileToWorldX(x + 0.15 + tileHash(x, y, 23 + k) * 0.7), 0, tileToWorldZ(y + 0.15 + tileHash(x, y, 25 + k) * 0.7));
          q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, tileHash(x, y, 27 + k) * 6.28);
          s.set(sz, sz * (0.8 + tileHash(x, y, 28) * 0.5), sz);
          this.tufts.setMatrixAt(nt++, m.compose(p, q, s));
        }
      }
      const hf = tileHash(x, y, 31);
      if (!forest && nf < fCap && hf < 0.02 + fert * 0.05) {
        const col = FLOWER_COLORS[Math.floor(tileHash(x, y, 32) * FLOWER_COLORS.length)]!;
        for (let k = 0; k < 3 && nf < fCap; k++) {
          p.set(tileToWorldX(x + 0.2 + tileHash(x, y, 33 + k) * 0.6), 0.05 + tileHash(x, y, 36 + k) * 0.06, tileToWorldZ(y + 0.2 + tileHash(x, y, 39 + k) * 0.6));
          this.flowers.setMatrixAt(nf, m.compose(p, q, s.set(1, 1, 1)));
          this.flowers.setColorAt(nf++, c.setHex(col));
        }
      }
    }
    this.tufts.count = nt;
    this.flowers.count = nf;
    this.tufts.instanceMatrix.needsUpdate = this.flowers.instanceMatrix.needsUpdate = true;
    if (this.flowers.instanceColor) this.flowers.instanceColor.needsUpdate = true;
    this.tufts.computeBoundingSphere();
    this.flowers.computeBoundingSphere();
    for (const b of this.bushes) {
      b.instanceMatrix.needsUpdate = true;
      b.computeBoundingSphere();
    }
  }

  private treeMatrix(i: number, size: number, out: THREE.Matrix4): void {
    const x = i % mapSize();
    const y = (i - x) / mapSize();
    const s = (0.7 + tileHash(x, y, 3) * 0.55) * size;
    const pos = new THREE.Vector3(tileToWorldX(x + 0.25 + tileHash(x, y, 1) * 0.5), 0, tileToWorldZ(y + 0.25 + tileHash(x, y, 2) * 0.5));
    const quat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tileHash(x, y, 4) * Math.PI);
    out.compose(pos, quat, new THREE.Vector3(s, s * (0.85 + tileHash(x, y, 5) * 0.3), s));
  }

  setSeason(season: SeasonId, instant = false): void {
    if (season !== this.target) this.transitioning = true;
    this.target = season;
    // Çiçekler yalnızca ilkbahar ve yazın.
    this.flowers.visible = this.decorations && (season === 'spring' || season === 'summer');
    if (instant) {
      this.palette = toColors(PALETTES[season]);
      this.transitioning = true;
      this.update(0);
    }
  }

  /** Kar örtüsü 0..1 (renderer takvimden hesaplar). */
  setSnow(snow: number): void {
    this.snow = snow;
  }

  update(dt: number): void {
    if (Math.abs(this.snow - this.paintedSnow) > 0.02) this.paintGround();
    if (!this.transitioning) return;
    const goal = toColors(PALETTES[this.target]);
    const k = dt === 0 ? 1 : Math.min(1, dt * 0.8);
    let done = true;
    for (const key of Object.keys(goal) as (keyof SeasonPalette)[]) {
      const c = this.palette[key];
      c.lerp(goal[key], k);
      if (Math.abs(c.r - goal[key].r) + Math.abs(c.g - goal[key].g) + Math.abs(c.b - goal[key].b) > 0.004) done = false;
    }
    if (done) for (const key of Object.keys(goal) as (keyof SeasonPalette)[]) this.palette[key].copy(goal[key]);
    this.transitioning = !done;
    this.paintGround();
    SEASONAL.leaves.color.copy(this.palette.leaves);
    SEASONAL.needles.color.copy(this.palette.needles);
    SEASONAL.grass.color.copy(this.palette.grass);
    SEASONAL.tuft.color.copy(this.palette.tuft);
    NATURE.leaves.color.copy(this.palette.leaves);
    NATURE.needles.color.copy(this.palette.needles);
    NATURE.tuft.color.copy(this.palette.tuft);
    NATURE.bush.color.copy(this.palette.tuft).lerp(this.palette.leaves, 0.5);
    this.waterMat.color.copy(this.palette.water);
    this.shore.setSeason(this.target === 'winter', this.palette.leaves, this.palette.tuft);
    // Tepeler köşe renkli; mevsim tonu malzeme rengiyle çarpılır.
    const g = this.palette.grass;
    this.hillsMat.color.setRGB(clampTint(g.r / SUMMER_GRASS.r), clampTint(g.g / SUMMER_GRASS.g), clampTint(g.b / SUMMER_GRASS.b));
    this.sky.copy(this.palette.sky);
  }

  private paintGround(): void {
    const PATH_TINT = 0.5;
    const m = this.map;
    const c = new THREE.Color();
    const snow = this.snow;
    this.paintedSnow = snow;
    for (let y = 0; y < mapSize(); y++) {
      for (let x = 0; x < mapSize(); x++) {
        const i = tileIndex(x, y);
        const terrain = m.terrain[i];
        if (terrain === TERRAIN.water) c.copy(RIVERBED_SHALLOW).lerp(RIVERBED, depth01(this.water, i));
        else if (terrain === TERRAIN.rock) c.copy(ROCK);
        else if (this.ground[i] === 1) c.copy(ROAD);
        else {
          c.copy(m.forest[i] && this.ground[i] !== 2 ? this.palette.forestFloor : this.palette.grass);
          c.multiplyScalar(0.86 + (m.fertility[i]! / 100) * 0.26);
          if (m.distWater[i] === 1) c.lerp(SAND, 0.55);
          if (this.ground[i] === 3) c.lerp(ROAD, PATH_TINT);
        }
        c.multiplyScalar(0.95 + tileHash(x, y, 9) * 0.1);
        if (snow > 0 && terrain !== TERRAIN.water) {
          // Kar lekeli erir: her karonun kendi eşiği var; yollar çabuk açılır.
          const local = THREE.MathUtils.clamp(snow * 1.6 - valueNoise(x * 0.25, y * 0.25, 5) * 0.6, 0, 1) * (this.ground[i] === 1 ? 0.55 : 1);
          c.lerp(SNOW_COLOR, local);
        }
        // DataTexture'ın 0. satırı +z kenarıdır.
        const p = ((mapSize() - 1 - y) * mapSize() + x) * 4;
        c.convertLinearToSRGB();
        this.texData[p] = Math.min(255, c.r * 255);
        this.texData[p + 1] = Math.min(255, c.g * 255);
        this.texData[p + 2] = Math.min(255, c.b * 255);
        this.texData[p + 3] = 255;
      }
    }
    this.texture.needsUpdate = true;
  }

  private readonly hillsMat = lambert(0xffffff, { snow: true, groundSnow: true, vertexColors: true });

  /** Kaya örnekleri: ağ, karo dizinleri ve tam boy matrisler (kazıldıkça küçülür; M11 aşama 3). */
  private readonly rockSets: { mesh: THREE.InstancedMesh; tiles: number[]; base: THREE.Matrix4[] }[] = [];
  private rockKey = '';

  /** Binanın altındaki kayaları gizler, kazılan karoların kayasını küçültür. */
  private syncRocks(state: GameState): void {
    const dep = state.deposits ?? {};
    let total = 0;
    for (const k in dep) total += dep[k]!;
    const key = `${state.layoutVersion}|${Math.floor(total / 25)}`;
    if (key === this.rockKey) return;
    this.rockKey = key;
    const occ = layoutGrids(state).occupancy;
    const m = new THREE.Matrix4();
    const shrink = new THREE.Matrix4();
    for (const set of this.rockSets) {
      set.tiles.forEach((i, n) => {
        const per = this.map.ore[i] ? DEPOSIT.orePerTile : DEPOSIT.stonePerTile;
        const left = Math.max(0, 1 - (dep[i] ?? 0) / per);
        const k = occ[i] !== 0 || left <= 0 ? 0 : 0.35 + 0.65 * left;
        shrink.makeScale(k, k, k);
        // Ölçek karonun ortasında: taban matrisinin konumunu koruyarak küçült.
        m.copy(set.base[n]!);
        const pos = new THREE.Vector3().setFromMatrixPosition(m);
        m.setPosition(0, 0, 0).premultiply(shrink).setPosition(pos);
        set.mesh.setMatrixAt(n, m);
      });
      set.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private buildRocks(): THREE.Group {
    const g = new THREE.Group();
    const models = rockModels();
    const tiles: number[][] = models.map(() => []);
    for (let i = 0; i < this.map.terrain.length; i++) {
      if (this.map.terrain[i] !== TERRAIN.rock) continue;
      const x = i % mapSize();
      tiles[Math.floor(tileHash(x, (i - x) / mapSize(), 14) * models.length)]!.push(i);
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const c = new THREE.Color();
    models.forEach((geo, v) => {
      const list = tiles[v]!;
      if (list.length === 0) return;
      const mesh = new THREE.InstancedMesh(geo, NATURE.rock, list.length);
      const base: THREE.Matrix4[] = [];
      this.rockSets.push({ mesh, tiles: list, base });
      list.forEach((i, n) => {
        const x = i % mapSize();
        const y = (i - x) / mapSize();
        const k = 0.7 + tileHash(x, y, 7) * 0.7;
        p.set(tileToWorldX(x + 0.5), 0, tileToWorldZ(y + 0.5));
        q.setFromEuler(new THREE.Euler((tileHash(x, y, 8) - 0.5) * 0.5, tileHash(x, y, 6) * 6.28, (tileHash(x, y, 15) - 0.5) * 0.5));
        s.set(k, k * 0.8, k);
        mesh.setMatrixAt(n, m.compose(p, q, s));
        base.push(m.clone());
        // Demirli kayalar pas rengine çalar.
        mesh.setColorAt(n, this.map.ore[i] ? c.setHex(0xa48a78) : c.setScalar(0.9 + tileHash(x, y, 10) * 0.2));
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    });
    return g;
  }

  dispose(): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.waterMat.dispose();
    this.texture.dispose();
  }
}

/** Görsel tür seçimi: kıyıya ve açıklığa yakın yerlerde geniş yapraklılar artar. */
function isConifer(x: number, y: number): boolean {
  return valueNoise(x * 0.08, y * 0.08, 61) * 0.7 + tileHash(x, y, 11) * 0.3 > 0.42;
}

/** Bir ağaç çeşidinin gövde ve taç örnek ağları. */
interface TreeSet {
  trunk: THREE.InstancedMesh;
  crown: THREE.InstancedMesh;
}

/** Karo karmasıyla çeşit seçimi (aynı karo hep aynı çeşidi alır). */
function pick<T>(list: T[], x: number, y: number): T {
  return list[Math.floor(tileHash(x, y, 13) * list.length)]!;
}

function toColors(p: SeasonPalette): Record<keyof SeasonPalette, THREE.Color> {
  return {
    grass: new THREE.Color(p.grass),
    forestFloor: new THREE.Color(p.forestFloor),
    leaves: new THREE.Color(p.leaves),
    needles: new THREE.Color(p.needles),
    tuft: new THREE.Color(p.tuft),
    sky: new THREE.Color(p.sky),
    water: new THREE.Color(p.water),
  };
}
