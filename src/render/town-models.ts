import {
  barrelProp,
  basketProp,
  rnd,
  sawhorse,
  shingleRoof,
  stick,
  steppingStones,
  wheelbarrow,
  woodStack,
} from './architecture';
import { GEO, type ModelBuilder } from './kit';
import { M } from './materials';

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
