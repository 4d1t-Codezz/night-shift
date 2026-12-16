// npm run export: the only way a replay may leave this computer.
// Nothing is filtered out here. A new object is built from a short list of allowed fields, so anything not on the list cannot come along by accident.
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
export const PUBLIC = ['hoverslam', 'harvey-flood']; // projects that are already public. Everything else stays here.
export const KINDS = ['new', 'add', 'cut', 'redo', 'read', 'run', 'test', 'look', 'search', 'web', 'agent', 'fail', 'gone', 'commit'];
export const SORTS = ['code', 'picture', 'style', 'doc', 'test', 'tool', 'setup', 'page', 'data', 'sound'];
const NAME = /^(?:[\w.-]+(?: [\w.-]+)*\/)*[\w.-]+(?: [\w.-]+)*$/, TEMP = /^temporary file \d+$/, int = (x, lo = 0) => Number.isInteger(x) && x >= lo, only = (o, keys, at) => { for (const k of Object.keys(o)) if (!keys.includes(k)) throw new Error(`${at}: "${k}" may not be exported`); };

// tracked: the files in the project's public history. A file that never got there keeps its building but loses its name.
export function publish(s, tracked) {
  if (!PUBLIC.includes(s.name)) throw new Error(`${s.name} is not public`); const ok = new Set([...tracked].map(f => f.toLowerCase())); let hidden = 0;
  const out = { name: s.name, files: s.files.map(f => ({ name: ok.has(f.name.toLowerCase()) ? f.name : `temporary file ${++hidden}`, kind: f.kind })), crews: s.crews.map(c => c.helper ? { helper: true, ...(Number.isInteger(c.boss) && c.boss >= 0 ? { boss: c.boss } : {}) } : { helper: false }),
    events: s.events.map(e => { const o = { t: Math.round(e.t), d: Math.round(e.d || 0), k: e.k, f: e.f ?? -1, c: e.c }; if (Number.isInteger(e.n)) o.n = e.n; if (e.q) o.q = 1; if (e.fix) o.fix = 1; return o; }) };
  return verify(out, tracked);
}
// Reads a finished export back and throws at the first thing that is not on the list.
export function verify(o, tracked) {
  const ok = tracked && new Set([...tracked].map(f => f.toLowerCase())); only(o, ['name', 'files', 'crews', 'events'], 'export'); if (!PUBLIC.includes(o.name)) throw new Error(`"${o.name}" may not be exported`);
  for (const f of o.files) { only(f, ['name', 'kind'], 'file'); if (!SORTS.includes(f.kind)) throw new Error(`unknown kind of file "${f.kind}"`); if (TEMP.test(f.name)) continue; if (!NAME.test(f.name) || /(^|\/)\.\.(\/|$)/.test(f.name)) throw new Error(`"${f.name}" is not a plain file name inside the project`); if (ok && !ok.has(f.name.toLowerCase())) throw new Error(`"${f.name}" is not in the public history`); }
  for (const c of o.crews) { only(c, ['helper', 'boss'], 'crew'); if (typeof c.helper !== 'boolean' || ('boss' in c && !(int(c.boss) && c.boss < o.crews.length))) throw new Error('bad crew'); }
  const year = 366 * 864e5; for (const e of o.events) { only(e, ['t', 'd', 'k', 'f', 'c', 'n', 'q', 'fix'], 'event'); if (!KINDS.includes(e.k)) throw new Error(`unknown step "${e.k}"`); if (!int(e.t) || e.t > year) throw new Error('time must count from the start of the project'); if (!int(e.d) || !int(e.f, -1) || e.f >= o.files.length || !int(e.c, -1) || e.c >= o.crews.length || ('n' in e && !int(e.n)) || ('q' in e && e.q !== 1) || ('fix' in e && e.fix !== 1)) throw new Error('bad number in a step'); }
  return o;
}
export const tracked = root => new Set(execFileSync('git', ['-C', root, 'log', '--all', '--name-only', '--format='], { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 26 }).split('\n').filter(Boolean));
export const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'replays');
if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()) {
  const { readAll } = await import('./index.mjs'), { list } = readAll(); mkdirSync(OUT, { recursive: true }); for (const f of readdirSync(OUT)) rmSync(join(OUT, f)); const names = [];
  for (const n of PUBLIC) { const s = list.find(p => p.name === n); if (!s) continue; const o = publish(s, tracked(s.root)), t = JSON.stringify(o); writeFileSync(join(OUT, n + '.json'), t); names.push(n); console.log(`${n}: ${o.files.length} files (${o.files.filter(f => TEMP.test(f.name)).length} without a name), ${o.events.length} steps, ${(t.length / 1024).toFixed(0)} KB`); }
  writeFileSync(join(OUT, 'index.json'), JSON.stringify(names));
}
