import assert from 'node:assert/strict';
import { EOX_SENTINEL_2016, SphericalTextureProvider } from '../src/world/earth/sphericalTextureProvider.js';

const calls = [];
const bitmap = { width: 256, height: 256, closed: false, close() { this.closed = true; } };
const provider = new SphericalTextureProvider({
  fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return { ok: true, blob: async () => ({ type: 'image/jpeg' }) };
  },
  createBitmap: async () => bitmap
});
assert.equal(provider.getTileUrl({ x: 4, y: 7, z: 5 }),
  'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/5/7/4.jpg');
const loaded = await provider.loadTile({ x: 4, y: 7, z: 5 });
assert.equal(loaded.image, bitmap);
assert.equal(loaded.byteLength, 256 * 256 * 4);
assert.equal(calls[0].options.mode, 'cors');
assert.equal(calls[0].options.credentials, 'omit');
assert.equal(EOX_SENTINEL_2016.license, 'CC BY 4.0');
assert.match(EOX_SENTINEL_2016.attribution, /Contains modified Copernicus Sentinel data 2016/);
assert.throws(() => provider.getTileUrl({ x: 32, y: 0, z: 5 }), RangeError);
assert.throws(() => provider.getTileUrl({ x: 0, y: 0, z: 14 }), RangeError);

const abort = new AbortController();
abort.abort();
const cancelledProvider = new SphericalTextureProvider({
  fetchImpl: async (_url, { signal }) => {
    assert.equal(signal.aborted, true);
    throw Object.assign(new Error('cancelled'), { name: 'AbortError' });
  },
  createBitmap: async () => bitmap
});
await assert.rejects(cancelledProvider.loadTile({ x: 0, y: 0, z: 0 }, { signal: abort.signal }),
  error => error.name === 'AbortError');
const fallbackImage = {
  width: 256, height: 256, onload: null, onerror: null, _src: '',
  set src(value) { this._src = value; if (value) queueMicrotask(() => this.onload?.()); },
  get src() { return this._src; }
};
const revoked = [];
const fallbackProvider = new SphericalTextureProvider({
  fetchImpl: async () => ({ ok: true, blob: async () => ({ type: 'image/jpeg' }) }),
  createBitmap: null,
  imageFactory: () => fallbackImage,
  urlApi: { createObjectURL: () => 'blob:tile-test', revokeObjectURL: value => revoked.push(value) }
});
const fallback = await fallbackProvider.loadTile({ x: 0, y: 0, z: 0 });
assert.equal(fallback.image, fallbackImage, 'Image element decoding is available when createImageBitmap is absent');
assert.deepEqual(revoked, ['blob:tile-test']);
console.log('PASS spherical texture provider tests');
