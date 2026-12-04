import { MAP_SIZE } from '../data/map';
import { inBounds, tileIndex, type WorldMap } from './map';
import { isWalkable } from './placement';

/**
 * Karo ızgarasında A* yol bulma (GDD 13). 8 yönlü; köşeden kesmez.
 * Şimdilik görselleştirmedeki köylü yürüyüşü kullanıyor; M3'te taşıma
 * işleri de bunu kullanacak (yollar o zaman daha ucuz maliyet alacak).
 */

export interface Tile {
  x: number;
  y: number;
}

const SQRT2 = Math.SQRT2;
const N = MAP_SIZE * MAP_SIZE;

// Tekrar tekrar ayırmamak için paylaşılan çalışma dizileri (yol bulma eşzamanlı çağrılmaz).
const gScore = new Float32Array(N);
const parent = new Int32Array(N);
const visitStamp = new Uint32Array(N);
const closedStamp = new Uint32Array(N);
let stamp = 0;

/** İkili yığın (öncelik kuyruğu): [f, düğüm] çiftleri. */
class Heap {
  private f: number[] = [];
  private node: number[] = [];
  get size(): number {
    return this.node.length;
  }
  push(f: number, node: number): void {
    this.f.push(f);
    this.node.push(node);
    let i = this.node.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.f[p]! <= this.f[i]!) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): number {
    const top = this.node[0]!;
    const lastF = this.f.pop()!;
    const lastN = this.node.pop()!;
    if (this.node.length > 0) {
      this.f[0] = lastF;
      this.node[0] = lastN;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < this.node.length && this.f[l]! < this.f[m]!) m = l;
        if (r < this.node.length && this.f[r]! < this.f[m]!) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number): void {
    [this.f[a], this.f[b]] = [this.f[b]!, this.f[a]!];
    [this.node[a], this.node[b]] = [this.node[b]!, this.node[a]!];
  }
}

function heuristic(x: number, y: number, tx: number, ty: number): number {
  const dx = Math.abs(x - tx);
  const dy = Math.abs(y - ty);
  return Math.max(dx, dy) + (SQRT2 - 1) * Math.min(dx, dy);
}

/**
 * `from`'dan `to`'ya karo yolu (iki uç dahil). Yol yoksa null.
 * Başlangıç ve hedef karosu engelli olsa bile kabul edilir (köylü bina kapısında olabilir).
 */
export function findPath(
  map: WorldMap,
  blocking: Int32Array,
  from: Tile,
  to: Tile,
  maxExpanded = 20_000,
): Tile[] | null {
  if (!inBounds(from.x, from.y) || !inBounds(to.x, to.y)) return null;
  stamp++;
  const start = tileIndex(from.x, from.y);
  const goal = tileIndex(to.x, to.y);
  const open = new Heap();
  gScore[start] = 0;
  parent[start] = -1;
  visitStamp[start] = stamp;
  open.push(heuristic(from.x, from.y, to.x, to.y), start);

  let expanded = 0;
  while (open.size > 0) {
    const cur = open.pop();
    if (cur === goal) return reconstruct(goal);
    if (closedStamp[cur] === stamp) continue;
    closedStamp[cur] = stamp;
    if (++expanded > maxExpanded) return null;

    const cx = cur % MAP_SIZE;
    const cy = (cur - cx) / MAP_SIZE;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        const ni = tileIndex(nx, ny);
        if (ni !== goal && !isWalkable(map, blocking, nx, ny)) continue;
        // Çaprazda köşe kesme yok: iki yan karo da açık olmalı.
        if (dx !== 0 && dy !== 0 && (!isWalkable(map, blocking, cx + dx, cy) || !isWalkable(map, blocking, cx, cy + dy))) {
          continue;
        }
        if (closedStamp[ni] === stamp) continue;
        const g = gScore[cur]! + (dx !== 0 && dy !== 0 ? SQRT2 : 1);
        if (visitStamp[ni] !== stamp || g < gScore[ni]!) {
          visitStamp[ni] = stamp;
          gScore[ni] = g;
          parent[ni] = cur;
          open.push(g + heuristic(nx, ny, to.x, to.y), ni);
        }
      }
    }
  }
  return null;
}

function reconstruct(goal: number): Tile[] {
  const path: Tile[] = [];
  for (let i = goal; i !== -1; i = parent[i]!) {
    const x = i % MAP_SIZE;
    path.push({ x, y: (i - x) / MAP_SIZE });
  }
  return path.reverse();
}
