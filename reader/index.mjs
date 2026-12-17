// npm run read: logs -> data/city.json, with a summary checked against git.
import os from 'node:os'; import { mkdirSync, writeFileSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
import { listLogs, scanOne, LOGS } from './scan.mjs'; import { stories } from './story.mjs';
export const DATA = process.env.NIGHT_SHIFT_DATA || join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
export function readAll() { const logs = listLogs().map(l => scanOne(join(DATA, 'raw'), l)); return { logs, list: stories(logs) }; }
if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()) {
  os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); const t = Date.now(), { logs, list } = readAll(); mkdirSync(DATA, { recursive: true }); writeFileSync(join(DATA, 'city.json'), JSON.stringify({ made: Date.now(), projects: list }));
  console.log(`${logs.length} logs, ${logs.reduce((s, l) => s + l.acts.length, 0)} actions, ${((Date.now() - t) / 1000).toFixed(1)} s\n`);
  for (const p of list) { const k = {}; for (const e of p.events) k[e.k] = (k[e.k] || 0) + 1; const c = p.check, B = p.events.filter(e => /new|add|cut|redo/.test(e.k)); console.log(`${p.name}: ${p.files.length} files, ${p.crews.length} crews, ${((p.end - p.start) / 36e5).toFixed(1)} h, ${p.events.length} events ${JSON.stringify(k)}\n   inferred sizes ${B.filter(e => e.q).length}/${B.length}` + (c.git ? `; git: ${c.commits} commits (${c.matched} seen in logs), ${c.seen}/${c.git} files seen being made; our guess vs git: ${c.off}/${c.n} within 10%, total error ${(100 * c.est / Math.max(1, c.real)).toFixed(1)}%` : '; no git history')); }
}
