import type * as THREE from 'three';
import {
  barrelProp,
  basketProp,
  benchProp,
  rnd,
  stick,
  stoneBase,
  steppingStones,
  thatchRoof,
  timberWalls,
  windowUnit,
  woodStack,
  type Body,
} from './architecture';
import { GEO, type ModelBuilder } from './kit';
import { M } from './materials';

/**
 * Köy kademesi (1. kademe) binalarının ayrıntılı modelleri (görsel geliştirme, 2026-12).
 * Görsel paketindeki çizimler referans alındı; ortak parçalar architecture.ts'ten gelir.
 * Yerel koordinat: x sağ, z ön (kameraya bakan yüzler +x ve +z), 1 birim = 1 karo, merkez (0, 0).
 */

type B = ModelBuilder;

// ---------- Köye özgü ortak yardımcılar ----------

/** +x yüzüne bakan tahta kapı (çerçeve, tahtalar, kuşaklar ve halka). */
function doorUnitX(b: B, x: number, y: number, z: number, h = 0.56): void {
  b.add(GEO.box, M.timber, [0.05, h + 0.05, 0.38], [x + 0.01, y, z]);
  b.add(GEO.box, M.door, [0.065, h, 0.3], [x + 0.02, y, z]);
  for (const dz of [-0.075, 0, 0.075]) b.add(GEO.box, M.woodDark, [0.072, h - 0.04, 0.012], [x + 0.025, y + 0.02, z + dz]);
  b.add(GEO.box, M.woodDark, [0.078, 0.032, 0.28], [x + 0.03, y + h * 0.25, z]);
  b.add(GEO.box, M.woodDark, [0.078, 0.032, 0.28], [x + 0.03, y + h * 0.75, z]);
  b.add(GEO.box, M.iron, [0.025, 0.045, 0.035], [x + 0.065, y + h * 0.48, z - 0.09]);
}

/** Su kovası (tahta, iki demir kuşak ve su yüzü). */
function waterBucket(b: B, x: number, z: number, y = 0, s = 0.14): void {
  b.add(GEO.cyl, M.wood, [s, s * 0.9, s], [x, y, z]);
  b.add(GEO.cyl, M.iron, [s * 1.06, 0.018, s * 1.06], [x, y + s * 0.15, z]);
  b.add(GEO.cyl, M.iron, [s * 1.06, 0.018, s * 1.06], [x, y + s * 0.72, z]);
  b.add(GEO.cyl, M.water, [s * 0.86, 0.01, s * 0.86], [x, y + s * 0.82, z]);
}

/** Ağzı açık un çuvalı ve içinde tahta kepçe. */
function flourSack(b: B, x: number, z: number, s = 0.22, rot = 0): void {
  b.add(GEO.cyl, M.burlap, [s, s * 0.88, s * 0.92], [x, 0, z], rot);
  b.add(GEO.cyl, M.burlap, [s * 1.08, s * 0.22, s], [x, s * 0.68, z], rot);
  b.add(GEO.dome, M.whitewash, [s * 0.88, s * 0.32, s * 0.82], [x, s * 0.82, z], rot);
  // Tahta kepçe sapı
  stick(b, M.plank, 0.02, [x, s * 0.85, z], [x + Math.cos(rot) * 0.08, s * 1.35, z + Math.sin(rot) * 0.08]);
}

/** Tuğla baca: kaydırılmış tuğla sıraları, taş başlık ve duman noktası. */
function brickChimney(b: B, x: number, z: number, from: number, to: number, seed: number, s = 0.26): void {
  const course = 0.18;
  const n = Math.max(2, Math.round((to - from) / course));
  const ch = (to - from) / n;
  for (let i = 0; i < n; i++) {
    const jx = (rnd(seed, 40 + i) - 0.5) * 0.02;
    const jz = (rnd(seed, 60 + i) - 0.5) * 0.02;
    b.add(GEO.box, i % 2 ? M.brick : M.brickDark, [s + 0.015 - (i % 2) * 0.02, ch * 0.94, s + 0.015 - ((i + 1) % 2) * 0.02], [x + jx, from + i * ch, z + jz]);
  }
  b.add(GEO.box, M.stone, [s + 0.09, 0.065, s + 0.09], [x, to, z]);
  b.add(GEO.box, M.charred, [s * 0.55, 0.02, s * 0.55], [x, to + 0.065, z]);
  b.addSmoke(x, to + 0.16, z);
}

