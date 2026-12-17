// The people and vehicles. Each session is a crew; a crew has several squads, each with a van. The story decides what must be built and when;
// this decides who goes, which way they drive, who waits at the crossing, and where they stand. Squads leave early so they arrive on time.
import { CURB, WALK, P } from './layout.js'; import { Roads, along } from './roads.js'; import { isBuild } from './timeline.js'; import { inset } from './rules.js';
const LOOK = 14, MAXSQ = 36, PER = 20, WALKV = 8.5, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const NEEDS = k => isBuild(k) || k === 'read' || k === 'fail' || k === 'gone';
export class Crews {
  // top(f, t) gives the height of building f, so people stand on the real roof
  constructor(district, info, top, seed = 1) { this.D = district; this.info = info; this.top = top; this.roads = new Roads(district.x, district.z); this.squads = []; this.drones = []; this.tasks = []; this.next = 0; this.now = 0; this.spots = new Map(); this.nodes = new Map(); this.r = seed; this.stats = { rides: 0, walks: 0, waits: 0, late: 0 }; }
  rnd() { this.r = (Math.imul(this.r, 1664525) + 1013904223) >>> 0; return this.r / 4294967296; }
  openFor(f) { const l = this.D.lots[f]; if (l) this.roads.open.add(l.i + ',' + l.j); return l; }
  // kerb spots: four in front of each plot, seven on each side of the yard
  take(list) { for (const s of list) { const k = `${s.i},${s.j},${s.sx},${s.sz},${s.s}`; if (!this.spots.has(k)) { this.spots.set(k, 1); s.k = k; return s; } } return null; }
  free(s) { if (s) this.spots.delete(s.k); }
  lotSpot(l) { return this.take([-3.5, 3.5, -10.5, 10.5].map(o => this.roads.spot(l.i, l.j, l.sx, 0, l.sz * 12.5 + o))); }
  yardSpot() { const a = []; for (const o of [0, 7, -7, 14, -14, 21, -21]) for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) a.push(this.roads.spot(0, 0, x, z, o)); return this.take(a); }
  spotPos(s, o = {}) { const p = this.roads.at(s.i, s.j, s.hx, s.hz, s.s, 5.3); o.x = p[0]; o.z = p[1]; o.dx = s.hx; o.dz = s.hz; return o; }
  squad(c) { const spot = this.yardSpot(); if (!spot) return null; const v = { x: 0, z: 0, dx: 0, dz: 1, v: 0, route: null, spot, type: 0, moving: false, brake: 0, id: this.squads.length, hint: 0, held: [] }; this.spotPos(spot, v); const q = { c, van: v, mode: 'home', t: 0, task: null, lot: null, men: [], id: this.squads.length, until: 0 }; for (let i = 0; i < 4; i++) q.men.push({ x: v.x, y: 0, z: v.z, dx: 1, dz: 0, go: 0, on: false, act: 0, tx: 0, tz: 0, w: 0, ph: this.rnd() * 6.3, torch: 0, c }); this.squads.push(q); return q; }
  helper(c) { return this.info[c]?.helper; }
  setTasks(list, now) { this.tasks = list; this.reset(now); }
  push(task) { this.tasks.push(task); } // live view
  // Jump to second t: whoever should be at work then is put there.
  reset(t) {
    this.now = t; this.squads = []; this.drones = []; this.spots.clear(); this.nodes.clear(); this.roads.open = new Set(['0,0']); let i = 0; for (const k of this.tasks) { k.done = k.p + k.q < t; k.sent = k.done; if (k.f >= 0 && k.p - LOOK < t) this.openFor(k.f); }
    this.next = 0; while (this.next < this.tasks.length && this.tasks[this.next].done) this.next++;
    const first = this.tasks.find(k => NEEDS(k.k) && k.f >= 0 && !this.helper(k.c)); if (first) for (let n = 0; n < PER; n++) this.squad(first.c);
    for (const k of this.tasks) { if (k.p > t) break; if (k.done || !NEEDS(k.k) || k.f < 0) continue; const l = this.D.lots[k.f]; if (!l) continue; if (this.helper(k.c)) { this.fly(k); continue; } const q = this.pick(k, l); if (!q || q.mode !== 'home') continue; k.sent = true; this.free(q.van.spot); q.van.spot = this.lotSpot(l) || this.yardSpot(); if (!q.van.spot) continue; this.spotPos(q.van.spot, q.van); q.task = k; q.lot = l; this.atWork(q); }
  }
  // closest squad of that crew which is free; nobody walks off a job before it is done
  pick(k, l) {
    let best = null, bd = 1e9; for (const q of this.squads) { if (q.c !== k.c && q.mode !== 'home') continue; if (q.mode !== 'home' && q.mode !== 'rest' && !(q.mode === 'on' && q.until <= this.now + 0.05)) continue; const same = q.lot === l && q.mode !== 'home', d = same ? -1 : Math.hypot(q.van.x - l.x, q.van.z - l.z) + (q.c !== k.c ? 400 : 0); if (d < bd) { bd = d; best = q; } }
    const own = this.squads.filter(q => q.c === k.c).length; if ((!best || best.c !== k.c) && own < PER && this.squads.length < MAXSQ) best = this.squad(k.c) || best; if (best) { best.c = k.c; for (const m of best.men) m.c = k.c; } return best;
  }
  fly(k) { let d = this.drones.filter(d => d.c === k.c); let b = d.find(x => !x.task || x.task.p + x.task.q < this.now); if (!b && d.length < 3 && this.drones.length < 18) { b = { c: k.c, x: this.D.x + (this.rnd() - 0.5) * 20, y: 18, z: this.D.z + (this.rnd() - 0.5) * 20, vx: 0, vy: 0, vz: 0, ph: this.rnd() * 6, beam: 0 }; this.drones.push(b); } if (b) { b.task = k; b.lot = this.D.lots[k.f]; } k.sent = true; }
  send(q, l, k) {
    if (q.mode === 'on' && q.lot === l) { q.task = k; q.until = k.p + k.q; return true; } // already up there: simply carry on
    q.task = k; q.lot = l; q.until = k.p + k.q; const v = q.van; v.type = k.k === 'fail' || k.fix ? 3 : k.k === 'new' ? 1 : k.k === 'add' ? 2 : 0;
    const near = v.spot && v.spot.i === l.i && v.spot.j === l.j && v.spot.sx === l.sx; if (near) { this.walkIn(q); return true; }
    const to = this.lotSpot(l); if (!to) return false; const r = this.roads.drive({ ...v.spot }, to); if (!r) { this.free(to); return false; }
    this.free(v.spot); v.spot = to; v.route = r; v.s = 0; v.v = 0; v.hint = 0; v.moving = true; q.mode = 'ride'; for (const m of q.men) m.on = false; const left = Math.max(1.2, k.p - this.now - 3); /* parked three seconds early, for the walk to the door */ v.max = clamp(r.len / left * 1.25 + 4, 15, 40); this.stats.rides++; return true;
  }
  door(l) { return [l.x + l.sx * l.w / 2, l.z]; }
  walkIn(q) { // van -> footpath -> door
    const l = q.lot, v = q.van, cx = this.D.x + l.i * P, [dx, dz] = this.door(l), rx = cx + l.sx * WALK; q.path = { pts: [{ x: cx + l.sx * (CURB + 0.3), z: v.z }, { x: rx, z: v.z }, { x: rx, z: dz }, { x: dx + l.sx * 0.3, z: dz }] }; this.lineUp(q, 'in');
  }
  lineUp(q, mode) { const p = q.path.pts, L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)); q.path.L = L; q.path.len = L.at(-1); q.mode = mode; q.s = 0; for (const m of q.men) m.on = false; this.stats.walks++; }
  atWork(q) { q.mode = 'on'; q.until = Math.max(q.task.p + q.task.q, this.now + 1.4); q.men.forEach((m, i) => { m.on = true; m.act = 1; m.lift = 0; this.post(q, m, i); m.x = m.tx; m.z = m.tz; }); }
  // where one worker stands: roof deck for building, scaffold for repairs, inside with a torch for reading
  post(q, m, i) {
    const l = q.lot, k = q.task.k, solo = k === 'read'; m.hide = solo && i > 0; m.torch = 0; m.w = 0.6 + this.rnd() * 1.4; const s = inset(l, this.top(l.f, this.now)), hx = l.w * s / 2, hz = l.d * s / 2;
    if (solo) { m.side = 0; m.inside = true; m.tx = l.x + (this.rnd() - 0.5) * hx; m.tz = l.z + (this.rnd() - 0.5) * hz; m.torch = 1; return; } m.inside = false;
    if (k === 'redo' || k === 'cut' || k === 'fail' || q.task.fix) { const a = Math.floor(this.rnd() * 4), u = (this.rnd() - 0.5) * 1.7; m.side = a + 1; m.lvl = 0.25 + this.rnd() * 0.7; m.tx = l.x + (a < 2 ? (a ? -1 : 1) * (hx + 0.9) : u * hx); m.tz = l.z + (a < 2 ? u * hz : (a === 2 ? 1 : -1) * (hz + 0.9)); m.x = m.tx; m.z = m.tz; } else { m.side = 0; m.tx = l.x + (this.rnd() - 0.5) * hx * 1.5; m.tz = l.z + (this.rnd() - 0.5) * hz * 1.5; }
  }
  step(dt) {
    if (!(dt > 0)) return; this.now += dt; const now = this.now, T = this.tasks; while (this.next < T.length && (T[this.next].sent || T[this.next].p + T[this.next].q < now)) this.next++;
    for (let i = this.next; i < T.length && T[i].p < now + LOOK; i++) { const k = T[i]; if (k.sent) continue; if (k.f >= 0) this.openFor(k.f); if (!NEEDS(k.k) || k.f < 0 || !this.D.lots[k.f]) { k.sent = true; continue; } if (this.helper(k.c)) { if (k.p < now + 2.5) this.fly(k); continue; } if (k.p + k.q < now + 0.3) { k.sent = true; this.stats.late++; continue; } if (k.k === 'read' && this.squads.filter(q => q.c === k.c && (q.mode === 'home' || q.mode === 'rest')).length < 3) continue; const q = this.pick(k, this.D.lots[k.f]); if (q && q.lot !== this.D.lots[k.f] && this.now + 3 + (Math.abs(q.van.x - this.D.lots[k.f].x) + Math.abs(q.van.z - this.D.lots[k.f].z)) / 30 > k.p + k.q + 0.5) continue; if (q && this.send(q, this.D.lots[k.f], k)) k.sent = true; }
    for (const q of this.squads) this.drive(q, dt); for (const q of this.squads) this.men(q, dt); for (const d of this.drones) this.hover(d, dt);
  }
  drive(q, dt) {
    const v = q.van; if (!v.moving) { v.v = 0; v.brake = 0; return; } let behind = false; const r = v.route, left = r.len - v.s; let lim = Math.min(v.max, Math.sqrt(2 * 26 * Math.max(0, left)) + 0.6);
    v.stuck = v.v < 0.8 ? (v.stuck || 0) + dt : v.stuck > 0 ? Math.max(0, v.stuck - dt * 0.5) : 0; // two drivers each waiting for the other: after a moment, one goes
    if (!(v.stuck > 1.4 + v.id % 5 * 0.2)) for (const o of this.squads) { const b = o.van; if (b === v || !b.moving) continue; const ex = b.x - v.x, ez = b.z - v.z, f = ex * v.dx + ez * v.dz, s = Math.abs(ex * v.dz - ez * v.dx); if (f > 0.5 && f < 9 + v.v * 0.7 && s < 1.5 && (o.id < q.id || (v.x - b.x) * b.dx + (v.z - b.z) * b.dz < 0.5) && b.dx * v.dx + b.dz * v.dz > 0.3) { lim = Math.min(lim, Math.max(0, (f - 8) * 2.4)); if (f < 22) behind = true; } } // keep a gap behind the one in front
    const peek = along(r, Math.min(r.len, v.s + 9 + v.v * v.v / 70), {}, v.hint).node, here = along(r, v.s, {}, v.hint).node, want = here || peek;
    for (const n of v.held) if (n !== here && n !== peek) this.leave(v, n);
    if (want && !v.held.includes(want)) { // a crossing lets through one direction at a time; everyone else queues
      const dir = Math.abs(v.dx) > Math.abs(v.dz) ? Math.sign(v.dx) * 2 : Math.sign(v.dz), o = this.nodes.get(want), clear = !o || !o.ids.size || o.dir === dir;
      if ((clear && (here || !behind || (o && o.ids.size))) || v.hold > 1.6) { if (clear && o) { o.ids.add(v.id); o.dir = dir; } else if (o) o.ids.add(v.id); else this.nodes.set(want, { dir, ids: new Set([v.id]) }); v.held.push(want); v.hold = 0; } else { lim = Math.min(lim, 0); v.hold = (v.hold || 0) + dt; this.stats.waits += dt; }
    }
    if (v.s < 13 && v.s < left) for (const o of this.squads) { const b = o.van; if (b === v || !b.moving || b.s < 13 || v.stuck > 2) continue; const ex = b.x - v.x, ez = b.z - v.z, f = ex * v.dx + ez * v.dz, d = Math.abs(ex * v.dz - ez * v.dx); if (d < 4.5 && f < 6 && f > -6 - b.v * 0.8 && b.dx * v.dx + b.dz * v.dz > 0.5) lim = 0; } // wait for a gap before pulling out
    const was = v.v; v.v += clamp(lim - v.v, -60 * dt, 26 * dt); v.v = Math.max(0, v.v); v.brake = v.v < was - 2 * dt || v.v < 1 ? 1 : 0; v.s += v.v * dt; along(r, v.s, v, v.hint); v.hint = v.seg;
    if (v.s >= r.len - 0.25) { v.moving = false; v.v = 0; for (const n of v.held) this.leave(v, n); this.spotPos(v.spot, v); if (q.mode === 'ride') this.walkIn(q); else q.mode = 'home'; }
  }
  leave(v, n) { this.nodes.get(n)?.ids.delete(v.id); v.held = v.held.filter(x => x !== n); }
  men(q, dt) {
    const now = this.now; if (q.mode === 'in' || q.mode === 'out') {
      const L = q.path.len; q.s += WALKV * dt; let all = true; q.men.forEach((m, i) => { const solo = q.task.k === 'read' && i > 0, s = clamp(q.s - i * 1.7, 0, L), seg = q.path.L.findIndex((l, n) => n && l >= s), a = q.path.pts[seg - 1], b = q.path.pts[seg], d = q.path.L[seg] - q.path.L[seg - 1] || 1, u = (s - q.path.L[seg - 1]) / d; m.y = 0; m.x = a.x + (b.x - a.x) * u; m.z = a.z + (b.z - a.z) * u; m.dx = (b.x - a.x) / d; m.dz = (b.z - a.z) / d; m.go = 1; m.act = 0; m.inside = false; m.torch = q.task.k === 'read' ? 1 : 0; m.on = !solo && q.s - i * 1.7 > 0 && s < L; if (!solo && q.s - i * 1.7 < L) all = false; });
      if (all) { if (q.mode === 'in') this.atWork(q); else { q.mode = 'rest'; q.t = now; for (const m of q.men) m.on = false; } } return;
    }
    if (q.mode === 'on') {
      const l = q.lot, k = q.task, H = this.top(l.f, now); q.men.forEach((m, i) => {
        m.on = !m.hide && !(m.inside); m.w -= dt; if (m.w < 0) this.post(q, m, i); const ex = m.tx - m.x, ez = m.tz - m.z, d = Math.hypot(ex, ez); if (d > 0.15 && !m.side) { const s = Math.min(d, 2.6 * dt); m.x += ex / d * s; m.z += ez / d * s; m.dx = ex / d; m.dz = ez / d; m.go = 0.6; } else { m.go = 0; m.act = 1; if (m.side) { m.x = m.tx; m.z = m.tz; const a = m.side - 1; m.dx = a < 2 ? (a ? 1 : -1) : 0; m.dz = a < 2 ? 0 : a === 2 ? -1 : 1; } }
        m.y = m.side ? Math.floor((Math.max(0, H - 34) + Math.min(H - 2, 32) * m.lvl) / 3.6) * 3.6 + 0.25 : H;
      });
      if (now > q.until + 3) { const [dx, dz] = this.door(l), cx = this.D.x + l.i * P, rx = cx + l.sx * WALK, v = q.van; q.path = { pts: [{ x: dx + l.sx * 0.3, z: dz }, { x: rx, z: dz }, { x: rx, z: v.z }, { x: cx + l.sx * (CURB + 0.3), z: v.z }] }; this.lineUp(q, 'out'); } return;
    }
    if (q.mode === 'rest' && now > q.t + 5) { const to = this.yardSpot(); if (!to) return; const r = this.roads.drive({ ...q.van.spot }, to); if (!r) { this.free(to); return; } const v = q.van; this.free(v.spot); v.spot = to; v.route = r; v.s = 0; v.hint = 0; v.max = 17; v.moving = true; v.type = 0; q.mode = 'back'; }
  }
  hover(d, dt) {
    const l = d.lot, k = d.task, H = l ? this.top(l.f, this.now) : 0, busy = k && this.now < k.p + k.q + 1, far = l ? Math.hypot(l.x - d.x, l.z - d.z) : 0, tx = l ? l.x + Math.cos(this.now * 0.9 + d.ph) * 8 : d.x, tz = l ? l.z + Math.sin(this.now * 0.9 + d.ph) * 8 : d.z, ty = (far > 30 ? Math.max(H, 40) + 22 : H + 12) + Math.sin(this.now * 2 + d.ph);
    const s = Math.min(1, dt * 3.2); for (const [a, b, w] of [['x', 'vx', tx], ['y', 'vy', ty], ['z', 'vz', tz]]) { d[b] += ((w - d[a]) * 1.6 - d[b]) * s; d[b] = clamp(d[b], -38, 38); d[a] += d[b] * dt; } d.beam += ((busy && far < 24 ? 1 : 0) - d.beam) * s;
  }
}
// Used by the tests: is this spot on the ground inside any building?
export function inWall(D, x, z, pad = 0) { for (const l of D.lots) if (l && Math.abs(x - l.x) < l.w / 2 - pad && Math.abs(z - l.z) < l.d / 2 - pad) return l; return null; }
