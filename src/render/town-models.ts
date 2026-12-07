import {
  barrelProp,
  basketProp,
  benchProp,
  chopBlock,
  crateProp,
  rnd,
  sawhorse,
  shingleRoof,
  stick,
  stoneBase,
  stoneChimney,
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
import { brickChimney, doorUnitX, waterBucket } from './village-models';

/**
 * Kasaba kademesi (2. kademe) binalarının ayrıntılı modelleri (görsel geliştirme, 2026-12).
 * Görsel paketindeki çizimler referans alındı; ortak parçalar architecture.ts'ten gelir.
 * Yerel koordinat: x sağ, z ön (kameraya bakan yüzler +x ve +z), 1 birim = 1 karo, merkez (0, 0).
 */

type B = ModelBuilder;

/**
 * Kereste atölyesi (3×2, uzun kenar x boyunca): pedavra çatılı açık bıçkı sundurması,
 * içinde kütük kızağı ve dikey çerçeve testeresi; sağ yanda taş kanallı büyük ahşap çark,
 * dişli ve su oluğu; solda düzgün kereste istifleri, sağ-önde tomruk yığını, önde testere tezgâhı,
 * talaş yüklü el arabası ve kereste arabası.
 */
export function sawmill(b: B, seed: number): void {
  // Toprak/talaş atölye zemini
  b.add(GEO.box, M.foundation, [2.82, 0.02, 1.84]);
  // Talaş lekeleri (testere altında)
  b.add(GEO.cyl6, M.lumber, [0.82, 0.012, 0.56], [-0.26, 0.018, 0.08]);

  // ---------- Açık pedavra çatılı bıçkı sundurması (orta-arka) ----------
  const x0 = -0.74;
  const x1 = 0.54;
  const z0 = -0.86;
  const z1 = 0.16;
  const postH = 0.96;

  for (const px of [x0, x1]) {
    for (const pz of [z0, z1]) {
      b.add(GEO.box, M.stoneDark, [0.12, 0.08, 0.12], [px, 0, pz]);
      stick(b, M.timber, 0.08, [px, 0.06, pz], [px, postH, pz]);
    }
    // Alınlık makası
    const zm = (z0 + z1) / 2;
    stick(b, M.timber, 0.065, [px, postH - 0.03, z0], [px, postH - 0.03, z1]);
    stick(b, M.timber, 0.055, [px, postH, zm], [px, postH + 0.54, zm]);
    stick(b, M.timber, 0.045, [px, postH, zm - 0.24], [px, postH + 0.3, zm]);
    stick(b, M.timber, 0.045, [px, postH, zm + 0.24], [px, postH + 0.3, zm]);
  }
  for (const pz of [z0, z1]) {
    stick(b, M.timber, 0.07, [x0 - 0.06, postH - 0.04, pz], [x1 + 0.06, postH - 0.04, pz]);
    stick(b, M.timber, 0.045, [x0, postH - 0.24, pz], [x0 + 0.22, postH - 0.03, pz]);
    stick(b, M.timber, 0.045, [x1, postH - 0.24, pz], [x1 - 0.22, postH - 0.03, pz]);
  }
  // Alçak yan korkuluk
  stick(b, M.wood, 0.04, [x0, 0.36, z0], [x1, 0.36, z0]);

  shingleRoof(
    b,
    {
      len: x1 - x0,
      half: (z1 - z0) / 2,
      top: postH,
      rise: 0.58,
      over: 0.16,
      endOver: 0.12,
      x: (x0 + x1) / 2,
      z: (z0 + z1) / 2,
      rows: 4,
      gable: null,
    },
    seed,
  );

  // ---------- Kütük kızağı ve dikey çerçeve testeresi (sundurma altında) ----------
  const cx = -0.14;
  const cz = -0.34;
  // Kızak rayları ve ayaklar (x boyunca)
  for (const ez of [-0.14, 0.14]) {
    b.add(GEO.box, M.woodDark, [1.26, 0.06, 0.06], [cx, 0.26, cz + ez]);
    for (const ex of [-0.52, 0, 0.52]) b.add(GEO.box, M.woodDark, [0.06, 0.26, 0.06], [cx + ex, 0, cz + ez]);
  }
  // Kızak üstünde biçilen kalın tomruk ve parlak kesik ucu
  b.add(GEO.log, M.wood, [1.14, 0.26, 0.26], [cx + 0.04, 0.32, cz]);
  b.add(GEO.cyl6, M.lumber, [0.22, 0.015, 0.22], [cx - 0.53, 0.45, cz], 0, 0, Math.PI / 2);
  // Dikey testere çerçevesi ve çelik testere bıçağı
  const sx = cx - 0.22;
  for (const ez of [-0.22, 0.22]) stick(b, M.timber, 0.055, [sx, 0.18, cz + ez], [sx, 0.86, cz + ez]);
  b.add(GEO.box, M.timber, [0.06, 0.06, 0.52], [sx, 0.82, cz]);
  b.add(GEO.box, M.iron, [0.02, 0.1, 0.42], [sx, 0.54, cz]);

  // ---------- Sağ yanda (+x) taş kanallı büyük ahşap çark ve su oluğu ----------
  const wx = 0.72;
  const wz = -0.36;
  // Taş su kanalı kenarı
  b.add(GEO.box, M.stoneDark, [0.36, 0.14, 0.86], [wx, 0, wz]);
  b.add(GEO.box, M.water, [0.22, 0.02, 0.78], [wx, 0.13, wz]);
  // Büyük ahşap çark (x eksenine paralel dingil, yan yüzü +x'e bakar)
  const wy = 0.46;
  b.add(GEO.cyl, M.woodDark, [0.76, 0.14, 0.76], [wx, wy, wz], 0, 0, Math.PI / 2);
  b.add(GEO.cyl, M.wood, [0.64, 0.15, 0.64], [wx, wy, wz], 0, 0, Math.PI / 2);
  // Çark kanatçıkları (8 adet)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.add(GEO.box, M.plank, [0.16, 0.04, 0.12], [wx, wy + Math.sin(a) * 0.37, wz + Math.cos(a) * 0.37], 0, -a);
  }
  // Çark A-sehpası ve dingil
  stick(b, M.timber, 0.055, [wx + 0.14, 0, wz - 0.18], [wx + 0.14, wy + 0.04, wz]);
  stick(b, M.timber, 0.055, [wx + 0.14, 0, wz + 0.18], [wx + 0.14, wy + 0.04, wz]);
  b.add(GEO.log, M.woodDark, [0.46, 0.09, 0.09], [wx - 0.04, wy - 0.045, wz]);
  // Üst ahşap su oluğu (arkadan çarka uzanan)
  const fx = 1.06;
  const fz = -0.68;
  for (const ez of [-0.14, 0.24]) stick(b, M.woodDark, 0.05, [fx, 0, fz + ez], [fx, 0.78, fz + ez]);
  b.add(GEO.box, M.plank, [0.62, 0.08, 0.22], [fx - 0.14, 0.78, fz + 0.06], 0, 0, 0.08);
  b.add(GEO.box, M.water, [0.56, 0.02, 0.14], [fx - 0.14, 0.85, fz + 0.06], 0, 0, 0.08);

  // ---------- Solda (-x) düzgün kereste istifleri ----------
  const lumberStack = (lx: number, lz: number, layers: number, rot = 0) => {
    for (const e of [-0.26, 0.26]) b.add(GEO.box, M.woodDark, [0.06, 0.05, 0.38], [lx + e * Math.cos(rot), 0, lz - e * Math.sin(rot)], rot);
    for (let l = 0; l < layers; l++) {
      b.add(GEO.box, l % 2 ? M.lumber : M.plank, [0.76, 0.045, 0.34], [lx, 0.05 + l * 0.052, lz], rot);
    }
  };
  lumberStack(-1.08, -0.18, 5, 0.04);
  lumberStack(-1.04, 0.56, 4, -0.05);

  // ---------- Sağ-önde tomruk istifi ve ön bahçe eşyaları ----------
  woodStack(b, 0.96, 0.52, 4, 3, 0.76);
  // Tomruk istifi yan kazıkları
  for (const ex of [-0.24, 0.24]) {
    stick(b, M.woodDark, 0.045, [0.96 + ex, 0, 0.16], [0.96 + ex, 0.44, 0.16]);
    stick(b, M.woodDark, 0.045, [0.96 + ex, 0, 0.88], [0.96 + ex, 0.44, 0.88]);
  }

  sawhorse(b, -0.02, 0.62, 0.12, true);
  wheelbarrow(b, -0.5, 0.68, 0.65, M.lumber);
  basketProp(b, 0.14, 0.24, 0.18, M.lumber);
  barrelProp(b, -0.84, -0.68, 0.22);
  // Küçük kereste el arabası (ön-sağ orta)
  const hcx = 0.42;
  const hcz = 0.74;
  b.add(GEO.box, M.wood, [0.34, 0.12, 0.46], [hcx, 0.14, hcz], -0.45);
  b.add(GEO.box, M.lumber, [0.28, 0.09, 0.54], [hcx, 0.24, hcz], -0.45);
  for (const e of [-0.2, 0.2]) b.add(GEO.cyl, M.woodDark, [0.22, 0.035, 0.22], [hcx + e * Math.cos(-0.45), 0.11, hcz - e * Math.sin(-0.45)], -0.45, 0, Math.PI / 2);

  steppingStones(b, -0.34, 0.86, 3, seed + Math.round(rnd(seed, 1) * 5));
}

