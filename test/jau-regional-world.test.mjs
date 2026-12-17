import assert from 'node:assert/strict';
import { terrainRadiusAt } from '../src/world/planet.js';
import { installJauRegionalTerrain } from '../src/world/earth/jauRegionalTerrain.js';

const body = {
  radius: 3000,
  _terrainRevision: 0,
  _terrainGrid: { W: 1, H: 1, radii: new Float64Array([3000, 3000, 3000, 3000]) }
};
const dem = {
  format: 'star-frontier-srtm-grid-v1',
  source: 'NASA/USGS SRTM 3 arc-second',
  width: 3,
  height: 3,
  west: -48.558,
  north: -22.295,
  longitudeStep: 0.001,
  latitudeStep: -0.001,
  noDataValue: -32768,
  values: [500, 510, 520, 530, 540, 550, 560, 570, 580]
};
assert.equal(installJauRegionalTerrain(body, dem), true);

const lat = -22.2964, lon = -48.557;
const latRad = lat * Math.PI / 180, lonRad = lon * Math.PI / 180;
const direction = {
  x: -Math.cos(lonRad) * Math.cos(latRad),
  y: Math.sin(latRad),
  z: Math.sin(lonRad) * Math.cos(latRad)
};
const expectedMeters = 552;
const expectedRadius = body.radius + expectedMeters * (body.radius / 6371000);
assert.ok(Math.abs(terrainRadiusAt(body, direction) - expectedRadius) < 1e-9,
  'terrainRadiusAt must use the regional SRTM overlay before the coarse global grid');

console.log('Jaú regional SRTM is the authoritative local render/collision height query: passed');
