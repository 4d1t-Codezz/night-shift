// Can the camera see it? Plain geometry, no graphics, so the camera can try many angles before it moves and the tests can check the result.
import { stateAt } from './timeline.js';
export const FOV = 38 * Math.PI / 180, TF = Math.tan(FOV / 2);
// Every building that stands at second t, as a box. `h1` is how tall it will be a little later, so a shot is not spoiled by a neighbour still going up.
const s0 = {}; export function boxes(d, t, ahead = 0) { const out = []; for (let i = 0; i < d.D.lots.length; i++) { const l = d.D.lots[i]; if (!l) continue; const f = d.tl.files[i], a = stateAt(f, t, s0).h, h = ahead ? Math.max(a, stateAt(f, t + ahead, s0).h, stateAt(f, t + ahead / 2, s0).h) : a; if (h > 0.5) out.push({ i, x: l.x, z: l.z, w: l.w / 2, d: l.d / 2, h }); } return out; }
// does the straight line from a to b pass through a box?
export function hits(ax, ay, az, bx, by, bz, o, pad = 0) {
  let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay, dz = bz - az, w = o.w + pad, d = o.d + pad, h = o.h + pad;
  if (Math.abs(dx) < 1e-6) { if (Math.abs(ax - o.x) > w) return false; } else { const p = (o.x - w - ax) / dx, q = (o.x + w - ax) / dx; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); if (t0 > t1) return false; }
  if (Math.abs(dz) < 1e-6) { if (Math.abs(az - o.z) > d) return false; } else { const p = (o.z - d - az) / dz, q = (o.z + d - az) / dz; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); if (t0 > t1) return false; }
  if (Math.abs(dy) < 1e-6) return ay < h; const p = -ay / dy, q = (h - ay) / dy; return Math.max(t0, Math.min(p, q)) <= Math.min(t1, Math.max(p, q));
}
// camera place from a look-at point, a heading, a tilt and a distance
export const eye = (a, o = {}) => { o.x = a.x + Math.cos(a.az) * Math.cos(a.el) * a.r; o.y = Math.max(2.2, a.y + Math.sin(a.el) * a.r + (a.up || 0)); o.z = a.z + Math.sin(a.az) * Math.cos(a.el) * a.r; return o; };
// How much of building `l` (h metres tall) the camera at `e`, looking at `a`, can really see: 0 is nothing, 1 is all of the side that faces it.
// The upper half and the roof count most, because that is where the crew is. `view`: {asp, lo, hi, side}, the part of the picture no panel covers.
export function sight(e, a, l, h, B, view) {
  let fx = a.x - e.x, fy = a.y - e.y, fz = a.z - e.z; const n = Math.hypot(fx, fy, fz) || 1; fx /= n; fy /= n; fz /= n; const g = Math.hypot(fx, fz) || 1e-6, rx = -fz / g, rz = fx / g, ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy; let sum = 0, got = 0;
  const near = B.filter(o => o.i !== l.f && Math.hypot(o.x - (e.x + l.x) / 2, o.z - (e.z + l.z) / 2) < Math.hypot(e.x - l.x, e.z - l.z) / 2 + 14);
  const at = (x, y, z, w) => { sum += w; const dx = x - e.x, dy = y - e.y, dz = z - e.z, q = dx * fx + dy * fy + dz * fz; if (q < 4) return; const sx = (dx * rx + dz * rz) / (q * TF * view.asp), sy = (dx * ux + dy * uy + dz * uz) / (q * TF); if (Math.abs(sx) > view.side || sy > view.hi || sy < view.lo) return; for (const o of near) if (hits(e.x, e.y, e.z, x, y, z, o)) return; got += w; };
  const hx = l.w / 2, hz = l.d / 2, deck = e.y > h + 1; if (deck) for (const [u, v] of [[0, 0], [-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7]]) at(l.x + u * hx, h + 0.2, l.z + v * hz, 1);
  for (const [k, w] of [[0.94, 1], [0.7, 1], [0.42, 0.8], [0.15, 0.4]]) { const sx = Math.sign(e.x - l.x), sz = Math.sign(e.z - l.z); if (Math.abs(e.x - l.x) > hx) for (const v of [-0.7, 0.7]) at(l.x + sx * (hx + 0.1), h * k, l.z + v * hz, w); if (Math.abs(e.z - l.z) > hz) for (const u of [-0.7, 0.7]) at(l.x + u * hx, h * k, l.z + sz * (hz + 0.1), w); }
  return sum ? got / sum : 0;
}
export const inside = (e, B, pad = 2.5) => { for (const o of B) if (Math.abs(e.x - o.x) < o.w + pad && Math.abs(e.z - o.z) < o.d + pad && e.y < o.h + pad) return o; return null; };
