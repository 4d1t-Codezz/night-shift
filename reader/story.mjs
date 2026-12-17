// Turns the raw actions of every session into one clean story per project: which file grew, by how much, when, and who did it.
import { existsSync, statSync, readFileSync, readdirSync } from 'node:fs'; import { join } from 'node:path';
import { locate, SKIP } from './projects.mjs'; import { readGit, binary } from './git.mjs'; import { rows } from './shell.mjs';

export const kindOf = f => {
  const b = f.replace(/^.*\//, '').toLowerCase(), e = b.replace(/^.*\./, '');
  if (/^(png|jpe?g|webp|gif|svg|ico)$/.test(e)) return 'picture'; if (/^(bin|dat|npz|npy|csv|jsonl|glb|gltf|obj|mp[34]|wav|ogg|ttf|woff2?|pdf|docx|xlsx|onnx|uasset|umap)$/.test(e) || (e === 'json' && /(^|\/)(data|public|results|assets)\//.test(f))) return 'data';
  if (/(^|\/)(tests?|spec)\//.test(f) || /\.(test|spec)\./.test(b)) return 'test'; if (/^(css|scss)$/.test(e)) return 'style'; if (/^(md|txt)$/.test(e)) return 'doc'; if (/^(html?|liquid)$/.test(e)) return 'page';
  if (/^(json|json5|ya?ml|toml|ini|cfg|gitignore|lock|spec|plist|xml|uproject)$/.test(e) || /config\./.test(b)) return 'setup'; if (/^(bat|cmd|ps1|sh)$/.test(e) || /(^|\/)(tools?|scripts?|bench)\//i.test(f)) return 'tool'; return 'code';
};
const few = name => /^crew-job-\d+$/.test(name) ? 1 : 8; // small folders are not worth a neighborhood, except a job somebody gave a crew
export const keep = f => !SKIP.test(f) && !/(^|\/)(package-lock\.json|.*\.log|.*\.pyc|\$.*)$/.test(f) && !/(^|\/)_?tmp|~$/i.test(f);
const isDir = p => { try { return statSync(p).isDirectory(); } catch { return false; } };

export const realDirs = () => { const dirs = new Map(); return r => { if (!dirs.get(r)) dirs.set(r, isDir(r)); return dirs.get(r); }; };
export const errorFiles = (a, key) => (a.at || []).map(locate).filter(x => x?.key === key && x.file).map(x => x.file);
// One session often works on several projects. This splits each action by project, remembering where the session last was for steps that name no folder.
export function router(real) {
  let now = null; return a => {
    const by = new Map(), put = (q, o) => { if (!by.has(q.key)) by.set(q.key, { q, ops: [] }); by.get(q.key).ops.push(o); };
    let home = locate(a.cwd); if (home && !real(home.root)) home = null; let touched = null;
    for (const o of a.ops) {
      let q = o.p && locate(o.p); if (q && !real(q.root)) q = now && q.root.slice(0, q.root.lastIndexOf('/')) === now.root.slice(0, now.root.lastIndexOf('/')) ? { ...now, file: [q.name, q.file].filter(Boolean).join('/') } : null; // "../src/x" read from a folder we lost track of
      if (o.k === 'commit') { const r = locate(o.p); if (r && real(r.root)) { put(r, { k: 'commit' }); touched = r; } continue; }
      if (o.k === 'push') continue;
      if (o.k === 'move' || o.k === 'copy') { const z = locate(o.to); if (q?.file && o.k === 'move') put(q, { k: 'del', f: q.file }); if (z?.file && real(z.root)) { put(z, { k: 'write', f: z.file, rows: null, sure: false }); touched = z; } continue; }
      if (!q) { if (o.k === 'run') { const r = home || now; if (r) put(r, { k: 'run', f: null }); } continue; }
      if (!q.file) continue; put(q, { ...o, p: undefined, f: q.file }); if (o.k !== 'read') touched = q;
    }
    const base = touched || home || now; if (base && (touched || home)) now = base;
    if (!by.size && a.what && a.what !== 'git' && base) by.set(base.key, { q: base, ops: [] });
    return [...by.values()].map(x => ({ ...x, guess: !home && !touched }));
  };
}

// logs: [{crew, boss, acts}] -> [{root, name, files, crews, events, check}]
export function stories(logs, { disk = true, only = null } = {}) {
  const P = new Map(), real = realDirs();
  const get = q => { let p = P.get(q.key); if (!p) P.set(q.key, p = { key: q.key, root: q.root, name: q.name, acts: [], known: new Set() }); return p; };
  for (const L of logs) { const route = router(real); for (const a of L.acts) for (const { q, ops, guess } of route(a)) get(q).acts.push({ crew: L.crew, boss: L.boss, w: a.w, t: a.t, e: a.e, what: a.what, bad: a.bad, skip: a.skip, at: errorFiles(a, q.key), ops, guess }); }
  const out = []; for (const p of P.values()) { if (only && !only(p)) continue; const wrote = new Set(p.acts.flatMap(a => a.ops.filter(o => (o.k === 'write' || o.k === 'edit') && keep(o.f)).map(o => o.f.toLowerCase()))); if (wrote.size < few(p.name) || !real(p.root)) continue; const s = tell(p, disk); if (s) out.push(s); }
  return out.sort((a, b) => a.start - b.start);
}

function tell(p, disk) {
  const acts = p.acts.sort((a, b) => a.t - b.t), first = acts[0].w, commits = readGit(p.root, keep).filter(c => c.t > first - 1000), files = new Map(), canon = new Map();
  for (const c of commits) for (const f of c.files.keys()) canon.set(f.toLowerCase(), f);
  const file = f => { const k = f.toLowerCase(); if (!files.has(k)) files.set(k, { name: canon.get(k) || f, touch: [] }); return files.get(k); };
  const crews = new Map(), crew = a => { if (!crews.has(a.crew)) crews.set(a.crew, { i: crews.size, boss: a.boss }); return crews.get(a.crew).i; }, ev = [], used = new Set();
  let seq = 0; const add = (t, d, k, o) => { const e = { t, d, k, s: seq++, ...o }; ev.push(e); return e; };
  const lastBuilt = new Map();
  for (const a of acts) {
    const c = crew(a), w0 = Math.max(a.w, a.t - 12 * 60e3), make = a.ops.filter(o => (o.k === 'write' || o.k === 'edit') && keep(o.f)), tot = make.reduce((s, o) => s + 6 + Math.abs(o.rows ?? o.d ?? 8), 0); let at = w0;
    for (const o of make) { // the order inside one command is real; the exact second each file was typed is worked out from its length
      const len = (a.t - w0) * (6 + Math.abs(o.rows ?? o.d ?? 8)) / tot; const f = file(o.f), e = add(at, len, 'build', { f, c, how: o.k, rows: o.rows, d2: o.d, sure: !!o.sure, from: o.from }); f.touch.push(e); at += len; lastBuilt.set(a.crew, f);
    }
    const reads = [...new Set(a.ops.filter(o => o.k === 'read' && keep(o.f)).map(o => o.f))].slice(0, 12), span = Math.max(1000, Math.min(a.e - a.t, 60e3));
    reads.forEach((f, i) => add(a.t + span * i / reads.length, span / reads.length, 'read', { f: file(f), c, maybe: true }));
    for (const o of a.ops) if (o.k === 'del' && keep(o.f)) { const f = file(o.f), e = add(a.t, 500, 'gone', { f, c, sure: true }); f.touch.push(e); }
    for (const o of a.ops) if (o.k === 'commit') { const g = commits.find(x => !used.has(x.h) && x.t > a.w - 3000 && x.t < a.e + 3000); if (g) { used.add(g.h); g.c = c; } }
    const runs = a.ops.filter(o => o.k === 'run'), what = a.what && a.what !== 'git' ? a.what : runs.length ? 'run' : null;
    if (what || a.bad) {
      const rf = runs.map(o => o.f).find(f => f && keep(f)), k = { test: 'test', build: 'run', install: 'run', shot: 'look', look: 'look', search: 'search', web: 'web', agent: 'agent' }[what] || 'run';
      const e = add(a.t, Math.max(500, a.e - a.t), k, { f: rf ? file(rf) : null, c, guess: a.guess });
      if (a.bad) { const named = a.at.map(x => files.get(x.toLowerCase())).filter(Boolean); add(a.e, 400, 'fail', { f: null, c, named: named.length, maybe: [...named, rf && file(rf), lastBuilt.get(a.crew)].filter(Boolean) }); }
    }
  }
  if (!ev.length) return null;
  // git is the ruler: at each commit every file's size is known exactly
  const check = { git: commits.length ? commits.at(-1).files.size : 0, seen: 0, est: 0, real: 0, off: 0, n: 0, commits: commits.length, matched: used.size };
  for (const g of commits) { g.e = add(g.t, 0, 'commit', { c: g.c ?? (crews.size ? nearest(acts, g.t, crew) : 0), sure: true }); }
  for (const g of commits) for (const f of g.files.keys()) file(f);
  for (const [k, f] of files) {
    const marks = commits.map(g => ({ t: g.t, hit: g.files.get(f.name) ?? [...(g.low ??= new Map([...g.files].map(([n, v]) => [n.toLowerCase(), v])))].find(([n]) => n === k)?.[1] }));
    const onDisk = disk ? diskRows(join(p.root, f.name)) : undefined; let cur = 0, alive = false, seg = [], bin = false; const T = f.touch.sort((a, b) => a.t + a.d - b.t - b.d || a.s - b.s);
    const settle = rowsAt => { // share the gap between our running guess and the true size among the steps we were unsure of
      const unsure = seg.filter(e => e.rows == null && (e.how !== 'edit' || e.d2 == null)), soft = unsure.length ? unsure : seg.filter(e => !e.sure); const run = []; let v = cur; for (const e of seg) { v = e.rows ?? Math.max(1, v + (e.d2 || 0)); run.push(v); } const gap = rowsAt == null ? 0 : rowsAt - v;
      if (rowsAt != null && seg.length) { check.est += Math.abs(gap); check.real += rowsAt; check.n++; if (Math.abs(gap) < 0.1 * rowsAt + 2) check.off++; }
      let share = 0; const each = soft.length ? gap / soft.length : 0; seg.forEach((e, i) => { if (soft.includes(e)) share += each; else if (e.rows != null) share = 0; e.n = Math.max(1, Math.round(run[i] + share)); if (soft.includes(e) || e.rows == null && !e.sure) e.inf = true; }); if (seg.length && rowsAt != null && seg.at(-1).n !== rowsAt) { seg.at(-1).n = rowsAt; if (Math.abs(gap) > 2) seg.at(-1).inf = true; }
      cur = rowsAt ?? (seg.length ? seg.at(-1).n : cur); seg = [];
    };
    let i = 0; const upTo = t => { for (; i < T.length && T[i].t + T[i].d <= t + 1500; i++) { const e = T[i]; if (e.k === 'gone') { settle(null); e.drop = !alive && !cur; cur = 0; alive = false; } else { if (e.rows != null && e.sure) settle(null); seg.push(e); alive = true; } } };
    let prev = first; for (const m of marks) {
      upTo(m.t); if (m.hit) { const r = m.hit.rows; if (r == null) bin = true; if (!alive) { const b = born(join(p.root, f.name), prev, m.t), e = add(b ?? Math.max(prev + 1, m.t - 1500), 1000, 'build', { f, c: nearest(acts, b ?? m.t, crew), how: 'write', inf: true, quiet: true }); seg.push(e); alive = true; settle(r ?? 0); } else if (!seg.length && r != null && Math.abs(r - cur) > 0) { const e = add(Math.max(prev + 1, m.t - 1200), 800, 'build', { f, c: nearest(acts, m.t, crew), how: 'edit', inf: true, quiet: true }); seg.push(e); settle(r); } else settle(r); if (!seg.length) cur = r ?? cur; }
      else if (alive && m.t > first) { settle(null); if (marks.some(z => z.hit && z.t < m.t)) { add(m.t - 600, 400, 'gone', { f, c: nearest(acts, m.t, crew), inf: true }); alive = false; cur = 0; } }
      prev = m.t;
    }
    upTo(Infinity); settle(alive && typeof onDisk === 'number' ? onDisk : null); if (disk && alive && onDisk === undefined && ev.length) { const l = T.at(-1); if (l && l.k !== 'gone') add(l.t + l.d + 60e3, 400, 'gone', { f, c: l.c, inf: true }); }
    f.bin = bin || onDisk === null; if (commits.length && commits.at(-1).files.has(f.name) && f.touch.length) check.seen++;
  }
  // tidy: drop files that were only ever looked at, and steps that changed nothing we can see
  const built = new Set(ev.filter(e => e.k === 'build').map(e => e.f)), list = [], idx = new Map();
  let E = ev.filter(e => !e.drop && !(e.k === 'read' && !built.has(e.f)) && !(e.k === 'gone' && !built.has(e.f))).sort((a, b) => a.t - b.t || a.s - b.s);
  for (const e of E) if (e.f && !built.has(e.f)) e.f = null;
  const size = new Map(), open = new Map(), res = [];
  for (const e of E) {
    if (e.k === 'fail') { const at = e.maybe.findIndex(f => idx.has(f) && size.has(f)); e.f = e.maybe[at] || null; e.sure = at >= 0 && at < e.named; } // the first file it could be that is standing at that moment
    const f = e.f; let i = -1; if (f) { if (!idx.has(f)) { if (e.k !== 'build') { if (e.k === 'read' || e.k === 'gone') continue; i = -1; } else { idx.set(f, list.length); list.push({ name: f.name, kind: kindOf(f.name) }); } } i = idx.get(f) ?? -1; }
    const o = { t: Math.round(e.t - first), d: Math.round(e.d), k: e.k, f: i, c: e.c }; if (e.inf || e.guess) o.q = 1;
    if (e.k === 'build') { const was = size.get(f) || 0, n = f.bin ? 0 : e.n ?? was; o.k = !size.has(f) ? 'new' : n > was ? 'add' : n < was ? 'cut' : 'redo'; o.n = n; size.set(f, n); if (open.get(f)) { o.fix = 1; open.delete(f); } }
    else if (e.k === 'gone') { size.delete(f); open.delete(f); } else if (e.k === 'fail') { if (!e.sure) o.q = 1; if (f && i >= 0) open.set(f, 1); }
    const z = res.at(-1); if (o.k === 'read' && z?.k === 'read' && z.f === o.f && z.c === o.c) { z.d = Math.max(z.d, o.t + o.d - z.t); continue; } res.push(o);
  }
  if (list.length < few(p.name)) return null; const cs = [...crews]; return { name: p.name, root: p.root, start: first, end: Math.max(...acts.map(a => a.e)), files: list, crews: cs.map(([id, c]) => ({ id, boss: c.boss ? cs.findIndex(x => x[0] === c.boss) : -1, helper: !!c.boss })), events: res, check };
}
const nearest = (acts, t, crew) => { let b = null; for (const a of acts) { if (a.t > t + 2000) break; b = a; } return crew(b || acts[0]); };
const born = (p, a, b) => { try { const t = statSync(p).birthtimeMs; return t > a && t < b + 2000 ? t : null; } catch { return null; } };
export const diskRows = p => { try { const s = statSync(p); if (!s.isFile()) return undefined; if (s.size > 1.5e6) return null; const b = readFileSync(p); return binary(b) ? null : rows(b.toString('utf8')); } catch { return undefined; } };
