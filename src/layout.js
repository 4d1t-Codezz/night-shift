// Where every building stands. Plots are handed out in the order files first appear and never change hands,
// so adding a file can never move a building that is already there.
import { look } from './rules.js';
export const P = 72, HALF = 36, CURB = 29, WALK = 26.5, LOT = 12.5, REACH = 4; // metres: block pitch, street centre, kerb, footpath, plot centre; blocks out from the yard
const key = (i, j) => i + ',' + j, LOTS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
export const folderOf = n => { const p = n.split('/'); return p.length < 2 ? '' : p.slice(0, Math.min(2, p.length - 1)).join('/'); };
export class District {
  constructor(ci = 0, cj = 0) { this.ci = ci; this.cj = cj; this.cells = new Map([[key(0, 0), { i: 0, j: 0, yard: true, n: 4, at: 0 }]]); this.lots = []; this.by = {}; this.full = 0; }
  get x() { return this.ci * P; } get z() { return this.cj * P; }
  // Gives file number `f` a plot. Returns the plot, or null when the district is full.
  add(f, name, kind) {
    const dir = folderOf(name); let c = (this.by[dir] || []).find(c => c.n < 4);
    if (!c) { // a folder takes the free block nearest to its own blocks and to the middle, always touching one that is already there
      const own = this.by[dir] || []; let best = 1e9;
      for (let i = -REACH; i <= REACH; i++) for (let j = -REACH; j <= REACH; j++) {
        if (this.cells.has(key(i, j)) || ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => this.cells.has(key(i + a, j + b)))) continue;
        let s = Math.hypot(i, j * 1.02) + 0.001 * Math.atan2(j, i); for (const o of own) s += 0.35 * (Math.abs(o.i - i) + Math.abs(o.j - j)) / own.length; if (s < best) { best = s; c = { i, j, n: 0 }; }
      }
      if (!c) { this.full++; return null; } this.cells.set(key(c.i, c.j), c); (this.by[dir] ??= []).push(c);
    }
    const [sx, sz] = LOTS[c.n++], l = look(name, kind), lot = { f, i: c.i, j: c.j, sx, sz, x: this.x + c.i * P + sx * LOT, z: this.z + c.j * P + sz * LOT, ...l }; this.lots[f] = lot; return lot;
  }
}
// Districts are placed on a wide spiral in the order projects began.
export const GAP = 2 * REACH + 3;
export function place(n) { let i = 0, j = 0, di = 1, dj = 0, leg = 1, k = 0, turns = 0; while (n-- > 0) { i += di; j += dj; if (++k === leg) { k = 0; [di, dj] = [-dj, di]; if (++turns % 2 === 0) leg++; } } return [i * GAP, j * GAP]; }
