import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  SUN_DATA, SUN_DIR, SUN_POSITION, SUN_ANGULAR_DIAMETER_DEGREES, initLighting
} from '../src/render/lighting.js';

const lat = -22.29462 * Math.PI / 180;
const lon = -48.5548995 * Math.PI / 180;
const jaúUp = new THREE.Vector3(
  -Math.cos(lon) * Math.cos(lat),
  Math.sin(lat),
  Math.sin(lon) * Math.cos(lat)
);

assert.ok(Math.abs(SUN_DATA.radiusMeters - 696340000) < 1);
assert.ok(Math.abs(SUN_DATA.distanceMeters - 149597870700) < 1);
assert.ok(Math.abs(SUN_POSITION.length() - SUN_DATA.distanceMeters) < 1);
assert.ok(SUN_DIR.dot(jaúUp) > 0.56 && SUN_DIR.dot(jaúUp) < 0.59,
  'the Sun must be above the horizon at the Jaú starter location');
assert.ok(SUN_ANGULAR_DIAMETER_DEGREES > 0.52 &&
  SUN_ANGULAR_DIAMETER_DEGREES < 0.55,
  'the visible solar disc must match the real apparent solar diameter');

const engine = {
  scene: new THREE.Scene(),
  renderer: {
    outputColorSpace: null,
    toneMapping: null,
    toneMappingExposure: 1,
    shadowMap: { enabled: false, type: null }
  }
};
const lighting = initLighting(engine, { get: () => 'low' });
assert.ok(lighting.ambient.isAmbientLight, 'ambient fill light must exist');
assert.ok(lighting.hemi.isHemisphereLight, 'sky/ground hemisphere light must exist');
assert.ok(lighting.sun.isDirectionalLight, 'the Sun must illuminate with directional light');
assert.ok(lighting.sunDisc.isMesh && lighting.sunDisc.userData.celestialBody === SUN_DATA,
  'a visible, physically sized solar disc must exist');
assert.ok(lighting.ambient.intensity >= 0.2, 'ambient light must not be disabled at boot');

console.log('Solar dimensions, Jaú daylight direction and ambient lighting: passed');
