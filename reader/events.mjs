// One log file -> a short list of actions. No prompt, message, command or output text is kept: only what kind of thing happened, when, and to which file.
import { existsSync } from 'node:fs'; import { rows, readShell, readPower, toPath, isFile } from './shell.mjs';

const diff = p => { let d = 0; for (const h of p) for (const l of h.lines) { const c = l[0]; if (c === '+') d += Math.max(1, Math.ceil((l.length - 1) / 100)); else if (c === '-') d -= Math.max(1, Math.ceil((l.length - 1) / 100)); } return d; };
export const fresh = () => ({ open: {}, last: 0, scripts: {}, cwd: null, n: 0 });

// What a crash looks like at the start of a line. Kept strict: reading a file that merely mentions an error is not a failure.
const BROKE = /^(?:Traceback \(most recent call last\)|(?:Uncaught )?\w*(?:Error|Exception): |ERR |not ok \d|\u2716 |npm ERR!|FAIL(?:ED)?\b)/m;
// Files named in an error message: where the alarm should ring.
const named = (text, cwd) => { const out = []; for (const m of text.slice(0, 6000).matchAll(/(?:(?<!\w)[A-Za-z]:[\\/][\w .\\/-]*?|[\w.\\/-]*?)[\w-]+\.(?:m?jsx?|tsx?|py|css|html|json|cpp|cs|h|liquid|bat|ps1|sh|toml|ya?ml)\b/g)) { const f = m[0]; if (f.length > 160 || !isFile(f) || /node_modules|site-packages|Lib[\\/]|node:/.test(f)) continue; const p = toPath(f, cwd); if (/ /.test(f) && !existsSync(p)) continue; /* words from the message, not a path */ if (!out.includes(p)) out.push(p); if (out.length > 4) break; } return out; };

// Feeds one parsed log line into the state; calls emit(action) when an action is complete, and begin(action) when it starts (for the live view).
export function feed(st, j, emit, begin = () => {}) {
  const t = Date.parse(j.timestamp); if (!t) return; if (j.cwd) st.cwd = toPath(j.cwd, ''); const c = j.message?.content;
  if (j.type === 'assistant' && Array.isArray(c)) {
    for (const b of c) {
      if (b.type !== 'tool_use') continue; const i = b.input || {}, cwd = st.cwd || 'C:/', a = { id: ++st.n, w: Math.min(st.last || t, t), t, e: t, what: null, cwd, ops: [] };
      if (b.name === 'Bash' && typeof i.command === 'string') { const r = readShell(i.command, cwd, st.scripts); a.ops = r.ops; a.what = r.what; a.cwd = r.cwd; }
      else if (b.name === 'PowerShell' && typeof i.command === 'string') { const r = readPower(i.command, cwd); a.ops = r.ops; a.what = r.what; a.cwd = r.cwd; }
      else if (b.name === 'Write' && i.file_path) a.ops = [{ k: 'write', p: toPath(i.file_path, cwd), rows: rows(i.content || ''), sure: true }];
      else if (/^(Edit|MultiEdit|NotebookEdit)$/.test(b.name) && (i.file_path || i.notebook_path)) a.ops = [{ k: 'edit', p: toPath(i.file_path || i.notebook_path, cwd), d: rows(i.new_string || '') - rows(i.old_string || ''), sure: true }];
      else if (b.name === 'Read' && i.file_path) a.ops = [{ k: 'read', p: toPath(i.file_path, cwd) }];
      else if (b.name === 'Grep' || b.name === 'Glob') { a.what = 'search'; if (i.path) a.cwd = toPath(i.path, cwd); }
      else if (b.name === 'Agent' || b.name === 'Task' || b.name === 'Workflow') a.what = 'agent';
      else if (/Browser|chrome|computer-use/i.test(b.name)) a.what = 'look';
      else if (/^Web(Search|Fetch)$/.test(b.name)) a.what = 'web';
      else continue;
      // keep the remembered scripts few
      const ks = Object.keys(st.scripts); if (ks.length > 40) for (const k of ks.slice(0, ks.length - 40)) delete st.scripts[k];
      st.open[b.id] = a; begin(a);
    }
    st.last = t;
  } else if (j.type === 'user') {
    if (Array.isArray(c)) for (const b of c) {
      if (b.type !== 'tool_result') continue; const a = st.open[b.tool_use_id]; if (!a) continue; delete st.open[b.tool_use_id]; a.e = Math.max(a.t, t);
      const tx = typeof b.content === 'string' ? b.content : (b.content || []).map(x => x.text || '').join('\n');
      if (b.is_error) {
        if (/^Exit code \d+/.test(tx)) { a.bad = 1; a.at = named(tx, a.cwd); }
        else { a.skip = 1; a.ops = a.ops.filter(o => o.k === 'read' || o.k === 'run'); } // refused, blocked or mistyped: nothing was changed
      } else if (a.ops.some(o => o.k === 'run') && BROKE.test(tx)) { a.bad = 2; a.at = named(tx.slice(Math.max(0, tx.search(BROKE) - 200)), a.cwd); } // "test | tail" hides the error code, but the output still shows it
      else { const p = j.toolUseResult?.structuredPatch; if (p?.length && a.ops[0]?.k === 'edit') a.ops[0].d = diff(p); }
      emit(a);
    }
    st.last = t;
  }
}