/**
 * Tuğla ocağı (3×2, uzun kenar x boyunca): solda taş temelli ve demir kuşaklı kubbe tuğla fırını,
 * parlayan ateş ağzı ve yüksek tuğla baca; sağda saz çatılı kurutma sundurması altında yaş tuğla rafları;
 * önde kalıplama masası, pişmiş tuğla istifleri, kil/kum yığınları, odun ve el arabaları.
 */
export function brickKiln(b: B, seed: number): void {
  b.add(GEO.box, M.foundation, [2.82, 0.02, 1.84]);

  // ---------- Solda kubbeli tuğla ocağı ve yüksek baca ----------
  const kx = -0.68;
  const kz = -0.14;
  // Taş temel halkası ve tuğla silindir + kubbe
  b.add(GEO.cyl, M.stoneDark, [1.14, 0.24, 1.14], [kx, 0, kz]);
  b.add(GEO.cyl, M.brick, [1.06, 0.44, 1.06], [kx, 0.22, kz]);
  b.add(GEO.cyl, M.iron, [1.1, 0.045, 1.1], [kx, 0.44, kz]);
  b.add(GEO.dome, M.brick, [1.06, 0.88, 1.06], [kx, 0.64, kz]);
  // Yüksek tuğla baca (kubbenin tepesinden)
  b.add(GEO.cyl6, M.brickDark, [0.46, 0.52, 0.46], [kx, 1.04, kz]);
  b.add(GEO.cyl6, M.brick, [0.36, 0.56, 0.36], [kx, 1.52, kz]);
  b.add(GEO.cyl6, M.stoneDark, [0.42, 0.09, 0.42], [kx, 2.06, kz]);
  b.add(GEO.cyl6, M.charred, [0.24, 0.02, 0.24], [kx, 2.14, kz]);
  b.addSmoke(kx, 2.25, kz);

  // Ocak ağzı (+z): tuğla kemer ve parlayan ateş
  b.add(GEO.box, M.brickDark, [0.42, 0.42, 0.16], [kx + 0.14, 0.02, kz + 0.48], 0.3);
  b.add(GEO.box, M.glow, [0.28, 0.3, 0.08], [kx + 0.16, 0.04, kz + 0.54], 0.3);
  // Ocak yanında odun, kürekler, kil ve kum öbekleri
  woodStack(b, -1.28, 0.24, 3, 2, 0.36);
  b.add(GEO.dodeca, M.clay, [0.46, 0.26, 0.42], [-1.22, 0, 0.68], 0.4);
  b.add(GEO.dodeca, M.plasterWarm, [0.38, 0.2, 0.36], [-0.82, 0, 0.78], 1.2);
  waterBucket(b, -0.44, 0.72, 0, 0.14);

  // ---------- Sağ-arkada saz çatılı tuğla kurutma sundurması ----------
  const sx0 = 0.06;
  const sx1 = 1.28;
  const sz0 = -0.84;
  const sz1 = 0.08;
  const postH = 0.88;
  for (const px of [sx0, sx1]) {
    for (const pz of [sz0, sz1]) stick(b, M.timber, 0.075, [px, 0, pz], [px, postH, pz]);
  }
  for (const pz of [sz0, sz1]) stick(b, M.timber, 0.06, [sx0 - 0.06, postH - 0.04, pz], [sx1 + 0.06, postH - 0.04, pz]);
  thatchRoof(
    b,
    {
      len: sx1 - sx0,
      half: (sz1 - sz0) / 2,
      top: postH,
      rise: 0.48,
      over: 0.16,
      endOver: 0.12,
      x: (sx0 + sx1) / 2,
      z: (sz0 + sz1) / 2,
      rows: 3,
      gable: null,
    },
    seed,
  );
  // Sundurma altında kuruyan tuğla rafları (iki sıra)
  for (const rz of [-0.62, -0.2]) {
    for (const ex of [0.22, 0.66, 1.1]) b.add(GEO.box, M.woodDark, [0.035, 0.62, 0.035], [ex, 0, rz]);
    for (const ry of [0.2, 0.4, 0.58]) {
      b.add(GEO.box, M.plank, [0.96, 0.025, 0.18], [0.66, ry, rz]);
      for (let i = 0; i < 6; i++) b.add(GEO.box, M.brick, [0.12, 0.055, 0.1], [0.28 + i * 0.15, ry + 0.025, rz]);
    }
  }

  // ---------- Ön bahçe: kalıplama masası, pişmiş tuğla istifleri ve el arabaları ----------
  // Kalıplama masası
  const tx = 0.46;
  const tz = 0.34;
  b.add(GEO.box, M.plank, [0.54, 0.04, 0.26], [tx, 0.28, tz]);
  for (const ex of [-0.22, 0.22]) for (const ez of [-0.09, 0.09]) b.add(GEO.box, M.woodDark, [0.035, 0.28, 0.035], [tx + ex, 0, tz + ez]);
  b.add(GEO.box, M.wood, [0.16, 0.06, 0.12], [tx - 0.12, 0.32, tz]);
  waterBucket(b, tx + 0.16, tz, 0.32, 0.1);

  // Palet üstünde pişmiş tuğla yığınları (ön-sağ)
  const brickPallet = (px: number, pz: number, layers: number) => {
    b.add(GEO.box, M.plank, [0.42, 0.04, 0.38], [px, 0, pz]);
    for (let l = 0; l < layers; l++) {
      b.add(GEO.box, l % 2 ? M.brick : M.brickDark, [0.34, 0.065, 0.3], [px, 0.04 + l * 0.068, pz], (l % 2) * 0.03);
    }
  };
  brickPallet(0.38, 0.74, 4);
  brickPallet(0.84, 0.72, 3);
  wheelbarrow(b, -0.06, 0.78, 0.45, M.brick);
  wheelbarrow(b, 1.24, 0.56, -0.65, M.clay);
  barrelProp(b, -0.08, -0.64, 0.22);
  steppingStones(b, -0.46, 0.88, 2, seed);
}

