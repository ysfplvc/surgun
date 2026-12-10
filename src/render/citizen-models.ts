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

/** Soluk, toprak tonlu ortaçağ köylü giysi paleti (tint: 1 parçalarla çarpılır). */
export const CLOTH_COLORS: Record<Torso, number[]> = {
  male: [0x586b7d, 0x6f5b46, 0x4f6648, 0x7d513d, 0x87785c, 0x565e66],
  female: [0x9c4f41, 0x8e6e3f, 0x6d5273, 0xa8784d, 0x587364, 0x8f5963],
};
/** Saç renkleri; yaşlılarda `GREY_HAIR`. */
export const HAIR_COLORS = [0x38281c, 0x593b22, 0x846438, 0x26201c, 0xa67e48];
export const GREY_HAIR = [0xb6b2aa, 0xcac6be, 0x96928a];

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
  /** El arabası: yere göre, köylünün önünde (+x), saplar ellerin hizasında (y ≈ 0,2–0,32). */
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

// ---------- Köylü şekilleri (ortaçağ silueti, düşük üçgen bütçeli) ----------

const SKIN = 0xe8c49e;
const SKIN_DARK = 0xd6ac82;
const EYE = 0x261e18;
const MOUTH = 0xbd8468;
/** Yumuşak gölgeli oval kafa (64 üçgen, tabanı y = 0'da). */
const SMOOTH_HEAD = new THREE.SphereGeometry(0.5, 8, 5).translate(0, 0.5, 0);
/** Yüz ayrıntıları (göz, kaş, ağız) için +x yönüne bakan 2 üçgenli düzlem. */
const FACE_QUAD = new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2);
const LINEN = 0xebe3d3;
const APRON = 0xf0e9da;
const SCARF = 0xefe7d6;
const SCARF_ELDER = 0xdcd4c6;
const CAP_WOOL = 0x5c4d3c;
const RIBBON = 0xb84a3c;
const LEATHER = 0x5b402c;
const LEATHER_DARK = 0x422d1e;
const BRASS = 0xc8a44e;
const HOSE = 0x4c4036;
const SHOE = 0x2c231c;
const WOOD = 0x865d36;
const WOOD_DARK = 0x5c3e24;
const IRON = 0x8a9098;
const IRON_DARK = 0x545860;
const ROPE = 0xc2a676;

/** Gövde: erkekte kemerli ve keseli tunik; kadında omuz atkılı elbise üstü ve önlük üstü. */
function torso(female: boolean): THREE.BufferGeometry {
  if (!female) {
    return tinted([
      // Üst gövde (tunik)
      { geo: GEO.cyl6, color: 0xffffff, s: [0.19, 0.25, 0.24], p: [0, 0.25, 0], tint: 1 },
      // Tunik eteği (kalçaya inen kat)
      { geo: GEO.cyl6, color: 0xede8df, s: [0.205, 0.1, 0.245], p: [0, 0.18, 0], tint: 1 },
      // Omuz robası
      { geo: GEO.box, color: 0xf4efe6, s: [0.16, 0.045, 0.26], p: [0, 0.455, 0], tint: 1 },
      // Keten gömlek yakası
      { geo: GEO.box, color: LINEN, s: [0.09, 0.055, 0.11], p: [0.06, 0.45, 0] },
      // Deri kemer
      { geo: GEO.cyl6, color: LEATHER, s: [0.21, 0.04, 0.25], p: [0, 0.28, 0] },
      // Kemer tokası
      { geo: GEO.box, color: BRASS, s: [0.025, 0.045, 0.05], p: [0.105, 0.278, 0] },
      // Sağ yanda kemer kesesi
      { geo: GEO.box, color: LEATHER_DARK, s: [0.055, 0.065, 0.04], p: [-0.01, 0.22, 0.125] },
    ]);
  }
  return tinted([
    // Elbise üstü (korsaj)
    { geo: GEO.cyl6, color: 0xffffff, s: [0.17, 0.23, 0.21], p: [0, 0.27, 0], tint: 1 },
    // Keten omuz atkısı / yaka
    { geo: GEO.cyl6, color: LINEN, s: [0.19, 0.055, 0.23], p: [0, 0.445, 0] },
    // Bel kemeri
    { geo: GEO.cyl6, color: LEATHER, s: [0.185, 0.035, 0.22], p: [0, 0.285, 0] },
    // Önlük göğüslüğü (ön yüzde)
    { geo: GEO.box, color: APRON, s: [0.03, 0.13, 0.13], p: [0.085, 0.3, 0] },
  ]);
}

