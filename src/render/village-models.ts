import type * as THREE from 'three';
import {
  barrelProp,
  basketProp,
  benchProp,
  crateProp,
  grindstone,
  rnd,
  shingleRoof,
  stick,
  stoneBase,
  stoneChimney,
  stoneWall,
  steppingStones,
  thatchRoof,
  timberWalls,
  wheelbarrow,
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

/**
 * Demirci (2×2): açık yanlı pedavra çatılı demirhane; arkada tuğla-taş ocak, parlayan köz, körük ve
 * taş baca; ortada kütük üstünde örs, çekiç ve su fıçısı; sağda alet rafı, bileği taşı, kömür sepeti ve odunlar.
 */
export function blacksmith(b: B, seed: number): void {
  // Toprak/çakıl atölye zemini
  b.add(GEO.box, M.gravel, [1.86, 0.025, 1.86]);

  // Açık sundurma direkleri ve alçak arka taş duvarlar (-x ve -z)
  const x0 = -0.86;
  const x1 = 0.82;
  const z0 = -0.86;
  const z1 = 0.12;
  const postH = 0.96;
  stoneWall(b, x0, z0, x0, z1 - 0.1, 0.32, seed);
  stoneWall(b, x0 + 0.1, z0, x1 - 0.1, z0, 0.32, seed + 2);
  // Arka tahta perde (ocağın arkasında rüzgâr siperi)
  b.add(GEO.box, M.plank, [x1 - x0 - 0.1, 0.52, 0.04], [(x0 + x1) / 2, 0.32, z0 - 0.04]);

  for (const px of [x0, 0.04, x1]) {
    for (const pz of [z0, z1]) {
      b.add(GEO.box, M.stoneDark, [0.13, 0.12, 0.13], [px, 0, pz]);
      stick(b, M.timber, 0.08, [px, 0.1, pz], [px, postH, pz]);
    }
    stick(b, M.timber, 0.05, [px, postH - 0.24, z1], [px, postH - 0.02, z1 - 0.22]);
    stick(b, M.timber, 0.05, [px, postH - 0.24, z0], [px, postH - 0.02, z0 + 0.22]);
  }
  for (const pz of [z0, z1]) stick(b, M.timber, 0.07, [x0 - 0.06, postH - 0.04, pz], [x1 + 0.06, postH - 0.04, pz]);

  // Pedavra çatı (sırtı x boyunca, alınlıkları açık payandalı)
  shingleRoof(
    b,
    {
      len: x1 - x0,
      half: (z1 - z0) / 2,
      top: postH,
      rise: 0.62,
      over: 0.18,
      endOver: 0.12,
      x: (x0 + x1) / 2,
      z: (z0 + z1) / 2,
      rows: 4,
      gable: null,
    },
    seed,
  );
  // Açık alınlık makası (+x ve -x uçlarda)
  for (const px of [x0, x1]) {
    const zm = (z0 + z1) / 2;
    stick(b, M.timber, 0.06, [px, postH - 0.02, z0], [px, postH - 0.02, z1]);
    stick(b, M.timber, 0.055, [px, postH, zm], [px, postH + 0.58, zm]);
    stick(b, M.timber, 0.045, [px, postH, zm - 0.26], [px, postH + 0.34, zm]);
    stick(b, M.timber, 0.045, [px, postH, zm + 0.26], [px, postH + 0.34, zm]);
  }

  // ---------- Demirci ocağı (arka-sol) ve yüksek taş baca ----------
  const fx = -0.42;
  const fz = -0.12;
  // Taş kaide ve altta odunluk
  b.add(GEO.box, M.stone, [0.58, 0.36, 0.56], [fx, 0, fz]);
  b.add(GEO.box, M.stoneDark, [0.64, 0.06, 0.62], [fx, 0.34, fz]);
  b.add(GEO.box, M.charred, [0.26, 0.22, 0.04], [fx, 0.02, fz + 0.285]);
  for (let i = 0; i < 3; i++) b.add(GEO.log, M.wood, [0.14, 0.055, 0.055], [fx - 0.06 + i * 0.06, 0.02 + (i === 1 ? 0.045 : 0), fz + 0.27], Math.PI / 2);
  // Tuğla ocak davlumbazı ve parlayan köz yatağı
  b.add(GEO.box, M.brick, [0.52, 0.48, 0.46], [fx, 0.39, fz - 0.04]);
  b.add(GEO.box, M.brickDark, [0.36, 0.32, 0.06], [fx, 0.41, fz + 0.19]);
  b.add(GEO.box, M.glow, [0.28, 0.2, 0.06], [fx, 0.42, fz + 0.21]);
  b.add(GEO.dodeca, M.charred, [0.1, 0.06, 0.08], [fx - 0.06, 0.41, fz + 0.23]);
  b.add(GEO.dodeca, M.charred, [0.09, 0.06, 0.08], [fx + 0.06, 0.41, fz + 0.23]);
  // Taş baca (çatıdan taşar)
  stoneChimney(b, fx - 0.04, fz - 0.08, 0.85, postH + 0.92, seed, 0.28);

  // Körük (ocağın solunda)
  b.add(GEO.box, M.woodDark, [0.06, 0.34, 0.06], [fx - 0.34, 0, fz + 0.12]);
  b.add(GEO.box, M.plank, [0.22, 0.03, 0.3], [fx - 0.34, 0.32, fz + 0.12], 0, 0.18);
  b.add(GEO.box, M.leather, [0.18, 0.11, 0.24], [fx - 0.34, 0.35, fz + 0.12], 0, 0.12);
  b.add(GEO.box, M.plank, [0.22, 0.03, 0.3], [fx - 0.34, 0.46, fz + 0.12], 0, -0.1);
  stick(b, M.iron, 0.03, [fx - 0.3, 0.4, fz + 0.08], [fx - 0.14, 0.44, fz + 0.08]);

  // ---------- Örs, kütük, çekiç ve su fıçısı (ön-orta) ----------
  const ax = -0.06;
  const az = 0.56;
  b.add(GEO.cyl, M.woodDark, [0.34, 0.28, 0.34], [ax, 0, az]);
  b.add(GEO.cyl, M.lumber, [0.31, 0.015, 0.31], [ax, 0.28, az]);
  b.add(GEO.cyl, M.iron, [0.35, 0.025, 0.35], [ax, 0.16, az]);
  // Örs gövdesi ve boynuzu
  b.add(GEO.box, M.iron, [0.22, 0.07, 0.14], [ax, 0.29, az], 0.2);
  b.add(GEO.box, M.iron, [0.14, 0.08, 0.1], [ax, 0.36, az], 0.2);
  b.add(GEO.box, M.iron, [0.32, 0.08, 0.14], [ax, 0.43, az], 0.2);
  b.add(GEO.cone4, M.iron, [0.11, 0.16, 0.11], [ax - 0.17, 0.47, az + 0.03], 0.2, 0, Math.PI / 2);
  // Örs üstünde çekiç
  stick(b, M.wood, 0.022, [ax - 0.02, 0.52, az + 0.02], [ax + 0.14, 0.54, az - 0.06]);
  b.add(GEO.box, M.iron, [0.055, 0.05, 0.09], [ax - 0.01, 0.51, az + 0.02], 0.2);
  // Su soğutma fıçısı
  barrelProp(b, 0.24, 0.78, 0.24);
  b.add(GEO.cyl, M.water, [0.2, 0.012, 0.2], [0.24, 0.32, 0.78]);

  // ---------- Sağ yanda alet rafı, bileği taşı, kömür ve odun ----------
  // Alet rafı (A-çerçeve)
  const rx = 0.56;
  const rz = -0.28;
  for (const e of [-0.22, 0.22]) {
    stick(b, M.woodDark, 0.032, [rx + e, 0, rz - 0.1], [rx + e, 0.62, rz]);
    stick(b, M.woodDark, 0.032, [rx + e, 0, rz + 0.1], [rx + e, 0.62, rz]);
  }
  stick(b, M.wood, 0.03, [rx - 0.26, 0.54, rz], [rx + 0.26, 0.54, rz]);
  stick(b, M.wood, 0.03, [rx - 0.24, 0.28, rz], [rx + 0.24, 0.28, rz]);
  for (let i = 0; i < 3; i++) {
    const tx = rx - 0.14 + i * 0.14;
    stick(b, M.iron, 0.02, [tx, 0.3, rz + 0.02], [tx, 0.54, rz + 0.02]);
    b.add(GEO.box, M.iron, [0.06, 0.04, 0.03], [tx, 0.48, rz + 0.02]);
  }

  grindstone(b, 0.64, 0.54, -0.5);
  basketProp(b, 0.06, -0.56, 0.22, M.charred);
  woodStack(b, -0.78, 0.68, 3, 2, 0.32);
  woodStack(b, 0.78, -0.02, 2, 2, 0.28);
  steppingStones(b, -0.42, 0.72, 3, seed);
}

/**
 * Tabakhane (2×2): arka-solda açık pedavra çatılı deri işleme sundurması ve tezgâh,
 * ortada deri sıyırma kütüğü, önde iki ahşap çerçeveli tabaklama teknesi, sağda iki deri germe çerçevesi.
 */
export function tannery(b: B, seed: number): void {
  b.add(GEO.box, M.foundation, [1.86, 0.02, 1.86]);

  // Arka-sol açık sundurma
  const x0 = -0.88;
  const x1 = 0.18;
  const z0 = -0.88;
  const z1 = -0.04;
  const postH = 0.84;
  for (const px of [x0, (x0 + x1) / 2, x1]) {
    for (const pz of [z0, z1]) {
      stick(b, M.timber, 0.075, [px, 0, pz], [px, postH, pz]);
    }
    stick(b, M.timber, 0.04, [px, postH - 0.22, z1], [px, postH - 0.02, z1 - 0.2]);
  }
  for (const pz of [z0, z1]) stick(b, M.timber, 0.065, [x0 - 0.06, postH - 0.04, pz], [x1 + 0.06, postH - 0.04, pz]);
  // Alçak arka ve sol korkuluk tahtaları
  b.add(GEO.box, M.plank, [x1 - x0, 0.38, 0.04], [(x0 + x1) / 2, 0, z0 - 0.02]);
  b.add(GEO.box, M.plank, [0.04, 0.38, z1 - z0], [x0 - 0.02, 0, (z0 + z1) / 2]);

  shingleRoof(
    b,
    {
      len: x1 - x0,
      half: (z1 - z0) / 2,
      top: postH,
      rise: 0.48,
      over: 0.16,
      endOver: 0.12,
      x: (x0 + x1) / 2,
      z: (z0 + z1) / 2,
      rows: 3,
      gable: null,
    },
    seed,
  );

  // Sundurma içi: çalışma tezgâhı, deri ruloları, sandık ve fıçılar
  const tx = -0.34;
  const tz = -0.24;
  b.add(GEO.box, M.plank, [0.58, 0.045, 0.26], [tx, 0.32, tz]);
  for (const sx of [-0.24, 0.24]) for (const sz of [-0.09, 0.09]) b.add(GEO.box, M.woodDark, [0.04, 0.32, 0.04], [tx + sx, 0, tz + sz]);
  b.add(GEO.log, M.leather, [0.2, 0.07, 0.07], [tx + 0.12, 0.365, tz], Math.PI / 2);
  b.add(GEO.log, M.hide, [0.2, 0.065, 0.065], [tx + 0.2, 0.365, tz], Math.PI / 2);
  b.add(GEO.box, M.hide, [0.22, 0.02, 0.18], [tx - 0.12, 0.365, tz + 0.02]);
  crateProp(b, -0.66, -0.6, 0.28, 0, 0.1);
  barrelProp(b, 0.02, -0.64, 0.24);
  barrelProp(b, -0.78, 0.24, 0.24);
  // Asılı deriler (sundurma direğinde)
  b.add(GEO.box, M.leather, [0.03, 0.22, 0.16], [x0 - 0.03, 0.44, -0.32]);
  b.add(GEO.box, M.hide, [0.03, 0.2, 0.14], [x0 - 0.03, 0.46, -0.56]);

  // ---------- İki kare ahşap tabaklama teknesi (ön-orta ve ön-sağ) ----------
  const vat = (vx: number, vz: number, mat: THREE.Material) => {
    const s = 0.52;
    const h = 0.18;
    b.add(GEO.box, M.charred, [s - 0.06, 0.04, s - 0.06], [vx, 0.02, vz]);
    b.add(GEO.box, mat, [s - 0.1, 0.02, s - 0.1], [vx, h - 0.04, vz]);
    for (const e of [-1, 1]) {
      b.add(GEO.box, M.wood, [s, h, 0.06], [vx, 0, vz + e * (s / 2 - 0.03)]);
      b.add(GEO.box, M.wood, [0.06, h, s], [vx + e * (s / 2 - 0.03), 0, vz]);
      for (const f of [-1, 1]) b.add(GEO.box, M.woodDark, [0.075, h + 0.03, 0.075], [vx + e * (s / 2 - 0.03), 0, vz + f * (s / 2 - 0.03)]);
    }
    // Tekne kenarına asılmış deri
    b.add(GEO.box, M.hide, [0.18, 0.06, 0.14], [vx - 0.08, h - 0.01, vz - s / 2 + 0.04]);
  };
  vat(-0.08, 0.62, M.leather);
  vat(0.54, 0.34, M.soil);

  // Deri sıyırma kütüğü (eğik kütük + ayaklar)
  stick(b, M.wood, 0.11, [0.04, 0.04, 0.22], [0.24, 0.34, -0.02], GEO.cyl6);
  stick(b, M.woodDark, 0.035, [0.18, 0, -0.08], [0.22, 0.3, -0.02]);
  stick(b, M.woodDark, 0.035, [0.28, 0, 0.06], [0.22, 0.3, -0.02]);

  // ---------- Sağ-arkada iki deri germe çerçevesi ----------
  const stretchFrame = (fx: number, fz: number, rot: number, hideMat: THREE.Material) => {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const P = (lx: number, ly: number, lz: number): [number, number, number] => [fx + lx * c + lz * s, ly, fz - lx * s + lz * c];
    const fw = 0.42;
    const fh = 0.66;
    for (const e of [-1, 1]) {
      stick(b, M.woodDark, 0.035, P((e * fw) / 2, 0, 0.08), P((e * fw) / 2, fh, -0.04));
      stick(b, M.woodDark, 0.03, P((e * fw) / 2, 0, -0.18), P((e * fw) / 2, fh * 0.72, -0.02));
    }
    stick(b, M.wood, 0.032, P(-fw / 2 - 0.05, fh - 0.04, -0.03), P(fw / 2 + 0.05, fh - 0.04, -0.03));
    stick(b, M.wood, 0.032, P(-fw / 2 - 0.05, 0.1, 0.06), P(fw / 2 + 0.05, 0.1, 0.06));
    b.add(GEO.box, hideMat, [fw - 0.09, fh - 0.22, 0.025], P(0, 0.14, 0.02), rot, -0.16);
  };
  stretchFrame(0.62, -0.54, -0.55, M.hide);
  stretchFrame(0.8, -0.14, -0.55, M.leather);

  // Palet üstünde katlı deriler, el arabası, kova ve basamak taşları
  b.add(GEO.box, M.plank, [0.34, 0.04, 0.3], [-0.56, 0, 0.62]);
  for (let i = 0; i < 3; i++) b.add(GEO.box, i % 2 ? M.hide : M.leather, [0.28, 0.045, 0.24], [-0.56, 0.04 + i * 0.045, 0.62], (i - 1) * 0.06);
  wheelbarrow(b, -0.78, 0.68, 0.75);
  waterBucket(b, -0.34, 0.42, 0, 0.13);
  steppingStones(b, 0.5, 0.78, 3, seed);
}

/**
 * Terzi (2×2): taş temelli ve payandalı atölye evi, pedavra çatı ve taş baca;
 * ön-solda (+z) pedavra sundurma altında giysi askısı, kesim masası ve manken;
 * ön-sağda (+x) kapı, pancurlu pencere, asılı tabela, kumaş sandığı ve renkli iplik askısı.
 */
export function tailor(b: B, seed: number): void {
  const body: Body = { x: -0.1, z: -0.34, w: 1.24, d: 0.92, base: 0.16, wallH: 0.78 };
  const top = body.base + body.wallH;
  const frontZ = body.z + body.d / 2; // 0.12
  const sideX = body.x + body.w / 2; // 0.52

  stoneBase(b, body, seed);
  timberWalls(b, body, { bays: 3, sideBays: 2, wall: rnd(seed, 1) > 0.5 ? M.plaster : M.plasterWarm });
  shingleRoof(
    b,
    {
      len: body.w,
      half: body.d / 2,
      top,
      rise: 0.64,
      over: 0.18,
      endOver: 0.14,
      x: body.x,
      z: body.z,
      rows: 4,
    },
    seed,
  );
  stoneChimney(b, body.x - 0.2, body.z - 0.24, 0.2, top + 0.86, seed, 0.24);

  // +x alınlık yüzünde kapı, pencere ve asılı terzi tabelası
  doorUnitX(b, sideX, body.base, body.z + 0.14, 0.56);
  b.add(GEO.box, M.stone, [0.18, body.base * 0.65, 0.4], [sideX + 0.1, 0, body.z + 0.14]);
  windowUnit(b, sideX, body.base + 0.26, body.z - 0.24, 'x', 1, 0.72);
  // Alınlıkta asılı tabela
  stick(b, M.woodDark, 0.035, [sideX, top + 0.18, body.z + 0.04], [sideX + 0.24, top + 0.18, body.z + 0.04]);
  b.add(GEO.box, M.plank, [0.03, 0.2, 0.2], [sideX + 0.18, top - 0.04, body.z + 0.04]);
  b.add(GEO.box, M.iron, [0.04, 0.1, 0.025], [sideX + 0.18, top + 0.01, body.z + 0.04], 0, 0.5);
  b.add(GEO.box, M.iron, [0.04, 0.1, 0.025], [sideX + 0.18, top + 0.01, body.z + 0.04], 0, -0.5);

  // +z duvarında pencere
  windowUnit(b, body.x + 0.24, body.base + 0.26, frontZ, 'z', 1, 0.72);

  // ---------- Ön-solda (+z) pedavra çatılı açık atölye sundurması ----------
  const sx0 = body.x - body.w / 2 - 0.08; // -0.80
  const sx1 = body.x + 0.44; // 0.34
  const sz0 = frontZ;
  const sz1 = 0.88;
  const deckY = 0.1;
  const postH = 0.66;
  // Tahta veranda zemini
  b.add(GEO.box, M.stoneDark, [sx1 - sx0 + 0.04, deckY, sz1 - sz0], [(sx0 + sx1) / 2, 0, (sz0 + sz1) / 2]);
  b.add(GEO.box, M.plank, [sx1 - sx0 + 0.06, 0.035, sz1 - sz0 + 0.04], [(sx0 + sx1) / 2, deckY, (sz0 + sz1) / 2]);
  for (const px of [sx0 + 0.05, sx1 - 0.05]) {
    stick(b, M.timber, 0.065, [px, deckY, sz1 - 0.05], [px, deckY + postH, sz1 - 0.05]);
    stick(b, M.timber, 0.035, [px, deckY + postH - 0.2, sz1 - 0.05], [px, deckY + postH - 0.02, sz1 - 0.24]);
  }
  stick(b, M.timber, 0.06, [sx0, deckY + postH - 0.03, sz1 - 0.05], [sx1, deckY + postH - 0.03, sz1 - 0.05]);
  shingleRoof(
    b,
    {
      len: sx1 - sx0,
      half: sz1 - sz0,
      top: deckY + postH,
      rise: 0.24,
      over: 0.14,
      endOver: 0.08,
      x: (sx0 + sx1) / 2,
      z: sz0 - 0.02,
      oneSide: 1,
      rows: 3,
      gable: null,
    },
    seed + 7,
  );

  // Giysi askısı (solda, renkli tunikler)
  const rx = sx0 + 0.22;
  const rz = sz0 + 0.38;
  for (const dz of [-0.24, 0.24]) stick(b, M.woodDark, 0.03, [rx, deckY + 0.03, rz + dz], [rx, deckY + 0.54, rz + dz]);
  stick(b, M.wood, 0.028, [rx, deckY + 0.52, rz - 0.28], [rx, deckY + 0.52, rz + 0.28]);
  const tunics = [M.canvasRed, M.cheese, M.vegGreen, M.canvasBlue];
  for (let i = 0; i < tunics.length; i++) {
    b.add(GEO.box, tunics[i]!, [0.09, 0.28, 0.075], [rx, deckY + 0.22, rz - 0.15 + i * 0.1]);
  }

  // Kesim masası ve katlı kumaşlar (ortada)
  const tx = -0.14;
  const tz = sz0 + 0.44;
  b.add(GEO.box, M.plank, [0.46, 0.04, 0.24], [tx, deckY + 0.28, tz]);
  for (const ex of [-0.19, 0.19]) for (const ez of [-0.08, 0.08]) b.add(GEO.box, M.woodDark, [0.035, 0.28, 0.035], [tx + ex, deckY + 0.03, tz + ez]);
  b.add(GEO.box, M.canvasBlue, [0.15, 0.04, 0.14], [tx - 0.12, deckY + 0.32, tz]);
  b.add(GEO.box, M.canvasRed, [0.13, 0.035, 0.12], [tx - 0.12, deckY + 0.36, tz]);
  b.add(GEO.box, M.canvas, [0.16, 0.02, 0.22], [tx + 0.1, deckY + 0.32, tz + 0.02]);

  // Terzi mankeni (sağ köşede)
  const mx = sx1 - 0.14;
  const mz = sz0 + 0.44;
  b.add(GEO.cyl6, M.woodDark, [0.12, 0.025, 0.12], [mx, deckY + 0.03, mz]);
  stick(b, M.woodDark, 0.025, [mx, deckY + 0.04, mz], [mx, deckY + 0.54, mz]);
  b.add(GEO.cyl6, M.burlap, [0.13, 0.24, 0.1], [mx, deckY + 0.26, mz]);

  // ---------- Sağ (+x) ve ön çevre eşyaları ----------
  // Kumaş sandığı (+x duvarı önünde)
  b.add(GEO.box, M.woodDark, [0.22, 0.18, 0.3], [sideX + 0.16, 0, body.z - 0.26]);
  b.add(GEO.box, M.canvasRed, [0.16, 0.05, 0.12], [sideX + 0.16, 0.17, body.z - 0.2]);
  b.add(GEO.box, M.canvasBlue, [0.16, 0.05, 0.12], [sideX + 0.16, 0.17, body.z - 0.32]);
  // Renkli iplik askısı (sağda)
  const yx = 0.86;
  const yz = -0.34;
  stick(b, M.woodDark, 0.035, [yx, 0, yz], [yx, 0.58, yz]);
  b.add(GEO.box, M.woodDark, [0.16, 0.03, 0.16], [yx, 0, yz]);
  for (const yy of [0.3, 0.5]) {
    stick(b, M.wood, 0.025, [yx, yy, yz - 0.18], [yx, yy, yz + 0.18]);
    b.add(GEO.cyl6, M.canvasRed, [0.05, 0.14, 0.05], [yx, yy - 0.12, yz - 0.1]);
    b.add(GEO.cyl6, M.cheese, [0.05, 0.14, 0.05], [yx, yy - 0.12, yz + 0.1]);
  }
  basketProp(b, 0.52, 0.56, 0.2, M.canvasBlue);
  basketProp(b, -0.84, 0.68, 0.18, M.canvasRed);
  barrelProp(b, -0.88, 0.36, 0.22);
  steppingStones(b, 0.72, 0.24, 3, seed);
}

/**
 * Dokumacı (2×2): açık yanlı pedavra çatılı dokuma pavyonu; ortada büyük ahşap dokuma tezgâhı ve
 * çizgili kumaş, solda çıkrık ve yün sepeti, sağda renkli kumaş rafları ve masa, üst kirişlerde boyalı iplikler.
 */
export function weaver(b: B, seed: number): void {
  b.add(GEO.box, M.foundation, [1.86, 0.02, 1.86]);

  // Açık pavyon iskeleti
  const x0 = -0.82;
  const x1 = 0.82;
  const z0 = -0.82;
  const z1 = 0.56;
  const postH = 0.88;
  // Arka alçak duvarlar
  b.add(GEO.box, M.plank, [x1 - x0, 0.42, 0.04], [(x0 + x1) / 2, 0, z0 - 0.02]);
  b.add(GEO.box, M.plank, [0.04, 0.42, z1 - z0 - 0.4], [x0 - 0.02, 0, z0 + (z1 - z0 - 0.4) / 2]);

  for (const px of [x0, 0.18, x1]) {
    for (const pz of [z0, z1]) {
      stick(b, M.timber, 0.075, [px, 0, pz], [px, postH, pz]);
    }
    stick(b, M.timber, 0.04, [px, postH - 0.22, z1], [px, postH - 0.02, z1 - 0.2]);
  }
  for (const pz of [z0, z1]) stick(b, M.timber, 0.065, [x0 - 0.06, postH - 0.04, pz], [x1 + 0.06, postH - 0.04, pz]);

  shingleRoof(
    b,
    {
      len: x1 - x0,
      half: (z1 - z0) / 2,
      top: postH,
      rise: 0.56,
      over: 0.16,
      endOver: 0.12,
      x: (x0 + x1) / 2,
      z: (z0 + z1) / 2,
      rows: 4,
      gable: null,
    },
    seed,
  );
  // Açık alınlık makası
  for (const px of [x0, x1]) {
    const zm = (z0 + z1) / 2;
    stick(b, M.timber, 0.055, [px, postH - 0.02, z0], [px, postH - 0.02, z1]);
    stick(b, M.timber, 0.05, [px, postH, zm], [px, postH + 0.52, zm]);
  }

  // ---------- Büyük ahşap dokuma tezgâhı (ortada) ----------
  const lx = -0.1;
  const lz = -0.06;
  const lw = 0.62;
  const ld = 0.52;
  const lh = 0.68;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.add(GEO.box, M.woodDark, [0.05, lh, 0.05], [lx + sx * (lw / 2), 0, lz + sz * (ld / 2)]);
    }
    stick(b, M.wood, 0.04, [lx + sx * (lw / 2), 0.3, lz - ld / 2], [lx + sx * (lw / 2), 0.3, lz + ld / 2]);
    stick(b, M.wood, 0.04, [lx + sx * (lw / 2), lh - 0.04, lz - ld / 2], [lx + sx * (lw / 2), lh - 0.04, lz + ld / 2]);
  }
  // Üst kiriş, çözgü ipleri ve dokunmakta olan çizgili kumaş
  stick(b, M.wood, 0.045, [lx - lw / 2 - 0.04, lh - 0.04, lz], [lx + lw / 2 + 0.04, lh - 0.04, lz]);
  b.add(GEO.box, M.wool, [lw - 0.1, 0.34, 0.02], [lx, 0.32, lz - 0.04]);
  b.add(GEO.box, M.canvasBlue, [lw - 0.1, 0.03, 0.24], [lx, 0.31, lz + 0.1]);
  b.add(GEO.box, M.canvasRed, [lw - 0.1, 0.034, 0.06], [lx, 0.312, lz + 0.12]);
  b.add(GEO.box, M.cheese, [lw - 0.1, 0.034, 0.04], [lx, 0.312, lz + 0.04]);
  // Dokumacı bankı (tezgâh önünde)
  benchProp(b, lx, lz + ld / 2 + 0.14, false, false);

  // ---------- Sağda renkli kumaş rafı ve çalışma masası ----------
  const sx = 0.56;
  const sz = -0.44;
  for (const ex of [-0.18, 0.18]) for (const ez of [-0.1, 0.1]) b.add(GEO.box, M.woodDark, [0.035, 0.62, 0.035], [sx + ex, 0, sz + ez]);
  const bolts = [M.canvasBlue, M.canvasRed, M.cheese, M.wool];
  for (let r = 0; r < 3; r++) {
    const ry = 0.14 + r * 0.2;
    b.add(GEO.box, M.plank, [0.4, 0.025, 0.22], [sx, ry, sz]);
    b.add(GEO.log, bolts[r % bolts.length]!, [0.16, 0.08, 0.08], [sx - 0.09, ry + 0.025, sz], Math.PI / 2);
    b.add(GEO.log, bolts[(r + 1) % bolts.length]!, [0.16, 0.08, 0.08], [sx + 0.09, ry + 0.025, sz], Math.PI / 2);
  }
  // Sağ-önde küçük masa ve iplik yumağı
  b.add(GEO.box, M.plank, [0.34, 0.035, 0.22], [0.56, 0.26, 0.24]);
  for (const ex of [-0.14, 0.14]) for (const ez of [-0.08, 0.08]) b.add(GEO.box, M.woodDark, [0.03, 0.26, 0.03], [0.56 + ex, 0, 0.24 + ez]);
  b.add(GEO.dodeca, M.canvasRed, [0.1, 0.09, 0.1], [0.5, 0.295, 0.24]);

  // ---------- Solda çıkrık (spinning wheel) ve yün sepetleri ----------
  const wx = -0.62;
  const wz = 0.22;
  b.add(GEO.box, M.wood, [0.28, 0.035, 0.12], [wx, 0.18, wz], 0.3);
  for (const ex of [-0.1, 0.1]) b.add(GEO.box, M.woodDark, [0.03, 0.18, 0.03], [wx + ex, 0, wz]);
  b.add(GEO.cyl, M.woodDark, [0.28, 0.035, 0.28], [wx - 0.06, 0.34, wz], 0.3, Math.PI / 2);
  stick(b, M.woodDark, 0.022, [wx + 0.09, 0.2, wz], [wx + 0.11, 0.44, wz]);
  b.add(GEO.dodeca, M.wool, [0.08, 0.12, 0.08], [wx + 0.11, 0.34, wz]);

  // Kirişlerden sarkan boyalı iplik çileleri
  const skeins: [number, number, THREE.Material][] = [
    [-0.64, -0.34, M.canvasBlue],
    [-0.5, -0.34, M.canvasRed],
    [0.12, -0.62, M.cheese],
    [0.26, -0.62, M.canvasBlue],
  ];
  for (const [kx, kz, km] of skeins) b.add(GEO.cyl6, km, [0.06, 0.2, 0.06], [kx, postH - 0.26, kz]);

  // Boya tekneleri, yün sepetleri ve basamak taşları
  barrelProp(b, -0.58, -0.58, 0.22);
  b.add(GEO.cyl, M.canvasRed, [0.18, 0.01, 0.18], [-0.58, 0.29, -0.58]);
  basketProp(b, -0.82, 0.68, 0.2, M.wool);
  basketProp(b, 0.36, 0.72, 0.2, M.wool);
  basketProp(b, -0.26, 0.78, 0.18, M.canvasRed);
  steppingStones(b, 0.04, 0.76, 3, seed);
}
