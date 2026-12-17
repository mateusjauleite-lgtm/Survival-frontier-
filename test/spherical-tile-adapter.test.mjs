import assert from 'node:assert/strict';
import {
  WEB_MERCATOR_MAX_LATITUDE,
  webMercatorToLonLat,
  tileUvToLonLat,
  tileGeographicBounds,
  lonLatToUnitDirection,
  tileUvToUnitDirection
} from '../src/world/earth/sphericalTileAdapter.js';

const origin = webMercatorToLonLat(0, 0, 0);
assert.equal(origin.longitude, -180);
assert.ok(Math.abs(origin.latitude - WEB_MERCATOR_MAX_LATITUDE) < 1e-9);

const center = tileUvToLonLat({ x: 1, y: 1, z: 2 }, 0.5, 0.5);
assert.ok(Math.abs(center.longitude + 45) < 1e-9);
assert.ok(Number.isFinite(center.latitude));

const bounds = tileGeographicBounds({ x: 0, y: 0, z: 1 });
assert.equal(bounds.west, -180);
assert.equal(bounds.east, 0);
assert.ok(bounds.north <= WEB_MERCATOR_MAX_LATITUDE);
assert.ok(bounds.south < bounds.north);

const equatorPrime = lonLatToUnitDirection(0, 0);
assert.ok(Math.abs(equatorPrime.x + 1) < 1e-12);
assert.ok(Math.abs(equatorPrime.y) < 1e-12);
assert.ok(Math.abs(equatorPrime.z) < 1e-12);

const eastEquator = lonLatToUnitDirection(90, 0);
assert.ok(Math.abs(eastEquator.z - 1) < 1e-12);
assert.ok(Math.abs(Math.hypot(eastEquator.x, eastEquator.y, eastEquator.z) - 1) < 1e-12);

const northPole = lonLatToUnitDirection(0, 90);
assert.ok(Math.abs(northPole.y - 1) < 1e-12);

const tileDirection = tileUvToUnitDirection({ x: 0, y: 0, z: 0 }, 0.5, 0.5);
assert.ok(Math.abs(Math.hypot(tileDirection.x, tileDirection.y, tileDirection.z) - 1) < 1e-12);

assert.throws(() => tileGeographicBounds({ x: 2, y: 0, z: 1 }), RangeError);
assert.throws(() => tileUvToLonLat({ x: 0, y: 0, z: 1 }, NaN, 0), TypeError);
assert.throws(() => lonLatToUnitDirection(0, 91), RangeError);

console.log('PASS spherical tile adapter projection tests');