/** Kadın eteği (eğilince beli öne yatar, citizen-rig) ve önünde keten önlük eteği. */
function skirt(): THREE.BufferGeometry {
  return tinted([
    // Çan etek (beli gövdenin içine oturur)
    { geo: GEO.cone, color: 0xf4f0e8, s: [0.34, 0.44, 0.36], p: [0, 0.05, 0], tint: 1 },
    // Önlük alt parçası (etek eğimine paralel)
    { geo: GEO.box, color: APRON, s: [0.032, 0.22, 0.16], p: [0.13, 0.08, 0], rotZ: 0.22 },
  ]);
}

/**
 * Baş: orijin boyun (y = RIG.neck).
 * Yumuşak gölgeli oval kafa, göz, kaş, burun ve görünüme özgü saç/başlık silueti.
 */
function head(look: Look): THREE.BufferGeometry {
  const child = look === 'boy' || look === 'girl';
  const k = child ? 1.2 : 1;
  const coveredEars = look === 'woman' || look === 'oldWoman';

  // Ortak boyun, yumuşak oval kafa, gözler, kaşlar ve burun
  const parts: Part[] = [
    { geo: GEO.box, color: SKIN_DARK, s: [0.058 * k, 0.04 * k, 0.058 * k], p: [0, -0.025 * k, 0] },
    { geo: SMOOTH_HEAD, color: SKIN, s: [0.145 * k, 0.165 * k, 0.14 * k], p: [0, 0.005 * k, 0] },
    // Gözler (yüz eğimine paralel)
    { geo: FACE_QUAD, color: EYE, s: [1, 0.015 * k, 0.016 * k], p: [0.0635 * k, 0.088 * k, 0.026 * k], rotY: -0.38 },
    { geo: FACE_QUAD, color: EYE, s: [1, 0.015 * k, 0.016 * k], p: [0.0635 * k, 0.088 * k, -0.026 * k], rotY: 0.38 },
    // Kaşlar (saç rengiyle uyumlu)
    { geo: FACE_QUAD, color: 0xeae6de, s: [1, 0.009 * k, 0.025 * k], p: [0.062 * k, 0.106 * k, 0.026 * k], rotY: -0.38, tint: 1 },
    { geo: FACE_QUAD, color: 0xeae6de, s: [1, 0.009 * k, 0.025 * k], p: [0.062 * k, 0.106 * k, -0.026 * k], rotY: 0.38, tint: 1 },
    // Yumuşak burun
    { geo: GEO.box, color: SKIN_DARK, s: [0.02 * k, 0.022 * k, 0.015 * k], p: [0.068 * k, 0.063 * k, 0] },
  ];

  // Ağız (yaşlı erkekte bıyık altında kalacağı için eklenmez)
  if (look !== 'oldMan') {
    parts.push({ geo: FACE_QUAD, color: MOUTH, s: [1, 0.007 * k, 0.022 * k], p: [0.061 * k, 0.044 * k, 0] });
  }

  // Başörtüsü takmayan görünümlerde kulaklar
  if (!coveredEars) {
    parts.push(
      { geo: GEO.box, color: SKIN_DARK, s: [0.018 * k, 0.026 * k, 0.015 * k], p: [-0.004 * k, 0.072 * k, 0.069 * k] },
      { geo: GEO.box, color: SKIN_DARK, s: [0.018 * k, 0.026 * k, 0.015 * k], p: [-0.004 * k, 0.072 * k, -0.069 * k] },
    );
  }

  switch (look) {
    case 'man':
      parts.push(
        // Yanakları kapatmadan şakak ve enseyi saran saç
        { geo: GEO.cyl6, color: 0xffffff, s: [0.132, 0.085, 0.154], p: [-0.026, 0.058, 0], tint: 1 },
        // Yün köylü başlığı
        { geo: GEO.cyl6, color: CAP_WOOL, s: [0.175, 0.05, 0.175], p: [-0.01, 0.135, 0], rotZ: 0.14 },
        { geo: GEO.cone4, color: CAP_WOOL, s: [0.16, 0.032, 0.16], p: [-0.014, 0.176, 0], rotZ: 0.14 },
      );
      break;

    case 'woman':
      parts.push(
        // Başörtüsünün altından hafifçe görünen alın saçı ve ense topuzu
        { geo: GEO.box, color: 0xffffff, s: [0.04, 0.026, 0.105], p: [0.034, 0.118, 0], tint: 1 },
        { geo: GEO.ico, color: 0xf2eee6, s: [0.075, 0.075, 0.08], p: [-0.082, 0.045, 0], tint: 1 },
        // Alnı açık bırakan keten başörtüsü
        { geo: GEO.cyl6, color: SCARF, s: [0.168, 0.095, 0.176], p: [-0.022, 0.088, 0], rotZ: 0.18 },
        { geo: GEO.prism, color: SCARF, s: [0.075, 0.125, 0.155], p: [-0.074, -0.015, 0], rotZ: 0.2 },
      );
      break;

    case 'boy':
      parts.push(
        // Alnı açık bırakan gür çocuk saçı
        { geo: GEO.ico, color: 0xffffff, s: [0.162 * k, 0.1 * k, 0.164 * k], p: [-0.016 * k, 0.092 * k, 0], tint: 1 },
        { geo: GEO.box, color: 0xf2eee6, s: [0.06 * k, 0.085 * k, 0.136 * k], p: [-0.052 * k, 0.042 * k, 0], tint: 1 },
        // Öne düşen perçem
        { geo: GEO.cone4, color: 0xffffff, s: [0.052 * k, 0.048 * k, 0.062 * k], p: [0.052 * k, 0.145 * k, 0], rotZ: -0.65, tint: 1 },
      );
      break;

    case 'girl':
      parts.push(
        // Saç tepesi
        { geo: GEO.ico, color: 0xffffff, s: [0.162 * k, 0.105 * k, 0.164 * k], p: [-0.016 * k, 0.092 * k, 0], tint: 1 },
        // Sağ ve sol örgüler
        { geo: GEO.cone4, color: 0xf4f0e8, s: [0.06 * k, 0.125 * k, 0.06 * k], p: [-0.015 * k, 0.098 * k, 0.086 * k], rotZ: Math.PI, rotX: -0.22, tint: 1 },
        { geo: GEO.cone4, color: 0xf4f0e8, s: [0.06 * k, 0.125 * k, 0.06 * k], p: [-0.015 * k, 0.098 * k, -0.086 * k], rotZ: Math.PI, rotX: 0.22, tint: 1 },
        // Renkli saç kurdelesi
        { geo: GEO.box, color: RIBBON, s: [0.03 * k, 0.026 * k, 0.168 * k], p: [0.002 * k, 0.152 * k, 0] },
      );
      break;

    case 'oldMan':
      parts.push(
        // Tepe açık, yan ve ensede gri saç çemberi
        { geo: GEO.cyl6, color: 0xffffff, s: [0.142, 0.062, 0.162], p: [-0.026, 0.062, 0], tint: 1 },
        // Bıyık ve uzun kır sakal
        { geo: GEO.box, color: 0xf5f2ec, s: [0.032, 0.024, 0.082], p: [0.063, 0.042, 0], tint: 1 },
        { geo: GEO.cone4, color: 0xffffff, s: [0.088, 0.125, 0.102], p: [0.048, 0.048, 0], rotZ: Math.PI + 0.18, tint: 1 },
      );
      break;

    case 'oldWoman':
      parts.push(
        // Alında gri saç çizgisi
        { geo: GEO.box, color: 0xffffff, s: [0.036, 0.022, 0.096], p: [0.032, 0.118, 0], tint: 1 },
        // Yüzü açık bırakan geniş yaşlı başörtüsü ve boyun sargısı
        { geo: GEO.ico, color: SCARF_ELDER, s: [0.172, 0.15, 0.18], p: [-0.032, 0.032, 0] },
        { geo: GEO.cyl6, color: SCARF_ELDER, s: [0.132, 0.052, 0.152], p: [-0.01, -0.022, 0] },
        { geo: GEO.prism, color: SCARF_ELDER, s: [0.085, 0.135, 0.162], p: [-0.08, -0.035, 0], rotZ: 0.25 },
      );
      break;
  }

  return tinted(parts);
}