/**
 * Tütsühane (2×2): taş temelli ve payandalı kapalı tütsü evi, pedavra çatı ve yüksek koyu taş baca (`addSmoke`);
 * ön (+z) açık çift kapı (içinde asılı tütsülenmiş balıklar), sağ (+x) tahta sundurma altında balık kurutma askısı,
 * kesim masası, tuz fıçıları, odun yığını, kesme kütüğü ve el arabası.
 */
export function smokehouse(b: B, seed: number): void {
  const body: Body = { x: -0.26, z: -0.24, w: 1.04, d: 1.18, base: 0.18, wallH: 0.78 };
  const top = body.base + body.wallH;
  const frontZ = body.z + body.d / 2; // 0.35
  const sideX = body.x + body.w / 2; // 0.26

  stoneBase(b, body, seed);
  timberWalls(b, body, { bays: 2, sideBays: 3, wall: M.plasterWarm });
  shingleRoof(
    b,
    {
      len: body.d,
      half: body.w / 2,
      top,
      rise: 0.66,
      over: 0.18,
      endOver: 0.14,
      ridgeZ: true,
      x: body.x,
      z: body.z,
      rows: 4,
    },
    seed,
  );
  // Yüksek isli taş baca
  stoneChimney(b, body.x + 0.1, body.z - 0.18, top + 0.2, top + 1.02, seed, 0.3);

  // Ön (+z) açık çift kapı ve karanlık tütsü odası
  const dw = 0.54;
  const dh = 0.62;
  b.add(GEO.box, M.timber, [dw + 0.08, dh + 0.05, 0.05], [body.x, body.base, frontZ + 0.01]);
  b.add(GEO.box, M.charred, [dw, dh, 0.06], [body.x, body.base, frontZ + 0.02]);
  // Dışa açılmış iki kapı kanadı
  const a = 1.15;
  for (const e of [-1, 1]) {
    const cx = body.x + e * (dw / 2 + Math.cos(a) * (dw / 4));
    const cz = frontZ + 0.03 + Math.sin(a) * (dw / 4);
    b.add(GEO.box, M.door, [dw / 2, dh, 0.045], [cx, body.base, cz], -e * a);
  }
  // İçeride asılı tütsülenmiş et/balık
  for (const dx of [-0.12, 0, 0.12]) b.add(GEO.box, M.leather, [0.055, 0.22, 0.04], [body.x + dx, body.base + 0.34, frontZ + 0.04]);

  // ---------- Sağ (+x) tahta sundurma altında asılı balık/et askısı ve odunluk ----------
  const ax0 = sideX;
  const ax1 = 0.88;
  const az0 = -0.8;
  const az1 = 0.36;
  const postH = 0.74;
  for (const pz of [az0 + 0.05, -0.22, az1 - 0.05]) stick(b, M.timber, 0.06, [ax1 - 0.04, 0, pz], [ax1 - 0.04, postH, pz]);
  stick(b, M.timber, 0.05, [ax1 - 0.04, postH - 0.03, az0], [ax1 - 0.04, postH - 0.03, az1]);
  const tilt = Math.atan2(0.22, ax1 - ax0);
  const planks = 7;
  const pl = (az1 - az0 + 0.1) / planks;
  for (let i = 0; i < planks; i++) {
    b.add(GEO.box, i % 2 ? M.wood : M.plank, [ax1 - ax0 + 0.12, 0.032, pl - 0.01], [(ax0 + ax1) / 2 + 0.02, postH + 0.09, az0 - 0.05 + (i + 0.5) * pl], 0, 0, -tilt);
  }
  // Askıda sıra sıra balık ve tütsülenmiş et
  stick(b, M.wood, 0.03, [ax1 - 0.12, postH - 0.16, -0.2], [ax1 - 0.12, postH - 0.16, az1 - 0.06]);
  for (let i = 0; i < 6; i++) {
    const fz = -0.14 + i * 0.09;
    b.add(GEO.box, i % 2 ? M.fish : M.leather, [0.04, 0.22, 0.055], [ax1 - 0.12, postH - 0.4, fz]);
  }
  // Arka kısımda tütsü odunu istifi
  woodStack(b, ax0 + 0.26, -0.56, 3, 2, 0.34);

  // ---------- Ön ve yan çevre: kesim masası, balık sepetleri, tuz fıçıları, kütük, el arabası ----------
  // Kesim masası (sağ-ön)
  const mx = 0.56;
  const mz = 0.64;
  b.add(GEO.box, M.plank, [0.46, 0.04, 0.24], [mx, 0.28, mz], -0.2);
  for (const ex of [-0.18, 0.18]) for (const ez of [-0.08, 0.08]) b.add(GEO.box, M.woodDark, [0.035, 0.28, 0.035], [mx + ex, 0, mz + ez]);
  b.add(GEO.box, M.lumber, [0.18, 0.02, 0.14], [mx, 0.32, mz], -0.2);

  // Tuz fıçıları (sol-ön)
  barrelProp(b, -0.86, 0.34, 0.24);
  barrelProp(b, -0.82, 0.62, 0.22);
  b.add(GEO.cyl, M.whitewash, [0.18, 0.015, 0.18], [-0.82, 0.29, 0.62]);
  // Balık sepetleri ve sandık
  basketProp(b, -0.02, 0.78, 0.19, M.fish);
  basketProp(b, 0.22, 0.86, 0.18, M.fish);
  crateProp(b, 0.22, 0.52, 0.22, 0, 0.15);
  chopBlock(b, 0.84, -0.24, true, 0.24);
  wheelbarrow(b, 0.82, 0.22, -0.5);
  steppingStones(b, body.x, frontZ + 0.26, 3, seed);
}

