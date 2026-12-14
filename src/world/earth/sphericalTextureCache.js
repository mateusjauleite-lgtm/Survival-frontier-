// CPU-side satellite image cache. Kept separate from sphericalTileCache.js,
// which owns BufferGeometry. ImageBitmap.close() releases decoded CPU resources.
function abortError() {
  return Object.assign(new Error('Satellite texture request was cancelled.'), { name: 'AbortError' });
}

export class SphericalTextureCache {
  constructor({
    maxEntries = 40,
    maxBytes = 10 * 1024 * 1024,
    estimateBytes = value => value?.byteLength ?? 0,
    dispose = value => value?.image?.close?.()
  } = {}) {
    if (!Number.isInteger(maxEntries) || maxEntries < 1) throw new RangeError('maxEntries must be positive.');
    if (!Number.isFinite(maxBytes) || maxBytes < 1) throw new RangeError('maxBytes must be positive.');
    if (typeof estimateBytes !== 'function' || typeof dispose !== 'function') {
      throw new TypeError('estimateBytes and dispose must be functions.');
    }
    this.maxEntries = maxEntries;
    this.maxBytes = maxBytes;
    this.estimateBytes = estimateBytes;
    this.disposeValue = dispose;
    this.entries = new Map();
    this.pending = new Map();
    this.bytes = 0;
    this.clock = 0;
    this.disposed = false;
  }

  get size() { return this.entries.size; }
  get pendingCount() { return this.pending.size; }

  get(key) {
    const entry = this.entries.get(key);
    if (!entry) return null;
    entry.lastUsed = ++this.clock;
    return entry.value;
  }

  has(key) { return this.entries.has(key); }

  request(key, loader) {
    if (this.disposed) return Promise.reject(new Error('SphericalTextureCache is disposed.'));
    if (typeof key !== 'string' || !key) return Promise.reject(new TypeError('Cache key is required.'));
    if (typeof loader !== 'function') return Promise.reject(new TypeError('loader must be a function.'));
    const cached = this.get(key);
    if (cached) return Promise.resolve(cached);
    const existing = this.pending.get(key);
    if (existing) return existing.promise;

    const controller = new AbortController();
    const record = { controller, promise: null };
    record.promise = Promise.resolve()
      .then(() => loader({ key, signal: controller.signal }))
      .then(value => {
        if (controller.signal.aborted || this.disposed) {
          this.disposeValue(value);
          throw abortError();
        }
        const bytes = this.estimateBytes(value);
        if (!Number.isFinite(bytes) || bytes < 0) {
          this.disposeValue(value);
          throw new RangeError('Texture byte estimate must be finite and non-negative.');
        }
        if (bytes <= this.maxBytes) {
          this.#makeRoom(bytes, key);
          this.entries.set(key, { value, bytes, lastUsed: ++this.clock });
          this.bytes += bytes;
        } else {
          this.disposeValue(value);
        }
        return bytes <= this.maxBytes ? value : null;
      })
      .finally(() => {
        if (this.pending.get(key) === record) this.pending.delete(key);
      });
    this.pending.set(key, record);
    return record.promise;
  }

  cancel(key) {
    const record = this.pending.get(key);
    if (!record) return false;
    record.controller.abort();
    this.pending.delete(key);
    return true;
  }

  cancelExcept(keys) {
    const keep = keys instanceof Set ? keys : new Set(keys);
    let count = 0;
    for (const key of this.pending.keys()) {
      if (!keep.has(key) && this.cancel(key)) count++;
    }
    return count;
  }

  release(key) {
    this.cancel(key);
    const entry = this.entries.get(key);
    if (!entry) return false;
    this.entries.delete(key);
    this.bytes -= entry.bytes;
    this.disposeValue(entry.value);
    return true;
  }

  clear() {
    for (const key of [...this.pending.keys()]) this.cancel(key);
    for (const entry of this.entries.values()) this.disposeValue(entry.value);
    this.entries.clear();
    this.bytes = 0;
  }

  dispose() {
    if (this.disposed) return;
    this.clear();
    this.disposed = true;
  }

  #makeRoom(incomingBytes, protectedKey) {
    while (this.entries.size >= this.maxEntries || this.bytes + incomingBytes > this.maxBytes) {
      let oldestKey = null;
      let oldestUse = Infinity;
      for (const [key, entry] of this.entries) {
        if (key !== protectedKey && entry.lastUsed < oldestUse) {
          oldestUse = entry.lastUsed;
          oldestKey = key;
        }
      }
      if (oldestKey === null) break;
      this.release(oldestKey);
    }
  }
}
