import * as THREE from 'three';
import { TERRAIN } from '../data/map';
import { mapSize } from '../sim/map';
import { tileIndex, type WorldMap } from '../sim/map';
import { tileCount, tileHash, tileToWorldX, tileToWorldZ } from './coords';
import { coloredMerge, GEO, lambert, shared } from './kit';

/**
 * Su görünümü: derinliğe göre renk, akış çizgileri, kıyı köpüğü, kışın kıyı buzu;
 * kıyıda kamış, çakıl ve göllerde nilüfer.
 *
 * Her şey haritadan türetilir (harita tohumdan üretilir, oyun boyunca değişmez):
 * - `depth`: su karosunun karaya uzaklığı (karo), kıyı 1.
 * - `flow`: akış yönü × gücü. Nehir haritanın üst kenarından alt kenarına akar; kenara
 *   değmeyen göller durgun, nehre bağlı geniş göllerde akış zayıflar.
 */

export interface WaterField {
  /** Su karosunun en yakın karaya uzaklığı (1 = kıyı); karada 0. */
  depth: Uint8Array;
  /** Karo başına akış (dünya x, z); uzunluğu akış gücü (0..1). */
  flowX: Float32Array;
  flowZ: Float32Array;
}

/** Derinlik bu karo sayısında tam koyuya ulaşır. */
const DEEP_TILES = 3;

export function waterField(map: WorldMap): WaterField {
  const water = (x: number, y: number) => x >= 0 && y >= 0 && x < mapSize() && y < mapSize() && map.terrain[tileIndex(x, y)] === TERRAIN.water;
  const depth = new Uint8Array(tileCount());
  // Karaya uzaklık: kıyı karolarından içe doğru genişleyen arama.
  let front: number[] = [];
  for (let i = 0; i < tileCount(); i++) {
    if (map.terrain[i] !== TERRAIN.water) continue;
    const x = i % mapSize();
    const y = (i - x) / mapSize();
    if (!water(x - 1, y) || !water(x + 1, y) || !water(x, y - 1) || !water(x, y + 1)) {
      depth[i] = 1;
      front.push(i);
    }
  }
  for (let d = 2; front.length > 0 && d < 250; d++) {
    const next: number[] = [];
    for (const i of front) {
      const x = i % mapSize();
      const y = (i - x) / mapSize();
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
        if (!water(nx, ny)) continue;
        const j = tileIndex(nx, ny);
        if (depth[j] === 0) {
          depth[j] = d;
          next.push(j);
        }
      }
    }
    front = next;
  }

  // Akış: üst kenardaki sudan başlayan yol uzaklığının artış yönü.
  const along = new Int32Array(tileCount()).fill(-1);
  front = [];
  for (let x = 0; x < mapSize(); x++) {
    if (water(x, 0)) {
      along[tileIndex(x, 0)] = 0;
      front.push(tileIndex(x, 0));
    }
  }
  for (let d = 1; front.length > 0; d++) {
    const next: number[] = [];
    for (const i of front) {
      const x = i % mapSize();
      const y = (i - x) / mapSize();
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
        if (!water(nx, ny)) continue;
        const j = tileIndex(nx, ny);
        if (along[j]! < 0) {
          along[j] = d;
          next.push(j);
        }
      }
    }
    front = next;
  }
  const flowX = new Float32Array(tileCount());
  const flowZ = new Float32Array(tileCount());
  const rawX = new Float32Array(tileCount());
  const rawZ = new Float32Array(tileCount());
  const at = (x: number, y: number, fallback: number) => (water(x, y) && along[tileIndex(x, y)]! >= 0 ? along[tileIndex(x, y)]! : fallback);
  for (let i = 0; i < tileCount(); i++) {
    if (along[i]! < 0) continue;
    const x = i % mapSize();
    const y = (i - x) / mapSize();
    const a = along[i]!;
    let gx = at(x + 1, y, a) - at(x - 1, y, a);
    let gz = at(x, y + 1, a) - at(x, y - 1, a);
    if (gx === 0 && gz === 0) gz = 1;
    const len = Math.hypot(gx, gz);
    gx /= len;
    gz /= len;
    // Satırdaki kesintisiz su genişliği: nehir dar (~5), göl geniş; geniş yerde akış yavaşlar.
    let w = 1;
    for (let k = x - 1; water(k, y); k--) w++;
    for (let k = x + 1; water(k, y); k++) w++;
    const strength = THREE.MathUtils.clamp(9 / w, 0.15, 1);
    rawX[i] = gx * strength;
    rawZ[i] = gz * strength;
  }
  // Yumuşatma: karo karo kırık yön değişimi olmasın.
  for (let i = 0; i < tileCount(); i++) {
    if (map.terrain[i] !== TERRAIN.water) continue;
    const x = i % mapSize();
    const y = (i - x) / mapSize();
    let sx = 0;
    let sz = 0;
    let n = 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (!water(x + dx, y + dy)) continue;
        const j = tileIndex(x + dx, y + dy);
        sx += rawX[j]!;
        sz += rawZ[j]!;
        n++;
      }
    }
    flowX[i] = sx / n;
    flowZ[i] = sz / n;
  }
  return { depth, flowX, flowZ };
}