/** Kol: omuzdan aşağı sarkar, keten manşetli kol yeni ve yuvarlatılmış el. */
function arm(): THREE.BufferGeometry {
  return tinted([
    { geo: GEO.cyl6, color: 0xf4f0e8, s: [0.068, 0.2, 0.068], p: [0, -0.18, 0], tint: 1 },
    { geo: GEO.box, color: LINEN, s: [0.056, 0.03, 0.056], p: [0, -0.198, 0] },
    { geo: GEO.ico, color: SKIN, s: [0.054, 0.058, 0.054], p: [0, -0.245, 0] },
  ]);
}

/** Bacak: kalçadan yere iner; çorap/şalvar ve deri çizme. */
function leg(): THREE.BufferGeometry {
  return tinted([
    { geo: GEO.cyl6, color: HOSE, s: [0.075, 0.205, 0.075], p: [0, -0.2, 0] },
    { geo: GEO.box, color: SHOE, s: [0.105, 0.058, 0.078], p: [0.016, -RIG.hip, 0] },
  ]);
}

/** Aletler: orijin sağ elin kavradığı nokta. İnsan boyuna (~0,66) oranlı siluetler. */
function tools(): Record<Act, THREE.BufferGeometry> {
  return {
    // Balta: insan boyuna oranlı ahşap sap, demir baş ve kama ağız
    chop: tinted([
      { geo: GEO.box, color: WOOD, s: [0.028, 0.35, 0.028], p: [0, -0.28, 0] },
      { geo: GEO.box, color: IRON_DARK, s: [0.045, 0.065, 0.038], p: [0.008, -0.285, 0] },
      { geo: GEO.prism, color: IRON, s: [0.088, 0.082, 0.024], p: [0.022, -0.252, 0], rotZ: -Math.PI / 2 },
    ]),
    // Çekiç: kompakt sap, dengeli demir baş ve arka kama
    hammer: tinted([
      { geo: GEO.box, color: WOOD, s: [0.028, 0.27, 0.028], p: [0, -0.21, 0] },
      { geo: GEO.box, color: IRON_DARK, s: [0.1, 0.058, 0.058], p: [0.01, -0.22, 0] },
      { geo: GEO.box, color: IRON, s: [0.018, 0.062, 0.062], p: [0.06, -0.222, 0] },
      { geo: GEO.prism, color: IRON_DARK, s: [0.055, 0.038, 0.05], p: [-0.04, -0.19, 0], rotZ: Math.PI / 2 },
    ]),
    // Kürek: toplam ~0,50 boy, tutuş noktası sapın orta-üstünde
    dig: tinted([
      { geo: GEO.box, color: WOOD, s: [0.026, 0.38, 0.026], p: [0, -0.24, 0] },
      { geo: GEO.box, color: WOOD_DARK, s: [0.026, 0.024, 0.082], p: [0, 0.135, 0] },
      { geo: GEO.box, color: IRON, s: [0.018, 0.11, 0.092], p: [0.008, -0.335, 0], rotZ: 0.12 },
      { geo: GEO.prism, color: IRON, s: [0.018, 0.045, 0.092], p: [0.02, -0.335, 0], rotZ: Math.PI + 0.12 },
    ]),
    // Kazma: dengeli sap ve çift sivri demir uç
    mine: tinted([
      { geo: GEO.box, color: WOOD, s: [0.028, 0.38, 0.028], p: [0, -0.31, 0] },
      { geo: GEO.box, color: IRON_DARK, s: [0.055, 0.048, 0.048], p: [0, -0.315, 0] },
      { geo: GEO.cone4, color: IRON, s: [0.036, 0.13, 0.034], p: [0.018, -0.295, 0], rotZ: -Math.PI / 2 + 0.22 },
      { geo: GEO.cone4, color: IRON, s: [0.036, 0.115, 0.034], p: [-0.018, -0.295, 0], rotZ: Math.PI / 2 - 0.22 },
    ]),
    // Olta: insan boyuna uyumlu kamış, suya dik sarkan misina ve şamandıra
    fish: tinted([
      { geo: GEO.cone4, color: WOOD, s: [0.028, 0.76, 0.028], p: [0, 0.07, 0], rotZ: Math.PI },
      { geo: GEO.box, color: 0xe6e0d0, s: [0.007, 0.44, 0.007], p: [0, -0.69, 0], rotZ: Math.PI - 1.9 },
      { geo: GEO.box, color: 0xc84838, s: [0.026, 0.032, 0.026], p: [-0.416, -0.548, 0] },
    ]),
    // Orak: ahşap kabza ve kavisli demir bıçak
    gather: tinted([
      { geo: GEO.box, color: WOOD, s: [0.028, 0.12, 0.028], p: [0, -0.09, 0] },
      { geo: GEO.box, color: IRON, s: [0.11, 0.028, 0.015], p: [0.052, -0.11, 0], rotZ: 0.25 },
      { geo: GEO.prism, color: IRON, s: [0.028, 0.1, 0.015], p: [0.1, -0.085, 0], rotZ: -0.55 },
    ]),
  };
}

