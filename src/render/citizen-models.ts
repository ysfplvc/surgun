import * as THREE from 'three';
import type { Act, Carry } from '../sim/state';
import { GEO } from './kit';

/**
 * Köylü modelleri: yalnızca ŞEKİLLER (gövde, baş, kollar, bacaklar, aletler, yükler).
 *
 * Hareket (yürüme, alet sallama, eğilme, yük tutuşu) burada DEĞİL, `citizen-rig.ts`'te.
 * Bu dosya parçaları "iskeletin" eklem noktalarına göre kurar; iskelet her karede
 * parçaları bu eklemlerden döndürür. Eklem noktaları `RIG` içindedir: oranları
 * değiştirirsen `RIG`'i de buna uydur, hareket kodu yeni değerleri okur.
 *
 * Koordinatlar: 1 birim = 1 karo, y yukarı, köylü **+x yönüne bakar**, +z sağ yanı,
 * ayak tabanı y = 0. Yetişkin boyu ~0,66 birim. Çocuklar aynı parçaların 0,68 katı
 * küçültülmüş hâlidir (çocuk başları kendi oranında ayrı çizilir).
 *
 * Renk: her parça köşe rengiyle (`tinted` ile) kurulur. `tint: 1` olan parçalar
 * köylüye özgü renkle (giysi ya da saç rengi) ÇARPILIR; bu yüzden onları beyaza yakın
 * yap. `tint: 0` olanlar (ten, kemer, ayakkabı, alet) kendi renginde kalır.
 */

/** Eklem noktaları (hareket kodu bunları okur). */
export const RIG = {
  /** Kalça yüksekliği: bacaklar buradan sallanır, gövde buradan öne eğilir. */
  hip: 0.24,
  /** Bacağın gövde ortasından yana uzaklığı (z). */
  legSide: 0.055,
  /** Omuz: kollar buradan döner (sağ kol +z, sol kol -z). */
  shoulder: { x: 0, y: 0.47, z: 0.13 },
  /** Kol boyu: el, omuzdan bu kadar aşağıdadır (kol sarkarken). Alet ele takılır. */
  arm: 0.22,
  /** Boyun: baş buradan eğilir. */
  neck: 0.5,
};

/** Köylü görünümleri. Hangi köylünün hangisi olduğuna `citizen-rig.ts` karar verir. */
export type Look = 'man' | 'woman' | 'boy' | 'girl' | 'oldMan' | 'oldWoman';
export const LOOKS: Look[] = ['man', 'woman', 'boy', 'girl', 'oldMan', 'oldWoman'];

/** Gövde biçimi: erkek (tunik) ve kadın (elbise üstü). */
export type Torso = 'male' | 'female';

/** Giysi renkleri (köylü kimliğine göre seçilir; tint: 1 parçalarla çarpılır). */
export const CLOTH_COLORS: Record<Torso, number[]> = {
  male: [0x5a6f8c, 0x6b5a45, 0x4f6b4a, 0x7a4f3a, 0x8a7a5a, 0x4a5a6a],
  female: [0xa04a3c, 0x8c6a3a, 0x6a4a7a, 0xb07a48, 0x5a7a6a, 0x9a5a6a],
};
/** Saç renkleri; yaşlılarda `GREY_HAIR`. */
export const HAIR_COLORS = [0x3a2a1e, 0x5a3c22, 0x8a6a3a, 0x2a2420, 0xb08850];
export const GREY_HAIR = [0xb8b4ac, 0xd0ccc4, 0x9a968e];