/** Kıyı karosunun su derinliği 0..1 (gölgelendirici ve yatak rengi için). */
export function depth01(field: WaterField, i: number): number {
  return Math.min(1, Math.max(0, (field.depth[i]! - 1) / DEEP_TILES));
}

/**
 * Su malzemesi. Köşe öznitelikleri: `aDepth` (0 kıyı .. 1 derin), `aFlow` (akış).
 * Malzeme rengi derin suyun rengidir (mevsimle değişir); sığ su ondan açık ve şeffaftır.
 */
export function waterMaterial(color: number): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 1 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.time;
    shader.uniforms.uSnow = shared.snow;
    shader.vertexShader =
      'uniform float uTime;\nattribute float aDepth;\nattribute vec2 aFlow;\nvarying vec3 vWPos;\nvarying float vDepth;\nvarying vec2 vFlow;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 wp0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
        transformed.y += (sin(wp0.x * 0.9 + uTime * 1.1) * 0.015 + cos(wp0.z * 0.7 - uTime * 0.8) * 0.015) * aDepth;
        vWPos = wp0;
        vDepth = aDepth;
        vFlow = aFlow;`,
      );
    shader.fragmentShader =
      `uniform float uTime;
uniform float uSnow;
varying vec3 vWPos;
varying float vDepth;
varying vec2 vFlow;
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 p = vWPos.xz;
        float strength = length(vFlow);
        vec2 dir = strength > 0.001 ? vFlow / strength : vec2(0.0, 1.0);
        vec2 side = vec2(-dir.y, dir.x);
        // Akış koordinatı: boyuna kayan, enine sabit.
        vec2 fp = vec2(dot(p, side) * 2.2, dot(p, dir) * 0.55 - uTime * (0.25 + strength * 0.9));
        float streak = smoothstep(0.62, 0.9, wNoise(fp)) * smoothstep(0.62, 0.9, wNoise(fp * 1.9 + 7.3));
        // Durgun suda yavaş dalgacık.
        float ripple = wNoise(p * 1.3 + vec2(uTime * 0.12, -uTime * 0.09));
        float sh = 1.0 - vDepth;
        vec3 shallow = mix(diffuseColor.rgb, vec3(0.50, 0.70, 0.64), 0.55);
        diffuseColor.rgb = mix(diffuseColor.rgb * (0.92 + ripple * 0.12), shallow, sh * 0.85);
        diffuseColor.rgb += vec3(0.16, 0.19, 0.19) * streak * strength * (1.0 - uSnow * 0.8);
        // Parıltı
        float wv = sin(p.x * 1.7 + p.y * 0.4 + uTime * 1.3) * sin(p.y * 1.3 - p.x * 0.3 - uTime * 0.9);
        diffuseColor.rgb += vec3(0.10, 0.13, 0.14) * smoothstep(0.7, 1.0, wv) * (1.0 - uSnow * 0.7) * (0.4 + vDepth * 0.6);
        // Kıyı köpüğü: kıyıya yakın, kırık çizgi.
        float foamBand = smoothstep(0.22, 0.0, vDepth);
        float foam = foamBand * smoothstep(0.35, 0.75, wNoise(p * 2.6 + dir * uTime * 0.4) + foamBand * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.94), foam * 0.7 * (1.0 - uSnow));
        // Kış: kıyıdan içe buz.
        float ice = uSnow * smoothstep(0.55 * uSnow + 0.05, 0.0, vDepth + (wNoise(p * 0.8) - 0.5) * 0.25);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.92, 0.96), ice * 0.9);
        diffuseColor.a = mix(0.62, 0.93, vDepth);
        diffuseColor.a = max(diffuseColor.a, max(foam * 0.9, ice));`,
      );
  };
  mat.customProgramCacheKey = () => 'water2';
  return mat;
}

/** Kıyı şeridindeki karoların alt bölünmesi (kenar başına). */
export const SHORE_SUB = 4;

/**
 * Yumuşak kıyı yüzeyi. Su/kara karo merkezlerinde 1/0 değer taşır; aradaki noktalarda çift
 * doğrusal karışım `w` kıyı çizgisini (w = 0,5) karo merdiveni yerine yuvarlak bir eğri yapar.
 * Kıyı şeridi (8 komşusunda hem su hem kara olan karolar) `SHORE_SUB`×`SHORE_SUB` bölünür; şerit
 * dışında w sabit (hep su ya da hep kara) olduğundan kaba ve ince ağ arasında çatlak oluşmaz.
 * Koordinatlar karo biriminde: (px, py) = (x, y) karo köşesi.
 */
export class ShoreSurface {
  readonly band = new Uint8Array(tileCount());

  constructor(
    private readonly map: WorldMap,
    private readonly field: WaterField,
  ) {
    for (let y = 0; y < mapSize(); y++) {
      for (let x = 0; x < mapSize(); x++) {
        let wet = 0;
        let dry = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) (this.isWater(x + dx, y + dy) ? wet++ : dry++);
        if (wet > 0 && dry > 0) this.band[tileIndex(x, y)] = 1;
      }
    }
  }

  /** Harita dışı en yakın kenar karosu sayılır (nehir dışarı akmaya devam eder). */
  isWater(x: number, y: number): boolean {
    const cx = Math.min(mapSize() - 1, Math.max(0, x));
    const cy = Math.min(mapSize() - 1, Math.max(0, y));
    return this.map.terrain[tileIndex(cx, cy)] === TERRAIN.water;
  }

  /** Dört komşu karo merkezi ve çift doğrusal ağırlıkları. */
  private corners(px: number, py: number): [number, number, number][] {
    const cx = px - 0.5;
    const cy = py - 0.5;
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    const fx = cx - x0;
    const fy = cy - y0;
    return [
      [x0, y0, (1 - fx) * (1 - fy)],
      [x0 + 1, y0, fx * (1 - fy)],
      [x0, y0 + 1, (1 - fx) * fy],
      [x0 + 1, y0 + 1, fx * fy],
    ];
  }

  /** Su oranı 0..1. */
  w(px: number, py: number): number {
    let v = 0;
    for (const [x, y, k] of this.corners(px, py)) if (this.isWater(x, y)) v += k;
    return v;
  }

  /** Zemin yüksekliği: karada 0, kıyı çizgisinden yatağa doğru iner. */
  height(px: number, py: number, bedY: number): number {
    return bedY * THREE.MathUtils.smoothstep(this.w(px, py), 0.25, 1);
  }

  /** Su köşe öznitelikleri: derinlik 0..1 ve akış. */
  waterAttrs(px: number, py: number): { depth: number; fx: number; fz: number } {
    let d = 0;
    let fx = 0;
    let fz = 0;
    let wsum = 0;
    for (const [x, y, k] of this.corners(px, py)) {
      if (!this.isWater(x, y)) continue;
      const i = tileIndex(Math.min(mapSize() - 1, Math.max(0, x)), Math.min(mapSize() - 1, Math.max(0, y)));
      d += k * depth01(this.field, i);
      fx += k * this.field.flowX[i]!;
      fz += k * this.field.flowZ[i]!;
      wsum += k;
    }
    const w = this.w(px, py);
    const edge = THREE.MathUtils.clamp((w - 0.5) * 2, 0, 1);
    return { depth: Math.min(1, edge * 0.45 + d * 0.55 + (edge >= 1 ? 0.12 : 0)), fx: wsum > 0 ? fx / wsum : 0, fz: wsum > 0 ? fz / wsum : 0 };
  }

  /**
   * Ortak köşeli ızgara kurar: `include` karoları dahil, kıyı şeridindekiler alt bölünür.
   * `vertex(px, py)` köşeyi ekleyip sırasını döndürür; sonuç üçgen dizinleridir.
   */
  grid(include: (x: number, y: number) => boolean, vertex: (px: number, py: number) => number): number[] {
    const S = SHORE_SUB;
    const L = mapSize() * S + 1;
    const ids = new Int32Array(L * L).fill(-1);
    const at = (lx: number, ly: number) => {
      const k = ly * L + lx;
      if (ids[k]! < 0) ids[k] = vertex(lx / S, ly / S);
      return ids[k]!;
    };
    const index: number[] = [];
    for (let y = 0; y < mapSize(); y++) {
      for (let x = 0; x < mapSize(); x++) {
        if (!include(x, y)) continue;
        const n = this.band[tileIndex(x, y)] ? S : 1;
        const step = S / n;
        for (let j = 0; j < n; j++) {
          for (let i = 0; i < n; i++) {
            const lx = x * S + i * step;
            const ly = y * S + j * step;
            const a = at(lx, ly);
            const b = at(lx + step, ly);
            const c = at(lx, ly + step);
            const d = at(lx + step, ly + step);
            index.push(a, c, b, b, c, d);
          }
        }
      }
    }
    return index;
  }
}

/**
 * Su yüzeyi ağı: su karoları ve kıyı şeridi (kıyıda alt bölünmüş). Kenarı kıyının altında kalır;
 * görünen su çizgisi zeminle kesiştiği yuvarlak eğridir. Derinlik ve akış köşelerde.
 */
export function buildWaterMesh(surface: ShoreSurface, mat: THREE.Material, y: number): THREE.Mesh {
  const pos: number[] = [];
  const dep: number[] = [];
  const flow: number[] = [];
  const index = surface.grid(
    (x, ty) => surface.isWater(x, ty) || surface.band[tileIndex(x, ty)] === 1,
    (px, py) => {
      const a = surface.waterAttrs(px, py);
      pos.push(tileToWorldX(px), 0, tileToWorldZ(py));
      dep.push(a.depth);
      flow.push(a.fx, a.fz);
      return dep.length - 1;
    },
  );
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1));
  geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

/** Zemin ağı: kıyı şeridi alt bölünmüş, yükseklik yumuşak kıyı yüzeyinden. */
export function buildGroundGeometry(surface: ShoreSurface, bedY: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const index = surface.grid(
    () => true,
    (px, py) => {
      pos.push(tileToWorldX(px), surface.height(px, py, bedY), tileToWorldZ(py));
      // DataTexture'ın 0. satırı +z kenarıdır.
      uv.push(px / mapSize(), 1 - py / mapSize());
      return uv.length / 2 - 1;
    },
  );
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Zemin malzemesi: su çizgisinin hemen üstünde ıslak, koyu kum şeridi. */
export function groundMaterial(map: THREE.Texture, waterY: number): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ map });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.time;
    shader.vertexShader = 'varying float vGY;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGY = transformed.y;');
    shader.fragmentShader =
      'uniform float uTime;\nvarying float vGY;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float wet = smoothstep(${(waterY + 0.13).toFixed(3)}, ${(waterY + 0.01).toFixed(3)}, vGY + sin(uTime * 0.9) * 0.008);
        diffuseColor.rgb *= 1.0 - 0.28 * wet;`,
      );
  };
  mat.customProgramCacheKey = () => 'ground-wet';
  return mat;
}