/** Yükler: yere göre koordinatta, gövdeyle birlikte eğilir. */
function carries(): Record<Carry, THREE.BufferGeometry> {
  return {
    // Omuzda kabuklu kütük ve kesik uçları
    log: tinted([
      { geo: GEO.log, color: 0x6b472a, s: [0.64, 0.125, 0.125], p: [0.02, 0.48, 0.11], rotZ: 0.06 },
      { geo: GEO.box, color: 0xc8a472, s: [0.015, 0.085, 0.085], p: [0.34, 0.52, 0.11], rotZ: 0.06 },
      { geo: GEO.box, color: 0xc8a472, s: [0.015, 0.085, 0.085], p: [-0.3, 0.48, 0.11], rotZ: 0.06 },
    ]),
    // Sırtta ağzı iple bağlı çuval
    sack: tinted([
      { geo: GEO.ico, color: 0xc8b288, s: [0.22, 0.26, 0.21], p: [-0.14, 0.28, 0], rotZ: 0.15 },
      { geo: GEO.box, color: ROPE, s: [0.08, 0.03, 0.08], p: [-0.17, 0.51, 0], rotZ: 0.15 },
      { geo: GEO.cone4, color: 0xd4be94, s: [0.11, 0.07, 0.11], p: [-0.18, 0.58, 0], rotZ: Math.PI + 0.15 },
    ]),
    // Kucakta iki parçalı kaya kütlesi
    stone: tinted([
      { geo: GEO.dodeca, color: 0x9a968c, s: [0.18, 0.15, 0.19], p: [0.16, 0.28, 0], rotY: 0.4 },
      { geo: GEO.ico, color: 0xb0aca2, s: [0.11, 0.09, 0.11], p: [0.15, 0.39, 0.03] },
    ]),
    // Sağ elde demir çemberli ahşap su kovası
    bucket: tinted([
      { geo: GEO.cyl6, color: WOOD, s: [0.12, 0.13, 0.12], p: [0.03, 0.09, 0.15] },
      { geo: GEO.cyl6, color: IRON_DARK, s: [0.126, 0.022, 0.126], p: [0.03, 0.14, 0.15] },
      { geo: GEO.plane, color: 0x4a86b0, s: [0.1, 1, 0.1], p: [0.03, 0.215, 0.15] },
      { geo: GEO.box, color: IRON_DARK, s: [0.014, 0.014, 0.12], p: [0.03, 0.24, 0.15] },
    ]),
    // Başta hasır sepet ve ürün yığını
    basket: tinted([
      { geo: GEO.cyl6, color: 0xb89054, s: [0.22, 0.095, 0.22], p: [0, 0.66, 0] },
      { geo: GEO.cyl6, color: 0x9c763e, s: [0.24, 0.022, 0.24], p: [0, 0.74, 0] },
      { geo: GEO.ico, color: 0x729848, s: [0.18, 0.08, 0.18], p: [0, 0.73, 0] },
      { geo: GEO.pyramid, color: 0xc44838, s: [0.05, 0.045, 0.05], p: [0.04, 0.78, 0.03] },
    ]),
    // Omuzda iple sarılı yakacak odun demeti
    bundle: tinted([
      { geo: GEO.log, color: 0x926840, s: [0.44, 0.075, 0.075], p: [-0.04, 0.48, 0.135] },
      { geo: GEO.log, color: 0x7a5430, s: [0.44, 0.075, 0.075], p: [-0.04, 0.48, 0.07] },
      { geo: GEO.box, color: 0x9e744a, s: [0.42, 0.065, 0.07], p: [-0.04, 0.535, 0.102] },
      { geo: GEO.box, color: ROPE, s: [0.04, 0.135, 0.155], p: [-0.04, 0.475, 0.102] },
    ]),
  };
}

