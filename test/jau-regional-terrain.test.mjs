import assert from 'node:assert/strict';
import {
  parseJauRegionalDem,
  sampleJauRegionalElevation,
  sampleJauRegionalElevationAtDirection,
  installJauRegionalTerrain,
  jauLocalMeters,
  jauLocalToGeodetic
} from '../src/world/earth/jauRegionalTerrain.js';

const source = {
  format: 'star-frontier-srtm-grid-v1',
  width: 3,
  height: 3,
  west: -48.558,
  north: -22.295,
  longitudeStep: 0.001,
  latitudeStep: -0.001,
  noDataValue: -32768,
  values: [500, 510, 520, 530, 540, 550, 560, 570, 580]
};
const grid = parseJauRegionalDem(source);
assert.ok(grid, 'valid regional SRTM grid parses');
assert.ok(Math.abs(sampleJauRegionalElevation(grid, -48.558, -22.295) - 500) < 1e-6);
assert.ok(Math.abs(sampleJauRegionalElevation(grid, -48.557, -22.295) - 510) < 1e-6);
assert.ok(Math.abs(sampleJauRegionalElevation(grid, -48.5575, -22.2955) - 520) < 1e-6);
assert.equal(sampleJauRegionalElevation(grid, -48.559, -22.295), null,
  'queries west of the regional DEM do not extrapolate');
assert.equal(sampleJauRegionalElevation(parseJauRegionalDem({
  ...source, values: [500, 510, 520, 530, -32768, 550, 560, 570, 580]
}), -48.5575, -22.2955), null,
'no-data cells are not silently interpolated');
assert.equal(parseJauRegionalDem({ ...source, values: [1, 2] }), null);

const direction = {
  x: -Math.cos(-48.557 * Math.PI / 180) * Math.cos(-22.2964 * Math.PI / 180),
  y: Math.sin(-22.2964 * Math.PI / 180),
  z: Math.sin(-48.557 * Math.PI / 180) * Math.cos(-22.2964 * Math.PI / 180)
};
const anchorGrid = parseJauRegionalDem({
  ...source, west: -48.558, north: -22.295, longitudeStep: 0.001,
  latitudeStep: -0.001
});
assert.ok(Math.abs(sampleJauRegionalElevationAtDirection({ grid: anchorGrid }, direction) - 552) < 1e-6,
  'direction queries use the same bounded bilinear DEM sampler');

const body = { radius: 3000, _terrainRevision: 4 };
assert.equal(installJauRegionalTerrain(body, source), true);
assert.equal(body._terrainRevision, 5, 'installing a regional patch advances the terrain revision');
assert.equal(body._jauRegionalTerrain.source, 'NASA/USGS SRTM 3 arc-second');

const local = jauLocalMeters(-48.556, -22.297);
const geodetic = jauLocalToGeodetic(local.east, local.north);
assert.ok(Math.abs(geodetic.longitude + 48.556) < 1e-9);
assert.ok(Math.abs(geodetic.latitude + 22.297) < 1e-9);

console.log('Jaú regional SRTM parsing, bounded sampling and geodetic transforms: passed');
