import { cubeGrid, cellOfDir } from './vendor/src/gen/grid/cube.ts';
import { isValidProceduralSphere } from './proceduralData.js';

let nextRequestId = 1;
const samplingGrids = new Map();

/**
 * Generate an optional procedural cube-sphere in a worker.
 * This is deliberately separate from Earth's NOAA ETOPO surface.
 */
export function generateProceduralSphere({
  seed = 1,
  archetype = 'earth',
  circumferenceKm = 40030,
  onProgress = null
} = {}) {
  if (!Number.isInteger(seed)) return Promise.reject(new TypeError('seed must be an integer'));
  if (!Number.isFinite(circumferenceKm) || circumferenceKm < 2048 || circumferenceKm > 40030) {
    return Promise.reject(new RangeError('circumferenceKm must be between 2048 and 40030'));
  }
  return new Promise((resolve, reject) => {
    const requestId = nextRequestId++;
    const worker = new Worker(new URL('./procedural.worker.js', import.meta.url), { type: 'module' });
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      callback(value);
    };
    worker.onmessage = ({ data }) => {
      if (data?.requestId !== requestId) return;
      if (data.type === 'progress') {
        try { onProgress?.(data); } catch {}
        return;
      }
      if (data.type === 'error') {
        finish(reject, new Error(data.message || 'Procedural generation failed.'));
        return;
      }
      if (data.type === 'done') {
        if (!isValidProceduralSphere(data)) {
          finish(reject, new Error('Procedural generator returned an invalid cube-sphere.'));
          return;
        }
        finish(resolve, data);
      }
    };
    worker.onerror = (event) => finish(reject, new Error(event.message || 'Procedural worker failed.'));
    worker.postMessage({
      type: 'generate', requestId, seed, archetype, circumferenceKm
    });
  });
}

/** Nearest-cell elevation lookup; direction must be a non-zero body-local vector. */
export function sampleProceduralSphereElevation(world, x, y, z) {
  if (!isValidProceduralSphere(world) ||
      ![x, y, z].every(Number.isFinite) || x * x + y * y + z * z < 1e-12) return null;
  let grid = samplingGrids.get(world.faceSize);
  if (!grid) {
    grid = cubeGrid(world.faceSize, world.radiusM);
    if (samplingGrids.size >= 4) samplingGrids.clear();
    samplingGrids.set(world.faceSize, grid);
  }
  const index = cellOfDir(grid, x, y, z);
  const value = world.elevation[index];
  return Number.isFinite(value) ? value : null;
}