/** Önde itilen ahşap el arabası: eğimli yan tahtalar, destek ayakları, tekerlek ve el hizasında saplar. */
function barrow(): THREE.BufferGeometry {
  return tinted([
    // Tekne tabanı
    { geo: GEO.box, color: 0x946b42, s: [0.36, 0.03, 0.26], p: [0.49, 0.18, 0] },
    // Dışa eğimli sağ ve sol yan tahtalar
    { geo: GEO.box, color: 0x845c36, s: [0.36, 0.12, 0.028], p: [0.49, 0.2, 0.135], rotX: 0.18 },
    { geo: GEO.box, color: 0x845c36, s: [0.36, 0.12, 0.028], p: [0.49, 0.2, -0.135], rotX: -0.18 },
    // Ön ve arka tahtalar
    { geo: GEO.box, color: 0x7a5430, s: [0.028, 0.14, 0.28], p: [0.68, 0.2, 0], rotZ: -0.22 },
    { geo: GEO.box, color: 0x7a5430, s: [0.028, 0.1, 0.25], p: [0.31, 0.2, 0], rotZ: 0.15 },
    // Ellere doğru yükselen itme sapları
    { geo: GEO.box, color: WOOD_DARK, s: [0.56, 0.028, 0.028], p: [0.43, 0.25, 0.125], rotZ: -0.22 },
    { geo: GEO.box, color: WOOD_DARK, s: [0.56, 0.028, 0.028], p: [0.43, 0.25, -0.125], rotZ: -0.22 },
    // Destek ayakları
    { geo: GEO.box, color: WOOD_DARK, s: [0.026, 0.16, 0.026], p: [0.35, 0.03, 0.115] },
    { geo: GEO.box, color: WOOD_DARK, s: [0.026, 0.16, 0.026], p: [0.35, 0.03, -0.115] },
    // Tekerlek ve demir göbeği (z=0 merkezli, y=0'da yere değer)
    { geo: GEO.cyl, color: 0x4c3a28, s: [0.18, 0.038, 0.18], p: [0.71, 0.09, -0.019], rotX: Math.PI / 2 },
    { geo: GEO.box, color: IRON_DARK, s: [0.05, 0.05, 0.055], p: [0.71, 0.065, 0] },
  ]);
}

