import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SphericalTerrainTileManager } from '../src/world/earth/sphericalTerrainTileManager.js';

const body = {
  id: 'earth',
  radius: 1000,
  _centerV: new THREE.Vector3(),
  _terrainGrid: { W: 360, H: 180, radii: new Float64Array(361 * 181).fill(1000) },
  _terrainRevision: 0,
  terrain: { amplitude: 100 },
  colors: { low: 0x315b79, mid: 0x568b64, high: 0xd0d0c8 }
};
const bodyMesh = new THREE.Mesh(
  new THREE.SphereGeometry(1, 8, 4),
  new THREE.MeshLambertMaterial({ vertexColors: true })
);
const parent = new THREE.Group();
const manager = new SphericalTerrainTileManager({
  body, bodyMesh, parent,
  activationAltitude: 5000,
  maxTiles: 4,
  maxZoom: 0,
  maxTilePixels: 500,
  segments: 4,
  skirtDepth: 5,
  buildsPerFrame: 1,
  selectionIntervalMs: 0
});
const cameraRelative = new THREE.Vector3(0, 0, 2000);

manager.update({ cameraRelative, now: 0 });
assert.equal(manager.getStats().visibleTiles, 1, 'the selected root tile becomes visible');
const firstMesh = manager.group.children[0];
assert.ok(firstMesh?.geometry?.getAttribute('position')?.count > 0,
  'the visible tile owns real spherical BufferGeometry');
assert.ok(firstMesh.geometry.getAttribute('color'),
  'fallback vertex colors exist while Blue Marble is unavailable');
const firstGeometry = firstMesh.geometry;

body._terrainGrid.radii.fill(1010);
body._terrainRevision++;
manager.update({ cameraRelative, now: 1 });
assert.equal(manager.getStats().visibleTiles, 1, 'replacement tile set commits');
assert.notEqual(manager.group.children[0].geometry, firstGeometry,
  'a terrain revision rebuilds the visible tile geometry');
const rebuiltMesh = manager.group.children[0];
const radius = Math.hypot(
  rebuiltMesh.geometry.attributes.position.getX(0) + rebuiltMesh.position.x,
  rebuiltMesh.geometry.attributes.position.getY(0) + rebuiltMesh.position.y,
  rebuiltMesh.geometry.attributes.position.getZ(0) + rebuiltMesh.position.z
);
assert.ok(Math.abs(radius - 1010) < 0.2,
  'tile vertices sample the same updated radial terrain grid');

// Move one LOD level closer: the old root remains visible until all child
// patches have been generated, so a replacement never exposes a blank globe.
manager.maxZoom = 1;
manager.maxTilePixels = 500;
manager.update({ cameraRelative, now: 2 });
const desiredChildren = manager.getStats().selectedTiles;
assert.ok(desiredChildren > 1, 'the camera LOD selector requests child patches');
assert.equal(manager.getStats().visibleTiles, 1,
  'the previous root patch remains visible during child generation');
assert.ok(manager.getStats().queuedTiles > 0,
  'child patches are generated progressively instead of in one blocking frame');
for (let now = 3; now < 12 && manager.getStats().queuedTiles > 0; now++) {
  manager.update({ cameraRelative, now });
}
assert.equal(manager.getStats().visibleTiles, desiredChildren,
  'the complete child set replaces the root only after generation finishes');

manager.update({ cameraRelative: new THREE.Vector3(0, 0, 20_000), now: 12 });
assert.equal(manager.getStats().visibleTiles, 0,
  'tiles are released outside the configured proximity altitude');
assert.equal(manager.group.children.length, 0,
  'the global Earth mesh remains the only surface outside tile proximity');

manager.dispose();
assert.equal(parent.children.length, 0, 'dispose removes the tile group from its parent');
bodyMesh.geometry.dispose();
bodyMesh.material.dispose();

console.log('  PASS  spherical terrain tile manager runtime integration');
