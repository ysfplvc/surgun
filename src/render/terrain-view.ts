import * as THREE from 'three';
import type { SeasonId } from '../data/calendar';
import { TICKS_PER_MONTH } from '../data/calendar';
import { SAPLING_YEARS } from '../data/economy';
import { MAP_SIZE, TERRAIN } from '../data/map';
import { yearsToTicks } from '../sim/calendar';
import { tileIndex, type WorldMap } from '../sim/map';
import { layoutGrids } from '../sim/placement';
import type { GameState } from '../sim/state';
import { hasTree } from '../sim/trees';
import { HALF_MAP, tileHash, tileToWorldX, tileToWorldZ, valueNoise } from './coords';
import { GEO, lambert, shared, SNOW_COLOR } from './kit';
import { M, SEASONAL } from './materials';
import {
  broadleafModels,
  bushModels,
  coniferModels,
  flowerGeometry,
  hillConiferGeometry,
  NATURE,
  rockModels,
  stumpModels,
  tuftGeometry,
  type TreeModel,
} from './nature-models';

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
const RIVERBED = new THREE.Color(0x3a5a52);
const ROAD = new THREE.Color(0xa08058);
const SAPLING_TICKS = yearsToTicks(SAPLING_YEARS);
const TILE_COUNT = MAP_SIZE * MAP_SIZE;
const WATER_Y = -0.14;
const BED_Y = -0.55;
const SUMMER_GRASS = new THREE.Color(PALETTES.summer.grass);
const clampTint = (v: number) => Math.min(1.35, Math.max(0.65, v));
/** Geniş yapraklıların tek tek renk çarpanı: aynı mevsimde sarıya ve kızıla çalanlar olur. */
const CROWN_TINTS = [new THREE.Color(1, 1, 1), new THREE.Color(1.0, 1.28, 0.85), new THREE.Color(0.82, 0.68, 0.66), new THREE.Color(0.92, 1.05, 0.95)];
const FLOWER_COLORS = [0xf2e6a0, 0xe8a0b8, 0xffffff, 0xb8a0e8, 0xf0c060];

/** Su yüzeyi: dalgalanan parıltı ve hafif dalga. */
function waterMaterial(): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ color: PALETTES.spring.water, transparent: true, opacity: 0.84 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.time;
    shader.uniforms.uSnow = shared.snow;
    shader.vertexShader =
      'uniform float uTime;\nvarying vec3 vWPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 wp0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
        transformed.y += sin(wp0.x * 0.9 + uTime * 1.1) * 0.02 + cos(wp0.z * 0.7 - uTime * 0.8) * 0.02;
        vWPos = wp0;`,
      );
    shader.fragmentShader =
      'uniform float uTime;\nuniform float uSnow;\nvarying vec3 vWPos;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wv = sin(vWPos.x * 1.7 + vWPos.z * 0.4 + uTime * 1.3) * sin(vWPos.z * 1.3 - vWPos.x * 0.3 - uTime * 0.9);
        float glint = smoothstep(0.62, 1.0, wv) * (1.0 - uSnow * 0.7);
        diffuseColor.rgb += vec3(0.10, 0.13, 0.14) * glint;
        diffuseColor.a = mix(diffuseColor.a, 0.95, uSnow * 0.5);`,
      );
  };
  mat.customProgramCacheKey = () => 'water';
  return mat;
}

export class TerrainView {
  readonly group = new THREE.Group();

  private readonly texData: Uint8Array;
  private readonly texture: THREE.DataTexture;
  private readonly waterMat = waterMaterial();
  /** Ağaç çeşitleri: her çeşidin gövde ve taç örnek ağları. */
  private readonly conifers: TreeSet[];
  private readonly broadleaves: TreeSet[];
  private readonly stumps: THREE.InstancedMesh[];
  private readonly bushes: THREE.InstancedMesh[];
  private readonly tufts: THREE.InstancedMesh;
  private readonly flowers: THREE.InstancedMesh;
  private readonly bridges: THREE.InstancedMesh;
  private readonly bridgePosts: THREE.InstancedMesh;
  /** Görünüm durumu: 1 = yol (karada), 2 = kesilmiş orman. */
  private readonly ground = new Uint8Array(TILE_COUNT);
  private syncKey = '';
  private decoKey = '';

