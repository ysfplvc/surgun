import * as THREE from 'three';
import type { SeasonId } from '../data/calendar';
import { MAP_SIZE, TERRAIN } from '../data/map';
import { tileIndex, type WorldMap } from '../sim/map';
import { tileHash, tileToWorldX, tileToWorldZ } from './coords';

/**
 * Arazi görünümü: zemin dokusu (karo başına renk), su, ağaçlar ve kayalar.
 * Harita tohumdan üretildiği için bu görünüm yalnızca yeni oyun / kayıt yüklemede kurulur.
 * Binaların altındaki ağaçlar gizlenir (inşaat ağaçları temizler).
 */

interface SeasonPalette {
  grass: number;
  forestFloor: number;
  leaves: number;
  sky: number;
  water: number;
}

const PALETTES: Record<SeasonId, SeasonPalette> = {
  spring: { grass: 0x76a34c, forestFloor: 0x55803a, leaves: 0x4f8a3a, sky: 0xbfd9ea, water: 0x4a86a8 },
  summer: { grass: 0x6c973f, forestFloor: 0x4c7431, leaves: 0x3f7a2e, sky: 0xc6e0ef, water: 0x4683a6 },
  autumn: { grass: 0xa08a45, forestFloor: 0x7d6a35, leaves: 0xc0702a, sky: 0xe3cfb8, water: 0x4f7f98 },
  winter: { grass: 0xe6edf2, forestFloor: 0xd5dde4, leaves: 0x5d6f5a, sky: 0xd8e0e8, water: 0x8aaabb },
};

const SAND = new THREE.Color(0xcdb989);
const ROCK = new THREE.Color(0x8d8a84);
const RIVERBED = new THREE.Color(0x2f5d73);

export class TerrainView {
  readonly group = new THREE.Group();

  private readonly texData: Uint8Array;
  private readonly texture: THREE.DataTexture;
  private readonly leavesMat = new THREE.MeshLambertMaterial({ color: PALETTES.spring.leaves });
  private readonly waterMat = new THREE.MeshLambertMaterial({ color: PALETTES.spring.water, transparent: true, opacity: 0.82 });
  private readonly leaves: THREE.InstancedMesh;
  private readonly trunks: THREE.InstancedMesh;
  private readonly treeMatrices: { tile: number; matrix: THREE.Matrix4 }[] = [];

  private palette: Record<keyof SeasonPalette, THREE.Color>;
  private target: SeasonId = 'spring';
  private transitioning = true;
  readonly sky = new THREE.Color();