/** Harita dışına uzanan nehir şeridi: derin ve akan suyun öznitelikleriyle. */
export function riverStrip(width: number, length: number, flowZ: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, length, 1, 4).rotateX(-Math.PI / 2);
  const n = geo.getAttribute('position').count;
  const dep = new Float32Array(n).fill(1);
  const flow = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) flow[i * 2 + 1] = flowZ;
  geo.setAttribute('aDepth', new THREE.BufferAttribute(dep, 1));
  geo.setAttribute('aFlow', new THREE.BufferAttribute(flow, 2));
  return geo;
}

// ---------- Kıyı süsleri ----------

/** Kamış: birkaç ince, uca doğru daralan sap; bazılarında kahverengi püskül. */
function reedGeometry(): THREE.BufferGeometry {
  const parts: Parameters<typeof coloredMerge>[0] = [];
  const stems = [
    [0, 0, 0.62, 0.05],
    [0.07, 0.04, 0.5, -0.12],
    [-0.06, 0.05, 0.56, 0.14],
    [0.03, -0.07, 0.44, 0.2],
    [-0.04, -0.05, 0.38, -0.2],
  ] as const;
  stems.forEach(([x, z, h, lean], k) => {
    parts.push({ geo: GEO.cone4, color: k % 2 ? 0xd0d0d0 : 0xffffff, s: [0.035, h, 0.035], p: [x, 0, z], rotZ: lean, rotX: lean * 0.6 });
  });
  // Püsküller gerçek renkli olmalı ama malzeme mevsim rengiyle çarpar: koyu kahve en yakın sonuç.
  parts.push({ geo: GEO.cyl6, color: 0x3a2a1a, s: [0.035, 0.1, 0.035], p: [0.0, 0.5, 0.03], rotZ: 0.05 });
  parts.push({ geo: GEO.cyl6, color: 0x3a2a1a, s: [0.032, 0.09, 0.032], p: [-0.09, 0.43, 0.08], rotZ: 0.14 });
  return coloredMerge(parts);
}

