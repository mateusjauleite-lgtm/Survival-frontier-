import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildSphericalTileGeometry } from '../src/world/earth/sphericalTileGeometry.js';
import { buildBodyTerrainTile, terrainRadiusAt } from '../src/world/planet.js';

const geometry = buildSphericalTileGeometry({
  tile: { x: 0, y: 0, z: 0 },
  baseRadius: 3000,
  segments: 8,
  elevationAt: () => 0
});
const positions = geometry.getAttribute('position');
const normals = geometry.getAttribute('normal');
const uvs = geometry.getAttribute('uv');
assert.equal(positions.count, 81);
assert.equal(normals.count, positions.count);
assert.equal(uvs.count, positions.count);
assert.equal(geometry.index.count, 8 * 8 * 6);
assert.ok(geometry.boundingSphere.radius > 2999);
assert.ok(geometry.boundingSphere.radius < 3001);

for (let i = 0; i < positions.count; i++) {
  const p = new THREE.Vector3().fromBufferAttribute(positions, i);
  assert.ok(Math.abs(p.length() - 3000) < 0.001);
}

const index = geometry.index;
const a = new THREE.Vector3().fromBufferAttribute(positions, index.getX(0));
const b = new THREE.Vector3().fromBufferAttribute(positions, index.getX(1));
const c = new THREE.Vector3().fromBufferAttribute(positions, index.getX(2));
const faceNormal = b.clone().sub(a).cross(c.clone().sub(a));
assert.ok(faceNormal.dot(a) > 0);

const elevated = buildSphericalTileGeometry({
  tile: { x: 1, y: 1, z: 2 },
  baseRadius: 3000,
  segments: 4,
  elevationAt: () => 12,
  elevationScale: 0.5
});
const ep = elevated.getAttribute('position');
assert.ok(Math.abs(new THREE.Vector3().fromBufferAttribute(ep, 0).length() - 3006) < 0.001);

// Skirts add only a visual edge curtain and leave the terrain grid intact.
const skirted = buildSphericalTileGeometry({
  tile: { x: 1, y: 1, z: 2 },
  baseRadius: 3000,
  segments: 4,
  elevationAt: () => 0,
  skirtDepth: 20
});
assert.equal(skirted.getAttribute('position').count, 25 + 16);
assert.equal(skirted.index.count, 4 * 4 * 6 + 16 * 6);
assert.equal(skirted.userData.sphericalTile.skirtDepth, 20);
for (let i = 25; i < skirted.getAttribute('position').count; i++) {
  const p = new THREE.Vector3().fromBufferAttribute(skirted.getAttribute('position'), i);
  assert.ok(Math.abs(p.length() - 2980) < 0.001);
}
assert.throws(() => buildSphericalTileGeometry({
  tile: { x: 0, y: 0, z: 0 }, baseRadius: 3000, elevationAt: () => 0, skirtDepth: -1
}), /skirtDepth/);

assert.throws(() => buildSphericalTileGeometry({
  tile: { x: 0, y: 0, z: 0 }, baseRadius: 3000, elevationAt: () => NaN
}), /Missing authoritative elevation/);
assert.throws(() => buildSphericalTileGeometry({
  tile: { x: 0, y: 0, z: 0 }, baseRadius: 3000, elevationAt: () => 0, segments: 1
}), RangeError);

const body = {
  radius: 100,
  _centerV: new THREE.Vector3(),
  _terrainGrid: { W: 8, H: 4, radii: new Float64Array((8 + 1) * (4 + 1)).fill(100) }
};
const bodyTile = buildBodyTerrainTile(body, { x: 64, y: 64, z: 7 }, 4);
const bodyPositions = bodyTile.getAttribute('position');
const bodyOrigin = new THREE.Vector3().fromArray(bodyTile.userData.localOrigin);
assert.ok(Math.abs(bodyOrigin.length() - terrainRadiusAt(body, bodyOrigin.clone().normalize())) < 1e-6,
  'tile origin must lie on the same authoritative radial terrain surface');
for (let i = 0; i < bodyPositions.count; i++) {
  const p = new THREE.Vector3().fromBufferAttribute(bodyPositions, i).add(bodyOrigin);
  const direction = p.clone().normalize();
  const expectedRadius = terrainRadiusAt(body, direction);
  assert.ok(Number.isFinite(expectedRadius) && expectedRadius > 0);
  assert.ok(Math.abs(p.length() - expectedRadius) < 0.001);
  assert.ok(new THREE.Vector3().fromBufferAttribute(bodyPositions, i).length() < 10,
    'tile vertex buffers stay local for float32 precision');
}
bodyTile.dispose();

geometry.dispose();
elevated.dispose();
skirted.dispose();
console.log('PASS spherical tile geometry tests');
