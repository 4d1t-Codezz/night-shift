// Streets and footpaths. Vehicles keep to the right and find their way over street pieces; people walk round blocks and cross at corners.
import { P, HALF, CURB, WALK } from './layout.js';
const K = (i, j) => i + ',' + j; export const LANE = 1.9, PARK = 5.3;
export class Roads {
  constructor(x0 = 0, z0 = 0) { this.x0 = x0; this.z0 = z0; this.open = new Set([K(0, 0)]); }
  has(i, j) { return this.open.has(K(i, j)); }
  // A street piece is (block on its right, heading). It exists when there is a block on either side.
  street(i, j, hx, hz) { return this.has(i, j) || this.has(i + hz, j - hx); }
  next(i, j, hx, hz) { const rx = -hz, rz = hx; return [[i + hx, j + hz, hx, hz, 72], [i, j, rx, rz, 66], [i + hx - rx, j + hz - rz, -rx, -rz, 80], [i - rx, j - rz, -hx, -hz, 130]].filter(e => this.street(e[0], e[1], e[2], e[3])); }
  // kerb spot on the side (sx, sz) of block (i, j), `off` metres along that side
  spot(i, j, sx, sz, off) { return { i, j, hx: -sz, hz: sx, s: off * (-sz || sx), sx, sz }; }
  at(i, j, hx, hz, s, lane) { const rx = -hz, rz = hx; return [this.x0 + i * P - rx * (HALF - lane) + hx * s, this.z0 + j * P - rz * (HALF - lane) + hz * s]; }
  // Dijkstra over street pieces
  find(a, b) {
    const id = e => e[0] + ',' + e[1] + ',' + e[2] + ',' + e[3], goal = id([b.i, b.j, b.hx, b.hz]), s0 = [a.i, a.j, a.hx, a.hz]; if (id(s0) === goal && b.s > a.s + 14) return [s0];
    const dist = new Map(), prev = new Map(), open = []; for (const n of this.next(...s0)) { const k = id(n); if (!(dist.get(k) <= n[4])) { dist.set(k, n[4]); prev.set(k, null); open.push([n[4], n]); } }
    while (open.length) {
      let m = 0; for (let q = 1; q < open.length; q++) if (open[q][0] < open[m][0]) m = q; const [d, e] = open[m]; open[m] = open[open.length - 1]; open.pop(); const k = id(e); if (d > dist.get(k)) continue;
      if (k === goal) { const path = [e]; let p = prev.get(k); while (p) { path.push(p); p = prev.get(id(p)); } path.push(s0); return path.reverse(); }
      for (const n of this.next(e[0], e[1], e[2], e[3])) { const q = id(n), nd = d + n[4]; if (!(dist.get(q) <= nd)) { dist.set(q, nd); prev.set(q, e); open.push([nd, n]); } }
    }
    return null;
  }
  // A smooth line from kerb to kerb: points, running length, and which crossing each stretch belongs to.
  drive(a, b) {
    const path = this.find(a, b); if (!path) return null; const pts = [], E = 25, n = path.length; const put = (x, z, node) => { const l = pts.at(-1); if (!l || Math.hypot(l.x - x, l.z - z) > 0.3) pts.push({ x, z, node }); };
    const lat = (s, at, dir) => { const u = Math.min(1, Math.max(0, Math.abs(s - at) / 11)); return PARK + (LANE - PARK) * u * u * (3 - 2 * u); };
    for (let q = 0; q < n; q++) {
      const [i, j, hx, hz] = path[q], s0 = q ? -E : a.s, s1 = q < n - 1 ? E : b.s, m = Math.max(1, Math.ceil(Math.abs(s1 - s0) / 2.5));
      for (let k = 0; k <= m; k++) { const s = s0 + (s1 - s0) * k / m; let lane = LANE; if (!q) lane = Math.max(lane, lat(s, a.s)); if (q === n - 1) lane = Math.max(lane, lat(s, b.s)); put(...this.at(i, j, hx, hz, s, lane), null); }
      if (q < n - 1) { const [i2, j2, gx, gz] = path[q + 1], A = this.at(i, j, hx, hz, E, LANE), B = this.at(i2, j2, gx, gz, -E, LANE), same = hx === gx && hz === gz, back = hx === -gx && hz === -gz, node = K(i * 2 + hx + hz, j * 2 + hz - hx); const C = same ? null : back ? [(A[0] + B[0]) / 2 + hx * 14, (A[1] + B[1]) / 2 + hz * 14] : hx ? [B[0], A[1]] : [A[0], B[1]]; for (let k = 1; k <= 9; k++) { const t = k / 10, u = 1 - t; put(C ? u * u * A[0] + 2 * u * t * C[0] + t * t * B[0] : A[0] + (B[0] - A[0]) * t, C ? u * u * A[1] + 2 * u * t * C[1] + t * t * B[1] : A[1] + (B[1] - A[1]) * t, node); } }
    }
    return line(pts);
  }
  // footpath from one point on a block's path to another: along the block edge, over crossings at corners
  walk(a, b) { // a, b: {i, j, sx, sz, off}: a point on side (sx, sz)
    const pos = p => [this.x0 + p.i * P + (p.sx ? p.sx * WALK : p.off), this.z0 + p.j * P + (p.sz ? p.sz * WALK : p.off)], A = pos(a), B = pos(b); if (a.i === b.i && a.j === b.j && a.sx === b.sx && a.sz === b.sz) return line([{ x: A[0], z: A[1] }, { x: B[0], z: B[1] }]);
    const at = c => [this.x0 + c[0] * P + c[2] * WALK, this.z0 + c[1] * P + c[3] * WALK], id = c => c.join(), ends = p => p.sx ? [[p.i, p.j, p.sx, 1], [p.i, p.j, p.sx, -1]] : [[p.i, p.j, 1, p.sz], [p.i, p.j, -1, p.sz]], D = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
    const dist = new Map(), prev = new Map(), open = []; for (const c of ends(a)) { dist.set(id(c), D(A, at(c))); open.push([D(A, at(c)), c]); } const goal = new Map(ends(b).map(c => [id(c), c])); let best = null, bd = 1e9;
    while (open.length) { open.sort((p, q) => q[0] - p[0]); const [d, c] = open.pop(); if (d > dist.get(id(c)) || d > bd) continue; if (goal.has(id(c))) { const t = d + D(at(c), B); if (t < bd) { bd = t; best = c; } } const [i, j, x, z] = c, ns = [[i, j, -x, z], [i, j, x, -z]]; if (this.has(i + x, j)) ns.push([i + x, j, -x, z]); if (this.has(i, j + z)) ns.push([i, j + z, x, -z]); for (const n of ns) { const nd = d + D(at(c), at(n)); if (!(dist.get(id(n)) <= nd)) { dist.set(id(n), nd); prev.set(id(n), c); open.push([nd, n]); } } }
    if (!best) return null; const out = [best]; let p = prev.get(id(best)); while (p) { out.push(p); p = prev.get(id(p)); } return line([{ x: A[0], z: A[1] }, ...out.reverse().map(c => { const q = at(c); return { x: q[0], z: q[1] }; }), { x: B[0], z: B[1] }]);
  }
}
export function line(pts) { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)); return { pts, L, len: L.at(-1) }; }
export function along(r, s, o, hint = 0) { const { pts, L } = r; let i = hint; if (L[i] > s) i = 0; while (i < L.length - 2 && L[i + 1] < s) i++; const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)], d = (L[i + 1] ?? L[i]) - L[i], t = d > 0 ? Math.min(1, Math.max(0, (s - L[i]) / d)) : 0; o.x = a.x + (b.x - a.x) * t; o.z = a.z + (b.z - a.z) * t; if (d > 0.01) { o.dx = (b.x - a.x) / d; o.dz = (b.z - a.z) / d; } o.seg = i; o.node = (t < 0.5 ? a : b).node || null; return o; }
