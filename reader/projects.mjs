// Which project does a path belong to? A project is a folder directly inside one of the places projects are kept.
const PLACES = ['C:/Users/me/Developer', 'C:/Users/me/Projects', 'C:/Users/me/dev', 'C:/Dev', 'C:/Users/me/OneDrive/Documents/Claude Code', 'C:/Users/me/Downloads/Github', 'C:/Users/me/Downloads'].map(s => [s, s.toLowerCase() + '/']);
export const SKIP = /(^|\/)(node_modules|\.git|dist|build|__pycache__|\.venv|venv|\.next|\.claude|Saved|Intermediate|DerivedDataCache|shots|\.vite|\.pio|target|\.wrangler|tmp|temp)(\/|$)/i;
const cache = new Map();
export function locate(p) {
  if (!p) return null; let r = cache.get(p); if (r !== undefined) return r; r = null; const q = p.replace(/^c:/, 'C:'), l = q.toLowerCase() + '/';
  let best = null; for (const [s, low] of PLACES) if (l.startsWith(low) && l.length > low.length && (!best || s.length > best.length)) best = s;
  if (best) { const rest = q.slice(best.length + 1).split('/'), name = rest[0]; if (name && name[0] !== '.' && !(/Downloads$/.test(best) && rest.length < 2 && /\.\w+$/.test(name)) && !/\.\w{2,5}$/.test(name)) r = { root: best + '/' + name, key: (best + '/' + name).toLowerCase(), name, file: rest.slice(1).join('/') || null }; }
  if (cache.size > 50000) cache.clear(); cache.set(p, r); return r;
}
