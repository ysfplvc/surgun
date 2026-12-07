import * as THREE from 'three';
import { lambert } from './kit';

/**
 * Ortak renk paleti (GDD 19: sıcak renkli, okunaklı low-poly ortaçağ).
 * Malzemeler paylaşılır; mevsimle değişenler (yaprak, çimen) arazi görünümünce boyanır.
 */

const basic = (color: number, opts: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, ...opts });

/** Mevsimle rengi değişen malzemeler. TerrainView her karede günceller. */
export const SEASONAL = {
  /** Yapraklı ağaç tacı (bahçe, meyve ağaçları). */
  leaves: lambert(0x5d9a3e, { snow: true, wind: { amp: 0.035, base: 0.5 } }),
  /** İğne yapraklı ağaç. */
  needles: lambert(0x3f6f3a, { snow: true, wind: { amp: 0.025, base: 0.4 } }),
  /** Bina içindeki çimen zemin (otlak, mezarlık, bahçe). */
  grass: lambert(0x76a34c, { snow: true }),
  /** Ot tutamları ve çalılar. */
  tuft: lambert(0x6a9a40, { snow: true, wind: { amp: 0.25, base: 0.0, speed: 2.2 } }),
};
for (const m of Object.values(SEASONAL)) m.userData.seasonal = true;

export const M = {
  plaster: lambert(0xe6d6b0),
  plasterWarm: lambert(0xdcc193),
  whitewash: lambert(0xf1ebd9),
  timber: lambert(0x5a3c24),
  wood: lambert(0x8a6038, { snow: true }),
  woodDark: lambert(0x5e4128, { snow: true }),
  plank: lambert(0xa87d4b, { snow: true }),
  roofTile: lambert(0xa65232, { snow: true }),
  roofTileDark: lambert(0x84402a, { snow: true }),
  thatch: lambert(0xc9a45c, { snow: true }),
  thatchDark: lambert(0xa98747, { snow: true }),
  slate: lambert(0x5a6470, { snow: true }),
  stone: lambert(0xaba79d, { snow: true }),
  stoneDark: lambert(0x8a867d, { snow: true }),
  cobble: lambert(0xbcae92), // meydan çiğnenir, kar tutmaz
  canvas: lambert(0xece0bd, { snow: true }),
  canvasRed: lambert(0xb5523b, { snow: true }),
  canvasBlue: lambert(0x55739a, { snow: true }),
  door: lambert(0x5b3a22),
  window: lambert(0x343b47),
  windowFrame: lambert(0xe9dfc4),
  soil: lambert(0x6e4f33, { snow: true }),
  furrow: lambert(0x584029, { snow: true }),
  soilFallow: lambert(0x8d6d4a, { snow: true }),
  wheatGreen: lambert(0x8fb850, { snow: true, wind: { amp: 0.12, base: 0.02, speed: 2 } }),
  wheatRipe: lambert(0xdcb84c, { snow: true, wind: { amp: 0.12, base: 0.02, speed: 2 } }),
  barleyGreen: lambert(0xa9b964, { snow: true, wind: { amp: 0.12, base: 0.02, speed: 2 } }),
  barleyRipe: lambert(0xc9a95a, { snow: true, wind: { amp: 0.12, base: 0.02, speed: 2 } }),
  vegGreen: lambert(0x58a04a, { snow: true }),
  vegRipe: lambert(0x3d7f35, { snow: true }),
  iron: lambert(0x55585c),
  leather: lambert(0x8b5a33),
  cloth: lambert(0x7d8fb0),
  wool: lambert(0xf1ece0, { snow: true }),
  crate: lambert(0xa07a4c, { snow: true }),
  barrel: lambert(0x7a5230, { snow: true }),
  hay: lambert(0xd8b860, { snow: true }),
  water: lambert(0x4a86b0),
  grave: lambert(0x8d8a82, { snow: true }),
  brick: lambert(0xa4553a, { snow: true }),
  lumber: lambert(0xd0a870, { snow: true }),
  clay: lambert(0x9a6b4a, { snow: true }),
  cheese: lambert(0xe0b850),
  apple: lambert(0xc0392b),
  blossom: lambert(0xf3d3dc),
  gold: lambert(0xd8a93a),
  charred: lambert(0x2e2620),
  scaffold: lambert(0xc9a26e),
  foundation: lambert(0x9b7b55, { snow: true }),
  bed: lambert(0x7a6a50),
  // Ayrıntılı modeller (görsel geliştirme)
  shingle: lambert(0x8f7656, { snow: true }),
  shingleDark: lambert(0x7d664b, { snow: true }),
  moss: lambert(0x7f7f50, { snow: true }),
  rope: lambert(0xb89c68),
  burlap: lambert(0xc4ab7c, { snow: true }),
  wicker: lambert(0xb48a52, { snow: true }),
  berry: lambert(0x6b2348),
  mushroom: lambert(0xc9a77a),
  herb: lambert(0x6f8a3c),
  fish: lambert(0xa7b2b8),
  hide: lambert(0xb48858),
  gravel: lambert(0x9c9384, { snow: true }),
  rock: lambert(0x9a958a, { snow: true }),
  rockDark: lambert(0x7b776e, { snow: true }),
  brickDark: lambert(0x82412c, { snow: true }),
  copper: lambert(0xc47342, { snow: true }),
  bread: lambert(0xc8843e),
  breadDark: lambert(0xa6652c),
  glow: basic(0xff8a3a),
  fire: basic(0xffa040),
  flame: basic(0xff6a1a),
  flameCore: basic(0xffd060),
  steam: lambert(0xe9eef0, { transparent: true, opacity: 0.55 }),
  selection: new THREE.LineBasicMaterial({ color: 0xfbbf24 }),
};
