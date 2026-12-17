import * as THREE from 'three';
import { selectSphericalTiles } from './sphericalTileLod.js';
import { SphericalTextureProvider, EOX_SENTINEL_2016 } from './sphericalTextureProvider.js';
import { SphericalTextureCache } from './sphericalTextureCache.js';
import {
  SATELLITE_TILE_LIMIT,
  SATELLITE_ATLAS_WIDTH,
  SATELLITE_ATLAS_HEIGHT,
  drawSatelliteTile,
  clearSatelliteTile,
  installSatelliteTextureShader
} from './sphericalTextureMapping.js';

const tileKey = tile => `${tile.z}/${tile.x}/${tile.y}`;

export class SphericalTextureManager {
  constructor({
    body,
    material,
    renderer = null,
    provider = new SphericalTextureProvider(),
    cache = new SphericalTextureCache(),
    documentRef = globalThis.document,
    concurrency = 3,
    activationAltitude = 300_000,
    maxTiles = SATELLITE_TILE_LIMIT,
    maxZoom = EOX_SENTINEL_2016.maxZoom,
    maxTilePixels = 180,
    selectionIntervalMs = 250
  } = {}) {
    if (!body?._centerV || !Number.isFinite(body.radius)) throw new TypeError('An initialized Earth body is required.');
    if (!material) throw new TypeError('The existing Earth material is required.');
    if (!documentRef?.createElement) throw new Error('Satellite textures require a browser canvas.');
    if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 6) throw new RangeError('concurrency must be in [1, 6].');
    if (!Number.isInteger(maxTiles) || maxTiles < 1 || maxTiles > SATELLITE_TILE_LIMIT) throw new RangeError('maxTiles exceeds the atlas capacity.');

    this.body = body;
    this.material = material;
    this.renderer = renderer;
    this.provider = provider;
    this.cache = cache;
    this.concurrency = concurrency;
    this.activationAltitude = activationAltitude;
    this.maxTiles = maxTiles;
    this.maxZoom = Math.min(maxZoom, provider.source.maxZoom);
    this.maxTilePixels = maxTilePixels;
    this.selectionIntervalMs = selectionIntervalMs;
    this.document = documentRef;
    this.canvas = documentRef.createElement('canvas');
    this.canvas.width = SATELLITE_ATLAS_WIDTH;
    this.canvas.height = SATELLITE_ATLAS_HEIGHT;
    this.context = this.canvas.getContext('2d', { alpha: true });
    if (!this.context) throw new Error('Could not create the satellite atlas 2D context.');
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.atlasTexture = new THREE.CanvasTexture(this.canvas);
    this.atlasTexture.colorSpace = THREE.SRGBColorSpace;
    this.atlasTexture.generateMipmaps = false;
    this.atlasTexture.minFilter = THREE.LinearFilter;
    this.atlasTexture.magFilter = THREE.LinearFilter;
    this.atlasTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.atlasTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.atlasTexture.anisotropy = Math.min(4, renderer?.capabilities?.getMaxAnisotropy?.() ?? 1);

    this.tileUniforms = new Float32Array(SATELLITE_TILE_LIMIT * 4);
    this.tileCountUniform = { value: 0 };
    installSatelliteTextureShader(material, this.atlasTexture, this.tileUniforms, this.tileCountUniform);

    this.slotByKey = new Map();
    this.keyBySlot = new Array(SATELLITE_TILE_LIMIT).fill(null);
    this.freeSlots = Array.from({ length: SATELLITE_TILE_LIMIT }, (_, i) => i);
    this.pendingKeys = new Set();
    this.queue = [];
    this.activeRequests = 0;
    this.currentTiles = [];
    this.currentKeys = new Set();
    this.lastSelectionAt = -Infinity;
    this.atlasDirty = false;
    this.disposed = false;
    this.active = false;
    this.lastError = null;
    this.stats = { requests: 0, cacheHits: 0, cancelled: 0, loaded: 0, failed: 0 };