export interface CitizenModels {
  /** Gövde, kolsuz (yere göre: y = 0 ayak tabanı). tint → giysi rengi. Kalçadan öne eğilir. */
  torso: Record<Torso, THREE.BufferGeometry>;
  /** Etek (kadın görünümleri): yere göre, eğilmez, gövdeyle aynı giysi rengi. */
  skirt: THREE.BufferGeometry;
  /**
   * Baş (her görünüm için ayrı): orijin BOYUN noktası (y = RIG.neck yüksekliğinde).
   * Yüz/ten tint: 0; saç (ya da başörtüsü) tint: 1 → saç rengi. Yaşlı erkekte sakal
   * da tint: 1 olur (gri). Çocuk başları çocuğun küçültülmüş gövdesine göre biraz iri.
   */
  head: Record<Look, THREE.BufferGeometry>;
  /**
   * Kol: orijin OMUZ, kol -y yönünde sarkar, el y = -RIG.arm civarında. Kol ve sağ/sol
   * için aynı geometri kullanılır. Kollu kısım tint: 1 (giysi), el ten rengi (tint: 0).
   */
  arm: THREE.BufferGeometry;
  /** Bacak: orijin KALÇA, -y yönünde y = -RIG.hip'e (yere) iner; ayakkabı dahil. tint: 0. */
  leg: THREE.BufferGeometry;
  /**
   * Aletler (iş türüne göre): orijin ELİN kavradığı nokta (sağ el). Kol sarkarken
   * -y aşağı (kol doğrultusunda dışarı), +x ileri. Kol kalkınca alet de onunla döner.
   * chop: balta · hammer: çekiç · dig: kürek/çapa · mine: kazma · fish: olta · gather: orak.
   */
  tools: Record<Act, THREE.BufferGeometry>;
  /** Yükler: gövdeye göre (yere göre koordinat), gövdeyle birlikte eğilir. */
  carries: Record<Carry, THREE.BufferGeometry>;
  /** El arabası: yere göre, köylünün önünde (+x), saplar ellerin hizasında (y ≈ 0,2). */
  barrow: THREE.BufferGeometry;
  /** El arabasındaki yük yığını: tint: 1 (renk yük türünden gelir). */
  barrowLoad: THREE.BufferGeometry;
}

type Vec3 = [number, number, number];
interface Part {
  geo: THREE.BufferGeometry;
  color: number;
  s: Vec3;
  p: Vec3;
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  /** 1: köylüye özgü renkle çarpılır (giysi/saç); 0 ya da yok: kendi renginde kalır. */
  tint?: number;
}

/**
 * Parçaları tek geometride birleştirir: köşe rengi (`color`) ve boyama payı (`aTint`).
 * kit.ts'teki `coloredMerge`'in köylülere özgü hâli.
 */
export function tinted(parts: Part[]): THREE.BufferGeometry {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  const geos = parts.map((p) => {
    q.setFromEuler(new THREE.Euler(p.rotX ?? 0, p.rotY ?? 0, p.rotZ ?? 0));
    m.compose(new THREE.Vector3(...p.p), q, new THREE.Vector3(...p.s));
    const g = (p.geo.index ? p.geo.toNonIndexed() : p.geo.clone()).applyMatrix4(m);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    c.setHex(p.color);
    const n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(new Float32Array(n).fill(p.tint ?? 0), 1));
    return g;
  });
  const out = mergeAll(geos);
  geos.forEach((g) => g.dispose());
  return out;
}

function mergeAll(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const total = geos.reduce((s, g) => s + g.getAttribute('position').count, 0);
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['aTint', 1]] as const) {
    const arr = new Float32Array(total * size);
    let o = 0;
    for (const g of geos) {
      const a = g.getAttribute(name).array as Float32Array;
      arr.set(a, o);
      o += a.length;
    }
    out.setAttribute(name, new THREE.Float32BufferAttribute(arr, size));
  }
  return out;
}

// ---------- Şekiller (Antigravity bu bölümü yeniden tasarlayacak) ----------

const SKIN = 0xe8c6a0;
const SKIN_DARK = 0xd8b088;
const WOOD = 0x8a6038;
const IRON = 0x7a7e84;
const SHOE = 0x2e2620;
const HOSE = 0x4a3e34;

function torso(female: boolean): THREE.BufferGeometry {
  return tinted([
    { geo: GEO.cyl6, color: 0xffffff, s: [0.22, 0.3, 0.17], p: [0, 0.2, 0], tint: 1 },
    { geo: GEO.box, color: 0xf0ece4, s: [0.24, 0.05, 0.19], p: [0, female ? 0.44 : 0.2, 0], tint: 1 },
    { geo: GEO.box, color: 0x5a4030, s: [0.23, 0.035, 0.18], p: [0, 0.32, 0] },
  ]);
}

