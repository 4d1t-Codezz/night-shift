import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { District, place, P, CURB } from '../src/layout.js'; import { compile, stateAt } from '../src/timeline.js'; import { Crews, inWall } from '../src/crew.js'; import { height } from '../src/rules.js';
// a made-up project, so the test needs no logs
export function fake(n = 60, seed = 5) { let r = seed; const R = () => (r = Math.imul(r, 1664525) + 1013904223 >>> 0) / 4294967296, dirs = ['', 'src/', 'src/ui/', 'tools/', 'test/'], files = [], events = []; let t = 0; const size = []; for (let i = 0; i < n * 6; i++) { t += R() * 60e3; const make = files.length < n && R() < 0.3, f = make ? files.push({ name: dirs[Math.floor(R() * 5)] + 'f' + files.length + '.js', kind: 'code' }) - 1 : Math.floor(R() * files.length); if (!files.length) continue; const q = R(); if (make) { size[f] = 5 + R() * 300 | 0; events.push({ t, d: 9e3, k: 'new', f, c: R() < 0.2 ? 1 : 0, n: size[f] }); } else if (q < 0.5) { size[f] += R() * 30 | 0; events.push({ t, d: 4e3, k: 'add', f, c: 0, n: size[f] }); } else if (q < 0.8) events.push({ t, d: 2e3, k: 'read', f, c: R() < 0.3 ? 2 : 0 }); else if (q < 0.86) events.push({ t, d: 400, k: 'fail', f, c: 0 }); else events.push({ t, d: 5e3, k: 'run', f: -1, c: 0 }); } events.push({ t: t + 1e3, d: 0, k: 'commit', f: -1, c: 0 }); return { name: 'fake', files, events, crews: [{}, {}, { helper: true }] }; }

test('a building never moves when files are added', () => {
  const { files } = fake(280), full = new District(), at = [];
  files.forEach((f, i) => { const l = full.add(i, f.name, f.kind); at.push(l && { ...l }); for (let k = 0; k <= i; k += 7) assert.deepEqual(full.lots[k] ? { ...full.lots[k] } : null, at[k]); });
  for (const n of [1, 10, 60, 200]) { const d = new District(); files.slice(0, n).forEach((f, i) => d.add(i, f.name, f.kind)); for (let i = 0; i < n; i++) assert.deepEqual(d.lots[i], full.lots[i]); }
});
test('no two buildings overlap and all stay off the footpath', () => {
  const { files } = fake(320), d = new District(); files.forEach((f, i) => d.add(i, f.name, f.kind)); const L = d.lots.filter(Boolean); assert.ok(L.length > 250);
  for (let a = 0; a < L.length; a++) { const l = L[a]; assert.ok(Math.abs(l.x - l.i * P) + l.w / 2 < 25 && Math.abs(l.z - l.j * P) + l.d / 2 < 25); for (let b = a + 1; b < L.length; b++) assert.ok(Math.abs(l.x - L[b].x) >= (l.w + L[b].w) / 2 || Math.abs(l.z - L[b].z) >= (l.d + L[b].d) / 2); }
});
test('districts keep apart', () => { const s = new Set(); for (let n = 0; n < 60; n++) s.add(place(n).join()); assert.equal(s.size, 60); });
test('the slider gives the same city whichever way you get there', () => {
  const s = compile(fake()); assert.ok(s.T >= 60 && s.T <= 90); let was = 0; for (let t = 0; t < s.T; t += 0.5) { const r = s.real(t); assert.ok(r >= was); was = r; }
  for (const f of s.files) { assert.equal(stateAt(f, 0).h, 0); const l = f.steps.at(-1); assert.ok(Math.abs(stateAt(f, s.T).h - height(l.n1)) < 1e-6); for (let i = 1; i < f.steps.length; i++) assert.ok(f.steps[i].p0 >= f.steps[i - 1].p0); }
});
test('crews: nobody walks or drives through a wall, vehicles stay on the road, and work gets its people', () => {
  const s = compile(fake(60)), D = new District(); s.files.forEach((f, i) => D.add(i, f.name, f.kind)); const top = (f, t) => stateAt(s.files[f], t).h, C = new Crews(D, s.crews, top); C.setTasks(s.tasks, 0);
  let walked = 0, drove = 0, close = 0, pairs = 0; const dt = 1 / 60, staffed = new Set();
  for (let t = 0; t < s.T; t += dt) { C.step(dt); for (const q of C.squads) { const v = q.van; if (v.moving) { drove++; const cx = Math.round(v.x / P) * P, cz = Math.round(v.z / P) * P; assert.ok(Math.max(Math.abs(v.x - cx), Math.abs(v.z - cz)) > CURB + 0.5, `vehicle on the footpath at ${v.x},${v.z}`); for (const o of C.squads) if (o !== q && o.van.moving) { pairs++; if (Math.hypot(o.van.x - v.x, o.van.z - v.z) < 2) close++; } } if (q.mode === 'on') staffed.add(q.task.id); for (const m of q.men) if (m.on && (q.mode === 'in' || q.mode === 'out')) { walked++; assert.equal(inWall(D, m.x, m.z, 0.05), null); } } }
  const need = s.tasks.filter(k => /new|add/.test(k.k) && !s.crews[k.c].helper && D.lots[k.f]); const got = need.filter(k => staffed.has(k.id)).length; console.log({ walked, drove, close, pairs, staffed: got + '/' + need.length, ...C.stats });
  assert.ok(walked > 1000 && drove > 5000); assert.ok(got / need.length > 0.6); assert.ok(close / Math.max(1, pairs) < 0.02);
});
test('jumping to any second puts crews to work at once', () => { const s = compile(fake(60)), D = new District(); s.files.forEach((f, i) => D.add(i, f.name, f.kind)); const C = new Crews(D, s.crews, () => 10); C.tasks = s.tasks; for (const t of [0, 30, 12, 60, 45]) { C.reset(t); for (let i = 0; i < 30; i++) C.step(1 / 60); const due = s.tasks.some(k => k.f >= 0 && k.k === 'new' && k.p < t && k.p + k.q > t + 0.6 && C.squads.length < 26); if (due) assert.ok(C.squads.some(q => q.mode === 'on')); } });
test('crews finish a job before they leave it, and somebody is usually there while a building goes up', () => {
  const p = JSON.parse(readFileSync(new URL('../public/replays/hoverslam.json', import.meta.url))), s = compile(p), D = new District(); s.files.forEach((f, i) => D.add(i, f.name, f.kind)); const C = new Crews(D, s.crews, (f, t) => stateAt(s.files[f], t).h); let due = 0, there = 0;
  const run = (a, b) => { const was = new Map(); for (let t = a; t < b; t += 1 / 30) { C.step(1 / 30); for (const q of C.squads) { const o = was.get(q.id); if (o && q.mode !== 'on') assert.ok(o < t + 0.1, 'a crew walked off before the job was done'); was.set(q.id, q.mode === 'on' ? q.until : 0); } for (const k of s.tasks) if (k.p <= t && k.p + k.q > t && /new|add|cut|redo/.test(k.k) && D.lots[k.f] && !s.crews[k.c]?.helper) { due++; if (C.squads.some(q => q.mode === 'on' && q.lot.f === k.f)) there++; } } };
  C.setTasks(s.tasks, 0); run(0, s.T); console.log('somebody there', there / due); assert.ok(there / due > 0.55, `only ${there / due}`); for (const t of [12, 30, 40]) { C.reset(t); run(t, t + 6); }
});
