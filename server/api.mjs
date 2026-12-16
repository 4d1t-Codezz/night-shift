import { readFileSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const DATA = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
export function handle(q, r) { if (q.url.startsWith('/api/city')) { r.setHeader('content-type', 'application/json'); r.end(readFileSync(join(DATA, 'city.json'))); return true; } return false; }