  constructor(private readonly map: WorldMap) {
    this.palette = toColors(PALETTES.spring);

    // Zemin: tek dörtgen + karo başına renk dokusu.
    this.texData = new Uint8Array(MAP_SIZE * MAP_SIZE * 4);
    this.texture = new THREE.DataTexture(this.texData, MAP_SIZE, MAP_SIZE, THREE.RGBAFormat);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const groundGeo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE);
    groundGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ map: this.texture }));
    ground.receiveShadow = true;
    ground.name = 'ground';
    this.group.add(ground);

    // Haritanın dışı: koyu bir kenar, dünya boşlukta yüzmesin.
    const skirt = new THREE.Mesh(
      new THREE.PlaneGeometry(MAP_SIZE * 4, MAP_SIZE * 4).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0x3d4a35 }),
    );
    skirt.position.y = -0.05;
    this.group.add(skirt);

    this.group.add(this.buildWater());
    this.group.add(this.buildRocks());

    // Ağaçlar.
    const leavesGeo = new THREE.ConeGeometry(0.55, 1.6, 6);
    leavesGeo.translate(0, 1.35, 0);
    const trunkGeo = new THREE.CylinderGeometry(0.1, 0.14, 0.6, 5);
    trunkGeo.translate(0, 0.3, 0);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        const i = tileIndex(x, y);
        if (!map.forest[i]) continue;
        const s = 0.7 + tileHash(x, y, 3) * 0.55;
        pos.set(tileToWorldX(x + 0.25 + tileHash(x, y, 1) * 0.5), 0, tileToWorldZ(y + 0.25 + tileHash(x, y, 2) * 0.5));
        quat.setFromAxisAngle(up, tileHash(x, y, 4) * Math.PI);
        scale.set(s, s * (0.85 + tileHash(x, y, 5) * 0.3), s);
        this.treeMatrices.push({ tile: i, matrix: new THREE.Matrix4().compose(pos, quat, scale) });
      }
    }
    this.leaves = new THREE.InstancedMesh(leavesGeo, this.leavesMat, this.treeMatrices.length);
    this.trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x6b4a2b }), this.treeMatrices.length);
    this.leaves.castShadow = this.trunks.castShadow = true;
    this.group.add(this.leaves, this.trunks);
    this.setCleared(new Int32Array(MAP_SIZE * MAP_SIZE));

    this.setSeason('spring', true);
  }

  /** Bina kaplayan karolardaki ağaçları gizler. */
  setCleared(occupancy: Int32Array): void {
    let n = 0;
    for (const t of this.treeMatrices) {
      if (occupancy[t.tile] !== 0) continue;
      this.leaves.setMatrixAt(n, t.matrix);
      this.trunks.setMatrixAt(n, t.matrix);
      n++;
    }
    this.leaves.count = this.trunks.count = n;
    this.leaves.instanceMatrix.needsUpdate = this.trunks.instanceMatrix.needsUpdate = true;
    this.leaves.computeBoundingSphere();
    this.trunks.computeBoundingSphere();
  }

  setSeason(season: SeasonId, instant = false): void {
    if (season !== this.target) this.transitioning = true;
    this.target = season;
    if (instant) {
      this.palette = toColors(PALETTES[season]);
      this.transitioning = true;
      this.update(0);
    }
  }

  update(dt: number): void {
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
    this.leavesMat.color.copy(this.palette.leaves);
    this.waterMat.color.copy(this.palette.water);
    this.sky.copy(this.palette.sky);
  }

  private paintGround(): void {
    const m = this.map;
    const c = new THREE.Color();
    const winter = this.target === 'winter';
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        const i = tileIndex(x, y);
        const terrain = m.terrain[i];
        if (terrain === TERRAIN.water) c.copy(RIVERBED);
        else if (terrain === TERRAIN.rock) c.copy(ROCK).lerp(this.palette.grass, winter ? 0.5 : 0);
        else {
          c.copy(m.forest[i] ? this.palette.forestFloor : this.palette.grass);
          if (!winter) c.multiplyScalar(0.86 + (m.fertility[i]! / 100) * 0.26);
          if (m.distWater[i] === 1) c.lerp(SAND, winter ? 0.2 : 0.55);
        }
        c.multiplyScalar(0.96 + tileHash(x, y, 9) * 0.08);
        // DataTexture'ın 0. satırı +z kenarıdır (düzlem -90° döndürüldü).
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

  private buildWater(): THREE.Mesh {
    const verts: number[] = [];
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        if (this.map.terrain[tileIndex(x, y)] !== TERRAIN.water) continue;
        const x0 = tileToWorldX(x);
        const z0 = tileToWorldZ(y);
        verts.push(x0, 0, z0, x0, 0, z0 + 1, x0 + 1, 0, z0, x0 + 1, 0, z0, x0, 0, z0 + 1, x0 + 1, 0, z0 + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.waterMat);
    mesh.position.y = 0.04;
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildRocks(): THREE.InstancedMesh {
    const tiles: number[] = [];
    for (let i = 0; i < this.map.terrain.length; i++) if (this.map.terrain[i] === TERRAIN.rock) tiles.push(i);
    const geo = new THREE.DodecahedronGeometry(0.55, 0);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0x9a968e, flatShading: true }), tiles.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    tiles.forEach((i, n) => {
      const x = i % MAP_SIZE;
      const y = (i - x) / MAP_SIZE;
      const k = 0.7 + tileHash(x, y, 7) * 0.7;
      p.set(tileToWorldX(x + 0.5), 0.15 * k, tileToWorldZ(y + 0.5));
      q.setFromEuler(new THREE.Euler(tileHash(x, y, 8) * 3, tileHash(x, y, 6) * 3, 0));
      s.set(k, k * 0.8, k);
      mesh.setMatrixAt(n, m.compose(p, q, s));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  dispose(): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const mat = o.material as THREE.Material | THREE.Material[];
        (Array.isArray(mat) ? mat : [mat]).forEach((x) => x.dispose());
      }
    });
    this.texture.dispose();
  }
}

function toColors(p: SeasonPalette): Record<keyof SeasonPalette, THREE.Color> {
  return {
    grass: new THREE.Color(p.grass),
    forestFloor: new THREE.Color(p.forestFloor),
    leaves: new THREE.Color(p.leaves),
    sky: new THREE.Color(p.sky),
    water: new THREE.Color(p.water),
  };
}

