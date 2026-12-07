import * as THREE from 'three';
import { TERRAIN } from '../data/map';
import { mapSize, tileIndex, type WorldMap } from '../sim/map';
import { tileHash, tileToWorldX, valueNoise } from './coords';
import { hillConiferGeometry, NATURE, rockModels } from './nature-models';
import { riverStrip } from './water-view';

/**
 * Vadiyi çevreleyen tepeler ve dağlar (yalnızca görsel; oynanan harita düzdür).
 *
 * Haritanın kenarından dışarı doğru iki katman yükselir:
 * - Etekler (kenardan ~20 birim): yumuşak, otlu, öbek öbek iğne yapraklı ormanlı.
 * - Dağlar (~15–60 birim dışarıda başlar): sırtlı gürültüyle keskin tepeler; dik yamaçlar
 *   ve ağaç sınırının üstü kaya, zirveler kar. Büyük ölçekli gürültü dağ kütlesini
 *   yer yer alçaltır, böylece düz bir duvar değil sıra sıra dağlar görünür.
 * Nehrin harita kenarından çıktığı yerde dağlar arasında bir boğaz açılır.
 * Uzak dağların pusu sahnedeki sisten gelir.
 *
 * Arazi iki ağdır: otlu kısım mevsimle boyanan `grass` malzemesiyle (köşe rengi yaz tonuna
 * göredir), kaya ve kar kısmı mevsimle boyanmayan `NATURE.rock` ile.
 */

/** Harita kenarından dışarıya arazinin uzandığı mesafe (sisin içinde biter). */
const MARGIN = 260;
/** Bu mesafeye kadar hücreler ince; ötesinde dışa doğru büyür (uzak dağlar kaba). */
const FINE_MARGIN = 55;
/** Izgara hücresi (birim). Küçüldükçe sırtlar keskinleşir, üçgen sayısı artar. */
const CELL = 2.6;
/** Ağaç sınırı ve kar çizgisi (yükseklik; gürültüyle dalgalanır). */
const TREE_LINE = 14;
const SNOW_LINE = 31;
/** Tepelerdeki en çok ağaç ve kaya sayısı. */
const MAX_TREES = 4500;
const MAX_ROCKS = 360;

const GRASS_LOW = new THREE.Color(0x6a9244);
const GRASS_HIGH = new THREE.Color(0x587d3b);
const FOREST_FLOOR = new THREE.Color(0x4c6c34);
const ALPINE = new THREE.Color(0x8a9a62);
const ROCK_LIGHT = new THREE.Color(0x8c887d);
const ROCK_DARK = new THREE.Color(0x5e5a52);
const SNOW = new THREE.Color(0xeef1f4);

interface Exit {
  x: number;
  /** Kenar: -1 = üst (-z), 1 = alt (+z). */
  z: number;
  w: number;
}

/** Nehrin üst ve alt kenardan çıktığı yerler. */
function riverExits(map: WorldMap): Exit[] {
  const S = mapSize();
  const exits: Exit[] = [];
  for (const [y, dz] of [[0, -1], [S - 1, 1]] as const) {
    let sum = 0;
    let n = 0;
    for (let x = 0; x < S; x++) if (map.terrain[tileIndex(x, y)] === TERRAIN.water) (sum += x), n++;
    if (n > 0) exits.push({ x: tileToWorldX(sum / n + 0.5), z: dz, w: n + 1 });
  }
  return exits;
}

const ridge = (v: number) => {
  const r = 1 - Math.abs(2 * v - 1);
  return r * r;
};

/** Harita kenarına yuvarlatılmış kare uzaklığı (köşeler yumuşak). */
function edgeDistance(x: number, z: number, half: number): number {
  const ax = Math.abs(x);
  const az = Math.abs(z);
  return Math.pow(Math.pow(ax, 8) + Math.pow(az, 8), 1 / 8) - half;
}

