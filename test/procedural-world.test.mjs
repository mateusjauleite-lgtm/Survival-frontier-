import assert from 'node:assert/strict';
import { isValidProceduralSphere } from '../src/world/procedural/proceduralData.js';

const faceSize = 4;
const valid = {
  shape: 'cube-sphere',
  faceSize,
  radiusM: 6371000,
  elevation: new Float32Array(6 * faceSize * faceSize)
};
assert.equal(isValidProceduralSphere(valid), true);
assert.equal(isValidProceduralSphere({ ...valid, faceSize: 3 }), false);
assert.equal(isValidProceduralSphere({ ...valid, elevation: new Float32Array(4) }), false);
assert.equal(isValidProceduralSphere({ ...valid, radiusM: 0 }), false);
assert.equal(isValidProceduralSphere(null), false);
console.log('Procedural cube-sphere payload validation: passed');