// ---------- Binalar ----------

/**
 * Fırın (2×2): payandalı ahşap iskelet ve katmanlı saz çatı (çatı penceresiyle),
 * ön-solda (+z) taş kaideli tuğla kubbe fırın, közlü ağız, açık demir kapak ve yüksek tuğla baca,
 * ön-sağda (+x) tahta sundurma altında ekmek tezgâhı, somunlar, sepetler, un çuvalları ve odun yığını.
 */
export function bakery(b: B, seed: number): void {
  const body: Body = { x: -0.28, z: -0.28, w: 0.96, d: 1.16, base: 0.16, wallH: 0.74 };
  const top = body.base + body.wallH;
  const wallX = body.x + body.w / 2; // +x yüzü (0.20)
  const wallZ = body.z + body.d / 2; // +z alınlığı (0.30)

  stoneBase(b, body, seed);
  timberWalls(b, body, { bays: 2, sideBays: 3, wall: rnd(seed, 1) > 0.5 ? M.plaster : M.plasterWarm });
  thatchRoof(
    b,
    {
      len: body.d,
      half: body.w / 2,
      top,
      rise: 0.68,
      over: 0.18,
      endOver: 0.13,
      ridgeZ: true,
      x: body.x,
      z: body.z,
      rows: 3,
      crossSticks: true,
    },
    seed,
  );

  // Çatı penceresi (dormer, +x eğiminde, pencere yüzü saçaktan taşar)
  const dz = -0.34;
  const dx = body.x + 0.34;
  const dy = top + 0.1;
  b.add(GEO.box, M.plaster, [0.3, 0.22, 0.28], [dx - 0.04, dy, dz]);
  b.add(GEO.box, M.timber, [0.04, 0.21, 0.23], [dx + 0.11, dy + 0.01, dz]);
  b.add(GEO.box, M.window, [0.05, 0.14, 0.15], [dx + 0.115, dy + 0.04, dz]);
  b.add(GEO.box, M.timber, [0.056, 0.14, 0.02], [dx + 0.118, dy + 0.04, dz]);
  b.add(GEO.box, M.timber, [0.056, 0.02, 0.15], [dx + 0.118, dy + 0.1, dz]);
  thatchRoof(
    b,
    {
      len: 0.34,
      half: 0.16,
      top: dy + 0.21,
      rise: 0.17,
      over: 0.06,
      endOver: 0.05,
      ridgeZ: false,
      x: dx - 0.02,
      z: dz,
      rows: 1,
      crossSticks: false,
      gable: M.plank,
    },
    seed + 9,
  );
  // Küçük sırt çaprazları (dormer boyuna uygun)
  for (const s of [-1, 1]) {
    stick(b, M.woodDark, 0.025, [dx + 0.06, dy + 0.31, dz - s * 0.09], [dx + 0.06, dy + 0.44, dz + s * 0.03]);
  }

  // +x duvarında pencere ve kapı
  windowUnit(b, wallX, body.base + 0.24, 0.08, 'x', 1, 0.72);
  doorUnitX(b, wallX, body.base, -0.26, 0.56);
  // Kapı eşiği taşı
  b.add(GEO.box, M.stone, [0.16, body.base * 0.75, 0.4], [wallX + 0.09, 0, -0.26]);

  // ---------- Taş kaide ve tuğla kubbe fırın (+z alınlığı önünde) ----------
  const ox = -0.34;
  const oz = wallZ + 0.26; // 0.56
  const hearthH = 0.34;
  // Taş kaide ve kenar taşları
  b.add(GEO.box, M.stoneDark, [0.6, hearthH, 0.56], [ox, 0, oz]);
  b.add(GEO.box, M.stone, [0.66, 0.06, 0.62], [ox, hearthH - 0.04, oz]);
  for (let i = 0; i < 4; i++) {
    const sx = ox - 0.22 + i * 0.15;
    b.add(GEO.box, i % 2 ? M.stone : M.rock, [0.13, 0.11, 0.05], [sx, 0.02, oz + 0.28]);
    b.add(GEO.box, i % 2 ? M.rock : M.stone, [0.13, 0.11, 0.05], [sx, 0.15, oz + 0.28]);
  }
  for (let i = 0; i < 3; i++) {
    const sz = oz - 0.18 + i * 0.18;
    b.add(GEO.box, i % 2 ? M.stone : M.rock, [0.05, 0.12, 0.15], [ox - 0.3, 0.02, sz]);
    b.add(GEO.box, i % 2 ? M.rock : M.stone, [0.05, 0.12, 0.15], [ox + 0.3, 0.02, sz]);
  }
  // Kaide altında odunluk nişi ve küçük kütükler
  b.add(GEO.box, M.charred, [0.24, 0.2, 0.04], [ox, 0.01, oz + 0.295]);
  b.add(GEO.box, M.stoneDark, [0.28, 0.04, 0.06], [ox, 0.21, oz + 0.29]);
  for (let i = 0; i < 3; i++) {
    b.add(GEO.log, M.wood, [0.12, 0.055, 0.055], [ox - 0.055 + i * 0.055, 0.015 + (i === 1 ? 0.045 : 0), oz + 0.275], Math.PI / 2);
  }

  // Tuğla kubbe gövdesi
  b.add(GEO.cyl, M.brickDark, [0.58, 0.06, 0.56], [ox, hearthH + 0.01, oz - 0.02]);
  b.add(GEO.cyl, M.brick, [0.55, 0.1, 0.53], [ox, hearthH + 0.06, oz - 0.02]);
  b.add(GEO.dome, M.brick, [0.55, 0.54, 0.53], [ox, hearthH + 0.15, oz - 0.02]);

  // Fırın ağzı: tuğla kemer çerçeve, parlayan iç hazne, içerdeki somunlar ve açık demir kapak
  const mouthZ = oz + 0.24;
  b.add(GEO.box, M.brickDark, [0.28, 0.21, 0.09], [ox, hearthH + 0.02, mouthZ - 0.01]);
  b.add(GEO.box, M.brick, [0.22, 0.06, 0.09], [ox, hearthH + 0.22, mouthZ - 0.01]);
  b.add(GEO.box, M.glow, [0.18, 0.16, 0.05], [ox, hearthH + 0.04, mouthZ + 0.02]);
  // Fırın içinde pişen ekmekler
  b.add(GEO.dome, M.bread, [0.09, 0.06, 0.07], [ox - 0.03, hearthH + 0.04, mouthZ + 0.04]);
  b.add(GEO.dome, M.breadDark, [0.08, 0.055, 0.065], [ox + 0.04, hearthH + 0.04, mouthZ + 0.045]);
  // Açık demir fırın kapağı (sağ kenara menteşeli)
  b.add(GEO.box, M.iron, [0.15, 0.17, 0.024], [ox + 0.16, hearthH + 0.03, mouthZ + 0.06], 0.65);
  b.add(GEO.box, M.woodDark, [0.02, 0.045, 0.03], [ox + 0.21, hearthH + 0.09, mouthZ + 0.1], 0.65);

  // Tuğla baca (kubbenin arkasından çatı üstüne)
  brickChimney(b, ox + 0.02, oz - 0.18, hearthH + 0.34, top + 0.9, seed, 0.25);

  // Duvara yaslı fırın küreği (oven peel)
  const peelX = wallX + 0.08;
  const peelZ = wallZ + 0.06;
  stick(b, M.plank, 0.024, [peelX, 0, peelZ + 0.12], [peelX + 0.01, 0.72, peelZ - 0.02]);
  b.add(GEO.box, M.plank, [0.022, 0.19, 0.14], [peelX + 0.01, 0.68, peelZ - 0.03], 0.4);

  // ---------- Ön-sağda tahta sundurma ve ekmek tezgâhı (+x yüzü) ----------
  const ax0 = wallX;
  const ax1 = 0.88;
  const az0 = -0.84;
  const az1 = -0.06;
  const postH = 0.74;
  // Sundurma direkleri, payandalar ve kiriş
  for (const pz of [az0 + 0.05, az1 - 0.05]) {
    b.add(GEO.box, M.stoneDark, [0.1, 0.06, 0.1], [ax1 - 0.04, 0, pz]);
    stick(b, M.timber, 0.065, [ax1 - 0.04, 0.05, pz], [ax1 - 0.04, postH, pz]);
    stick(b, M.timber, 0.038, [ax1 - 0.04, postH - 0.22, pz], [ax1 - 0.24, postH - 0.02, pz]);
    stick(b, M.woodDark, 0.045, [ax0, postH + 0.18, pz], [ax1 + 0.04, postH - 0.02, pz]);
  }
  stick(b, M.timber, 0.06, [ax1 - 0.04, postH - 0.03, az0 - 0.04], [ax1 - 0.04, postH - 0.03, az1 + 0.04]);

  // Sundurma tahta çatısı (eğimli tek sıra kalaslar)
  const roofW = ax1 - ax0 + 0.12;
  const roofTilt = Math.atan2(0.22, ax1 - ax0);
  const planks = 7;
  const plankLen = (az1 - az0 + 0.14) / planks;
  for (let i = 0; i < planks; i++) {
    const pz = az0 - 0.07 + (i + 0.5) * plankLen;
    const mat = i % 2 === 0 ? M.plank : M.wood;
    b.add(GEO.box, mat, [roofW, 0.035, plankLen - 0.012], [(ax0 + ax1) / 2 + 0.02, postH + 0.09, pz], 0, 0, -roofTilt);
  }

  // Ekmek satış tezgâhı (sundurma altında, dış kenara yakın)
  const cx = 0.68;
  const cz = -0.48;
  const cw = 0.28;
  const cl = 0.64;
  const ch = 0.34;
  b.add(GEO.box, M.wood, [cw - 0.03, ch - 0.03, cl - 0.03], [cx, 0, cz]);
  b.add(GEO.box, M.plank, [cw + 0.04, 0.04, cl + 0.04], [cx, ch - 0.02, cz]);
  // Köşe ayakları
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.add(GEO.box, M.woodDark, [0.045, ch, 0.045], [cx + sx * (cw / 2 - 0.02), 0, cz + sz * (cl / 2 - 0.02)]);
    }
  }
  // Arka yükseltilmiş ekmek rafı
  b.add(GEO.box, M.plank, [0.14, 0.03, 0.34], [cx - 0.08, ch + 0.13, cz - 0.12]);
  for (const sz of [-0.26, 0.02]) b.add(GEO.box, M.woodDark, [0.03, 0.14, 0.03], [cx - 0.08, ch, cz + sz]);

  // Tezgâh üstündeki ekmekler (somunlar, yuvarlak ekmekler, ekmek sepeti)
  b.add(GEO.dome, M.bread, [0.13, 0.08, 0.17], [cx + 0.02, ch + 0.02, cz + 0.08], 0.15);
  b.add(GEO.dome, M.breadDark, [0.11, 0.075, 0.11], [cx + 0.03, ch + 0.02, cz - 0.06]);
  b.add(GEO.dodeca, M.bread, [0.09, 0.07, 0.15], [cx + 0.02, ch + 0.02, cz + 0.24], 0.3);
  // Üst rafta küçük somunlar
  b.add(GEO.dome, M.breadDark, [0.09, 0.065, 0.09], [cx - 0.08, ch + 0.16, cz - 0.18]);
  b.add(GEO.dome, M.bread, [0.09, 0.065, 0.09], [cx - 0.08, ch + 0.16, cz - 0.06]);
  // Tezgâh köşesinde ekmek dolu sepet
  basketProp(b, cx + 0.01, cz - 0.23, 0.16, M.bread, ch + 0.02);

  // Tezgâh önünde tahta bank, yerde sepet ve su kovası
  benchProp(b, 0.94, cz - 0.06, true, false);
  basketProp(b, 0.84, -0.02, 0.18, M.bread);
  waterBucket(b, 0.66, 0.06, 0, 0.13);

  // ---------- Çevre eşyaları: un çuvalları, odun yığını, fıçı, basamak taşları ----------
  flourSack(b, 0.36, 0.24, 0.2, 0.3);
  flourSack(b, 0.44, 0.04, 0.18, -0.6);
  woodStack(b, -0.78, 0.56, 3, 2, 0.32);
  barrelProp(b, -0.84, 0.14, 0.24);
  steppingStones(b, ox + 0.05, oz + 0.38, 3, seed);
}