function heightAt(x: number, z: number, half: number, exits: Exit[]): number {
  const d = edgeDistance(x, z, half);
  if (d < 0) return -0.4;
  const foot = THREE.MathUtils.smoothstep(d, 0, 18) * (2.5 + valueNoise(x * 0.05, z * 0.05, 51) * 6 + valueNoise(x * 0.14, z * 0.14, 52) * 2);
  const ridged = ridge(valueNoise(x * 0.022, z * 0.022, 61)) * 0.7 + ridge(valueNoise(x * 0.055, z * 0.055, 62)) * 0.3;
  const mass = 0.4 + valueNoise(x * 0.012, z * 0.012, 63) * 0.85;
  // Dağlar kenardan uzakta başlar: kameraya bakan yakadaki dağ vadiyi örtmesin.
  const mount = THREE.MathUtils.smoothstep(d, 14, 62) * (6 + ridged * 36) * mass;
  let h = foot + mount;
  for (const e of exits) {
    if (Math.sign(z) !== e.z || Math.abs(z) < half - 2) continue;
    // Boğaz: dışarı gittikçe genişleyen vadi; tabanı su seviyesinin altında.
    const out = Math.max(0, Math.abs(z) - half);
    const valley = THREE.MathUtils.smoothstep(Math.abs(x - e.x), 3 + e.w * 0.5 + out * 0.06, 12 + e.w + out * 0.3);
    h = h * valley - 0.35 * (1 - valley);
  }
  return h;
}

