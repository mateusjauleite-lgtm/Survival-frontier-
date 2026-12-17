// ============================================================================
// lighting.js — solar illumination, sky fill, shadows, fog and sky color.
// The Sun uses real astronomical dimensions and a camera-relative angular disc.
// ============================================================================

import * as THREE from 'three';
import { dominantBody, altitudeAt } from '../world/planet.js';
import { TUNE } from '../dev/tuner.js';

export const SUN_DATA = Object.freeze({
  name: 'Sol',
  radiusMeters: 696340000,
  distanceMeters: 149597870700,
  visualDistanceMeters: 100000
});

const JAU_LAT = -22.29462 * Math.PI / 180;
const JAU_LON = -48.5548995 * Math.PI / 180;
const JAU_UP = new THREE.Vector3(
  -Math.cos(JAU_LON) * Math.cos(JAU_LAT),
  Math.sin(JAU_LAT),
  Math.sin(JAU_LON) * Math.cos(JAU_LAT)
);
const JAU_WEST = new THREE.Vector3(-Math.sin(JAU_LON), 0, -Math.cos(JAU_LON));
// Fixed daylight reference: 35° solar elevation over the Jaú starter region.
// The vector is a world-space star direction, not a screen-space light guess.
export const SUN_DIR = JAU_UP.clone().multiplyScalar(Math.sin(35 * Math.PI / 180))
  .addScaledVector(JAU_WEST, Math.cos(35 * Math.PI / 180)).normalize();
export const SUN_POSITION = SUN_DIR.clone().multiplyScalar(SUN_DATA.distanceMeters);
export const SUN_ANGULAR_RADIUS = Math.asin(SUN_DATA.radiusMeters / SUN_DATA.distanceMeters);
export const SUN_ANGULAR_DIAMETER_DEGREES = SUN_ANGULAR_RADIUS * 360 / Math.PI;

const SUN_DISC_RADIUS = Math.tan(SUN_ANGULAR_RADIUS) * SUN_DATA.visualDistanceMeters;
const _sunDirection = new THREE.Vector3();
const _skyCol = new THREE.Color();
const _fogCol = new THREE.Color();
const _groundCol = new THREE.Color();
const SPACE_BG = new THREE.Color(0x000005);
const SUN_WARM = 0xfff1dc;
const SKY_FILL = new THREE.Color(0x91a9c4);

export function initLighting(engine, settings) {
  const scene = engine.scene;
  const graphics = settings?.get ? settings.get('graphics') : 'high';

  engine.renderer.outputColorSpace = THREE.SRGBColorSpace;
  engine.renderer.toneMapping = THREE.ACESFilmicToneMapping;
  engine.renderer.toneMappingExposure = 1.12 * (TUNE.exposure || 1);

  const sun = new THREE.DirectionalLight(SUN_WARM, 2.8);
  sun.position.copy(SUN_DIR).multiplyScalar(260);
  sun.target.position.set(0, 0, 0);
  scene.add(sun, sun.target);

  // Explicit ambient fill prevents unlit surfaces when the direct Sun is low
  // or occluded. Hemisphere light adds a physically readable sky/ground split.
  const ambient = new THREE.AmbientLight(0x8799b0, 0.28);
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a4438, 0.82);
  scene.add(hemi);

  // Solar disc uses the real Sun radius/distance ratio (0.533° diameter).
  // It is rendered as a camera-relative impostor so the real 1 AU distance
  // does not require an impossible camera far plane on mobile GPUs.
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(SUN_DISC_RADIUS, 32, 20),
    new THREE.MeshBasicMaterial({ color: 0xfff3d6, fog: false, toneMapped: false })
  );
  sunDisc.name = 'celestial-disc:sol';
  sunDisc.userData.celestialBody = SUN_DATA;
  sunDisc.frustumCulled = false;
  scene.add(sunDisc);

  const sunHalo = new THREE.Mesh(
    new THREE.SphereGeometry(SUN_DISC_RADIUS * 1.65, 24, 16),
    new THREE.MeshBasicMaterial({
      color: 0xffdca6, transparent: true, opacity: 0.075,
      depthWrite: false, fog: false, toneMapped: false
    })
  );
  sunHalo.name = 'celestial-halo:sol';
  sunHalo.frustumCulled = false;
  scene.add(sunHalo);

  const shadows = graphics !== 'low';
  engine.renderer.shadowMap.enabled = shadows;
  engine.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera;
    c.left = -95; c.right = 95; c.top = 95; c.bottom = -95;
    c.near = 40; c.far = 520;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.25;
  }

  scene.fog = new THREE.FogExp2(0x9db8d8, 0.0);
  scene.background = SPACE_BG.clone();

  return { sun, sunDisc, sunHalo, ambient, hemi, scene, shadowsEnabled: shadows, _lastT: -1 };
}

export function updateLighting(L, engine, bodies) {
  const body = dominantBody(bodies, engine.cameraWorldPos);
  let t = 0;
  if (body && body.atmosphere) {
    const alt = Math.max(0, altitudeAt(body, engine.cameraWorldPos));
    const scaleHeight = body.id === 'earth' ? 8500 : Math.max(100, body.atmosphere.height * 0.22);
    t = alt >= body.atmosphere.height ? 0 : Math.exp(-alt / scaleHeight) *
      (body.atmosphere.density ?? 1);
  }

  _sunDirection.subVectors(SUN_POSITION, engine.cameraWorldPos).normalize();
  L.sun.position.copy(_sunDirection).multiplyScalar(260);
  L.sunDisc.position.copy(_sunDirection).multiplyScalar(SUN_DATA.visualDistanceMeters);
  L.sunHalo.position.copy(L.sunDisc.position);

  if (t > 0.001 && body?.atmosphere) {
    _skyCol.setHex(body.atmosphere.color);
    _fogCol.copy(_skyCol).lerp(new THREE.Color(0xffffff), 0.28);
    engine.scene.background.copy(SPACE_BG).lerp(_skyCol, t * 0.88);
    L.scene.fog.color.copy(_fogCol);
    L.scene.fog.density = 0.00085 * t * (TUNE.fog ?? 1);
  } else {
    engine.scene.background.copy(SPACE_BG);
    L.scene.fog.density = 0;
  }

  if (body) {
    _groundCol.setHex(body.colors?.mid ?? 0x4a4438);
    L.hemi.color.copy(t > 0.001 && body.atmosphere ? _skyCol : SKY_FILL);
    L.hemi.groundColor.copy(_groundCol).multiplyScalar(0.82);
  }
  L.ambient.intensity = (0.24 + 0.12 * t) * (TUNE.ambient || 1);
  L.hemi.intensity = (0.58 + 0.42 * t) * (TUNE.hemi || 1);
  L.sun.intensity = (2.85 - 0.35 * t) * (TUNE.sun || 1);
  engine.renderer.toneMappingExposure = 1.12 * (TUNE.exposure || 1);
}
