import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, writeFileSync, appendFileSync, rmSync, readdirSync, readFileSync, existsSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { readShell, rows } from '../reader/shell.mjs'; import { eachLine } from '../reader/lines.mjs'; import { feed, fresh } from '../reader/events.mjs'; import { publish, verify, PUBLIC, OUT } from '../reader/export.mjs';
const W = 'C:/work/demo', of = (r, k) => r.ops.filter(o => o.k === k);

test('a file written by a command is seen, with its size', () => {
  const r = readShell(`cd /c/work/demo && cat > src/a.js <<'EOF'\nconst a = 1;\nconst b = "rm -rf x > y.js";\nexport { a, b };\nEOF\nnode src/a.js`, 'C:/else'), w = of(r, 'write');
  assert.equal(w.length, 1); assert.equal(w[0].p.toLowerCase(), 'c:/work/demo/src/a.js'); assert.equal(w[0].rows, 3); assert.ok(of(r, 'run').length >= 1);
});
test('an edit in place is an edit, reading is reading, and a commit is a commit', () => {
  assert.equal(of(readShell(`sed -i 's/a/b/' src/a.js`, W), 'edit').length, 1);
  const r = readShell(`cat src/a.js && grep -n foo src/b.js`, W); assert.ok(of(r, 'read').length >= 1); assert.equal(of(r, 'write').length + of(r, 'edit').length, 0);
  assert.equal(of(readShell(`git add -A && git commit -m "first > second.js"`, W), 'commit').length, 1); assert.equal(of(readShell(`git log --oneline`, W), 'commit').length, 0);
});
test('very long lines count as several', () => { assert.equal(rows('a\nb\n'), 2); assert.equal(rows('x'.repeat(250)), 3); assert.equal(rows(''), 0); });

const line = (type, content, at, more = {}) => JSON.stringify({ parentUuid: null, type, cwd: 'C:\\work\\demo', timestamp: new Date(at).toISOString(), message: { role: type, content }, ...more }) + '\n', T0 = Date.parse('2026-01-01T00:00:00Z');
test('a growing log is read from where it stopped, and a half-written line waits', () => {
  const d = mkdtempSync(join(tmpdir(), 'shift-')), f = join(d, 'a.jsonl'); try {
    const one = line('assistant', [{ type: 'tool_use', id: 'x', name: 'Bash', input: { command: 'node a.js' } }], T0), two = line('user', [{ type: 'tool_result', tool_use_id: 'x', content: 'ok' }], T0 + 5000);
    writeFileSync(f, one + two.slice(0, 40)); const got = []; let off = eachLine(f, 0, l => got.push(l)); assert.equal(got.length, 1); assert.equal(off, Buffer.byteLength(one));
    appendFileSync(f, two.slice(40)); off = eachLine(f, off, l => got.push(l)); assert.equal(got.length, 2); assert.equal(off, Buffer.byteLength(one + two)); for (const l of got) JSON.parse(l);
  } finally { rmSync(d, { recursive: true }); }
});
test('a step starts and ends, failures count, and nothing that was said is kept', () => {
  const st = fresh(), done = [], begun = [], say = (type, c, at, more) => feed(st, JSON.parse(line(type, c, at, more)), a => done.push(a), a => begun.push(a)), SECRET = 'sk-private-words';
  say('user', `please ${SECRET}`, T0); say('assistant', [{ type: 'text', text: SECRET }, { type: 'tool_use', id: 'x', name: 'Bash', input: { command: `node a.js --key ${SECRET}` } }], T0 + 1000); assert.equal(begun.length, 1);
  say('user', [{ type: 'tool_result', tool_use_id: 'x', is_error: true, content: `Exit code 1\nError: ${SECRET} at a.js:3` }], T0 + 4000); assert.equal(done.length, 1); assert.ok(done[0].bad); assert.equal(done[0].e - done[0].t, 3000);
  assert.ok(!JSON.stringify([st, done, begun]).includes(SECRET));
});
test('a crash hidden behind a pipe still counts, talk about errors does not', () => {
  const run = (command, content) => { const st = fresh(), done = []; for (const j of [line('assistant', [{ type: 'tool_use', id: 'x', name: 'Bash', input: { command } }], T0), line('user', [{ type: 'tool_result', tool_use_id: 'x', content }], T0 + 9)]) feed(st, JSON.parse(j), a => done.push(a)); return !!done[0].bad; };
  assert.ok(run('node a.js | tail', 'TypeError: x is not a function\n    at a.js:3')); assert.ok(!run('node a.js', 'all good, handles TypeError: well'));
});

// ---- what may leave this computer ----
const SECRETS = { root: 'C:/Users/someone/Developer/hoverslam', start: 1.7e12, end: 1.8e12, check: { git: 3 }, prompt: 'build me a game' };
const story = () => ({ name: 'hoverslam', ...SECRETS, files: [{ name: 'src/main.js', kind: 'code', path: 'C:/Users/someone/x' }, { name: 'notes-for-someone.md', kind: 'doc' }], crews: [{ id: 'a1b2-session', helper: false, title: 'private title' }, { id: 'c3', helper: true, boss: 0 }],
  events: [{ t: 0, d: 900, k: 'new', f: 0, c: 0, n: 40, q: 1, cmd: 'cat > src/main.js' }, { t: 5000, d: 0, k: 'fail', f: -1, c: 1, text: 'Error: secret' }, { t: 9000, d: 0, k: 'commit', f: -1, c: 0, msg: 'hello' }] });
test('an export holds only what is on the list', () => {
  const o = publish(story(), ['src/main.js']), s = JSON.stringify(o); assert.deepEqual(Object.keys(o), ['name', 'files', 'crews', 'events']); for (const x of ['someone', 'private', 'secret', 'session', 'build me', 'hello', 'cat >', 'C:', '17000']) assert.ok(!s.includes(x), x); assert.equal(o.files[1].name, 'temporary file 1'); assert.equal(o.events.length, 3);
});
test('anything outside the list makes the check fail', () => {
  const good = () => publish(story(), ['src/main.js']), bad = [o => o.root = 'x', o => o.start = 1, o => o.name = 'secret-app', o => o.files[0].path = 'x', o => o.files[0].name = 'C:/Users/someone/a.js', o => o.files[0].name = '/home/someone/a.js', o => o.files[0].name = '../other/a.js', o => o.files[0].name = 'mail me at a@b.c', o => o.files[0].name = 'secret.js', o => o.files[0].kind = 'words', o => o.crews[0].id = 'x', o => o.crews[0].helper = 'name', o => o.events[0].text = 'x', o => o.events[0].k = 'said', o => o.events[0].t = 1.7e12, o => o.events[0].n = 'x', o => o.events[0].f = 99, o => o.events[0].q = 'x'];
  verify(good(), ['src/main.js']); for (const f of bad) { const o = good(); f(o); assert.throws(() => verify(o, ['src/main.js']), undefined, f.toString()); }
  for (const n of ['secret-app', 'other-app', 'School Work 2026-27']) assert.throws(() => publish({ ...story(), name: n }, ['src/main.js'])); assert.deepEqual(PUBLIC, ['hoverslam', 'harvey-flood']);
});
test('the replays in the public folder pass the same check', () => {
  if (!existsSync(OUT)) return; for (const f of readdirSync(OUT)) { const j = JSON.parse(readFileSync(join(OUT, f), 'utf8')); if (f === 'index.json') { assert.ok(j.every(n => PUBLIC.includes(n))); continue; } assert.equal(f, j.name + '.json'); verify(j); }
});