  private palette: Record<keyof SeasonPalette, THREE.Color>;
  private target: SeasonId = 'spring';
  private transitioning = true;
  private snow = 0;
  private paintedSnow = -1;
  /** Süsler (ot, çiçek) gösterilsin mi (kalite ayarı). */
  private decorations = true;
  readonly sky = new THREE.Color();

  constructor(private readonly map: WorldMap) {
    this.palette = toColors(PALETTES.spring);

    // Zemin: karo köşelerinde yükseklik (nehir yatağı) + karo başına renk dokusu.
    this.texData = new Uint8Array(MAP_SIZE * MAP_SIZE * 4);
    this.texture = new THREE.DataTexture(this.texData, MAP_SIZE, MAP_SIZE, THREE.RGBAFormat);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const ground = new THREE.Mesh(this.buildGroundGeometry(), new THREE.MeshLambertMaterial({ map: this.texture }));
    ground.receiveShadow = true;
    ground.name = 'ground';
    this.group.add(ground);

    this.group.add(this.buildHills());
    this.group.add(this.buildWater());
    this.group.add(this.buildRocks());

    // Ağaçlar: çeşit başına gövde + taç (geometriler nature-models.ts'te).
    const treeSets = (models: TreeModel[], crownMat: THREE.Material): TreeSet[] =>
      models.map((md) => {
        const set = { trunk: new THREE.InstancedMesh(md.trunk, NATURE.bark, TILE_COUNT), crown: new THREE.InstancedMesh(md.crown, crownMat, TILE_COUNT) };
        for (const m of [set.trunk, set.crown]) this.addInstanced(m, true);
        return set;
      });
    this.conifers = treeSets(coniferModels(), NATURE.needles);
    this.broadleaves = treeSets(broadleafModels(), NATURE.leaves);
    this.stumps = stumpModels().map((g) => this.addInstanced(new THREE.InstancedMesh(g, NATURE.stump, TILE_COUNT), false));
    this.bushes = bushModels().map((g) => this.addInstanced(new THREE.InstancedMesh(g, NATURE.bush, 2500), true));

    // Ot tutamları ve çiçekler.
    this.tufts = new THREE.InstancedMesh(tuftGeometry(), NATURE.tuft, 9000);
    this.flowers = new THREE.InstancedMesh(flowerGeometry(), NATURE.flower, 3000);
    this.tufts.count = this.flowers.count = 0;
    this.tufts.receiveShadow = true;
    this.group.add(this.tufts, this.flowers);

    // Köprüler: su üstündeki yol karolarına tahta döşeme, korkuluk ve ayaklar.
    const deck = new THREE.BoxGeometry(1, 0.12, 1).translate(0, 0.06, 0);
    this.bridges = new THREE.InstancedMesh(deck, M.plank, 1024);
    this.bridgePosts = new THREE.InstancedMesh(GEO.cyl6.clone().scale(0.12, 0.75, 0.12).translate(0, BED_Y, 0), M.woodDark, 2048);
    this.bridges.count = this.bridgePosts.count = 0;
    this.bridges.castShadow = this.bridges.receiveShadow = true;
    this.group.add(this.bridges, this.bridgePosts);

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
  }

