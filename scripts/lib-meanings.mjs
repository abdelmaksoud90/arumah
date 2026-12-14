// Shared loader for sharded meanings data (data/meanings/index.json + per-letter
// shards, written by scripts/build-meanings.mjs). Meanings grew to 9,006 roots
// (2026-12-14 expansion complete) — a single data/meanings.json reached
// 7.15 MB, over the 3.6 MB largest-lazy-shard performance budget, so the data
// is sharded by first root letter (28 shards, largest ~0.43 MB) and the app
// fetches index + shards in parallel. Builders/tests use this loader instead
// of reading the old single file.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let cache = null;

function load() {
  if (cache) return cache;
  const index = JSON.parse(readFileSync(join(ROOT, 'data/meanings/index.json'), 'utf8'));
  const meanings = [];
  const rawParts = [];
  for (const shard of index.shards) {
    const text = readFileSync(join(ROOT, 'data/meanings', shard.file), 'utf8');
    rawParts.push(text);
    meanings.push(...JSON.parse(text).meanings);
  }
  cache = { meta: index.meta, meanings, raw: rawParts.join('\n') };
  return cache;
}

export function loadMeaningsData() {
  const { meta, meanings } = load();
  return { meta, meanings };
}

export function meaningsRawText() {
  return load().raw;
}

export function meaningsSha() {
  return createHash('sha256').update(load().raw).digest('hex');
}
