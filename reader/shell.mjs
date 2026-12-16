import { homedir } from 'node:os';
// Works out what a shell command did to which files, without running it and without keeping any of its text.
// Most code in these projects was written by commands ("cat > file <<E", small Python edit scripts, sed), so this is where buildings come from.

const HOME = homedir().replace(/\\/g, '/');
export const WRAP = 100; // a very long line counts as several, the way it would wrap on screen
export const rows = s => { if (!s) return 0; let n = 0; for (const l of s.replace(/\r?\n$/, '').split('\n')) n += Math.max(1, Math.ceil(l.length / WRAP)); return n; };
const grow = s => s.length / WRAP + (s.match(/\n/g) || []).length * 0.6; // for a piece of text inside lines: a rough size, only ever used as a difference

const EXT = /\.(m?[jt]sx?|cjs|py|css|html?|json[l5]?|md|txt|ya?ml|toml|bat|cmd|ps1|sh|c|h|cpp|hpp|cs|ino|ini|cfg|glsl|wgsl|vert|frag|liquid|svg|png|jpe?g|webp|gif|bin|dat|csv|glb|gltf|obj|ttf|woff2?|mp[34]|wav|ogg|pdf|docx|xlsx|uasset|umap|uproject|gitignore|gd|lua|rs|go|java|kt|rb|ipynb|xml|plist|ahk|spec|npz|npy|onnx|lock)$/i;
export const isFile = s => EXT.test(s) || /(^|\/)\.(gitignore|env|nojekyll)$/.test(s);

export function toPath(p, cwd) {
  p = p.replace(/\\/g, '/').replace(/^~(?=\/|$)/, HOME).replace(/^\$(HOME|env:USERPROFILE)(?=\/|$)/i, HOME).replace(/^file:\/\/\//, '').replace(/^\/([a-z])(?=\/|$)/i, (_, d) => d.toUpperCase() + ':').replace(/^([a-z]):/, (_, d) => d.toUpperCase() + ':');
  if (!/^([A-Z]:|\/)/.test(p)) p = cwd + '/' + p;
  const out = []; for (const s of p.split('/')) { if (s === '..' && out.length > 1) out.pop(); else if (s && s !== '.') out.push(s); }
  return (p[0] === '/' ? '/' : '') + out.join('/');
}

// Pull here-documents out so their bodies are not read as commands. Returns the command with markers, and the bodies.
function heredocs(src) {
  const docs = [], out = [], lines = src.split('\n');
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i]; const tags = [];
    l = l.replace(/<<(-?)\s*(?:'([^']+)'|"([^"]+)"|\\?([A-Za-z_][\w]*))/g, (m, dash, a, b, c) => { tags.push([a || b || c, dash]); return ` \u0001${docs.length + tags.length - 1} `; });
    out.push(l);
    for (const [tag, dash] of tags) { const body = []; while (++i < lines.length && (dash ? lines[i].trim() : lines[i].replace(/\r$/, '')) !== tag) body.push(lines[i]); docs.push(body.join('\n')); }
  }
  return [out.join('\n'), docs];
}