/** Baş: orijin boyun. `k` çocuk başının iriliği. */
function head(look: Look): THREE.BufferGeometry {
  const child = look === 'boy' || look === 'girl';
  const k = child ? 1.15 : 1;
  const female = look === 'woman' || look === 'girl' || look === 'oldWoman';
  const parts: Part[] = [
    { geo: GEO.ico, color: SKIN, s: [0.15 * k, 0.16 * k, 0.15 * k], p: [0, 0, 0] },
    { geo: GEO.box, color: SKIN_DARK, s: [0.03, 0.03, 0.03], p: [0.075 * k, 0.07 * k, 0] },
    { geo: GEO.dome, color: 0xffffff, s: [0.17 * k, 0.12 * k, 0.17 * k], p: [-0.01, 0.1 * k, 0], tint: 1 },
    { geo: GEO.box, color: 0xffffff, s: [0.05 * k, (female ? 0.14 : 0.08) * k, 0.14 * k], p: [-0.07 * k, (female ? -0.04 : 0.03) * k, 0], tint: 1 },
  ];
  if (look === 'oldMan') parts.push({ geo: GEO.cone4, color: 0xffffff, s: [0.08, 0.08, 0.1], p: [0.06, -0.06, 0], rotZ: Math.PI, tint: 1 });
  return tinted(parts);
}

function arm(): THREE.BufferGeometry {
  return tinted([
    { geo: GEO.box, color: 0xf0ece4, s: [0.06, 0.19, 0.06], p: [0, -0.19, 0], tint: 1 },
    { geo: GEO.ico, color: SKIN, s: [0.05, 0.05, 0.05], p: [0, -RIG.arm, 0] },
  ]);
}

function leg(): THREE.BufferGeometry {
  return tinted([
    { geo: GEO.box, color: HOSE, s: [0.07, RIG.hip, 0.07], p: [0, -RIG.hip, 0] },
    { geo: GEO.box, color: SHOE, s: [0.09, 0.04, 0.08], p: [0.015, -RIG.hip, 0] },
  ]);
}

/** Aletler: sap elden -y yönüne uzanır, uç ileri (+x) bakar. Uzaktan okunsun diye biraz iri. */
function tools(): Record<Act, THREE.BufferGeometry> {
  return {
    chop: tinted([
      { geo: GEO.box, color: WOOD, s: [0.04, 0.48, 0.04], p: [0, -0.4, 0] },
      { geo: GEO.box, color: IRON, s: [0.13, 0.09, 0.035], p: [0.07, -0.4, 0] },
    ]),
    hammer: tinted([
      { geo: GEO.box, color: WOOD, s: [0.04, 0.35, 0.04], p: [0, -0.28, 0] },
      { geo: GEO.box, color: IRON, s: [0.13, 0.08, 0.08], p: [0.03, -0.28, 0] },
    ]),
    dig: tinted([
      { geo: GEO.box, color: WOOD, s: [0.04, 0.62, 0.04], p: [0, -0.52, 0] },
      { geo: GEO.box, color: IRON, s: [0.16, 0.04, 0.08], p: [0.08, -0.52, 0] },
    ]),
    mine: tinted([
      { geo: GEO.box, color: WOOD, s: [0.04, 0.5, 0.04], p: [0, -0.43, 0] },
      { geo: GEO.box, color: IRON, s: [0.05, 0.04, 0.3], p: [0.03, -0.43, 0] },
    ]),
    fish: tinted([
      { geo: GEO.box, color: WOOD, s: [0.025, 0.9, 0.025], p: [0, -0.5, 0] },
      { geo: GEO.box, color: 0xd8d0c0, s: [0.006, 0.5, 0.006], p: [0, -1.0, 0] },
    ]),
    gather: tinted([
      { geo: GEO.box, color: WOOD, s: [0.035, 0.12, 0.035], p: [0, -0.1, 0] },
      { geo: GEO.box, color: IRON, s: [0.12, 0.02, 0.025], p: [0.05, -0.12, 0] },
    ]),
  };
}