/**
 * Peynirhane (2×2): beyaz badanalı ve payandalı ev, pedavra çatı, tuğla baca ve çatıda peynir tabelası;
 * ön (+z) pedavra sundurma altında bakır süt kazanı, peynir presi ve tezgâh;
 * önde çok katlı peynir olgunlaştırma rafları (sarı peynir tekerlekleri), sağda yayık ve süt güğümleri.
 */
export function cheesery(b: B, seed: number): void {
  const body: Body = { x: -0.08, z: -0.32, w: 1.24, d: 0.92, base: 0.18, wallH: 0.76 };
  const top = body.base + body.wallH;
  const frontZ = body.z + body.d / 2; // 0.14
  const sideX = body.x + body.w / 2; // 0.54

  stoneBase(b, body, seed);
  timberWalls(b, body, { bays: 3, sideBays: 2, wall: M.whitewash });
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
  brickChimney(b, body.x - 0.14, body.z - 0.26, top + 0.1, top + 0.88, seed, 0.22);

  // Çatı üstünde asılı peynir tekerleği tabelası
  const sgx = body.x - 0.18;
  const sgz = body.z + 0.26;
  stick(b, M.timber, 0.05, [sgx, top + 0.22, sgz], [sgx, top + 0.56, sgz]);
  stick(b, M.timber, 0.04, [sgx, top + 0.5, sgz - 0.06], [sgx, top + 0.5, sgz + 0.34]);
  b.add(GEO.box, M.plank, [0.24, 0.2, 0.03], [sgx, top + 0.26, sgz + 0.28]);
  b.add(GEO.cyl, M.cheese, [0.13, 0.04, 0.13], [sgx, top + 0.36, sgz + 0.28], 0, Math.PI / 2);

  // Sağ (+x) pencereli yüz, süt bankı, yayık ve fıçı
  windowUnit(b, sideX, body.base + 0.26, body.z, 'x', 1, 0.72);
  benchProp(b, sideX + 0.22, body.z - 0.16, true, false);
  // Süt kovaları (bank üstünde)
  for (const kz of [body.z - 0.28, body.z - 0.06]) {
    b.add(GEO.cyl, M.copper, [0.12, 0.14, 0.12], [sideX + 0.22, 0.245, kz]);
    b.add(GEO.cyl, M.whitewash, [0.1, 0.01, 0.1], [sideX + 0.22, 0.38, kz]);
  }
  // Tereyağı yayığı (ön-sağ)
  b.add(GEO.cyl, M.wood, [0.15, 0.28, 0.15], [sideX + 0.22, 0, body.z + 0.32]);
  stick(b, M.plank, 0.025, [sideX + 0.22, 0.26, body.z + 0.32], [sideX + 0.22, 0.54, body.z + 0.32]);
  barrelProp(b, sideX + 0.24, body.z - 0.5, 0.22);

  // ---------- Ön (+z) pedavra sundurma altında bakır kazan ve peynir presi ----------
  const sx0 = body.x - body.w / 2 - 0.06;
  const sx1 = body.x + 0.38;
  const sz0 = frontZ;
  const sz1 = 0.78;
  const postH = 0.74;
  for (const px of [sx0 + 0.05, sx1 - 0.05]) stick(b, M.timber, 0.065, [px, 0, sz1 - 0.05], [px, postH, sz1 - 0.05]);
  stick(b, M.timber, 0.06, [sx0, postH - 0.03, sz1 - 0.05], [sx1, postH - 0.03, sz1 - 0.05]);
  shingleRoof(
    b,
    {
      len: sx1 - sx0,
      half: sz1 - sz0,
      top: postH,
      rise: 0.24,
      over: 0.12,
      endOver: 0.08,
      x: (sx0 + sx1) / 2,
      z: sz0 - 0.02,
      oneSide: 1,
      rows: 3,
      gable: null,
    },
    seed + 3,
  );
  // Sundurma altında kapı (+x ucunda)
  doorUnitX(b, sx1 - 0.06, body.base, sz0 - 0.02, 0.52);

  // Peynir yapım masası, bakır kazan ve ahşap pres
  const tx = -0.36;
  const tz = sz0 + 0.34;
  b.add(GEO.box, M.plank, [0.54, 0.04, 0.26], [tx, 0.28, tz]);
  for (const ex of [-0.22, 0.22]) for (const ez of [-0.09, 0.09]) b.add(GEO.box, M.woodDark, [0.035, 0.28, 0.035], [tx + ex, 0, tz + ez]);
  // Bakır süt kazanı
  b.add(GEO.cyl, M.copper, [0.22, 0.18, 0.22], [tx - 0.1, 0.32, tz]);
  b.add(GEO.cyl, M.whitewash, [0.18, 0.015, 0.18], [tx - 0.1, 0.495, tz]);
  // Ahşap pres çerçevesi
  for (const e of [-0.14, 0.14]) stick(b, M.woodDark, 0.03, [tx - 0.1 + e, 0.32, tz], [tx - 0.1 + e, 0.62, tz]);
  stick(b, M.woodDark, 0.03, [tx - 0.26, 0.6, tz], [tx + 0.06, 0.6, tz]);
  b.add(GEO.cyl, M.cheese, [0.14, 0.08, 0.14], [tx + 0.14, 0.32, tz]);

  // ---------- Ön-sağda çok katlı peynir olgunlaştırma rafı (sarı peynir tekerlekleri) ----------
  const rx = 0.44;
  const rz = 0.62;
  for (const ex of [-0.26, 0.26]) for (const ez of [-0.1, 0.1]) b.add(GEO.box, M.woodDark, [0.035, 0.56, 0.035], [rx + ex, 0, rz + ez]);
  for (let r = 0; r < 3; r++) {
    const ry = 0.12 + r * 0.19;
    b.add(GEO.box, M.plank, [0.56, 0.025, 0.22], [rx, ry, rz]);
    for (let i = 0; i < 3; i++) {
      b.add(GEO.cyl, M.cheese, [0.14, 0.08, 0.14], [rx - 0.17 + i * 0.17, ry + 0.025, rz]);
    }
  }
  barrelProp(b, -0.82, 0.44, 0.22);
  basketProp(b, 0.02, 0.84, 0.18, M.cheese);
  steppingStones(b, -0.32, 0.84, 3, seed);
}
