// "Give a crew a job". This side never starts Claude. It makes one new, empty practice folder with rules that keep the crew inside it, and a link that opens
// a new chat in the Claude app with that folder and the job typed in. The person presses send there. The chat is then recognised by its folder, so the city can say "your crew".
// The words of a job are never kept, written down or sent back to the page.
import { statSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs'; import { join } from 'node:path'; import { homedir } from 'node:os'; import { randomUUID } from 'node:crypto'; import { eachLine } from '../reader/lines.mjs'; import { locate } from '../reader/projects.mjs'; import { toPath } from '../reader/shell.mjs';
export const MAX = 4000, ROOM = 2000; // longest job; longest link Windows passes on safely
const WAIT = 60 * 60e3, SHOW = 30 * 60e3; // how long an unsent job is waited for, and how long a finished one stays listed

export const clean = s => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim();
const enc = s => encodeURIComponent(s).replace(/['()*!]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
export function link(root, text) { const at = `claude://code/new?folder=${enc(root.replace(/\//g, '\\'))}`, full = `${at}&q=${enc(text)}`; return full.length <= ROOM ? { link: full, paste: false } : { link: at, paste: true }; }
// what a person typed, or null for anything else in the log
function typed(j) { if (j.type !== 'user' || j.isMeta || j.isSidechain || (j.origin?.kind && j.origin.kind !== 'human')) return null; const c = j.message?.content; if (typeof c === 'string') return c; if (!Array.isArray(c) || c.some(b => b.type === 'tool_result')) return null; return c.filter(b => b.type === 'text').map(b => b.text).join('\n'); }

// What the crew may do in its folder: make and change files there, look things up online, and nothing else. These rules hold in every permission mode of Claude Code.
export const RULES = { permissions: { defaultMode: 'acceptEdits', disableBypassPermissionsMode: 'disable', blockReadsOutsideWorkingDirectories: true, blockWritesOutsideWorkingDirectories: true, deny: ['Bash', 'PowerShell', 'Monitor', 'Agent', 'Workflow', 'Skill', 'CronCreate', 'CronDelete', 'CronList', 'ScheduleWakeup', 'RemoteTrigger', 'EnterWorktree', 'Artifact', 'DesignSync', 'SendMessage', 'ListAgents', 'NotebookEdit', 'mcp__*', 'Edit(/.claude/**)'] } };
// A fresh folder for every job. One that was made but never used is used again, so unsent jobs leave no pile of empty folders behind.
export function practice(base) {
  mkdirSync(base, { recursive: true }); const n = Math.max(0, ...readdirSync(base).map(f => +(f.match(/^crew-job-(\d+)$/)?.[1] ?? 0))), at = k => join(base, 'crew-job-' + k), bare = d => readdirSync(d).every(f => f === '.claude') && readdirSync(join(d, '.claude')).every(f => f === 'settings.json'); let k = n + 1; try { if (n && bare(at(n))) k = n; } catch {}
  mkdirSync(join(at(k), '.claude'), { recursive: true }); writeFileSync(join(at(k), '.claude', 'settings.json'), JSON.stringify(RULES, null, 2) + '\n'); return { name: 'crew-job-' + k, root: at(k).replace(/\\/g, '/') };
}

export class Jobs {
  constructor(base = process.env.NIGHT_SHIFT_JOBS || join(homedir(), 'Developer')) { this.base = base; this.list = []; }
  add(text, now = Date.now()) {
    const t = clean(text); if (!t) return { error: 'Type what Claude should do first.' }; if (t.length > MAX) return { error: `That is too long. Keep it under ${MAX.toLocaleString('en-US')} letters.` };
    this.list = this.list.filter(x => x.state !== 'waiting'); const p = practice(this.base); // only one job waits at a time
    const x = { id: randomUUID(), project: p.name, key: p.root.toLowerCase(), at: now, state: 'waiting', log: null, crew: null, off: 0, touched: now }; this.list.push(x); this.list = this.list.slice(-6); return { id: x.id, project: p.name, ...link(p.root, t) };
  }
  forget(id) { const n = this.list.length; this.list = this.list.filter(x => x.id !== id); return this.list.length < n; }
  get waiting() { return this.list.some(x => x.state === 'waiting'); }
  // logs: what listLogs() gives. Looks for the chat of a waiting job among logs born after it, and follows the chats already found.
  poll(logs, now = Date.now()) {
    this.list = this.list.filter(x => x.state === 'waiting' ? now - x.at < WAIT : x.state !== 'done' && x.state !== 'stopped' || now - x.touched < SHOW);
    for (const x of this.list) {
      if (x.state === 'waiting') for (const l of logs) { if (l.boss || l.at < x.at) continue; try { if (statSync(l.path).birthtimeMs < x.at - 2000) continue; } catch { continue; } if (this.home(l.path) === x.key) { x.log = l.path; x.crew = l.crew; x.state = 'working'; x.touched = now; break; } }
      if (x.log) try { if (statSync(x.log).size > x.off) x.off = eachLine(x.log, x.off, s => { let j; try { j = JSON.parse(s); } catch { return; } this.step(x, j); }); } catch {}
    }
  }
  // the project a chat was opened in, once something has been said in it
  home(path) { let key = null; try { eachLine(path, 0, s => { if (key) return; let j; try { j = JSON.parse(s); } catch { return; } if (j.cwd && typed(j)?.trim()) key = locate(toPath(j.cwd, ''))?.key || '?'; }); } catch {} return key; }
  step(x, j) {
    if (j.isSidechain) return; const c = j.message?.content, was = x.state;
    if (j.type === 'user') { const w = typed(j); if (w !== null && /^\[Request interrupted/.test(w)) x.state = 'stopped'; else if (w !== null || (x.state === 'asking' && Array.isArray(c) && c.some(b => b.type === 'tool_result'))) x.state = 'working'; }
    else if (j.type === 'assistant') { const asks = Array.isArray(c) && c.some(b => b.type === 'tool_use' && /^(AskUserQuestion|ExitPlanMode)$/.test(b.name)); if (asks) x.state = 'asking'; else if (/^(end_turn|stop_sequence|max_tokens|refusal)$/.test(j.message?.stop_reason)) x.state = 'done'; else if (x.state !== 'asking') x.state = 'working'; }
    if (x.state !== was) x.touched = Date.parse(j.timestamp) || Date.now();
  }
  // what the page may know: no words, no paths
  view(id = s => s) { return this.list.map(x => ({ id: x.id, project: x.project, state: x.state, crew: x.crew && id(x.crew) })); }
}