function carries(): Record<Carry, THREE.BufferGeometry> {
  return {
    // Omuzda kütük
    log: tinted([{ geo: GEO.log, color: 0x7a5232, s: [0.6, 0.11, 0.11], p: [0, 0.48, 0.1] }]),
    // Sırtta çuval
    sack: tinted([{ geo: GEO.ico, color: 0xd8c49a, s: [0.2, 0.22, 0.18], p: [-0.13, 0.33, 0] }]),
    // Kucakta taş
    stone: tinted([{ geo: GEO.dodeca, color: 0xa8a49a, s: [0.15, 0.13, 0.15], p: [0.15, 0.3, 0] }]),
    // Elde kova
    bucket: tinted([
      { geo: GEO.cyl, color: 0x8a6038, s: [0.1, 0.1, 0.1], p: [0.02, 0.1, 0.15] },
      { geo: GEO.cyl, color: 0x4a86b0, s: [0.085, 0.01, 0.085], p: [0.02, 0.19, 0.15] },
    ]),
    // Başta sepet
    basket: tinted([
      { geo: GEO.cyl6, color: 0xb08850, s: [0.2, 0.08, 0.2], p: [0, 0.66, 0] },
      { geo: GEO.ico, color: 0x6aa04a, s: [0.15, 0.06, 0.15], p: [0, 0.71, 0] },
    ]),
    // Omuzda yakacak demeti
    bundle: tinted([
      { geo: GEO.log, color: 0x9a7048, s: [0.4, 0.06, 0.06], p: [-0.06, 0.48, 0.13] },
      { geo: GEO.log, color: 0x8a6038, s: [0.4, 0.06, 0.06], p: [-0.06, 0.48, 0.07] },
      { geo: GEO.log, color: 0x9a7048, s: [0.4, 0.06, 0.06], p: [-0.06, 0.53, 0.1] },
    ]),
  };
}

function barrow(): THREE.BufferGeometry {
  return tinted([
    { geo: GEO.box, color: 0x9a7048, s: [0.34, 0.03, 0.26], p: [0.48, 0.17, 0] },
    { geo: GEO.box, color: 0x8a6038, s: [0.34, 0.1, 0.03], p: [0.48, 0.21, 0.13] },
    { geo: GEO.box, color: 0x8a6038, s: [0.34, 0.1, 0.03], p: [0.48, 0.21, -0.13] },
    { geo: GEO.box, color: 0x8a6038, s: [0.03, 0.12, 0.26], p: [0.66, 0.21, 0] },
    { geo: GEO.box, color: 0x5a4030, s: [0.46, 0.025, 0.025], p: [0.36, 0.2, 0.11] },
    { geo: GEO.box, color: 0x5a4030, s: [0.46, 0.025, 0.025], p: [0.36, 0.2, -0.11] },
    { geo: GEO.cyl, color: 0x4a3a2a, s: [0.16, 0.035, 0.16], p: [0.68, 0.08, 0], rotX: Math.PI / 2 },
  ]);
}

/** Bütün köylü geometrileri (bir kez kurulur, örnekli çizimde paylaşılır). */
export function citizenModels(): CitizenModels {
  return {
    torso: { male: torso(false), female: torso(true) },
    skirt: tinted([{ geo: GEO.cone, color: 0xffffff, s: [0.3, 0.42, 0.26], p: [0, 0.06, 0], tint: 1 }]),
    head: Object.fromEntries(LOOKS.map((l) => [l, head(l)])) as Record<Look, THREE.BufferGeometry>,
    arm: arm(),
    leg: leg(),
    tools: tools(),
    carries: carries(),
    barrow: barrow(),
    barrowLoad: tinted([{ geo: GEO.dome, color: 0xffffff, s: [0.3, 0.14, 0.22], p: [0.48, 0.22, 0], tint: 1 }]),
  };
}

/**
 * Köylü malzemesi: köşe rengi × (aTint oranında) örnek rengi. Tek malzeme bütün
 * köylü parçalarında paylaşılır.
 */
export function citizenMaterial(): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTint;')
      .replace('vColor.rgb *= instanceColor.rgb;', 'vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, aTint);');
  };
  mat.customProgramCacheKey = () => 'citizen-tint';
  return mat;
}
