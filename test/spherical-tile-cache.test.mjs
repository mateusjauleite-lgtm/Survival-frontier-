import assert from 'node:assert/strict';
import { SphericalTileCache } from '../src/world/earth/sphericalTileCache.js';

const disposed = [];
const cache = new SphericalTileCache({
  maxEntries: 2,
  maxBytes: 10,
  estimateBytes: value => value.bytes,
  dispose: value => disposed.push(value.id)
});

let loads = 0;
const load = async ({ key }) => { loads++; return { id: key, bytes: 4 }; };
const [a1, a2] = await Promise.all([cache.request('a', load), cache.request('a', load)]);
assert.equal(a1, a2);
assert.equal(loads, 1, 'concurrent requests for one tile are deduplicated');
assert.equal(cache.size, 1);
assert.equal(cache.bytes, 4);
assert.equal(await cache.request('a', load), a1, 'cache hit reuses the same resource');

await cache.request('b', load);
await cache.request('c', load);
assert.equal(cache.size, 2, 'entry count is bounded');
assert.ok(disposed.includes('a'), 'least-recently-used resource is disposed on eviction');
assert.ok(cache.bytes <= 10, 'byte budget is bounded');

let resolveCancelled;
const cancelled = cache.request('slow', () => new Promise(resolve => { resolveCancelled = resolve; }));
await Promise.resolve();
assert.equal(cache.cancel('slow'), true);
resolveCancelled({ id: 'slow', bytes: 2 });
await assert.rejects(cancelled, error => error.name === 'AbortError');
assert.ok(disposed.includes('slow'), 'late result from an aborted loader is disposed');
assert.equal(cache.pendingCount, 0);

cache.release('b');
assert.ok(disposed.includes('b'));
cache.dispose();
assert.equal(cache.size, 0);
assert.equal(cache.bytes, 0);
await assert.rejects(cache.request('after-dispose', load), /disposed/);

console.log('PASS spherical tile cache tests');