    this.attribution = this.#createAttribution();
  }

  update({ cameraRelative, fovDegrees = 60, viewportHeight = 1080, now = performance.now() } = {}) {
    if (this.disposed) return;
    if (now - this.lastSelectionAt >= this.selectionIntervalMs) {
      this.lastSelectionAt = now;
      const selection = selectSphericalTiles({
        cameraRelative,
        bodyRadius: this.body.radius,
        fovDegrees,
        viewportHeight,
        maxTilePixels: this.maxTilePixels,
        minZoom: 0,
        maxZoom: this.maxZoom,
        maxTiles: this.maxTiles,
        activationAltitude: this.activationAltitude
      });
      this.#applySelection(selection);
    }
    if (this.atlasDirty) {
      this.atlasTexture.needsUpdate = true;
      this.atlasDirty = false;
    }
    this.#syncUniforms();
  }

  #applySelection(selection) {
    if (!selection.active || selection.tiles.length === 0) {
      if (this.active || this.currentKeys.size) this.#deactivate();
      return;
    }
    this.active = true;
    const ranked = [...selection.tiles].sort((a, b) =>
      b.centerDot - a.centerDot || b.pixelSpan - a.pixelSpan || b.z - a.z
    );
    this.currentTiles = ranked;
    this.currentKeys = new Set(ranked.map(tileKey));

    this.queue = this.queue.filter(item => this.currentKeys.has(tileKey(item)));
    for (const key of [...this.pendingKeys]) {
      if (!this.currentKeys.has(key)) {
        if (this.cache.cancel(key)) this.stats.cancelled++;
      }
    }
    for (const [key, slot] of [...this.slotByKey]) {
      if (!this.currentKeys.has(key)) this.#releaseSlot(key, slot);
    }

    for (const tile of ranked) {
      const key = tileKey(tile);
      if (this.slotByKey.has(key) || this.pendingKeys.has(key) || this.queue.some(item => tileKey(item) === key)) continue;
      const cached = this.cache.get(key);
      if (cached) {
        this.stats.cacheHits++;
        this.#activateTile(tile, cached.image);
      } else {
        this.queue.push(tile);
      }
    }
    this.#pumpQueue();
    this.#syncUniforms();
  }

  #pumpQueue() {
    while (!this.disposed && this.activeRequests < this.concurrency && this.queue.length) {
      const tile = this.queue.shift();
      const key = tileKey(tile);
      if (!this.currentKeys.has(key) || this.pendingKeys.has(key) || this.slotByKey.has(key)) continue;
      this.pendingKeys.add(key);
      this.activeRequests++;
      this.stats.requests++;
      this.cache.request(key, ({ signal }) => this.provider.loadTile(tile, { signal }))
        .then(value => {
          if (!value || this.disposed || !this.currentKeys.has(key)) return;
          this.#activateTile(tile, value.image);
          this.stats.loaded++;
        })
        .catch(error => {
          if (error?.name !== 'AbortError') {
            this.stats.failed++;
            this.lastError = error?.message ?? String(error);
            console.warn('[Earth] Satellite tile unavailable; retaining the global texture.', error);
          }
        })
        .finally(() => {
          this.pendingKeys.delete(key);
          this.activeRequests = Math.max(0, this.activeRequests - 1);
          this.#pumpQueue();
        });
    }
  }

  #activateTile(tile, image) {
    const key = tileKey(tile);
    if (!this.currentKeys.has(key) || this.slotByKey.has(key)) return;
    const slot = this.freeSlots.pop();
    if (slot === undefined) return;
    drawSatelliteTile(this.context, image, slot);
    this.slotByKey.set(key, slot);
    this.keyBySlot[slot] = key;
    this.atlasDirty = true;
    this.#syncUniforms();
  }

  #releaseSlot(key, slot) {
    clearSatelliteTile(this.context, slot);
    this.slotByKey.delete(key);
    this.keyBySlot[slot] = null;
    this.freeSlots.push(slot);
    this.atlasDirty = true;
  }

  #syncUniforms() {
    this.tileUniforms.fill(0);
    let count = 0;
    for (const tile of this.currentTiles) {
      const slot = this.slotByKey.get(tileKey(tile));
      if (slot === undefined) continue;
      const offset = count * 4;
      this.tileUniforms[offset] = tile.x;
      this.tileUniforms[offset + 1] = tile.y;
      this.tileUniforms[offset + 2] = tile.z;
      this.tileUniforms[offset + 3] = slot;
      count++;
      if (count >= SATELLITE_TILE_LIMIT) break;
    }
    this.tileCountUniform.value = count;
    this.attribution.style.display = count > 0 ? 'block' : 'none';
  }

  #deactivate() {
    for (const key of [...this.pendingKeys]) {
      if (this.cache.cancel(key)) this.stats.cancelled++;
    }
    this.pendingKeys.clear();
    this.queue.length = 0;
    for (const [key, slot] of [...this.slotByKey]) this.#releaseSlot(key, slot);
    this.currentTiles = [];
    this.currentKeys.clear();
    this.tileCountUniform.value = 0;
    this.tileUniforms.fill(0);
    this.attribution.style.display = 'none';
    this.cache.clear();
    this.active = false;
    this.atlasDirty = true;
  }

  #createAttribution() {
    const node = this.document.createElement('div');
    node.setAttribute('aria-label', 'Atribuição das imagens de satélite EOxCloudless 2016');
    node.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:20;max-width:min(520px,72vw);padding:5px 8px;background:rgba(5,10,14,.78);border:1px solid rgba(160,190,205,.35);border-radius:3px;color:#d8e2e8;font:10px/1.4 Arial,sans-serif;pointer-events:auto;display:none;';
    const source = this.document.createElement('a');
    source.href = this.provider.source.attributionUrl;
    source.textContent = 'EOxCloudless';
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    source.style.color = 'inherit';
    const license = this.document.createElement('a');
    license.href = this.provider.source.licenseUrl;
    license.textContent = 'CC BY 4.0';
    license.target = '_blank';
    license.rel = 'noopener noreferrer';
    license.style.color = 'inherit';
    node.append(source, this.document.createTextNode(' by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016) · '), license);
    this.document.body.appendChild(node);
    return node;
  }

  getMemoryStats() {
    return {
      cachedEntries: this.cache.size,
      cachedBytes: this.cache.bytes,
      pending: this.cache.pendingCount,
      atlasBytes: this.canvas.width * this.canvas.height * 4,
      activeAtlasSlots: this.slotByKey.size,
      activeRequests: this.activeRequests,
      ...this.stats
    };
  }

  dispose() {
    if (this.disposed) return;
    this.#deactivate();
    this.disposed = true;
    this.cache.dispose();
    this.atlasTexture.dispose();
    this.attribution.remove();
  }
}