  /**
   * Ağaçları, yolları ve köprüleri durumla eşler. Ucuz bir anahtarla yalnızca
   * yerleşim, orman ya da ay değiştiğinde yeniden kurulur.
   */
  sync(state: GameState): void {
    const felled = Object.keys(state.trees.felled);
    const planted = Object.keys(state.trees.planted);
    const key = `${state.layoutVersion}|${felled.length}|${planted.length}|${Math.floor(state.tick / TICKS_PER_MONTH)}`;
    if (key === this.syncKey) return;
    this.syncKey = key;
    const map = this.map;
    const grids = layoutGrids(state);

    // Ağaçlar ve kütükler.
    const m = new THREE.Matrix4();
    const treeMeshes = [...this.conifers, ...this.broadleaves].flatMap((t) => [t.trunk, t.crown]);
    for (const mesh of [...treeMeshes, ...this.stumps]) mesh.count = 0;
    const put = (mesh: THREE.InstancedMesh) => mesh.setMatrixAt(mesh.count++, m);
    for (let i = 0; i < TILE_COUNT; i++) {
      const x = i % MAP_SIZE;
      const y = (i - x) / MAP_SIZE;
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
    let b = 0;
    let posts = 0;
    const pos = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const q = new THREE.Quaternion();
    for (const i of state.roads) {
      if (map.terrain[i] === TERRAIN.water) {
        if (b >= this.bridges.instanceMatrix.count) continue;
        const x = i % MAP_SIZE;
        const y = (i - x) / MAP_SIZE;
        pos.set(tileToWorldX(x + 0.5), 0, tileToWorldZ(y + 0.5));
        this.bridges.setMatrixAt(b++, m.compose(pos, q, one));
        if ((x + y) % 2 === 0 && posts + 2 <= this.bridgePosts.instanceMatrix.count) {
          for (const s of [-0.4, 0.4]) {
            pos.set(tileToWorldX(x + 0.5 + s), 0, tileToWorldZ(y + 0.5 + s));
            this.bridgePosts.setMatrixAt(posts++, m.compose(pos, q, one));
          }
        }
      } else this.ground[i] = 1;
    }
    this.bridges.count = b;
    this.bridgePosts.count = posts;
    this.bridges.instanceMatrix.needsUpdate = this.bridgePosts.instanceMatrix.needsUpdate = true;
    this.bridges.computeBoundingSphere();
    this.bridgePosts.computeBoundingSphere();
    this.paintGround();

    const decoKey = `${state.layoutVersion}|${felled.length}`;
    if (decoKey !== this.decoKey) {
      this.decoKey = decoKey;
      this.placeDecorations(grids.occupancy, grids.road);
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
    const forestAt = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP_SIZE && y < MAP_SIZE && map.forest[tileIndex(x, y)] === 1;
    for (let i = 0; i < TILE_COUNT; i++) {
      if (map.terrain[i] !== TERRAIN.grass || occupancy[i] !== 0 || road[i]) continue;
      const x = i % MAP_SIZE;
      const y = (i - x) / MAP_SIZE;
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
    const x = i % MAP_SIZE;
    const y = (i - x) / MAP_SIZE;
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
    // Tepeler köşe renkli; mevsim tonu malzeme rengiyle çarpılır.
    const g = this.palette.grass;
    this.hillsMat.color.setRGB(clampTint(g.r / SUMMER_GRASS.r), clampTint(g.g / SUMMER_GRASS.g), clampTint(g.b / SUMMER_GRASS.b));
    this.sky.copy(this.palette.sky);
  }

  private paintGround(): void {
    const m = this.map;
    const c = new THREE.Color();
    const snow = this.snow;
    this.paintedSnow = snow;
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        const i = tileIndex(x, y);
        const terrain = m.terrain[i];
        if (terrain === TERRAIN.water) c.copy(RIVERBED);
        else if (terrain === TERRAIN.rock) c.copy(ROCK);
        else if (this.ground[i] === 1) c.copy(ROAD);
        else {
          c.copy(m.forest[i] && this.ground[i] !== 2 ? this.palette.forestFloor : this.palette.grass);
          c.multiplyScalar(0.86 + (m.fertility[i]! / 100) * 0.26);
          if (m.distWater[i] === 1) c.lerp(SAND, 0.55);
        }
        c.multiplyScalar(0.95 + tileHash(x, y, 9) * 0.1);
        if (snow > 0 && terrain !== TERRAIN.water) {
          // Kar lekeli erir: her karonun kendi eşiği var; yollar çabuk açılır.
          const local = THREE.MathUtils.clamp(snow * 1.6 - valueNoise(x * 0.25, y * 0.25, 5) * 0.6, 0, 1) * (this.ground[i] === 1 ? 0.55 : 1);
          c.lerp(SNOW_COLOR, local);
        }
        // DataTexture'ın 0. satırı +z kenarıdır.
        const p = ((MAP_SIZE - 1 - y) * MAP_SIZE + x) * 4;
        c.convertLinearToSRGB();
        this.texData[p] = Math.min(255, c.r * 255);
        this.texData[p + 1] = Math.min(255, c.g * 255);
        this.texData[p + 2] = Math.min(255, c.b * 255);
        this.texData[p + 3] = 255;
      }
    }
    this.texture.needsUpdate = true;
  }

  /** Zemin ağı: karo köşelerinde yükseklik; suyun altında yatak çukurlaşır. */
  private buildGroundGeometry(): THREE.BufferGeometry {
    const geo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, MAP_SIZE, MAP_SIZE);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const water = (x: number, y: number) => {
      const cx = Math.min(MAP_SIZE - 1, Math.max(0, x));
      const cy = Math.min(MAP_SIZE - 1, Math.max(0, y));
      return this.map.terrain[tileIndex(cx, cy)] === TERRAIN.water ? 1 : 0;
    };
    for (let iy = 0; iy <= MAP_SIZE; iy++) {
      for (let ix = 0; ix <= MAP_SIZE; ix++) {
        const n = water(ix - 1, iy - 1) + water(ix, iy - 1) + water(ix - 1, iy) + water(ix, iy);
        const h = n === 4 ? BED_Y : n === 3 ? BED_Y * 0.55 : 0;
        pos.setY(iy * (MAP_SIZE + 1) + ix, h);
      }
    }
    geo.computeVertexNormals();
    return geo;
  }

