import assert from 'node:assert/strict';
import * as THREE from 'three';
import { terrainRadiusAt, resolveStructureCollision } from '../src/world/planet.js';
import { installJauRegionalTerrain } from '../src/world/earth/jauRegionalTerrain.js';

const body = {
  radius: 6371000,
  _centerV: new THREE.Vector3(),
  _terrainRevision: 0,
  _terrainGrid: { W: 1, H: 1, radii: new Float64Array([6371000, 6371000, 6371000, 6371000]) },
  landingZones: []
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
const expectedRadius = body.radius + expectedMeters;
assert.ok(Math.abs(terrainRadiusAt(body, direction) - expectedRadius) < 1e-9,
  'terrainRadiusAt must use the regional SRTM overlay before the coarse global grid');

const zoneDirection = new THREE.Vector3(direction.x, direction.y, direction.z).normalize();
const zone = {
  _dirV: zoneDirection,
  angularRadius: 0.00002,
  _extraColliderAngularRadius: 0.001,
  _extraColliders: [{
    kind: 'box', east: 500, north: 0, halfEast: 5, halfNorth: 5,
    height: 10, source: 'osm-building-footprint'
  }]
};
body.landingZones.push(zone);
const east = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), zoneDirection).normalize();
const startDirection = zoneDirection.clone().addScaledVector(east, 500 / body.radius).normalize();
const startPosition = startDirection.clone().multiplyScalar(body.radius + 1);
const beforeCollision = startPosition.clone();
assert.equal(resolveStructureCollision(body, startPosition, 0.45), true,
  'regional OSM building colliders must remain active beyond the small landing-pad footprint');
assert.ok(startPosition.distanceTo(beforeCollision) > 0.1,
  'the player is displaced out of a building footprint');

console.log('Jaú regional SRTM and OSM collision coverage at real metre scale: passed');