/** Nilüfer yaprağı: suya yatık yassı, çentikli disk; bazen çiçekli. */
function lilyGeometry(flower: boolean): THREE.BufferGeometry {
  const parts: Parameters<typeof coloredMerge>[0] = [
    { geo: GEO.cyl, color: 0x55803a, s: [0.34, 0.012, 0.34], p: [0, 0, 0] },
    { geo: GEO.cyl, color: 0x4a7232, s: [0.22, 0.012, 0.22], p: [0.22, 0.004, 0.12] },
  ];
  if (flower) parts.push({ geo: GEO.ico, color: 0xf2d2de, s: [0.11, 0.07, 0.11], p: [0.02, 0.01, 0.02] });
  return coloredMerge(parts);
}

/** Kıyı süsleri: kamış (karada, suya yakın), çakıl (kıyı karosunda), nilüfer (durgun suda). */
export class ShoreDecor {
  readonly group = new THREE.Group();
  /** Kamış mevsim rengiyle boyanır (TerrainView ayarlar); nilüfer gerçek renkli. */
  readonly reedMat = lambert(0x7c8f45, { snow: true, vertexColors: true, wind: { amp: 0.12, base: 0.05, speed: 1.8 } });
  readonly lilyMat = lambert(0xffffff, { vertexColors: true });
  private readonly lilies: THREE.InstancedMesh[] = [];
  /** Aday yerler (karo + matris); dolu ya da yol olan karolarda gösterilmez. */
  private readonly sets: { mesh: THREE.InstancedMesh; items: { tile: number; mt: THREE.Matrix4 }[] }[] = [];

