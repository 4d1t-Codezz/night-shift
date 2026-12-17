// What git recorded: when each commit happened and how big every file was. Read-only: log, ls-tree and cat-file.
import { spawnSync } from 'node:child_process'; import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url'; import { createHash } from 'node:crypto'; import { rows } from './shell.mjs';
const git = (dir, args, input) => { const r = spawnSync('git', ['-C', dir, ...args], { input, maxBuffer: 1 << 30, windowsHide: true, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } }); return r.status === 0 ? r.stdout : null; };
export const binary = b => b.subarray(0, 8000).includes(0);
// History that is already saved does not change, so it is kept in data/git until the project has a new commit. Raise GV after changing what is read here.
const GV = 1, KEEP = join(process.env.NIGHT_SHIFT_DATA || join(dirname(fileURLToPath(import.meta.url)), '..', 'data'), 'git');
export function readGit(dir, want) {
  const [top, head] = (git(dir, ['rev-parse', '--show-toplevel', 'HEAD'])?.toString().trim() || '').split('\n').map(s => s.trim().replace(/\\/g, '/')); if (!top || !head || top.toLowerCase() !== dir.toLowerCase()) return [];
  const at = join(KEEP, createHash('sha1').update(dir.toLowerCase()).digest('hex').slice(0, 16) + '.json'); try { const c = JSON.parse(readFileSync(at, 'utf8')); if (c.v === GV && c.head === head) return c.commits.map(x => ({ ...x, files: new Map(x.files) })); } catch {}
  const commits = history(dir, want); mkdirSync(KEEP, { recursive: true }); writeFileSync(at, JSON.stringify({ v: GV, head, commits: commits.map(c => ({ ...c, files: [...c.files] })) })); return commits;
}
function history(dir, want) {
  const log = git(dir, ['log', '--reverse', '--first-parent', '--format=%H %ct'])?.toString().trim(); if (!log) return [];
  const commits = log.split('\n').map(l => { const [h, t] = l.split(' '); return { h, t: +t * 1000, files: new Map() }; }), need = new Set();
  for (const c of commits) for (const l of git(dir, ['-c', 'core.quotepath=off', 'ls-tree', '-r', '-l', c.h]).toString().split('\n')) { const m = l.match(/^\d+ blob (\w+)\s+(\d+)\t(.*)$/); if (!m || !want(m[3])) continue; c.files.set(m[3], { b: m[1], size: +m[2] }); if (+m[2] < 1.5e6) need.add(m[1]); }
  const out = git(dir, ['cat-file', '--batch'], [...need].join('\n') + '\n'), n = new Map(); let i = 0;
  while (out && i < out.length) { const e = out.indexOf(10, i), [h, , s] = out.subarray(i, e).toString().split(' '), b = out.subarray(e + 1, e + 1 + +s); n.set(h, binary(b) ? null : rows(b.toString('utf8'))); i = e + 2 + +s; }
  for (const c of commits) for (const f of c.files.values()) f.rows = n.get(f.b) ?? null;
  return commits;
}
