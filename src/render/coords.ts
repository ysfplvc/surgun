import { MAP_SIZE } from '../data/map';

/**
 * Karo ↔ dünya dönüşümü. 1 karo = 1 dünya birimi; harita merkezi dünyanın (0, 0) noktası.
 * Karo (x, y) → dünya (x, z). Karonun ortası: +0,5.
 */
export const HALF_MAP = MAP_SIZE / 2;

export function tileToWorldX(x: number): number {
  return x - HALF_MAP;
}

export function tileToWorldZ(y: number): number {
  return y - HALF_MAP;
}

export function worldToTile(wx: number, wz: number): { x: number; y: number } {
  return { x: Math.floor(wx + HALF_MAP), y: Math.floor(wz + HALF_MAP) };
}

/** Görsel çeşitlilik için karoya bağlı sabit sözde rastgele sayı 0..1 (simülasyonu etkilemez). */
export function tileHash(x: number, y: number, salt = 0): number {
  let h = Math.imul(x + 1, 0x27d4eb2d) ^ Math.imul(y + 1, 0x165667b1) ^ Math.imul(salt + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Yumuşak değer gürültüsü 0..1 (görsel arazi süsü için; simülasyonu etkilemez). */
export function valueNoise(x: number, y: number, salt = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = tileHash(xi, yi, salt);
  const b = tileHash(xi + 1, yi, salt);
  const c = tileHash(xi, yi + 1, salt);
  const d = tileHash(xi + 1, yi + 1, salt);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
