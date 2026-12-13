import assert from 'node:assert/strict';
import { parseEtopo2022Grid, sampleEtopoElevation } from '../src/world/earth/etopoElevation.js';
import { isEarthDemActivationAltitude, isEarthDemReleaseAltitude } from '../src/world/earth/etopoProximity.js';

const buffer = new ArrayBuffer(56 + 4 * 2);
const view = new DataView(buffer);
new Uint8Array(buffer, 0, 8).set(new TextEncoder().encode('ETOPO22\0'));
view.setUint32(8, 2, true);
view.setUint32(12, 2, true);
view.setFloat64(16, -180, true);
view.setFloat64(24, 180, true);
view.setFloat64(32, -90, true);
view.setFloat64(40, 90, true);
view.setInt16(48, -32768, true);
view.setUint16(50, 1, true);
view.setUint32(52, 56, true);
[0, 100, 200, 300].forEach((value, index) => view.setInt16(56 + index * 2, value, true));

const grid = parseEtopo2022Grid(buffer);
assert.ok(grid, 'valid ETOPO binary header should parse');
assert.equal(grid.width, 2);
assert.equal(grid.height, 2);
assert.equal(sampleEtopoElevation(grid, -90, 0), 150);
assert.equal(sampleEtopoElevation(grid, 270, 0), 150, 'longitude wraps across the globe');
assert.equal(parseEtopo2022Grid(new ArrayBuffer(12)), null);
console.log('ETOPO elevation parser and bilinear sampler: passed');

assert.equal(isEarthDemActivationAltitude(9000), true, 'DEM activates at the near-planet threshold');
assert.equal(isEarthDemActivationAltitude(9001), false, 'DEM stays dormant beyond activation range');
assert.equal(isEarthDemReleaseAltitude(11999), false, 'DEM remains loaded inside the hysteresis band');
assert.equal(isEarthDemReleaseAltitude(12000), true, 'DEM releases at the deep-space threshold');
assert.equal(isEarthDemActivationAltitude(Number.NaN), false);
assert.equal(isEarthDemReleaseAltitude(Number.POSITIVE_INFINITY), false);
console.log('ETOPO proximity activation and release thresholds: passed');
