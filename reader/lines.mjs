// Reads a log line by line without loading it. Lines that do not start with `head` are skipped before they are decoded:
// most of the 1.6 GB is request bookkeeping that the city never needs.
import { openSync, readSync, closeSync } from 'node:fs';

const HEAD = Buffer.from('{"parentUuid"');

// Calls fn(text) for every complete line from byte `from`. Returns the offset after the last complete line, so a growing log can be picked up again.
export function eachLine(path, from, fn, head = HEAD) {
  const fd = openSync(path, 'r'), chunk = Buffer.allocUnsafe(1 << 22);
  let parts = [], skip = false, size = 0, pos = from, done = from, n;
  try {
    while ((n = readSync(fd, chunk, 0, chunk.length, pos)) > 0) {
      let a = 0;
      while (a < n) {
        let b = chunk.indexOf(10, a); if (b < 0 || b >= n) b = -1;
        const end = b < 0 ? n : b;
        if (!skip) {
          parts.push(Buffer.from(chunk.subarray(a, end))); size += end - a;
          if (size >= head.length && parts.length) { // decide early, so a 20 MB line we do not want is never kept
            const first = parts.length === 1 ? parts[0] : (parts = [Buffer.concat(parts)])[0];
            if (first.compare(head, 0, head.length, 0, head.length)) { skip = true; parts = []; }
          }
        }
        if (b < 0) break;
        if (!skip && size) fn((parts.length === 1 ? parts[0] : Buffer.concat(parts)).toString('utf8'));
        parts = []; size = 0; skip = false; a = b + 1; done = pos + a;
      }
      pos += n;
    }
  } finally { closeSync(fd); }
  return done;
}
