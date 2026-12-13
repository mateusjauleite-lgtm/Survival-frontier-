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

// Every vertex remains on the requested sphere for zero elevation.
for (let i = 0; i < positions.count; i++) {
  const p = new THREE.Vector3().fromBufferAttribute(positions, i);
  assert.ok(Math.abs(p.length() - 3000) < 0.001);
}

// Faces must have outward winding.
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
assert.throws(() => buildSphericalTileGeometry({
  tile: { x: 0, y: 0, z: 0 }, baseRadius: 3000, elevationAt: () => NaN
}), /Missing authoritative elevation/);
assert.throws(() => buildSphericalTileGeometry({
  tile: { x: 0, y: 0, z: 0 }, baseRadius: 3000, elevationAt: () => 0, segments: 1
}), RangeError);

// The planet integration wrapper samples the same radius grid used by collision.
const body = {
  radius: 100,
  _centerV: new THREE.Vector3(),
  _terrainGrid: { W: 8, H: 4, radii: new Float64Array((8 + 1) * (4 + 1)).fill(100) }
};
const bodyTile = buildBodyTerrainTile(body, { x: 0, y: 0, z: 0 }, 4);
const bodyPositions = bodyTile.getAttribute('position');
for (let i = 0; i < bodyPositions.count; i++) {
  const p = new THREE.Vector3().fromBufferAttribute(bodyPositions, i);
  const direction = p.clone().normalize();
  const expectedRadius = terrainRadiusAt(body, direction);
  // The authoritative collision surface is the triangulated sphere, so its
  // radial intersection can be slightly inside the nominal 100 m vertex grid.
  // The tile must match that rendered/collision surface, not an ideal sphere.
  assert.ok(Number.isFinite(expectedRadius) && expectedRadius > 0);
  assert.ok(Math.abs(p.length() - expectedRadius) < 0.001);
}
bodyTile.dispose();

geometry.dispose();
elevated.dispose();
console.log('PASS spherical tile geometry tests');