  constructor(map: WorldMap, field: WaterField, waterY: number) {
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const isWater = (x: number, y: number) => x >= 0 && y >= 0 && x < mapSize() && y < mapSize() && map.terrain[tileIndex(x, y)] === TERRAIN.water;

    // Kamış ve çakıl: karada, suya komşu karolarda; suya bakan kenara yaslanır.
    const reeds: { tile: number; mt: THREE.Matrix4 }[] = [];
    const pebbles: { tile: number; mt: THREE.Matrix4 }[] = [];
    for (let y = 0; y < mapSize(); y++) {
      for (let x = 0; x < mapSize(); x++) {
        const i = tileIndex(x, y);
        if (map.terrain[i] !== TERRAIN.grass) continue;
        let wx = 0;
        let wz = 0;
        let calm = 0;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          if (!isWater(x + dx, y + dy)) continue;
          wx += dx;
          wz += dy;
          const j = tileIndex(x + dx, y + dy);
          calm = Math.max(calm, 1 - Math.hypot(field.flowX[j]!, field.flowZ[j]!));
        }
        if (wx === 0 && wz === 0) continue;
        const len = Math.hypot(wx, wz);
        wx /= len;
        wz /= len;
        // Durgun kıyıda (göl) kamış daha sık.
        const nReed = tileHash(x, y, 71) < 0.18 + calm * 0.4 ? 1 + Math.floor(tileHash(x, y, 72) * 3) : 0;
        for (let k = 0; k < nReed; k++) {
          const along = (tileHash(x, y, 73 + k) - 0.5) * 0.8;
          const sz = 0.8 + tileHash(x, y, 76 + k) * 0.6;
          p.set(tileToWorldX(x + 0.5) + wx * 0.42 - wz * along, -0.02, tileToWorldZ(y + 0.5) + wz * 0.42 + wx * along);
          q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, tileHash(x, y, 79 + k) * 6.28);
          reeds.push({ tile: i, mt: new THREE.Matrix4().compose(p, q, s.set(sz, sz * (0.85 + tileHash(x, y, 82 + k) * 0.4), sz)) });
        }
        if (tileHash(x, y, 85) < 0.22) {
          for (let k = 0; k < 3; k++) {
            const along = (tileHash(x, y, 86 + k) - 0.5) * 0.9;
            const sz = 0.06 + tileHash(x, y, 89 + k) * 0.08;
            p.set(tileToWorldX(x + 0.5) + wx * 0.3 - wz * along, -0.01, tileToWorldZ(y + 0.5) + wz * 0.3 + wx * along);
            q.setFromEuler(new THREE.Euler(tileHash(x, y, 92 + k), tileHash(x, y, 95 + k) * 6, 0));
            pebbles.push({ tile: i, mt: new THREE.Matrix4().compose(p, q, s.set(sz * 1.3, sz * 0.7, sz)) });
          }
        }
      }
    }
    const reedMesh = new THREE.InstancedMesh(reedGeometry(), this.reedMat, Math.max(1, reeds.length));
    reedMesh.castShadow = true;
    reedMesh.receiveShadow = true;
    const pebbleMesh = new THREE.InstancedMesh(GEO.dodeca, lambert(0x8f8a80, { snow: true }), Math.max(1, pebbles.length));
    pebbleMesh.receiveShadow = true;
    this.sets.push({ mesh: reedMesh, items: reeds }, { mesh: pebbleMesh, items: pebbles });
    this.group.add(reedMesh, pebbleMesh);

    // Nilüfer: durgun suyun kıyıya yakın (ama kıyıda olmayan) karolarında.
    const pads: { tile: number; mt: THREE.Matrix4; flower: boolean }[] = [];
    for (let i = 0; i < tileCount(); i++) {
      if (map.terrain[i] !== TERRAIN.water) continue;
      const d = field.depth[i]!;
      if (d < 2 || d > 4) continue;
      if (Math.hypot(field.flowX[i]!, field.flowZ[i]!) > 0.45) continue;
      const x = i % mapSize();
      const y = (i - x) / mapSize();
      if (tileHash(x, y, 101) > 0.3) continue;
      const n = 1 + Math.floor(tileHash(x, y, 102) * 3);
      for (let k = 0; k < n; k++) {
        const sz = 0.7 + tileHash(x, y, 103 + k) * 0.6;
        p.set(tileToWorldX(x + 0.15 + tileHash(x, y, 106 + k) * 0.7), waterY + 0.01, tileToWorldZ(y + 0.15 + tileHash(x, y, 109 + k) * 0.7));
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, tileHash(x, y, 112 + k) * 6.28);
        pads.push({ tile: i, mt: new THREE.Matrix4().compose(p, q, s.set(sz, 1, sz)), flower: tileHash(x, y, 115 + k) < 0.25 });
      }
    }
    for (const flower of [false, true]) {
      const list = pads.filter((pd) => pd.flower === flower);
      const mesh = new THREE.InstancedMesh(lilyGeometry(flower), this.lilyMat, Math.max(1, list.length));
      mesh.receiveShadow = true;
      this.sets.push({ mesh, items: list });
      this.lilies.push(mesh);
      this.group.add(mesh);
    }
  }

  /** Yerleşim değişince: bina ya da yol olan karolardaki süsleri gizler. */
  update(occupancy: Int32Array, road: Uint8Array): void {
    for (const { mesh, items } of this.sets) {
      let n = 0;
      for (const it of items) if (occupancy[it.tile] === 0 && !road[it.tile]) mesh.setMatrixAt(n++, it.mt);
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }

  /** Nilüferler kışın görünmez; kamış rengi mevsimin ot renginden türetilir. */
  setSeason(winter: boolean, leaves: THREE.Color, tuft: THREE.Color): void {
    for (const l of this.lilies) l.visible = !winter;
    this.reedMat.color.copy(tuft).lerp(leaves, 0.25);
  }

  /** Kalite düşükken süsler gizlenebilir. */
  setVisible(on: boolean): void {
    this.group.visible = on;
  }
}
