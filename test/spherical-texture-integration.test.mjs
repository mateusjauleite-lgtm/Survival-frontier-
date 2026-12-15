import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const main = readFileSync(new URL('src/main.js', root), 'utf8');
const planet = readFileSync(new URL('src/world/planet.js', root), 'utf8');
const manager = readFileSync(new URL('src/world/earth/sphericalTextureManager.js', root), 'utf8');
const mapping = readFileSync(new URL('src/world/earth/sphericalTextureMapping.js', root), 'utf8');

assert.match(main, /new SphericalTextureManager/);
assert.match(main, /earthTextureManager\.update/);
assert.match(main, /Satellite imagery update failed; disabling this optional layer/);
assert.match(main, /failedManager\.dispose\(\)/);
assert.match(planet, /new THREE\.MeshLambertMaterial\(\{ vertexColors: true, map: terrainMap \}\)/);
assert.match(planet, /Blue Marble visual asset pipeline/);
assert.match(planet, /applyEarthEtopoGrid/);
assert.match(manager, /selectSphericalTiles/);
assert.match(manager, /SphericalTextureCache/);
assert.match(manager, /provider\.loadTile/);
assert.match(manager, /cache\.cancel/);
assert.match(manager, /activationAltitude/);
assert.match(mapping, /diffuseColor\.rgb = mix\(diffuseColor\.rgb, satColor\.rgb, satColor\.a\)/);
assert.match(mapping, /vertexColors|color_fragment/);
assert.ok(mapping.includes('abs(satLatitudeDegrees) <= 85.05112878'));
assert.doesNotMatch(manager + mapping, /WebGPURenderer|three\/webgpu|three\/tsl/);
console.log('PASS spherical texture integration contract tests');
