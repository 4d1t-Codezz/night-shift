// Squeezes hours of real work into a minute or two and answers "what did the city look like at second t?" for any t, so the slider can jump anywhere.
import { height } from './rules.js';
const W = { new: 1.1, add: 0.75, cut: 0.5, redo: 0.45, read: 0.16, run: 0.34, test: 0.45, look: 0.25, search: 0.1, web: 0.15, agent: 0.6, fail: 1.0, gone: 0.3, commit: 2.6 };
const LEN = { new: [1.8, 4], add: [1.4, 3.4], cut: [1.2, 2.4], redo: [1.2, 2.4], read: [1.2, 2.4], run: [0.9, 4], test: [1.1, 4], look: [0.9, 2.5], search: [0.6, 1.4], web: [0.8, 2], agent: [1.2, 3], fail: [1.2, 1.2], gone: [1.2, 1.2], commit: [2.4, 2.4] };
export const isBuild = k => k === 'new' || k === 'add' || k === 'cut' || k === 'redo';
export function compile(story, secs) {
  let last = story.events.length - 1; while (last > 0 && !isBuild(story.events[last].k) && story.events[last].k !== 'commit') last--; // later visits that changed nothing are left out
  const ev = story.events.slice(0, last + 1), raw = [0]; let commits = ev.filter(e => e.k === 'commit').length, x = 0; const cw = Math.min(W.commit, 40 / Math.max(1, commits));
  for (let i = 0; i < ev.length; i++) { const gap = i ? Math.max(0, (ev[i].t - ev[i - 1].t) / 1000) : 0; x += Math.min(1.6, Math.pow(gap, 0.45) * 0.07); raw[i] = x; x += (ev[i].k === 'commit' ? cw : W[ev[i].k] ?? 0.2) * 0.5; }
  const T = secs || Math.min(150, Math.max(62, 58 + Math.min(32, ev.length / 18)) + Math.max(0, ev.length - 576) / 25), lead = 5, tail = 5, k = (T - lead - tail) / Math.max(x, 1e-6), at = raw.map(r => lead + r * k);
  const real = t => { if (!ev.length || t <= at[0]) return 0; let a = 0, b = at.length - 1; if (t >= at[b]) return ev[b].t; while (b - a > 1) { const m = (a + b) >> 1; if (at[m] <= t) a = m; else b = m; } return ev[a].t + (ev[b].t - ev[a].t) * (t - at[a]) / Math.max(1e-6, at[b] - at[a]); };
  const F = story.files.map((f, i) => ({ i, ...f, steps: [], alarms: [], reads: 0, redo: 0, born: Infinity, gone: Infinity, lit: Infinity })), tasks = [], marks = [];
  ev.forEach((e, i) => {
    const [lo, hi] = LEN[e.k] || [1, 2], p = at[i]; let q = Math.min(hi, Math.max(lo, (e.d / 1000) * 0.05)), n0 = 0; const f = F[e.f];
    if (f && isBuild(e.k)) { const z = f.steps.at(-1); n0 = z ? z.n1 : 0; if (z && z.p1 > p) { z.p1 = Math.max(z.p0 + 0.25, p); } f.steps.push({ p0: p, p1: p + q, n0, n1: e.n, k: e.k }); if (e.k === 'new') { f.born = Math.min(f.born, p); f.gone = Infinity; } else f.redo++; if (e.fix) { const a = f.alarms.at(-1); if (a) a.p1 = Math.max(a.p0 + 1.2, p + q * 0.8); } }
    if (f && e.k === 'fail') f.alarms.push({ p0: p, p1: Math.min(T, p + 7) }); if (f && e.k === 'read') f.reads++; if (f && e.k === 'gone') f.gone = p;
    if (e.k === 'commit') marks.push(p); tasks.push({ id: i, k: e.k, f: e.f, c: e.c, p, q, n: e.n, n0, real: e.t, inf: !!e.q, fix: !!e.fix });
  });
  // with no git history there are no commits to switch the power on, so a building lights up when its first work is done
  for (const f of F) f.first = marks.length ? marks.find(m => m >= f.born - 0.01) ?? Infinity : f.steps.length ? f.steps[0].p1 + 1 : Infinity;
  return { T, tasks, files: F, commits: marks, real, span: ev.length ? ev[ev.length - 1].t : 0, crews: story.crews, name: story.name };
}
// Height in metres of one file's building at second t. `up` is where the steel already reaches.
export function stateAt(f, t, out = {}) {
  out.h = 0; out.up = 0; out.busy = 0; out.alarm = 0; out.k = null; if (t < f.born) return out;
  let a = 0, b = f.steps.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (f.steps[m].p0 <= t) a = m; else b = m - 1; } const s = f.steps[a];
  if (s) { const u = Math.min(1, Math.max(0, (t - s.p0) / (s.p1 - s.p0))), h0 = s.k === 'new' ? 0 : height(s.n0), h1 = height(s.n1), e = u * u * (3 - 2 * u); out.h = h0 + (h1 - h0) * e; out.up = Math.max(out.h, h0 + (h1 - h0) * Math.min(1, e * 1.0 + (u < 1 ? 0.35 : 0))); out.busy = t < s.p1 ? 1 : Math.max(0, 1 - (t - s.p1) / 1.6); out.k = s.k; }
  if (t > f.gone) { const u = Math.min(1, (t - f.gone) / 1.2); out.h *= 1 - u; out.up = out.h; out.busy = 0; }
  for (const x of f.alarms) if (t >= x.p0 && t < x.p1 + 0.6) out.alarm = Math.min(1, (t - x.p0) * 5, (x.p1 + 0.6 - t) * 1.6); return out;
}
// Power: a commit switches on everything built so far. Changing a building afterwards dims it until the next commit. `late` delays the wave with distance.
export function litAt(f, marks, t, late = 0) {
  if (t < f.first) return 0; const up = m => Math.min(1, Math.max(0, (t - late - m) / 0.9)); if (!marks.length) return up(f.first);
  let m = f.first; for (const x of marks) if (x <= t && x >= f.first) m = x; let cut = null; for (const s of f.steps) if (s.p0 > m && s.p0 <= t) { cut = s.p0; break; }
  if (cut !== null) return 1 - 0.8 * Math.min(1, (t - cut) / 0.5); const before = m > f.first && f.steps.some(s => s.p0 < m && s.p0 > (marks[marks.indexOf(m) - 1] ?? -1)); return m === f.first ? up(m) : before ? 0.2 + 0.8 * up(m) : 1;
}
