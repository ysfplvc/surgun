import * as THREE from 'three';
import type { SeasonId } from '../data/calendar';
import { createRng, nextFloat } from '../sim/rng';

/**
 * M0 yer tutucu dünya görünümü: zemin, nehir, ağaçlar ve birkaç ev.
 * Henüz simülasyondan veri okumuyor; harita üretimi M2'de gelecek.
 * Amaç: izometrik kamerayı, ışığı ve mevsim renklerini denemek.
 */

export const WORLD_TILES = 64;
const HALF = WORLD_TILES / 2;

const SEASON_COLORS: Record<SeasonId, { ground: number; leaves: number; sky: number }> = {
  spring: { ground: 0x6f9a4a, leaves: 0x4f8a3a, sky: 0xbfd9ea },
  summer: { ground: 0x648f3e, leaves: 0x3f7a2e, sky: 0xc6e0ef },
  autumn: { ground: 0x9a8040, leaves: 0xc0702a, sky: 0xe3cfb8 },
  winter: { ground: 0xe4ebf1, leaves: 0x5d6f5a, sky: 0xd8e0e8 },
};

/** Nehrin x konumu (z'ye bağlı kıvrım). */
function riverX(z: number): number {
  return Math.sin(z * 0.11) * 4 - 12;
}

export class WorldView {
  readonly group = new THREE.Group();

  private readonly groundMat: THREE.MeshLambertMaterial;
  private readonly leavesMat: THREE.MeshLambertMaterial;
  private readonly currentGround = new THREE.Color();
  private readonly currentLeaves = new THREE.Color();
  private readonly currentSky = new THREE.Color();
  private targetSeason: SeasonId = 'spring';

  constructor(private readonly scene: THREE.Scene, seed: number) {
    const rng = createRng(seed ^ 0x9e3779b9);

    // Zemin: hafif renk dalgalanmalı düzlem.
    const groundGeo = new THREE.PlaneGeometry(WORLD_TILES, WORLD_TILES, WORLD_TILES, WORLD_TILES);
    groundGeo.rotateX(-Math.PI / 2);
    const colors: number[] = [];
    const pos = groundGeo.attributes.position;
    if (!pos) throw new Error('Zemin geometrisi oluşturulamadı.');
    for (let i = 0; i < pos.count; i++) {
      const shade = 0.9 + nextFloat(rng) * 0.12;
      colors.push(shade, shade, shade);
    }
    groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    this.groundMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const ground = new THREE.Mesh(groundGeo, this.groundMat);
    ground.receiveShadow = true;
    this.group.add(ground);

    // Nehir: kıvrımlı şerit.
    const riverShape: THREE.Vector3[] = [];
    for (let z = -HALF; z <= HALF; z += 2) riverShape.push(new THREE.Vector3(riverX(z), 0.03, z));
    const riverGeo = new THREE.BufferGeometry();
    const rv: number[] = [];
    const width = 2.6;
    for (let i = 0; i < riverShape.length - 1; i++) {
      const a = riverShape[i]!;
      const b = riverShape[i + 1]!;
      rv.push(a.x - width, a.y, a.z, b.x - width, b.y, b.z, a.x + width, a.y, a.z);
      rv.push(a.x + width, a.y, a.z, b.x - width, b.y, b.z, b.x + width, b.y, b.z);
    }
    riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3));
    riverGeo.computeVertexNormals();
    const river = new THREE.Mesh(riverGeo, new THREE.MeshLambertMaterial({ color: 0x4a86a8, side: THREE.DoubleSide }));
    this.group.add(river);

    // Ağaçlar: tek çizim çağrısıyla yüzlerce ağaç (InstancedMesh).
    this.leavesMat = new THREE.MeshLambertMaterial({ color: SEASON_COLORS.spring.leaves });
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2b });
    const leavesGeo = new THREE.ConeGeometry(0.8, 2.2, 7);
    leavesGeo.translate(0, 2.0, 0);
    const trunkGeo = new THREE.CylinderGeometry(0.15, 0.2, 1, 6);
    trunkGeo.translate(0, 0.5, 0);

    const treeSpots: THREE.Matrix4[] = [];
    const m = new THREE.Matrix4();
    for (let i = 0; i < 900 && treeSpots.length < 420; i++) {
      const x = (nextFloat(rng) - 0.5) * (WORLD_TILES - 2);
      const z = (nextFloat(rng) - 0.5) * (WORLD_TILES - 2);
      if (Math.abs(x - riverX(z)) < 4) continue; // nehir kıyısı boş
      if (Math.hypot(x - 4, z) < 9) continue; // köy alanı boş
      const s = 0.7 + nextFloat(rng) * 0.6;
      m.compose(
        new THREE.Vector3(x, 0, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), nextFloat(rng) * Math.PI),
        new THREE.Vector3(s, s, s),
      );
      treeSpots.push(m.clone());
    }
    const leaves = new THREE.InstancedMesh(leavesGeo, this.leavesMat, treeSpots.length);
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
    treeSpots.forEach((mat, i) => {
      leaves.setMatrixAt(i, mat);
      trunks.setMatrixAt(i, mat);
    });
    leaves.castShadow = true;
    trunks.castShadow = true;
    this.group.add(leaves, trunks);

    // Birkaç yer tutucu ev ve kamp ateşi.
    const wallMat = new THREE.MeshLambertMaterial({ color: 0xc9b48a });
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x8a4b2a });
    const housePositions: [number, number, number][] = [
      [1, -3, 0],
      [7, -3, 0],
      [1, 3, Math.PI / 2],
      [7, 3, Math.PI / 2],
    ];
    for (const [x, z, rot] of housePositions) {
      const house = new THREE.Group();
      const walls = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 1.8), wallMat);
      walls.position.y = 0.7;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.2, 4), roofMat);
      roof.position.y = 2.0;
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1, 1, 0.8);
      walls.castShadow = roof.castShadow = true;
      walls.receiveShadow = true;
      house.add(walls, roof);
      house.position.set(x, 0, z);
      house.rotation.y = rot;
      this.group.add(house);
    }
    const fire = new THREE.Mesh(
      new THREE.ConeGeometry(0.35, 0.7, 6),
      new THREE.MeshBasicMaterial({ color: 0xffa040 }),
    );
    fire.position.set(4, 0.35, 0);
    this.group.add(fire);

    scene.add(this.group);
    this.setSeason('spring', true);
  }

  /** Mevsim renklerine geçiş. `instant` değilse her karede `update` ile yumuşar. */
  setSeason(season: SeasonId, instant = false): void {
    this.targetSeason = season;
    if (instant) {
      const c = SEASON_COLORS[season];
      this.currentGround.setHex(c.ground);
      this.currentLeaves.setHex(c.leaves);
      this.currentSky.setHex(c.sky);
      this.applyColors();
    }
  }

  update(dt: number): void {
    const c = SEASON_COLORS[this.targetSeason];
    const k = Math.min(1, dt * 0.8);
    this.currentGround.lerp(new THREE.Color(c.ground), k);
    this.currentLeaves.lerp(new THREE.Color(c.leaves), k);
    this.currentSky.lerp(new THREE.Color(c.sky), k);
    this.applyColors();
  }

  private applyColors(): void {
    this.groundMat.color.copy(this.currentGround);
    this.leavesMat.color.copy(this.currentLeaves);
    this.scene.background = this.currentSky;
  }
}
