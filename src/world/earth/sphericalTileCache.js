// Bounded async cache for geocentric spherical terrain patches.
// It owns resource lifetime only; it never chooses LOD or mutates the scene.

function defaultEstimateBytes(value) {
  const attributes = value?.attributes ?? {};
  let bytes = 0;
  for (const attribute of Object.values(attributes)) {
    const array = attribute?.array;
    if (array?.byteLength) bytes += array.byteLength;
  }
  const index = value?.index?.array;
  if (index?.byteLength) bytes += index.byteLength;
  return bytes;
}

function abortError() {
  const error = new Error('Spherical tile request was cancelled.');
  error.name = 'AbortError';
  return error;
}

export class SphericalTileCache {
  constructor({
    maxEntries = 96,
    maxBytes = 64 * 1024 * 1024,
    estimateBytes = defaultEstimateBytes,
    dispose = (value) => value?.dispose?.()
  } = {}) {
    if (!Number.isInteger(maxEntries) || maxEntries < 1) {
      throw new RangeError('maxEntries must be a positive integer.');
    }
    if (!Number.isFinite(maxBytes) || maxBytes < 1) {
      throw new RangeError('maxBytes must be a positive finite number.');
    }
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
    this.disposed = false;
  }

  get size() { return this.entries.size; }
  get pendingCount() { return this.pending.size; }

  request(key, loader) {
    if (this.disposed) return Promise.reject(new Error('SphericalTileCache is disposed.'));
    if (typeof key !== 'string' || key.length === 0) {
      return Promise.reject(new TypeError('Tile cache key must be a non-empty string.'));
    }
    if (typeof loader !== 'function') {
      return Promise.reject(new TypeError('Tile loader must be a function.'));
    }

    const cached = this.entries.get(key);
    if (cached) {
      cached.lastUsed = ++SphericalTileCache.clock;
      return Promise.resolve(cached.value);
    }
    const existing = this.pending.get(key);
    if (existing) return existing.promise;

    const controller = new AbortController();
    const record = { controller, promise: null };
    record.promise = Promise.resolve()
      .then(() => loader({ key, signal: controller.signal }))
      .then((value) => {
        if (controller.signal.aborted || this.disposed) {
          this.disposeValue(value);
          throw abortError();
        }
        const bytes = this.estimateBytes(value);
        if (!Number.isFinite(bytes) || bytes < 0) {
          this.disposeValue(value);
          throw new RangeError('Tile byte estimate must be finite and non-negative.');
        }
        if (bytes <= this.maxBytes && this.maxEntries > 0) {
          this.#makeRoom(bytes, key);
          this.entries.set(key, { value, bytes, lastUsed: ++SphericalTileCache.clock });
          this.bytes += bytes;
        }
        return value;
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
    let cancelled = 0;
    for (const key of this.pending.keys()) {
      if (!keep.has(key) && this.cancel(key)) cancelled++;
    }
    return cancelled;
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
    for (const key of this.pending.keys()) this.cancel(key);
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
        if (key === protectedKey) continue;
        if (entry.lastUsed < oldestUse) {
          oldestUse = entry.lastUsed;
          oldestKey = key;
        }
      }
      if (oldestKey === null) break;
      this.release(oldestKey);
    }
  }
}

SphericalTileCache.clock = 0;