/** El arabasındaki yük yığını (tint: 1, yük türüne göre boyanır). */
function barrowLoad(): THREE.BufferGeometry {
  return tinted([
    { geo: GEO.ico, color: 0xffffff, s: [0.3, 0.14, 0.23], p: [0.5, 0.2, 0], tint: 1 },
    { geo: GEO.ico, color: 0xeae6de, s: [0.2, 0.11, 0.18], p: [0.46, 0.25, 0.02], tint: 1 },
  ]);
}

/** Bütün köylü geometrileri (bir kez kurulur, örnekli çizimde paylaşılır). */
export function citizenModels(): CitizenModels {
  return {
    torso: { male: torso(false), female: torso(true) },
    skirt: skirt(),
    head: Object.fromEntries(LOOKS.map((l) => [l, head(l)])) as Record<Look, THREE.BufferGeometry>,
    arm: arm(),
    leg: leg(),
    tools: tools(),
    carries: carries(),
    barrow: barrow(),
    barrowLoad: barrowLoad(),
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
      // Parça (#include) çözülmeden önce çalışır: renk parçasını açıp değiştir.
      .replace(
        '#include <color_vertex>',
        THREE.ShaderChunk.color_vertex.replace('vColor.rgb *= instanceColor.rgb;', 'vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, aTint);'),
      );
  };
  mat.customProgramCacheKey = () => 'citizen-tint';
  return mat;
}