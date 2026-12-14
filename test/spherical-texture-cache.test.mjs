import assert from 'node:assert/strict';
import { SphericalTextureCache } from '../src/world/earth/sphericalTextureCache.js';

const disposed = [];
const cache = new SphericalTextureCache({
  maxEntries: 2,
  maxBytes: 10,
  estimateBytes: value => value.bytes,
  dispose: value => disposed.push(value.id)
});
let loads = 0;
const loader = async ({ key }) => { loads++; return { id: key, bytes: 4 }; };
const [one, two] = await Promise.all([cache.request('tile-a', loader), cache.request('tile-a', loader)]);
assert.equal(one, two);
assert.equal(loads, 1, 'same tile requests are deduplicated');
assert.equal(cache.bytes, 4);
cache.get('tile-a');
await cache.request('tile-b', loader);
await cache.request('tile-c', loader);
assert.equal(cache.size, 2);
assert.ok(disposed.includes('tile-b'), 'least-recently-used texture is evicted');
assert.ok(cache.bytes <= 10);

let resolveLate;
const pending = cache.request('slow', () => new Promise(resolve => { resolveLate = resolve; }));
await Promise.resolve();
assert.equal(cache.cancel('slow'), true);
resolveLate({ id: 'slow', bytes: 2 });
await assert.rejects(pending, error => error.name === 'AbortError');
assert.ok(disposed.includes('slow'), 'late decoded bitmap is disposed after cancellation');
assert.equal(cache.pendingCount, 0);
cache.release('tile-c');
assert.ok(disposed.includes('tile-c'));
cache.dispose();
assert.equal(cache.bytes, 0);
await assert.rejects(cache.request('after-dispose', loader), /disposed/);
console.log('PASS spherical texture cache tests');
