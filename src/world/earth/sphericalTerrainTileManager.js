import * as THREE from 'three';
import { buildBodyTerrainTile } from '../planet.js';
import { selectSphericalTiles } from './sphericalTileLod.js';

const tileKey = tile => `${tile.z}/${tile.x}/${tile.y}`;

function setEquirectangularUvs(geometry) {
  const positions = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const direction = new THREE.Vector3();
  const origin = new THREE.Vector3().fromArray(geometry.userData.localOrigin ?? [0, 0, 0]);
  for (let i = 0; i < positions.count; i++) {
    direction.fromBufferAttribute(positions, i).add(origin).normalize();
    const longitude = THREE.MathUtils.radToDeg(Math.atan2(direction.z, -direction.x));
    const latitude = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1)));
    uv.setXY(i, (longitude + 180) / 360, (latitude + 90) / 180);
  }
  uv.needsUpdate = true;
}

function setFallbackVertexColors(geometry, body) {
  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  const low = new THREE.Color(body.colors?.low ?? 0x315b79);
  const mid = new THREE.Color(body.colors?.mid ?? 0x568b64);
  const high = new THREE.Color(body.colors?.high ?? 0xd0d0c8);
  const sample = new THREE.Color();
  const amplitude = Math.max(1, body.terrain?.amplitude ?? 1);
  const origin = new THREE.Vector3().fromArray(geometry.userData.localOrigin ?? [0, 0, 0]);

  for (let i = 0; i < positions.count; i++) {
    const radius = Math.hypot(
      positions.getX(i) + origin.x,
      positions.getY(i) + origin.y,
      positions.getZ(i) + origin.z
    );
    const normalizedHeight = (radius - body.radius) / amplitude;
    if (normalizedHeight < 0) sample.lerpColors(low, mid, THREE.MathUtils.clamp(normalizedHeight + 1, 0, 1));
    else sample.lerpColors(mid, high, THREE.MathUtils.clamp(normalizedHeight, 0, 1));
    colors[i * 3] = sample.r;
    colors[i * 3 + 1] = sample.g;
    colors[i * 3 + 2] = sample.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * Renders camera-selected spherical terrain tiles over the persistent global
 * Earth mesh. Every patch samples buildBodyTerrainTile(), which calls
 * terrainRadiusAt() — the same radial surface used by contact and altitude
 * queries. The base sphere is never removed.
 *
 * Tile sets are staged over multiple frames and swapped only when complete.
 * The previous set (or base sphere on first activation) stays visible while
 * the next LOD selection is generated.
 */
export class SphericalTerrainTileManager {
  constructor({
    body,
    bodyMesh,
    parent,
    activationAltitude = 300_000,
    maxTiles = 48,
    maxZoom = 12,
    maxTilePixels = 180,
    segments = 16,
    skirtDepth = 50,
    buildsPerFrame = 2,
    selectionIntervalMs = 250
  } = {}) {
    if (!body?._centerV || !body?._terrainGrid) {
      throw new TypeError('An initialized body terrain grid is required.');
    }
    if (!bodyMesh?.material) throw new TypeError('The existing Earth material is required.');
    if (!parent?.add || !parent?.remove) throw new TypeError('A parent scene group is required.');
    if (!Number.isInteger(buildsPerFrame) || buildsPerFrame < 1 || buildsPerFrame > 16) {
      throw new RangeError('buildsPerFrame must be an integer in [1, 16].');
    }

    this.body = body;
    this.bodyMesh = bodyMesh;
    this.parent = parent;
    this.material = bodyMesh.material.clone();
    this.material.polygonOffset = true;
    this.material.polygonOffsetFactor = -1;
    this.material.polygonOffsetUnits = -1;
    this.activationAltitude = activationAltitude;
    this.maxTiles = maxTiles;
    this.maxZoom = maxZoom;
    this.maxTilePixels = maxTilePixels;
    this.segments = segments;
    this.skirtDepth = skirtDepth;
    this.buildsPerFrame = buildsPerFrame;
    this.selectionIntervalMs = selectionIntervalMs;

    this.group = new THREE.Group();
    this.group.name = 'earth:spherical-terrain-tiles';
    this.group.userData.presentation = 'authoritative-spherical-terrain-refinement';
    this.parent.add(this.group);

    this.tiles = new Map();
    this.staging = null;
    this.lastSelectionAt = -Infinity;
    this.lastObservedRevision = body._terrainRevision ?? 0;
    this.targetSignature = null;
    this.lastSelection = null;
    this.disposed = false;
    this.lastError = null;
    this.stats = { generated: 0, swaps: 0, failed: 0 };
  }

  update({ cameraRelative, fovDegrees = 60, viewportHeight = 1080, now = null } = {}) {
    if (this.disposed) return;
    this.#syncMaterial();
    const currentTime = Number.isFinite(now)
      ? now
      : (globalThis.performance?.now?.() ?? Date.now());
    const revision = this.body._terrainRevision ?? 0;
    const revisionChanged = this.lastObservedRevision !== revision;
    if (revisionChanged) this.lastObservedRevision = revision;

    if (currentTime - this.lastSelectionAt >= this.selectionIntervalMs || revisionChanged) {
      this.lastSelectionAt = currentTime;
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
      this.lastSelection = selection;
      this.#schedule(selection, revision);
    }

    this.#buildBatch();
  }

  #syncMaterial() {
    const source = this.bodyMesh.material;
    if (this.material.map !== source.map || this.material.vertexColors !== source.vertexColors) {
      this.material.map = source.map;
      this.material.vertexColors = source.vertexColors;
      this.material.needsUpdate = true;
    }
    this.material.color.copy(source.color);
    this.material.side = source.side;
    this.material.transparent = source.transparent;
    this.material.opacity = source.opacity;
  }

  #schedule(selection, revision) {
    const tiles = selection.active ? selection.tiles : [];
    const signature = `${revision}|${tiles.map(tileKey).sort().join(',')}`;
    if (signature === this.targetSignature) return;
    this.targetSignature = signature;
    this.#discardStaging();

    if (tiles.length === 0) {
      this.#commit(new Map());
      return;
    }

    const next = new Map();
    const queue = [];
    for (const tile of tiles) {
      const key = tileKey(tile);
      const existing = this.tiles.get(key);
      if (existing && existing.userData.terrainRevision === revision) next.set(key, existing);
      else queue.push(tile);
    }
    this.staging = { revision, next, queue, created: [] };
    if (queue.length === 0) this.#commit(next);
  }

  #buildBatch() {
    const stage = this.staging;
    if (!stage || this.disposed) return;
    try {
      for (let count = 0; count < this.buildsPerFrame && stage.queue.length; count++) {
        const tile = stage.queue.shift();
        const geometry = buildBodyTerrainTile(this.body, tile, this.segments, this.skirtDepth);
        setEquirectangularUvs(geometry);
        setFallbackVertexColors(geometry, this.body);
        const mesh = new THREE.Mesh(geometry, this.material);
        if (Array.isArray(geometry.userData.localOrigin)) {
          mesh.position.fromArray(geometry.userData.localOrigin);
        }
        mesh.name = `earth-terrain-tile:${tileKey(tile)}`;
        mesh.userData.sphericalTile = { ...tile };
        mesh.userData.terrainRevision = stage.revision;
        mesh.frustumCulled = true;
        mesh.receiveShadow = true;
        mesh.renderOrder = Math.max(0, this.bodyMesh.renderOrder) + 1;
        stage.next.set(tileKey(tile), mesh);
        stage.created.push(mesh);
        this.stats.generated++;
      }
      if (stage.queue.length === 0) this.#commit(stage.next);
    } catch (error) {
      this.stats.failed++;
      this.lastError = error?.message ?? String(error);
      this.#discardStaging();
      console.warn('[Earth] Terrain tile batch failed; retaining the previous surface.', error);
    }
  }

  #commit(nextTiles) {
    const previous = this.tiles;
    for (const [key, mesh] of nextTiles) {
      if (previous.get(key) !== mesh) this.group.add(mesh);
    }
    for (const [key, mesh] of previous) {
      if (nextTiles.get(key) === mesh) continue;
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
    this.tiles = nextTiles;
    this.staging = null;
    this.stats.swaps++;
  }

  #discardStaging() {
    if (!this.staging) return;
    for (const mesh of this.staging.created) mesh.geometry.dispose();
    this.staging = null;
  }

  getStats() {
    return {
      active: this.tiles.size > 0,
      visibleTiles: this.tiles.size,
      queuedTiles: this.staging?.queue.length ?? 0,
      stagedTiles: this.staging?.next.size ?? 0,
      selectedTiles: this.lastSelection?.tiles?.length ?? 0,
      terrainRevision: this.body._terrainRevision ?? 0,
      ...this.stats,
      lastError: this.lastError
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.#discardStaging();
    for (const mesh of this.tiles.values()) mesh.geometry.dispose();
    this.tiles.clear();
    this.parent.remove(this.group);
    this.group.clear();
    this.material.dispose();
  }
}