/** Tepeler, dağlar, ormanları, kayaları ve haritadan çıkan nehir. */
export function buildHills(map: WorldMap, grassMat: THREE.Material, waterMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const half = mapSize() / 2;
  const exits = riverExits(map);

  // Izgara koordinatları: yakında ince (CELL), FINE_MARGIN'den sonra dışa doğru büyüyen hücreler.
  const coords: number[] = [0];
  for (let x = 0; x < half + MARGIN; ) {
    const out = Math.max(0, x - half - FINE_MARGIN);
    x += CELL * (1 + out / 30);
    coords.push(x);
  }
  const axis = [...coords.slice(1).reverse().map((v) => -v), ...coords];
  const seg = axis.length - 1;
  const gx = (i: number) => axis[i]!;

  // Yükseklik ızgarası.
  const W = seg + 1;
  const H = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) H[j * W + i] = heightAt(gx(i), gx(j), half, exits);
  const sample = (x: number, z: number) => heightAt(x, z, half, exits);
  const extent = half + FINE_MARGIN;

  // Üçgenler: otlu ve kayalı/karlı iki ağa ayrılır (üçgen başına tek renk, yontulmuş görünüm).
  const grass = { pos: [] as number[], col: [] as number[] };
  const rocky = { pos: [] as number[], col: [] as number[] };
  const c = new THREE.Color();
  const pa = new THREE.Vector3();
  const pb = new THREE.Vector3();
  const pc = new THREE.Vector3();
  const n = new THREE.Vector3();
  const tri = (ia: number, ja: number, ib: number, jb: number, ic: number, jc: number, k: number) => {
    pa.set(gx(ia), H[ja * W + ia]!, gx(ja));
    pb.set(gx(ib), H[jb * W + ib]!, gx(jb));
    pc.set(gx(ic), H[jc * W + ic]!, gx(jc));
    n.subVectors(pc, pb).cross(pb.clone().sub(pa)).normalize();
    if (n.y < 0) n.negate();
    const h = (pa.y + pb.y + pc.y) / 3;
    const cx = (pa.x + pb.x + pc.x) / 3;
    const cz = (pa.z + pb.z + pc.z) / 3;
    const wobble = valueNoise(cx * 0.08, cz * 0.08, 64);
    const snowLine = SNOW_LINE + wobble * 8;
    const treeLine = TREE_LINE + wobble * 5;
    const steep = 1 - n.y; // 0 düz … 1 dikey
    let target = grass;
    if (h > snowLine && steep < 0.45) {
      c.copy(SNOW);
      target = rocky;
    } else if (h > treeLine + 4 || (h > 3 && steep > 0.32)) {
      c.copy(ROCK_LIGHT).lerp(ROCK_DARK, THREE.MathUtils.clamp(steep * 1.6, 0, 1));
      if (h > snowLine - 3) c.lerp(SNOW, 0.35);
      target = rocky;
    } else {
      c.copy(GRASS_LOW).lerp(GRASS_HIGH, THREE.MathUtils.clamp(h / 14, 0, 1));
      if (valueNoise(cx * 0.06, cz * 0.06, 70) > 0.45 && h < treeLine) c.lerp(FOREST_FLOOR, 0.6);
      if (h > treeLine) c.lerp(ALPINE, THREE.MathUtils.clamp((h - treeLine) / 4, 0, 1));
    }
    c.multiplyScalar(0.92 + tileHash(k, 7, 55) * 0.16);
    target.pos.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z, pc.x, pc.y, pc.z);
    for (let v = 0; v < 3; v++) target.col.push(c.r, c.g, c.b);
  };
  let k = 0;
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      // Haritanın altında kalan hücreler çizilmez.
      if (Math.max(Math.abs(gx(i)), Math.abs(gx(i + 1))) < half - 1 && Math.max(Math.abs(gx(j)), Math.abs(gx(j + 1))) < half - 1) continue;
      // Köşegen yönü hücreden hücreye değişir: sırtlar tek yöne yatık durmaz.
      if ((i + j) % 2 === 0) {
        tri(i, j, i, j + 1, i + 1, j, k++);
        tri(i + 1, j, i, j + 1, i + 1, j + 1, k++);
      } else {
        tri(i, j, i, j + 1, i + 1, j + 1, k++);
        tri(i, j, i + 1, j + 1, i + 1, j, k++);
      }
    }
  }
  const mesh = (data: { pos: number[]; col: number[] }, mat: THREE.Material) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(data.col, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    return m;
  };
  g.add(mesh(grass, grassMat), mesh(rocky, NATURE.rock));

  // Orman: gürültü öbeklerinde sık, aralarda seyrek; yalnızca ağaç sınırının altında ve dik olmayan yerde.
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const trees: THREE.Matrix4[] = [];
  const spacing = 1.7;
  const cells = Math.floor((extent * 2) / spacing);
  for (let j = 0; j < cells && trees.length < MAX_TREES; j++) {
    for (let i = 0; i < cells && trees.length < MAX_TREES; i++) {
      const x = -extent + (i + 0.2 + tileHash(i, j, 71) * 0.6) * spacing;
      const z = -extent + (j + 0.2 + tileHash(i, j, 72) * 0.6) * spacing;
      const d = edgeDistance(x, z, half);
      // Kameranın göremediği uzak yamaçlara ağaç konmaz.
      if (d < 2.5 || d > 46) continue;
      const h = sample(x, z);
      const treeLine = TREE_LINE + valueNoise(x * 0.08, z * 0.08, 64) * 5;
      if (h < 0.6 || h > treeLine) continue;
      const slope = Math.abs(sample(x + 1, z) - sample(x - 1, z)) + Math.abs(sample(x, z + 1) - sample(x, z - 1));
      if (slope > 2.2) continue;
      const dense = valueNoise(x * 0.06, z * 0.06, 70);
      const chance = dense > 0.45 ? 0.85 : 0.08;
      if (tileHash(i, j, 73) > chance) continue;
      const kk = 1 + tileHash(i, j, 74) * 0.8 + (h > treeLine - 3 ? -0.3 : 0);
      trees.push(new THREE.Matrix4().compose(p.set(x, h - 0.2, z), q, s.set(kk, kk * (0.9 + tileHash(i, j, 75) * 0.4), kk)));
    }
  }
  const forest = new THREE.InstancedMesh(hillConiferGeometry(), NATURE.needles, Math.max(1, trees.length));
  trees.forEach((mt, i) => forest.setMatrixAt(i, mt));
  forest.count = trees.length;
  g.add(forest);

  // Yamaçlarda iri kayalar (eteklerin üstü, kar çizgisinin altı).
  const models = rockModels();
  const rockSets: THREE.Matrix4[][] = models.map(() => []);
  let rocks = 0;
  for (let t = 0; t < 4000 && rocks < MAX_ROCKS; t++) {
    const x = -extent + tileHash(t, 1, 80) * extent * 2;
    const z = -extent + tileHash(t, 2, 80) * extent * 2;
    const d = edgeDistance(x, z, half);
    if (d < 4) continue;
    const h = sample(x, z);
    if (h < 4 || h > SNOW_LINE) continue;
    const kk = 1.4 + tileHash(t, 3, 80) * 2.4;
    q.setFromEuler(new THREE.Euler((tileHash(t, 4, 80) - 0.5) * 0.4, tileHash(t, 5, 80) * Math.PI * 2, 0));
    rockSets[Math.floor(tileHash(t, 6, 80) * models.length)]!.push(new THREE.Matrix4().compose(p.set(x, h - 0.1, z), q, s.set(kk, kk * 0.8, kk)));
    rocks++;
  }
  q.identity();
  models.forEach((geo, v) => {
    const list = rockSets[v]!;
    if (list.length === 0) return;
    const im = new THREE.InstancedMesh(geo, NATURE.rock, list.length);
    list.forEach((mt, i) => im.setMatrixAt(i, mt));
    im.receiveShadow = true;
    g.add(im);
  });

  // Vadiden çıkan nehir: boğaz boyunca harita dışına uzanan su şeridi.
  for (const e of exits) {
    const strip = new THREE.Mesh(riverStrip(e.w, MARGIN, e.z), waterMat);
    strip.position.set(e.x, -0.19, e.z * (half + MARGIN / 2));
    g.add(strip);
  }
  return g;
}