// Split into simple commands, each a list of words. Quotes are removed; operators end a command.
function words(src) {
  const cmds = []; let cmd = [], w = null, i = 0; const push = () => { if (w !== null) { cmd.push(w); w = null; } }, end = op => { push(); if (cmd.length) { cmd.op = op; cmds.push(cmd); } cmd = []; };
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') { if (src[i + 1] === '\n') i += 2; else { w = (w ?? '') + (src[i + 1] ?? ''); i += 2; } }
    else if (c === "'") { const j = src.indexOf("'", i + 1); w = (w ?? '') + src.slice(i + 1, j < 0 ? src.length : j); i = j < 0 ? src.length : j + 1; }
    else if (c === '"') { let j = i + 1, s = ''; while (j < src.length && src[j] !== '"') { if (src[j] === '\\' && /["\\$`]/.test(src[j + 1])) j++; s += src[j++]; } w = (w ?? '') + s; i = j + 1; }
    else if (c === '#' && w === null) { const j = src.indexOf('\n', i); i = j < 0 ? src.length : j; }
    else if (c === '$' && src[i + 1] === '(') { let d = 1, j = i + 2; while (j < src.length && d) { if (src[j] === '(') d++; else if (src[j] === ')') d--; j++; } w = (w ?? '') + '\u0002'; i = j; }
    else if (c === '\n' || c === ';') { end(';'); i++; }
    else if (c === '&') { if (src[i + 1] === '&') { end('&&'); i += 2; } else if (src[i + 1] === '>' ) { push(); cmd.push('>'); i += 2; } else { end('&'); i++; } }
    else if (c === '|') { end('|'); i += src[i + 1] === '|' ? 2 : 1; }
    else if (c === '>' || c === '<') { const fd = w !== null && /^\d$/.test(w) ? w : null; if (fd) w = null; else push(); let op = c; i++; if (src[i] === '>') { op = '>>'; i++; } if (src[i] === '&') { i++; while (/[\d-]/.test(src[i] || '')) i++; continue; } if (src[i] === '(') { i++; continue; } cmd.push((fd === '2' ? '2' : '') + op); }
    else if (c === '(' || c === ')') { end(c); i++; }
    else if (c === ' ' || c === '\t' || c === '\r') { push(); i++; }
    else { w = (w ?? '') + c; i++; }
  }
  end(';'); return cmds;
}

// String literals of a small Python or JavaScript edit script, with where each one sits.
function literals(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) { const j = s.indexOf('\n', i); i = j < 0 ? s.length : j; continue; }
    if (c === '/' && s[i + 1] === '/' && s[i - 1] !== ':') { const j = s.indexOf('\n', i); i = j < 0 ? s.length : j; continue; }
    if (c === "'" || c === '"' || c === '`') {
      const tri = c !== '`' && s.startsWith(c + c + c, i), q = tri ? c + c + c : c, raw = /r$/i.test(s.slice(Math.max(0, i - 2), i).replace(/.*\W/, '')); let j = i + q.length, t = '', bad = false;
      while (j < s.length && !s.startsWith(q, j)) { if (s[j] === '\\' && !raw) { const n = s[j + 1]; if (n !== '\n') t += n === 'n' ? '\n' : n; j += 2; } else { if (s[j] === '\n' && !tri && c !== '`') { bad = true; break; } t += s[j++]; } }
      if (bad) { i++; continue; }
      out.push({ t, a: i, b: j + q.length }); i = j + q.length; continue;
    }
    i++;
  }
  return out;
}

// What an edit script changes: [{p, d}] with d = rough growth in rows, or null when it cannot be told.
export function scriptEdits(src, cwd) {
  if (src.length > 400000) return [];
  const L = literals(src), res = []; const writes = /['"][wa]b?['"]|writeFileSync|appendFileSync|write_text|write_bytes|\.write\(|\.save\(|savez?\(|to_csv|\bdump\(/.test(src); let cur = null;
  const chdir = src.match(/(?:chdir|process\.chdir)\(\s*r?['"]([^'"]+)/); if (chdir) cwd = toPath(chdir[1], cwd);
  for (let k = 0; k < L.length; k++) {
    const l = L[k], n = L[k + 1];
    if (l.t.length < 200 && !/[\n<>|*?{}]|\s{2}/.test(l.t) && isFile(l.t) && !/^https?:/.test(l.t)) { const p = toPath(l.t, cwd); cur = res.find(r => r.p === p); if (!cur) res.push(cur = { p, d: null, hit: false }); const near = src.slice(l.b, l.b + 40) + src.slice(Math.max(0, l.a - 24), l.a); if (/^\s*,\s*['"][wa]b?['"]/.test(src.slice(l.b, l.b + 12)) || /writeFileSync\(\s*$|\.save\(\s*$|appendFileSync\(\s*$|savez?\(\s*$/.test(src.slice(Math.max(0, l.a - 24), l.a)) || /^\)\.write_/.test(near)) cur.hit = true; continue; }
    if (cur && n && /^\s*,\s*[rbf]?$/.test(src.slice(l.b, n.a)) && /^\s*[,)\]]/.test(src.slice(n.b, n.b + 6)) && /[([]\s*[rbf]?$/.test(src.slice(Math.max(0, l.a - 6), l.a))) { cur.d = (cur.d ?? 0) + grow(n.t) - grow(l.t); cur.hit = true; k++; }
  }
  return res.map(r => ({ p: r.p, d: r.d, hit: r.hit || (writes && res.length === 1) }));
}

const READS = new Set(['cat', 'head', 'tail', 'less', 'bat', 'wc', 'grep', 'rg', 'awk', 'jq', 'diff', 'cmp', 'file', 'stat', 'cut', 'sort', 'md5sum', 'strings', 'xxd', 'od', 'nl', 'more']);
const RUNS = new Set(['node', 'python', 'python3', 'py', 'npm', 'npx', 'vite', 'pytest', 'make', 'cmake', 'cargo', 'go', 'tsc', 'ffmpeg', 'pio', 'arduino-cli', 'gh', 'curl', 'shopify', 'bash', 'sh', 'powershell', 'cmd', 'pip', 'uv', 'deno', 'bun', 'java', 'gcc', 'clang', 'g++', 'adb', 'docker', 'ssh', 'scp', 'magick', 'blender', 'pnpm', 'yarn', 'esbuild', 'pyinstaller', 'playwright']);
const NAMES = { test: /(^|[\s/])(tests?|spec|check|verify|pytest)\b/i, build: /\b(build|vite|tsc|compile|make|bake)\b/i, install: /\b(install|ci|add|pip)\b/i, shot: /\b(shot|screens?|sheet|playwright|look)/i };

// Returns { ops, cwd, what }. `scripts` remembers edit scripts saved outside the project so they count when they are run.
export function readShell(src, cwd0, scripts = {}) {
  const ops = [], [txt, docs] = heredocs(src), vars = {}; let cwd = cwd0, what = null, left = null;
  const sub = w => { const m = w.match(/^"?\$\{?(\w+)\}?$/); if (m && Array.isArray(vars[m[1]])) return vars[m[1]]; return [w.replace(/\$\{?([A-Za-z_]\w*)\}?/g, (a, n) => vars[n] === undefined ? a : Array.isArray(vars[n]) ? vars[n][0] : vars[n])]; };
  const braces = w => { const m = w.match(/^(.*)\{([^{}]*,[^{}]*)\}(.*)$/); return m ? m[2].split(',').flatMap(x => braces(m[1] + x + m[3])) : [w]; };
  const add = (k, p, o) => { p = toPath(p, cwd); if (/\/dev\/null$|\*|\$|\u0002|[<>|"]/.test(p)) return; ops.push({ k, p, ...o }); };
  const script = (body, sure) => { for (const e of scriptEdits(body, cwd)) ops.push(e.hit ? { k: 'edit', p: e.p, d: e.d, sure: false } : { k: 'read', p: e.p, sure: false }); };
  for (let cmd of words(txt)) {
    while (cmd.length && /^(do|then|else|if|while|time|nohup|sudo|exec|!|\{|\}|done|fi|env|start)$/.test(cmd[0])) { const op = cmd.op; cmd = cmd.slice(1); cmd.op = op; }
    while (cmd.length && /^[A-Za-z_]\w*=/.test(cmd[0])) { const [, n, v] = cmd[0].match(/^(\w+)=([^]*)$/); vars[n] = sub(v)[0]; const op = cmd.op; cmd = cmd.slice(1); cmd.op = op; }
    if (!cmd.length) continue;
    if (cmd[0] === 'for' && cmd[2] === 'in') { vars[cmd[1]] = cmd.slice(3).flatMap(braces); continue; }
    // redirects
    const args = [], into = []; let doc = null;
    for (let i = 0; i < cmd.length; i++) { const w = cmd[i]; if (w === '>' || w === '>>') { if (cmd[i + 1]) into.push([w, cmd[++i]]); } else if (w === '2>' || w === '2>>' || w === '<') i++; else if (w[0] === '\u0001') doc = docs[+w.slice(1)]; else args.push(...sub(w).flatMap(braces)); }
    const c = (args[0] || '').replace(/^.*[\\/]/, '').replace(/\.exe$/, ''), rest = args.slice(1), files = rest.filter(a => a[0] !== '-' && isFile(a) && !/^https?:|\s{2}|\n/.test(a) && a.length < 220);
    const wrote = [];
    for (const [op, f0] of into) for (const f of sub(f0)) { if (/^\/dev\//.test(f) || !isFile(f) || f.length > 220) continue; const p = toPath(f, cwd), text = c === 'cat' && doc !== null ? doc : /^(echo|printf)$/.test(c) ? rest.join(' ') : null; wrote.push(p); if (/[$*\u0002]/.test(p)) continue; if (doc !== null && c === 'cat') scripts[p] = scriptEdits(doc, cwd).slice(0, 60); ops.push(op === '>' ? { k: 'write', p, rows: text === null ? null : rows(text), sure: text !== null } : { k: 'edit', p, d: text === null ? null : rows(text), sure: text !== null }); }
    if (c === 'cd' || c === 'pushd' || c === 'Set-Location') { if (rest[0] && !/[$\u0002]/.test(rest[0])) cwd = toPath(rest[0], cwd); continue; }
    if (c === 'git') {
      let g = rest; while (g[0] === '-C' || g[0] === '-c') { if (g[0] === '-C' && !/[$\u0002]/.test(g[1] || '$')) left = toPath(g[1], cwd); g = g.slice(2); }
      const at = left || cwd; left = null; if (g[0] === 'commit') ops.push({ k: 'commit', p: at }); else if (g[0] === 'push') { ops.push({ k: 'push', p: at }); } else if (/^(mv)$/.test(g[0]) && g.length === 3) { add('move', g[1], { to: toPath(g[2], cwd) }); } else if (g[0] === 'rm') g.slice(1).filter(isFile).forEach(f => add('del', f)); what ??= 'git'; continue;
    }
    if (c === 'sed' && rest.some(a => /^-i|^-[nErs]*i/.test(a))) { const fs = files.filter(f => !/^s[/#|,]/.test(f)); let d = 0, known = true; for (const a of rest) if (/^s(.)/.test(a)) for (const one of a.split(/;\s*(?=s\W)/)) { const q = one[1], m = one.split(new RegExp('(?<!\\\\)\\' + q)); if (m.length >= 3) d += grow(m[2]) - grow(m[1].replace(/\\/g, '')); else known = false; } else if (/^\d+(,\d+)?d$/.test(a)) known = false; fs.forEach(f => add('edit', f, { d: known ? d : null, sure: false })); continue; }
    if (c === 'cp' || c === 'mv' || c === 'Copy-Item' || c === 'Move-Item') { const a = rest.filter(x => x[0] !== '-'); if (a.length >= 2) { const to = a.at(-1), many = a.length > 2 || /\/$/.test(to) || !isFile(to); for (const f of a.slice(0, -1)) { if (!isFile(f)) continue; const dst = toPath(many ? to + '/' + f.replace(/^.*[\\/]/, '') : to, cwd), src2 = toPath(f, cwd); if (/[$*\u0002]/.test(dst + src2)) continue; ops.push({ k: c[0].toLowerCase() === 'm' ? 'move' : 'copy', p: src2, to: dst, sure: true }); } } continue; }
    if (c === 'rm' || c === 'Remove-Item') { files.forEach(f => add('del', f)); continue; }
    if (c === 'tee') { files.forEach(f => add('write', f, { rows: null, sure: false })); continue; }
    if (c === 'sed' || READS.has(c)) { files.forEach(f => { if (!/^s[/#|]/.test(f)) add('read', f); }); continue; }
    if (RUNS.has(c) || /\.(bat|exe|sh)$/i.test(args[0] || '')) {
      const line = args.join(' ').slice(0, 300), t = Object.keys(NAMES).find(k => NAMES[k].test(line)); if (t === 'test' || !what || what === 'git') what = t || 'run';
      if (/^(node|python3?|py|bash|sh)$/.test(c)) {
        const inline = rest.findIndex(a => a === '-c' || a === '-e' || a === '--eval'); if (doc !== null) script(doc); else if (inline >= 0) script(rest[inline + 1] || '');
        const f = files[0]; if (f && inline < 0 && doc === null) { const p = toPath(f, cwd); if (scripts[p]?.length) for (const e of scripts[p]) ops.push(e.hit ? { k: 'edit', p: e.p, d: e.d, sure: false } : { k: 'read', p: e.p, sure: false }); add('run', f, {}); } else ops.push({ k: 'run', p: null });
      } else ops.push({ k: 'run', p: null });
    }
  }
  return { ops, cwd, what };
}

// PowerShell gets a lighter reading: here-strings written to files, and which files are named.
export function readPower(src, cwd0) {
  const ops = []; let cwd = cwd0; const cd = src.match(/(?:^|[;\n]\s*)(?:cd|Set-Location)\s+["']?([^"';\n]+)/); if (cd && !/\$/.test(cd[1])) cwd = toPath(cd[1].trim(), cwd);
  const strs = {}; let s = src.replace(/(?:\$(\w+)\s*=\s*)?@(['"])\r?\n([^]*?)\r?\n\2@/g, (m, v, q, body) => { const k = '\u0001' + Object.keys(strs).length; strs[k] = body; if (v) strs['$' + v] = body; return (v ? `$${v} = ` : '') + k; });
  for (const m of s.matchAll(/(\u0001\d+|\$\w+)\s*\|\s*(?:Set-Content|Out-File)\s+(?:-(?:Path|FilePath|LiteralPath)\s+)?["']?([^"'\s;|]+)/g)) if (isFile(m[2]) && !/\$/.test(m[2])) ops.push({ k: 'write', p: toPath(m[2], cwd), rows: strs[m[1]] ? rows(strs[m[1]]) : null, sure: !!strs[m[1]] });
  for (const m of s.matchAll(/Get-Content\s+(?:-\w+\s+)*["']?([^"'\s;|)]+)/g)) if (isFile(m[1]) && !/\$/.test(m[1])) ops.push({ k: 'read', p: toPath(m[1], cwd) });
  if (/\bgit\b[^;\n]*\bcommit\b/.test(s)) ops.push({ k: 'commit', p: cwd });
  const run = s.match(/\b(node|python|npm|npx|py)\b([^;\n|]*)/); if (run || !ops.length) { const f = run?.[2].split(/\s+/).map(x => x.replace(/["']/g, '')).find(x => isFile(x) && !/\$/.test(x)); ops.push({ k: 'run', p: f ? toPath(f, cwd) : null }); }
  return { ops, cwd, what: run ? Object.keys(NAMES).find(k => NAMES[k].test(run[0])) || 'run' : 'run' };
}
