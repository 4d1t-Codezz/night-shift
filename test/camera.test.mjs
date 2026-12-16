// Plays whole replays without drawing anything, with the real camera and the real caption, and checks that what the caption names can be seen.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import * as THREE from 'three';
let clock = 0; performance.now = () => clock; const el = { textContent: '', set innerHTML(v) { this.textContent = v; } }; globalThis.document = { querySelector: () => el };
const { Director } = await import('../src/director.js'), { UI } = await import('../src/ui.js'), { District } = await import('../src/layout.js'), { compile, stateAt } = await import('../src/timeline.js'), { boxes, inside, sight, hits } = await import('../src/shots.js');
const P = 72;
function watch(story, aspect) {
  clock = 0; const tl = compile(story), D = new District(); story.files.forEach((f, i) => D.add(i, f.name, f.kind)); const cells = [...D.cells.values()].map(c => ({ i: c.i, j: c.j, open: c.yard ? -99 : Math.min(...D.lots.filter(l => l && l.i === c.i && l.j === c.j).map(l => tl.files[l.f].born)) - 5.5 }));
  const d = { tl, D, cells, ids: tl.files.map((f, i) => D.lots[i] ? i : -1), x: 0, z: 0, size: Math.max(...cells.map(c => Math.max(Math.abs(c.i), Math.abs(c.j)) + 0.5)) * P, doing: [] }, city = { cur: d, t: 0, cam: new THREE.PerspectiveCamera(38, aspect, 0.5, 6000), hOf: (d, i) => stateAt(tl.files[i], city.t).h };
  const dir = new Director(city, null), ui = Object.create(UI.prototype); dir.tall = aspect < 1; Object.assign(ui, { a: { dir, city, mode: 'replay', t: 0, timeOf: () => city.t } }); let named = 0, shown = 0, wall = 0, frames = 0, yaw = null, spin = 0, aim = 0, hit = 0; const p = city.cam.position;
  for (let t = 0, n = 0; t < tl.T; t += 1 / 30, n++) {
    clock += 1000 / 30; city.t = ui.a.t = t; d.doing = tl.tasks.filter(k => k.p <= t + 0.1 && k.p + k.q + 0.8 >= t); dir.step(1 / 30, t); frames++; if (inside(p, boxes(d, t), 0)) wall++;
    const y = Math.atan2(p.z - dir.look.z, p.x - dir.look.x); if (yaw !== null) { const s = Math.abs(Math.atan2(Math.sin(y - yaw), Math.cos(y - yaw))) * 30; spin = Math.max(spin, s); } yaw = y;
    if (n % 4 === 0) ui.say(d, t); if (n % 15 === 0 && dir.goal?.f >= 0 && dir.age > 1.8) { aim++; if (dir.sees(d, dir.goal.f, t) >= 0.5) hit++; } if (n % 15 === 0 && ui.saidK && el.textContent && ui.saidK.f >= 0 && D.lots[ui.saidK.f]) { named++; if (dir.sees(d, ui.saidK.f, t) >= 0.5) shown++; }
  } return { named, shown: shown / named, aimed: hit / aim, wall: wall / frames, spin };
}
for (const name of ['hoverslam', 'harvey-flood']) for (const [size, a] of [['computer', 1440 / 860], ['phone', 390 / 844]]) test(`the camera shows what the caption names: ${name}, ${size}`, () => {
  const r = watch(JSON.parse(readFileSync(new URL(`../public/replays/${name}.json`, import.meta.url))), a); console.log(name, size, r);
  assert.ok(r.named > 58, 'the caption should still name buildings'); assert.ok(r.aimed > 0.86, `the building the camera went to is in view only ${(r.aimed * 100).toFixed(0)}% of the time`); assert.ok(r.shown > 0.92, `only ${(r.shown * 100).toFixed(0)}% in view`); assert.ok(r.wall < 0.005, 'camera inside a building'); assert.ok(r.spin < 2, `turns at ${r.spin}`);
});
test('a building behind a taller one counts as hidden, and one beside it does not', () => {
  const l = { f: 0, x: 0, z: 0, w: 16, d: 16 }, look = { x: 0, y: 10, z: 0 }, e = { x: 100, y: 12, z: 0 }, v = { asp: 1.6, lo: -0.7, hi: 0.9, side: 0.95 }, own = { i: 0, x: 0, z: 0, w: 8, d: 8, h: 20 };
  assert.equal(sight(e, look, l, 20, [own], v), 1); assert.equal(sight(e, look, l, 20, [own, { i: 1, x: 50, z: 0, w: 12, d: 12, h: 60 }], v), 0); assert.equal(sight(e, look, l, 20, [own, { i: 1, x: 50, z: 40, w: 8, d: 8, h: 60 }], v), 1); assert.equal(sight(e, { x: 200, y: 12, z: 0 }, l, 20, [own], v), 0);
  assert.ok(hits(-10, 5, 0, 10, 5, 0, own)); assert.ok(!hits(-10, 25, 0, 10, 25, 0, own));
});
