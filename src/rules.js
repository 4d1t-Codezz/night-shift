// How a file becomes a building. Used by the replay, the live view and the tests, so every view tells the same story.
export const ROWS_PER_FLOOR = 8, FLOOR = 3.6, TALL = 30;
// Straight scale up to 30 floors; past that each extra floor takes more and more lines, or a few giant files would hide the city.
export const floors = n => n <= 0 ? 2 : n <= ROWS_PER_FLOOR * TALL ? Math.max(1, n / ROWS_PER_FLOOR) : TALL + Math.pow((n - ROWS_PER_FLOOR * TALL) / ROWS_PER_FLOOR, 0.62);
export const height = n => floors(n) * FLOOR + 1.2;
export const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
// footprint and facade by kind of file. It never depends on size, so a building keeps its plot and shape as it grows.
export const KIND = {
  code: { w: [15, 19], style: [0, 1, 2, 3], say: 'Code' }, style: { w: [14, 16], style: [0], say: 'How it looks' }, page: { w: [15, 18], style: [2, 3], say: 'A web page' }, doc: { w: [13, 17], style: [1], say: 'Something to read' },
  test: { w: [13, 16], style: [2], say: 'A check that it works' }, tool: { w: [13, 17], style: [1, 4], say: 'A helper tool' }, setup: { w: [9, 11], style: [4], say: 'A settings file' }, data: { w: [17, 19], style: [5], say: 'Stored data' }, picture: { w: [15, 18], style: [5], say: 'A picture' },
};
export const look = (name, kind) => { const K = KIND[kind] || KIND.code, a = hash(name), b = hash(name + '#'), c = hash('~' + name); const w = K.w[0] + a * (K.w[1] - K.w[0]), style = K.style[Math.floor(c * K.style.length)], seed = hash(name + '?'); return { w, d: K.w[0] + b * (K.w[1] - K.w[0]), style, seed, tiers: tiers(w, style, seed) }; };
// Towers step back at fixed heights, whatever size they end up, so the lower floors never change shape.
const tiers = (w, style, seed) => { if (w <= 13.5 || style > 3.9) return [[0, 1]]; const a = FLOOR * (4 + Math.floor(seed * 4)), b = a + FLOOR * (9 + Math.floor(hash(seed + 'b') * 8)), k = 0.86 - 0.08 * seed; return [[0, 1], [a, k], [b, k * 0.82]]; };
export const inset = (l, h) => { let k = 1; for (const [y, s] of l.tiers) if (h > y + 0.1) k = s; return k; };
