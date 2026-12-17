// The live view: the same city, but the story is still being written. Sessions running on this computer show up as crews as their logs grow.
import { $ } from './ui.js'; import { base, title, doing } from './plain.js'; import { isBuild } from './timeline.js'; import { P } from './layout.js';
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]), KEEP = 5 * 60; // seconds a district stays awake after the last thing happened there
export class Live {
  constructor(a) { this.a = a; this.on = false; this.runs = new Map(); this.crews = []; }
  async start() {
    const a = this.a; this.on = true; this.ready = false; a.seek(a.T - 0.1); a.dir.auto = true; a.dir.script = { key: 'wide-wait', x: a.city.cur.x, y: 14, z: a.city.cur.z, r: a.city.cur.size * 1.6, el: 0.36, az: a.dir.at.az, drift: 0.04 }; /* the finished city stands still until the logs are in */ $('#crewNone').textContent = 'Reading the logs…'; $('#crewList').innerHTML = ''; const r = await fetch('api/city?fresh'); if (!this.on || !r.ok) return; this.ready = true; a.dir.script = null; const l = this.fresh = (await r.json()).projects, c = a.city; c.load(l); this.runs.clear();
    // every project stands finished; districts wake up when a session works in them
    for (const d of c.d) { d.tl.open = true; d.t = d.tl.T; d.seen = -1e9; } c.focus(Math.max(0, l.findIndex(p => p.name === l.reduce((x, y) => y.end > x.end ? y : x).name)), 0); a.T = 1e12; a.t = c.cur.tl.T; c.cur.t = a.t; c.wake(c.cur, a.t); c.cur.seen = 0; this.clock = 0; this.map(); a.ui.project(); a.dir.auto = true; a.dir.goal = null; this.wide = 0;
    this.es = new EventSource('api/live'); this.es.onmessage = e => { if (this.on) this.hear(JSON.parse(e.data)); }; this.es.onerror = () => { $('#crewNone').textContent = 'Lost touch with the log reader. Trying again…'; };
  }
  stop() { this.on = false; this.es?.close(); this.es = null; this.a.dir.script = null; }
  map() { this.by = new Map(this.a.city.d.map(d => [d.name, d])); for (const d of this.a.city.d) d.names = new Map(d.tl.files.map((f, i) => [f.name.toLowerCase(), i])); }
  // a project nobody has seen before starts as an empty lot
  found(name) { if (this.by.has(name)) return; const c = this.a.city, d = c.grow(name); d.tl.open = true; d.t = d.tl.T; d.seen = -1e9; d.names = new Map(); this.by.set(name, d); c.prep(d); c.land(c.cur); }
  hear(e) {
    if (e.type === 'jobs') { for (const j of e.jobs) if (j.state !== 'waiting') this.found(j.project); this.a.job.hear(e.jobs); return; } if (e.type === 'crews') { this.crews = e.crews; this.list(); return; } const d = this.by.get(e.project); if (!d) return;
    const c = this.a.city; if (!c.active.includes(d)) { d.t = Math.max(d.t, d.tl.T); c.wake(d, d.t); c.active.push(d); } d.seen = this.clock; this.turn(d);
    const tl = d.tl, t = d === c.cur ? this.a.t : d.t, crew = this.crewOf(d, e); let at = t + (e.fresh ? 3.2 : 0.2), n = 0;
    const push = k => { const x = { id: 1e6 + (this.n = (this.n || 0) + 1), c: crew, q: 3, n0: 0, n: 0, real: 0, inf: false, ...k }; tl.tasks.push(x); if (d.crews.tasks !== tl.tasks) d.crews.tasks = tl.tasks; return x; };
    if (e.ph === 'begin') {
      for (const s of e.steps) { if (s.k === 'build') { const i = this.file(d, s.f, t), f = tl.files[i], z = f.steps.at(-1), n1 = s.n ?? Math.max(1, (z?.n1 || 0) + (s.d || 0)); this.build(d, i, at + n++ * 0.6, z?.n1 || 0, n1, push); } else if (s.k === 'read') { const i = d.names.get(s.f.toLowerCase()); if (i !== undefined) push({ k: 'read', f: i, p: at + n++ * 0.4, q: 4 }); } }
      const run = e.steps.find(s => s.k === 'run'), kind = { test: 'test', look: 'look', shot: 'look', web: 'web', search: 'search', agent: 'agent' }[e.what] || (run ? 'run' : null); if (kind) { const i = run?.f ? d.names.get(run.f.toLowerCase()) ?? -1 : -1; this.runs.set(e.id, push({ k: kind, f: i, p: t + 0.2, q: 1e7 })); }
    } else {
      const r = this.runs.get(e.id); if (r) { r.q = Math.max(1.2, t - r.p); this.runs.delete(e.id); }
      for (const s of e.steps) { if (s.k === 'build') { const i = this.file(d, s.f, t), f = tl.files[i], z = f.steps.at(-1); if (!z || z.p1 < t - 30 || (Math.abs(z.n1 - s.n) > 0 && z.p1 < t)) { if (!z || z.n1 !== s.n) this.build(d, i, t + 1.5, z?.n1 || 0, s.n, push); } else z.n1 = s.n; } else if (s.k === 'gone') { const i = d.names.get(s.f.toLowerCase()); if (i !== undefined) { tl.files[i].gone = t; push({ k: 'gone', f: i, p: t, q: 1.2 }); } } else if (s.k === 'commit' && !e.bad) { tl.commits.push(t + 0.6); push({ k: 'commit', f: -1, p: t + 0.6, q: 3 }); for (const f of tl.files) if (f.first > 1e8 && f.born < 1e8) f.first = t + 0.6; this.cells(d); } }
      if (e.bad) { let i = e.at.map(f => d.names.get(f.toLowerCase())).find(x => x !== undefined); if (i === undefined) i = r && r.f >= 0 ? r.f : (d.last ?? -1); push({ k: 'fail', f: i, p: t + 0.2, q: 2 }); if (i >= 0) tl.files[i].alarms.push({ p0: t + 0.2, p1: t + 90 }); }
    }
    d.first = Math.min(d.first, Math.max(0, tl.tasks.length - 400)); d.crews.next = Math.min(d.crews.next, Math.max(0, tl.tasks.length - 60));
  }
  build(d, i, p, n0, n1, push) { const f = d.tl.files[i], z = f.steps.at(-1), p0 = Math.max(p, z ? z.p1 + 0.1 : 0), al = f.alarms.at(-1), fix = al && al.p1 > p0, k = !f.steps.length ? 'new' : n1 > n0 ? 'add' : n1 < n0 ? 'cut' : 'redo'; if (f.gone < 1e8) f.gone = Infinity; f.steps.push({ p0, p1: p0 + 3, n0, n1, k }); if (k === 'new') f.born = p0; if (!d.tl.commits.length && f.first > 1e8) f.first = p0 + 4; /* no saved history here, so the lights come on when the first work is done */ if (fix) al.p1 = p0 + 2.5; d.last = i; push({ k, f: i, p: p0, q: 3, n0, n: n1, fix }); }
  crewOf(d, e) { const C = d.tl.crews; let i = C.findIndex(c => c.id === e.crew); if (i < 0) { i = C.length; C.push({ id: e.crew, helper: e.helper, boss: C.findIndex(c => c.id === e.boss) }); } return i; }
  // a file nobody has seen before gets the next free plot
  file(d, name, t) {
    const k = name.toLowerCase(); let i = d.names.get(k); if (i !== undefined) return i; const tl = d.tl, b = name.replace(/^.*\//, ''), kind = /\.(png|jpe?g|webp|gif|svg)$/i.test(b) ? 'picture' : /\.(css)$/i.test(b) ? 'style' : /\.(md|txt)$/i.test(b) ? 'doc' : /(^|\/)tests?\//.test(name) ? 'test' : /(^|\/)(tools|scripts|bench)\//.test(name) ? 'tool' : /\.(json|ya?ml|toml)$/i.test(b) ? 'setup' : /\.(html|liquid)$/i.test(b) ? 'page' : 'code';
    i = tl.files.length; tl.files.push({ i, name, kind, steps: [], alarms: [], reads: 0, redo: 0, born: Infinity, gone: Infinity, first: Infinity }); d.names.set(k, i); const l = d.D.add(i, name, kind); d.ids[i] = l ? this.a.city.b.add(l) : -1; if (l) this.a.city.owner[d.ids[i]] = [d, i]; this.cells(d, t); return i;
  }
  cells(d, t) { const m = d.tl.commits.at(-1), M = new Map(d.cells.map(c => [c.i + ',' + c.j, c])); for (const c of d.D.cells.values()) { const k = c.i + ',' + c.j; if (!M.has(k)) { d.cells.push({ i: c.i, j: c.j, open: t ?? 0, on: 1e9, far: Math.hypot(c.i, c.j) * P }); this.a.city.land(d); } else if (M.get(k).on > 1e8 && m !== undefined) M.get(k).on = m; } }
  // bring the camera to the district where something just happened, but not too often
  turn(d, force) { const a = this.a, c = a.city; if (c.cur === d) return; if (!force && (!a.dir.auto || this.clock - (this.turned ?? -99) < 14)) return; this.turned = this.clock; c.cur.t = a.t; c.cur = d; a.t = d.t; a.dir.goal = null; a.dir.hold = 0; c.land(d); $('#pName').textContent = title(d.name); a.ui.saidK = null; }
  // go and look at a project now, whatever the camera was doing
  visit(name) { const d = this.by?.get(name); if (!d || !this.ready) return; const c = this.a.city; if (!c.active.includes(d)) { d.t = Math.max(d.t, d.tl.T); c.wake(d, d.t); c.active.push(d); } d.seen = this.clock; if (!this.a.dir.auto) this.a.dir.follow(); this.turn(d, true); }
  tick(dt) { this.clock = (this.clock || 0) + dt; const c = this.a.city; for (const d of c.active) if (d !== c.cur && this.clock - d.seen > KEEP) { c.active = c.active.filter(x => x !== d); break; } }
  list() {
    const L = this.crews.filter(c => !this.mine?.has(c.id)), html = L.map((c, i) => { const f = c.f ? base(c.f) : null, say = !c.busy ? 'Thinking' : c.k === 'build' ? `Writing ${f}` : c.k === 'read' ? `Reading ${f}` : c.k === 'commit' ? 'Saving the work' : c.what === 'test' ? 'Testing' : c.what === 'agent' ? 'Waiting for a helper' : c.what === 'look' || c.what === 'shot' ? 'Checking how it looks' : c.what === 'web' ? 'Looking something up' : c.what === 'search' ? 'Searching the files' : f ? `Running ${f}` : 'Running a command'; return `<li class="${c.busy ? 'on' : ''}"><button data-p="${esc(c.project)}"><b>${esc(title(c.project))}</b><small>${c.helper ? 'Helper: ' : ''}${esc(say)}${c.quiet > 45 && c.busy ? `, for ${c.quiet < 90 ? 'a minute' : Math.round(c.quiet / 60) + ' min'}` : ''}</small></button></li>`; }).join('');
    if (this.html !== html) { this.html = html; $('#crewList').innerHTML = html; for (const b of $('#crewList').querySelectorAll('button')) b.onclick = () => this.visit(b.dataset.p); }
    $('#crewNone').textContent = this.crews.length || this.a.job.list.length ? '' : 'Nobody is working right now. Give a crew a job, or start a chat in Claude Code, and the crew will turn up here.';
  }
}
