import assert from 'node:assert/strict';
import { selectSphericalTiles } from '../src/world/earth/sphericalTileLod.js';

const far = selectSphericalTiles({
  cameraRelative: { x: 0, y: 0, z: 20_000_000 },
  bodyRadius: 6_371_000,
  activationAltitude: 1_000_000
});
assert.equal(far.active, false);
assert.equal(far.reason, 'outside-proximity');
assert.equal(far.tiles.length, 0);

const near = selectSphericalTiles({
  cameraRelative: { x: 0, y: 0, z: 6_371_500 },
  bodyRadius: 6_371_000,
  activationAltitude: 20_000,
  viewportHeight: 900,
  maxTilePixels: 120,
  maxZoom: 8,
  maxTiles: 40
});
assert.equal(near.active, true);
assert.ok(near.tiles.length > 0);
assert.ok(near.tiles.length <= 40);
assert.ok(near.tiles.every(t => Number.isInteger(t.x) && Number.isInteger(t.y) && Number.isInteger(t.z)));
assert.ok(near.tiles.every(t => t.x >= 0 && t.y >= 0 && t.x < 2 ** t.z && t.y < 2 ** t.z));
assert.ok(near.tiles.every(t => t.z <= 8));

// Camera above the north pole: selected tiles remain valid and the Mercator
// latitude cap is explicit; the existing globe must supply the polar cap.
const polar = selectSphericalTiles({
  cameraRelative: { x: 0, y: 6_371_100, z: 0 },
  bodyRadius: 6_371_000,
  activationAltitude: 5_000,
  maxTiles: 24
});
assert.ok(polar.active);
assert.ok(polar.tiles.length <= 24);
assert.ok(polar.mercatorLatitudeLimit < 90);

// Horizon culling: from a low altitude, the far-side hemisphere must not be
// selected as if the globe were transparent.
const low = selectSphericalTiles({
  cameraRelative: { x: 0, y: 0, z: 6_371_100 },
  bodyRadius: 6_371_000,
  activationAltitude: 5_000,
  maxTilePixels: 40,
  maxZoom: 7,
  maxTiles: 128
});
assert.ok(low.tiles.length > 0);
assert.ok(low.tiles.every(t => t.centerDot >= Math.cos(Math.min(Math.PI, low.horizonAngle + t.angularRadius)) - 1e-9));
assert.ok(low.tiles.every(t => t.centerDot > -0.2));

assert.throws(() => selectSphericalTiles({
  cameraRelative: { x: 0, y: 0, z: 1 }, bodyRadius: 0
}), RangeError);
assert.throws(() => selectSphericalTiles({
  cameraRelative: { x: 0, y: 0, z: 10 }, bodyRadius: 5, maxTiles: 0
}), RangeError);

console.log('PASS spherical tile LOD selection tests');
