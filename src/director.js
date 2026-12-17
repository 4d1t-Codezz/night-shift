// The camera operator. It looks a few seconds ahead in the story and picks the building that matters most. Before it moves it tries out many angles on paper:
// which ones will really show that building for the whole shot, and which way there does not lead through a wall. The caption follows the same choice.
// Touch the view and it lets go at once; "Follow the action" hands it back.
import * as THREE from 'three'; import { OrbitControls } from 'three/addons/controls/OrbitControls.js'; import { stateAt, isBuild } from './timeline.js'; import { hash } from './rules.js'; import { boxes, sight, eye, inside, TF } from './shots.js';
const PRI = { new: 3, add: 2.4, cut: 1.2, redo: 1.6, fail: 5, read: 0.5, run: 0.5, test: 0.6, gone: 0.6 }, V = new THREE.Vector3(), E = {}, ease = x => x * x * (3 - 2 * x), cl = (x, a, b) => x < a ? a : x > b ? b : x;
const AX = ['x', 'y', 'z', 'az', 'el', 'r', 'up'], near = a => { a %= 2 * Math.PI; return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a; };
// One step of the camera's springs: `m` follows the goal and the camera follows `m`, so a move starts as softly as it ends. Also used to try a move out in advance.
function glide(s, g, age, dt) {
  const a = s.a, v = s.v, m = s.m, w = g.w || 1.9, b = age / 2.4, up = (g.lift || 0) * (b < 1 ? Math.sin(Math.PI * b) ** 2 : 0), n = Math.max(1, Math.ceil(dt / 0.03)), h = dt / n;
  for (let i = 0; i < n; i++) for (const k of AX) { const to = k === 'up' ? up : k === 'az' ? m.az + near(g.az - m.az) : g[k]; m[k] += (to - m[k]) * Math.min(1, 5 * h); v[k] += ((m[k] - a[k]) * w * w - 2 * w * v[k]) * h; a[k] += v[k] * h; }
}
export class Director {
  constructor(city, dom) {
    this.c = city; this.cam = city.cam; this.o = new OrbitControls(city.cam, dom); Object.assign(this.o, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: 1.5, minDistance: 14, maxDistance: 1600, zoomSpeed: 0.8, screenSpacePanning: false });
    this.auto = true; this.o.addEventListener('start', () => { this.free(); }); this.look = new THREE.Vector3(); this.at = { x: 0, y: 8, z: 0, az: 0.8, el: 0.3, r: 130, up: 0 }; this.rest(); this.goal = null; this.hold = 0; this.age = 0; this.rate = 1; this.onfree = null; this.tall = false; this.live = false; this.eyes = 0;
  }
  rest() { this.v = { x: 0, y: 0, z: 0, az: 0, el: 0, r: 0, up: 0 }; this.mid = { ...this.at }; }
  free() { if (this.auto) { this.auto = false; this.o.target.copy(this.look); this.onfree?.(false); } }
  follow() { this.auto = true; this.hold = 0; this.goal = null; const p = this.cam.position, d = V.copy(p).sub(this.o.target); this.at = { x: this.o.target.x, y: this.o.target.y, z: this.o.target.z, r: d.length(), el: Math.asin(d.y / d.length()), az: Math.atan2(d.z, d.x), up: 0 }; this.rest(); this.onfree?.(true); }
  // the part of the picture that no panel covers
  get view() { return this.tall ? { asp: this.cam.aspect, lo: this.live ? -0.2 : -0.66, hi: 0.62, side: 0.94 } : { asp: this.cam.aspect, lo: -0.68, hi: 0.9, side: 0.94 }; }
  // Can building f be made out right now? The caption and the labels ask this before they name it.
  sees(d, f, t, B) { const l = d.D.lots[f]; if (!l || d.ids[f] < 0) return 0; const h = Math.max(4, this.c.hOf(d, f)), p = this.cam.position, q = Math.hypot(p.x - l.x, p.y - h / 2, p.z - l.z), size = l.w / (q * TF * 2 * this.cam.aspect) * (h + l.w * cl((p.y - h) / q, 0, 1)) / (q * TF * 2); return size < 0.007 ? 0 : sight(p, this.look, l, h, B || boxes(d, t), this.view); }
  // Try a shot out: glide there on paper, and report how well building `l` can be seen on the way and how often the camera would be inside a wall.
  rehearse(g, secs, l, h, B, first = 1.5) { const s = { a: { ...this.at }, v: { ...this.v }, m: { ...this.mid } }, q = { ...g }, e = {}, view = this.view; let wall = 0, see = 0, n = 0, low = 1, next = first, rush = 0, Y = null, X, Z, H; for (let t = 0.1; t <= secs; t += 0.1) { q.az += (g.drift || 0) * 0.1; glide(s, q, t, 0.1); eye(s.a, e); if (inside(e, B)) wall++; const y = Math.atan2(e.z - s.a.z, e.x - s.a.x); if (Y !== null) rush = Math.max(rush, Math.abs(near(y - Y)) * 10 - 0.8, Math.hypot(e.x - X, e.y - H, e.z - Z) / 12 - 1); Y = y; X = e.x; Z = e.z; H = e.y; if (l && t >= next) { const v = sight(e, s.a, l, h, B, view); see += v; low = Math.min(low, v); n++; next += 0.5; } } return { wall, see: n ? see / n : 1, low, rush }; }
  // For the opening: the heading nearest to `az` from which building f can be seen for all of t0 to t1. `pose` gives the shot for a heading.
  clearest(d, f, t0, t1, az, el, pose) { const l = d.D.lots[f], e = {}, view = { ...this.view, lo: this.tall ? -0.15 : -0.8 }, at = [0.35, 0.7, 1].map(u => { const t = t0 + (t1 - t0) * u; return [Math.max(4, stateAt(d.tl.files[f], t, {}).h), boxes(d, t)]; }); let best = [az, el], bc = 1e9; for (const up of [0, 0.14, 0.3]) for (let z = 0; z < 26; z++) { const da = (z % 2 ? 1 : -1) * Math.ceil(z / 2) * 0.25, g = { ...pose(az + da), el: el + up, az: az + da, up: 0 }; eye(g, e); let c = Math.abs(da) * 0.3 + up * 1.5; for (const [h, B] of at) { c += (1 - sight(e, g, l, h, B, view)) * 4; if (inside(e, B, 6)) c += 4; } if (c < bc) { bc = c; best = [az + da, el + up]; } } return best; }
  wide(d, t, g) { const B = boxes(d, t, 3); let best = null, bc = 1e9; for (const [da, lift] of [[0, 0], [-0.6, 0], [0, 40], [-0.6, 40], [0, 90], [0, 150]]) { const q = { ...g, az: g.az + da, lift, w: 1.6 }; let c = this.rehearse(q, 3.4, null, 0, B); c = c.wall + Math.max(0, c.rush) * 1.5 + lift * 0.01 + Math.abs(da) * 0.2; if (c < bc) { bc = c; best = q; } } return best; }
  choose(t) {
    const d = this.c.cur, T = d.tl.tasks, commit = this.save(d, t, 0.4, 1.6), open = d.tl.open, end = !open && t > d.tl.T - 5.5, size = d.size, q = this.rate, tall = this.tall ? 1.4 : 1;
    if (commit !== undefined || end) { if (commit !== undefined) this.saved = commit; const many = d.tl.commits.length > 12 && !end; return this.wide(d, t, { key: 'wide' + (commit ?? 'end'), x: d.x, y: 12, z: d.z, r: (end ? 1.75 : many ? 1.5 : 1.6) * this.reach(d, t) * (this.tall ? 1.5 : 1), el: end ? 0.4 : 0.46, az: this.at.az + (end ? 0.5 : 0.3), hold: end ? 12 : 3.4, drift: 0.05 }); }
    if (t < 3.2) return { key: 'start', x: d.x, y: 6, z: d.z, r: 92 * tall, el: 0.24, az: 1.05, hold: 3 - t * 0.6, drift: 0.05 };
    // what will be going on while the camera is there?
    const a = t + 0.9 * q, b = t + 4.6 * q, score = new Map(), was = this.goal?.f ?? -1; for (const k of T) { if (k.p > b) { if (open) continue; break; } if (k.p + k.q < a || k.f < 0 || !d.D.lots[k.f]) continue; const on = Math.min(b, k.p + k.q) - Math.max(a, k.p); score.set(k.f, (score.get(k.f) || 0) + (PRI[k.k] || 0.3) * (k.fix ? 1.5 : 1) * (1 + (isBuild(k.k) ? Math.min(2, Math.abs((k.n || 0) - k.n0) / 80) : 0)) * Math.min(1, 0.25 + on / 1.4)); }
    if (open) { const W = new Set(T.slice(-60).filter(k => isBuild(k.k) && k.p < b && k.p + k.q > a).map(k => k.f)); if ([...score.keys()].some(f => W.has(f))) for (const f of [...score.keys()]) if (!W.has(f)) score.delete(f); } // live: a command that runs for minutes must not keep the camera from new work
    const L = d.D.lots, list = [...score].map(([f, s]) => { let v = s; for (const [g, o] of score) if (g !== f && L[g].i === L[f].i && L[g].j === L[f].j) v += o * 0.3; v /= 1 + Math.hypot(L[f].x - this.look.x, L[f].z - this.look.z) / 220; if (!T.some(k => k.f === f && k.p < t + 2.6 * q && k.p + k.q > a)) v *= 0.6; if (f === was) v *= this.stay > 1 ? 0.6 : 1.1; return [f, v]; }).sort((x, y) => y[1] - x[1]).slice(0, 3);
    if (!list.length) return open && (this.idle = (this.idle || 0) + 1) > 12 ? this.wide(d, t, { key: 'wide', x: d.x, y: 14, z: d.z, r: 1.45 * this.reach(d, t) * (this.tall ? 1.5 : 1), el: 0.36, az: this.at.az + 0.2, hold: 4, drift: 0.03 }) : null; this.idle = 0;
    const B = boxes(d, t, 3.5 * q), e = {}, view = this.view, n = this.n = (this.n || 0) + 1, C = [];
    for (const [f, s] of list) {
      const l = L[f], h = Math.max(4, this.c.hOf(d, f), stateAt(d.tl.files[f], t + 3 * q, {}).h), mine = T.filter(k => k.f === f && k.p < b && k.p + k.q > a), up = mine.some(k => k.k === 'new' || k.k === 'add'), worth = 2.4 * (1 - s / list[0][1]), fits = B.map(o => o.i === f ? { ...o, h } : o);
      let last = a; for (const k of mine) if (k.p < last + 0.8 * q) last = Math.max(last, k.p + k.q); const hold = cl((last - t) / q + 0.4, 3, open ? 8 : 5.2), drift = 0.07 * (hash('d' + f) < 0.5 ? -1 : 1);
      const cc = Math.max(70, Math.hypot(d.x - l.x, d.z - l.z)), cx = (d.x - l.x) / cc, cz = (d.z - l.z) / cc; // better to have the city behind it than empty fields
      // the whole building, the crew on top, and for low buildings closer shots from the street and from above
      const K = [['whole', h * 0.5 + 2, 46 + h * 1.25, [0.2, 0.34, 0.55, 0.8]], h > 16 ? ['deck', h + 1, 48, [0.24, 0.42, 0.65, 0.95]] : ['near', h * 0.6 + 1, 40, [0.34, 0.55, 0.85]]]; if (h < 22) K.push(['street', 7, 50, [0.14, 0.24]]);
      const add = (g, cost) => { eye({ ...g, up: 0 }, e); const v = sight(e, g, l, h, fits, view); if (inside(e, B, 7)) cost += 2.5; if (up && e.y < h + 2) cost += 0.5; C.push([cost + worth + (1 - v) * 3 + Math.max(0, 0.75 - v) * 12, { ...g, f, hold, drift, w: cl(2.15 - Math.hypot(g.x - this.at.x, g.z - this.at.z) / 300 - Math.abs(near(g.az - this.at.az)) * 0.22, 1.4, 2.1) }, l, h, fits]); };
      K.forEach(([kind, y, r, els], i) => { const turn = (n + i) % K.length * 0.25 + (h > 34 && up ? kind === 'deck' ? -0.5 : 0.5 : 0); for (let z = 0; z < 14; z++) { const da = (z % 2 ? 1 : -1) * Math.ceil(z / 2) * 0.45, az = this.at.az + da; els.forEach((el, ei) => add({ key: f + kind, x: kind === 'street' ? l.x + l.sx * 5 : l.x, y, z: l.z, r: r * tall, az, el }, turn + Math.abs(da) * 0.22 - Math.cos(az) * l.sx * 0.35 + (Math.cos(az) * cx + Math.sin(az) * cz) * 0.55 + ei * 0.16)); } });
      if (f === was) add({ ...this.goal, key: this.goal.key, lift: 0, y: this.goal.key.endsWith('whole') ? h * 0.5 + 2 : this.goal.key.endsWith('deck') ? h + 1 : this.goal.y, r: this.goal.key.endsWith('whole') ? (46 + h * 1.25) * tall : this.goal.r }, h > 34 && up && !this.goal.key.endsWith('deck') ? 0 : -0.8); // or simply stay
    }
    // the most promising ones are tried out properly
    C.sort((x, y) => x[0] - y[0]); let best = null, bc = 1e9; for (const [c, g, l, h, fits] of C.slice(0, 9)) for (const [lift, dr] of [[0, g.drift], [0, -g.drift], [30, g.drift], [75, g.drift], [130, g.drift]]) { if (lift && !(g.hit > 0)) break; const s = this.rehearse({ ...g, lift, drift: dr }, g.hold + 0.4, l, h, fits), k = c + s.wall * 0.7 + (1 - s.see) * 9 + (1 - s.low) * 3 + Math.max(0, s.rush) * 3.5 + lift * 0.015; if (dr === g.drift && !lift) g.hit = s.wall; if (k < bc) { bc = k; best = { ...g, lift, drift: dr }; } }
    this.stay = best.f === was ? (this.stay || 0) + 1 : 0; return best;
  }
  // The save to pull back for, if one is close. Projects with many saves only get a wide view now and then, or the camera would never stay with the work.
  save(d, t, a, b) { const C = d.tl.commits, m = C.find(m => m > t - a && m < t + b); if (m === undefined || C.length <= 12) return m; if (this.saved > t + 3) this.saved = undefined; return this.saved === undefined || m === this.saved || m - this.saved > 18 ? m : undefined; }
  reach(d, t) { let m = 60; for (const c of d.cells) if (c.open < t + 1) m = Math.max(m, (Math.max(Math.abs(c.i), Math.abs(c.j)) + 0.7) * 72); return m; }
  step(rdt, t) {
    const cam = this.cam; if (!this.auto) { this.o.enabled = true; this.o.update(rdt); if (cam.position.y < 1.6) cam.position.y = 1.6; this.look.copy(this.o.target); return; }
    this.hold -= rdt; this.age += rdt; const d = this.c.cur;
    if (this.script) { if (this.goal !== this.script) { this.goal = this.script; this.age = 0; } }
    else {
      const soon = !String(this.goal?.key).startsWith('wide') && this.save(d, t, 0.3, 1) !== undefined, g = this.goal;
      // live: nothing is known ahead, so when new work starts and the camera is not busy, go there at once
      if (d.tl.open && this.hold > 0.1 && this.age > 1.5 && !soon) { const on = k => k.f >= 0 && d.D.lots[k.f] && isBuild(k.k) && k.p < t + 3.5 && k.p + k.q > t + 0.5, T = d.tl.tasks.slice(-40); if (T.some(on) && !T.some(k => k.f === g?.f && isBuild(k.k) && k.p + k.q > t)) this.hold = 0; }
      // keep watching: if something is about to get in the way, find another angle early
      if (g?.f >= 0 && this.age > 2 && (this.eyes -= rdt) < 0) { this.eyes = 0.3; const l = d.D.lots[g.f], h = Math.max(4, this.c.hOf(d, g.f)), s = this.rehearse(g, 0.9, l, h, boxes(d, t, 1), 0.8); if (s.see < 0.62 || s.wall) this.hold = 0; }
      if (this.hold <= 0 || soon) { const g = this.choose(t); if (g) { this.goal = g; this.hold = g.hold; this.age = 0; if (Math.hypot(g.x - this.at.x, g.z - this.at.z) > 420 && g.key === 'start') g.snap = true; } else this.hold = 0.5; }
    }
    const g = this.goal; if (!g) return; if (this.age < 7 || this.script) g.az += (g.drift || 0) * rdt;
    if (g.snap) { Object.assign(this.at, { x: g.x, y: g.y, z: g.z, az: g.az, el: g.el, r: g.r, up: 0 }); this.rest(); g.snap = false; } else glide({ a: this.at, v: this.v, m: this.mid }, g, this.age, Math.min(rdt, 0.2));
    const a = this.at; this.look.set(a.x, a.y, a.z); eye(a, E); cam.position.set(E.x, E.y, E.z); cam.lookAt(this.look);
  }
}
export { ease };
