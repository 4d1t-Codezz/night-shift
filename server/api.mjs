// The local side: hands the page the finished stories, then follows the logs that are growing right now.
// It only ever answers this computer, only reads the logs, and passes on file names, sizes and kinds of step. Never text.
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url'; import { fork } from 'node:child_process'; import { createHash } from 'node:crypto';
import { listLogs, V } from '../reader/scan.mjs'; import { eachLine } from '../reader/lines.mjs'; import { feed } from '../reader/events.mjs'; import { router, realDirs, errorFiles, keep, diskRows } from '../reader/story.mjs'; import { Jobs } from './jobs.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), DATA = process.env.NIGHT_SHIFT_DATA || join(HERE, '..', 'data'), CITY = join(DATA, 'city.json');

// The reading runs in its own low-priority process, so the page never waits for it.
let reading = null, made = 0;
export function read() { return reading ??= new Promise(ok => { const c = fork(join(HERE, '..', 'reader', 'index.mjs'), [], { stdio: 'ignore', windowsHide: true }); c.on('exit', () => { reading = null; made = Date.now(); ok(); }); c.on('error', () => { reading = null; ok(); }); }); }

const id = s => createHash('sha1').update(s).digest('hex').slice(0, 10), real = realDirs(), QUIET = 4 * 60e3, BUSY = 12 * 60e3; // a crew leaves the list after 4 quiet minutes, or 12 when a long command is still running
const steps1 = ops => { const o = ops.filter(o => !o.f || keep(o.f)).at(-1); return o ? { k: o.k === 'write' || o.k === 'edit' ? 'build' : o.k === 'del' ? 'gone' : o.k, f: o.f || null } : null; };
class Watch {
  constructor() { this.logs = new Map(); this.out = new Set(); this.timer = null; this.n = 0; }
  // Start from the place the last full reading stopped, so nothing falls between the replay and the live view.
  begin(send) {
    for (const f of existsSync(join(DATA, 'raw')) ? readdirSync(join(DATA, 'raw')) : []) { try { const c = JSON.parse(readFileSync(join(DATA, 'raw', f), 'utf8')); if (c.v === V) this.logs.set(c.f, { f: c.f, off: c.off, st: c.st, crew: c.crew, boss: c.boss, ...warm(c), at: 0, late: Object.values(c.st.open || {}) }); } catch {} }
    this.poll(true); this.timer = setInterval(() => this.poll(false), 600); this.timer.unref?.();
  }
  send(e) { const s = `data: ${JSON.stringify(e)}\n\n`; for (const r of this.out) r.write(s); }
  poll(first) {
    const now = Date.now(); let list; if (first || !this.list || now - this.listed > (jobs.waiting ? 1500 : 5000)) { try { this.list = list = listLogs(); this.listed = now; } catch { return; } } else list = this.list;
    try { jobs.poll(list, now); } catch {} this.send({ type: 'jobs', jobs: jobs.view(id) }); // first, so a new job's neighborhood is there before its first building
    for (const l of list) {
      let size, at; try { const s = statSync(l.path); size = s.size; at = s.mtimeMs; } catch { continue; } if (now - at > BUSY) continue;
      let c = this.logs.get(l.f); if (!c) this.logs.set(l.f, c = { f: l.f, off: 0, st: { open: {}, last: 0, scripts: {}, cwd: null, n: 0 }, crew: l.crew, boss: l.boss, route: router(real), at: 0, last: null }); c.at = at;
      if (c.late) { for (const a of c.late) if (now - a.t < BUSY) this.act(c, a, 'begin', true); c.late = null; } // steps that were already under way when the page opened
      if (size <= c.off) continue;
      try { c.off = eachLine(l.path, c.off, line => { let j; try { j = JSON.parse(line); } catch { return; } const t = Date.parse(j.timestamp) || 0; c.seen = Math.max(c.seen || 0, t); const fresh = now - t < 90e3; feed(c.st, j, a => this.act(c, a, 'end', fresh), a => this.act(c, a, 'begin', fresh)); }); } catch {}
    }
    this.send({ type: 'crews', crews: this.crews(now) });
  }
  act(c, a, ph, fresh) {
    const saved = c.route; let parts; if (ph === 'begin') { parts = saved(a); a.parts = parts; } else { parts = a.parts || saved(a); delete a.parts; }
    for (const { q, ops } of parts) {
      const steps = []; for (const o of ops) { if ((o.k === 'write' || o.k === 'edit') && keep(o.f)) { const r = ph === 'end' ? diskRows(join(q.tree || q.root, o.f)) : undefined; if (ph === 'end' && r === undefined) continue; steps.push({ k: 'build', f: o.f, n: ph === 'end' ? r ?? 0 : o.k === 'write' ? o.rows : null, d: o.d ?? null }); } else if (o.k === 'read' && keep(o.f)) steps.push({ k: 'read', f: o.f }); else if (o.k === 'del' && keep(o.f)) steps.push({ k: 'gone', f: o.f }); else if (o.k === 'run') steps.push({ k: 'run', f: o.f && keep(o.f) ? o.f : null }); else if (o.k === 'commit') steps.push({ k: 'commit' }); }
      const e = { type: 'act', ph, id: id(c.crew) + a.id, crew: id(c.crew), helper: !!c.boss, boss: c.boss ? id(c.boss) : null, project: q.name, t: ph === 'end' ? a.e : a.t, what: a.what, steps, bad: ph === 'end' && a.bad ? 1 : 0, at: ph === 'end' && a.bad ? errorFiles(a, q.key).slice(0, 3) : [], fresh };
      c.last = { project: q.name, k: steps.at(-1)?.k || a.what, f: steps.at(-1)?.f || null, what: a.what }; this.send(e);
    }
  }
  crews(now) { return [...this.logs.values()].filter(c => c.last && now - c.at < (Object.values(c.st.open).some(a => now - a.t < BUSY) ? BUSY : QUIET)).sort((a, b) => b.at - a.at).slice(0, 14).map(c => ({ id: id(c.crew), helper: !!c.boss, boss: c.boss ? id(c.boss) : null, busy: Object.keys(c.st.open).length > 0, quiet: Math.round((now - c.at) / 1000), ...c.last })); }
  stop() { clearInterval(this.timer); this.logs.clear(); }
}
// replay the routing memory of a log that was already read, so "the project it was last in" is known
function warm(c) { const route = router(real); let last = null; for (const a of c.acts.slice(-60)) for (const { q, ops } of route(a)) last = { project: q.name, ...(steps1(ops) || { k: a.what, f: null }), what: a.what }; return { route, last }; }
let watch = null; const jobs = new Jobs();
// Only the app's own page may ask for a job: another website open in the same browser is turned away by its origin and by the kind of content.
function job(q, r) {
  const say = (n, j) => { r.statusCode = n; r.setHeader('content-type', 'application/json'); r.setHeader('cache-control', 'no-store'); r.end(JSON.stringify(j)); };
  if (q.method !== 'POST' || q.headers.origin !== 'http://' + q.headers.host || !/^application\/json\b/.test(q.headers['content-type'] || '')) return say(403, { error: 'Not allowed.' });
  let b = '', big = false; q.setEncoding('utf8'); q.on('data', s => { if (b.length + s.length > 40000) big = true; else b += s; }); q.on('end', () => {
    let j; try { j = JSON.parse(b); } catch {} if (big || !j || typeof j !== 'object') return say(400, { error: 'That could not be read.' }); if (typeof j.forget === 'string') { jobs.forget(j.forget); return say(200, {}); }
    if (typeof j.text !== 'string') return say(400, { error: 'Type what Claude should do first.' }); let x; try { x = jobs.add(j.text); } catch { return say(500, { error: 'The practice folder could not be made.' }); }
    say(x.error ? 400 : 200, x);
  });
}
export function handle(q, r) {
  const host = (q.headers.host || '').replace(/:\d+$/, ''); if (!/^(127\.0\.0\.1|localhost)$/.test(host)) { r.statusCode = 403; r.end(); return true; } // only pages opened on this computer
  const url = q.url.split('?')[0];
  if (url.endsWith('/api/city')) {
    const go = () => { if (!existsSync(CITY)) { r.statusCode = 503; return r.end(); } const j = JSON.parse(readFileSync(CITY, 'utf8')); for (const p of j.projects) { delete p.root; p.crews = p.crews.map(c => ({ id: id(c.id), helper: c.helper, boss: c.boss })); } r.setHeader('content-type', 'application/json'); r.setHeader('cache-control', 'no-store'); r.end(JSON.stringify(j)); };
    if (!existsSync(CITY) || (/fresh/.test(q.url) && Date.now() - made > 20e3)) read().then(go); else go(); return true;
  }
  if (url.endsWith('/api/job')) { job(q, r); return true; }
  if (url.endsWith('/api/live')) {
    r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' }); r.write(': hello\n\n'); if (watch) watch.stop(); const old = watch; watch = new Watch(); if (old) for (const x of old.out) watch.out.add(x); watch.out.add(r); watch.begin();
    q.on('close', () => { watch.out.delete(r); if (!watch.out.size) { watch.stop(); watch = null; } }); return true;
  }
  return false;
}
