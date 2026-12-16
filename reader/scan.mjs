// Reads every log on this computer into data/raw, one small file per log. Logs only ever grow, so the next run picks up where this one stopped.
import { readdirSync, statSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { join, basename, dirname, sep } from 'node:path'; import os from 'node:os'; import { createHash } from 'node:crypto';
import { eachLine } from './lines.mjs'; import { fresh, feed } from './events.mjs';
export const LOGS = join(os.homedir(), '.claude', 'projects'), V = 6;
export const listLogs = () => readdirSync(LOGS, { recursive: true }).filter(f => f.endsWith('.jsonl') && basename(f) !== 'journal.jsonl').map(f => { const s = statSync(join(LOGS, f)); return { f, path: join(LOGS, f), size: s.size, at: s.mtimeMs, ...who(f) }; });
// A helper agent's log sits in a folder named after the session that started it.
export const who = f => { const parts = f.split(sep), i = parts.indexOf('subagents'); return i > 0 ? { crew: basename(f, '.jsonl'), boss: parts[i - 1] } : { crew: basename(f, '.jsonl'), boss: null }; };
const slot = (dir, f) => join(dir, createHash('sha1').update(f).digest('hex').slice(0, 16) + '.json');
export function scanOne(dir, log) {
  const at = slot(dir, log.f); let c; try { c = JSON.parse(readFileSync(at, 'utf8')); } catch {} if (!c || c.v !== V || c.off > log.size) c = { v: V, f: log.f, crew: log.crew, boss: log.boss, off: 0, st: fresh(), acts: [] };
  if (c.off < log.size) { c.off = eachLine(log.path, c.off, l => { let j; try { j = JSON.parse(l); } catch { return; } feed(c.st, j, a => c.acts.push(a)); }); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, JSON.stringify(c)); }
  return c;
}
