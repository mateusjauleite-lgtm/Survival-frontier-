import assert from 'node:assert/strict';
import {
  equirectangularUvToMercatorTile,
  satelliteAtlasSlotOrigin,
  SATELLITE_ATLAS_WIDTH,
  SATELLITE_ATLAS_HEIGHT,
  SATELLITE_TILE_LIMIT,
  installSatelliteTextureShader
} from '../src/world/earth/sphericalTextureMapping.js';

const equator = equirectangularUvToMercatorTile(0.25, 0.5, 4);
assert.equal(equator.x, 12, 'sphere longitude zero is half a Web-Mercator world east of XYZ x=0');
assert.equal(equator.y, 8);
assert.ok(Math.abs(equator.u) < 1e-9);
assert.ok(Math.abs(equator.v) < 1e-9);

const north = equirectangularUvToMercatorTile(0.5, 0, 4);
assert.equal(north.x, 0);
assert.equal(north.y, 0);
const south = equirectangularUvToMercatorTile(0.5, 1, 4);
assert.equal(south.x, 0);
assert.equal(south.y, 15);
const sphereSeam = equirectangularUvToMercatorTile(1, 0.5, 4);
assert.equal(sphereSeam.x, 8, 'the duplicate sphere seam at longitude zero maps to the prime-meridian XYZ column');
assert.ok(Math.abs(sphereSeam.u) < 1e-8);
const dateline = equirectangularUvToMercatorTile(0.5, 0.5, 4);
assert.equal(dateline.x, 0, 'the 180-degree meridian maps to the first XYZ column');

assert.deepEqual(satelliteAtlasSlotOrigin(0), { x: 0, y: 0 });
assert.deepEqual(satelliteAtlasSlotOrigin(6), { x: 0, y: 258 });
assert.deepEqual(satelliteAtlasSlotOrigin(23), { x: 1290, y: 774 });
assert.equal(SATELLITE_ATLAS_WIDTH, 1548);
assert.equal(SATELLITE_ATLAS_HEIGHT, 1032);
assert.equal(SATELLITE_TILE_LIMIT, 24);
assert.throws(() => satelliteAtlasSlotOrigin(24), RangeError);
assert.throws(() => equirectangularUvToMercatorTile(0, 0, 31), RangeError);

const atlas = {};
const uniforms = new Float32Array(SATELLITE_TILE_LIMIT * 4);
const countUniform = { value: 0 };
const material = { defines: {}, vertexColors: true, onBeforeCompile: null, customProgramCacheKey: () => 'base' };
installSatelliteTextureShader(material, atlas, uniforms, countUniform);
const shader = {
  uniforms: {},
  fragmentShader: '#include <common>\\n#include <color_fragment>'
};
material.onBeforeCompile(shader, {});
assert.equal(shader.uniforms.uSatelliteAtlas.value, atlas);
assert.ok(shader.fragmentShader.includes('uniform vec4 uSatelliteTiles[24];'));
assert.equal(shader.uniforms.uSatelliteTileCount, countUniform);
assert.match(shader.fragmentShader, /satLatitudeDegrees/);
assert.equal(material.vertexColors, true, 'satellite shader preserves the material vertexColors flag');
assert.equal(material.defines.USE_UV, '', 'spherical UVs remain available even before the global map finishes loading');
console.log('PASS spherical texture mapping tests');