  private readonly hillsMat = lambert(0xffffff, { snow: true, vertexColors: true });

  /** Vadiyi çevreleyen tepeler: haritanın dışında yükselir, nehrin geçtiği yerde açılır. */
  private buildHills(): THREE.Group {
    const g = new THREE.Group();
    const size = MAP_SIZE * 3;
    const seg = 96;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    // Nehrin harita kenarlarına çıktığı yerler (vadi orada açık kalır).
    const exits: { x: number; z: number }[] = [];
    for (const [y, dz] of [[0, -1], [MAP_SIZE - 1, 1]] as const) {
      let sum = 0;
      let n = 0;
      for (let x = 0; x < MAP_SIZE; x++) if (this.map.terrain[tileIndex(x, y)] === TERRAIN.water) (sum += x), n++;
      if (n > 0) exits.push({ x: tileToWorldX(sum / n + 0.5), z: dz });
    }
    const c = new THREE.Color();
    const low = new THREE.Color(0x6a9244);
    const high = new THREE.Color(0x4f7337);
    const rock = new THREE.Color(0x8f8b80);
    const treesAt: THREE.Vector3[] = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const edge = Math.max(Math.abs(x), Math.abs(z)) - HALF_MAP;
      let h: number;
      if (edge < 0) h = -0.4;
      else {
        const n = valueNoise(x * 0.045, z * 0.045, 51) * 0.65 + valueNoise(x * 0.12, z * 0.12, 52) * 0.35;
        h = THREE.MathUtils.smoothstep(edge, 1, 30) * (4 + n * 16);
        for (const e of exits) {
          if (Math.sign(z) === e.z && Math.abs(z) > HALF_MAP - 2) {
            const valley = THREE.MathUtils.smoothstep(Math.abs(x - e.x), 4, 16);
            h = h * valley + (valley < 1 ? -0.35 * (1 - valley) : 0);
          }
        }
      }
      pos.setY(i, h);
      if (edge > 3 && h > 1.5 && h < 13 && tileHash(Math.round(x * 3), Math.round(z * 3), 54) < 0.55) treesAt.push(new THREE.Vector3(x, h - 0.2, z));
    }
    const faceted = geo.toNonIndexed();
    faceted.computeVertexNormals();
    const col = new Float32Array(faceted.getAttribute('position').count * 3);
    const fp = faceted.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i += 3) {
      // Üçgen başına tek renk (yükseklik ortalamasından).
      const h = (fp.getY(i) + fp.getY(i + 1) + fp.getY(i + 2)) / 3;
      const t = THREE.MathUtils.clamp(h / 14, 0, 1);
      c.copy(low).lerp(high, t);
      if (h > 12) c.lerp(rock, THREE.MathUtils.clamp((h - 12) / 6, 0, 0.8));
      c.multiplyScalar(0.9 + tileHash(i, 7, 55) * 0.18);
      for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
    }
    faceted.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const hills = new THREE.Mesh(faceted, this.hillsMat);
    hills.receiveShadow = true;
    g.add(hills);

    // Tepelerdeki orman (seyrek, iğne yapraklı).
    const n = Math.min(treesAt.length, 6000);
    const trees = new THREE.InstancedMesh(hillConiferGeometry(), NATURE.needles, n);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const p = treesAt[i]!;
      const k = 1.1 + tileHash(i, 3, 56) * 0.9;
      trees.setMatrixAt(i, m.compose(p, q, s.set(k, k * (0.9 + tileHash(i, 4, 57) * 0.4), k)));
    }
    trees.castShadow = false;
    g.add(trees);

    // Vadiden çıkan nehir: harita dışına uzanan su şeridi.
    for (const e of exits) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(6, 40).rotateX(-Math.PI / 2), this.waterMat);
      strip.position.set(e.x, WATER_Y - 0.05, e.z * (HALF_MAP + 20));
      g.add(strip);
    }
    return g;
  }

  private buildWater(): THREE.Mesh {
    const verts: number[] = [];
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        if (this.map.terrain[tileIndex(x, y)] !== TERRAIN.water) continue;
        // Kıyıya taşan küçük pay: kenarda boşluk kalmasın.
        const x0 = tileToWorldX(x) - 0.08;
        const z0 = tileToWorldZ(y) - 0.08;
        const s = 1.16;
        verts.push(x0, 0, z0, x0, 0, z0 + s, x0 + s, 0, z0, x0 + s, 0, z0, x0, 0, z0 + s, x0 + s, 0, z0 + s);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.waterMat);
    mesh.position.y = WATER_Y;
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildRocks(): THREE.Group {
    const g = new THREE.Group();
    const models = rockModels();
    const tiles: number[][] = models.map(() => []);
    for (let i = 0; i < this.map.terrain.length; i++) {
      if (this.map.terrain[i] !== TERRAIN.rock) continue;
      const x = i % MAP_SIZE;
      tiles[Math.floor(tileHash(x, (i - x) / MAP_SIZE, 14) * models.length)]!.push(i);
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
      list.forEach((i, n) => {
        const x = i % MAP_SIZE;
        const y = (i - x) / MAP_SIZE;
        const k = 0.7 + tileHash(x, y, 7) * 0.7;
        p.set(tileToWorldX(x + 0.5), 0, tileToWorldZ(y + 0.5));
        q.setFromEuler(new THREE.Euler((tileHash(x, y, 8) - 0.5) * 0.5, tileHash(x, y, 6) * 6.28, (tileHash(x, y, 15) - 0.5) * 0.5));
        s.set(k, k * 0.8, k);
        mesh.setMatrixAt(n, m.compose(p, q, s));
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
