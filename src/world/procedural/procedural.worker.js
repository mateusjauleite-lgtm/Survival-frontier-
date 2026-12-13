import { resolve } from './vendor/src/shared/config/resolve.ts';
import { Pipeline } from './vendor/src/gen/pipeline.ts';
import { STAGES } from './vendor/src/gen/stages/index.ts';

self.onmessage = async (event) => {
  const request = event.data;
  if (request?.type !== 'generate') return;
  const { requestId, seed, archetype, circumferenceKm } = request;
  try {
    const resolved = resolve({
      archetype: archetype || 'earth',
      seed: Number.isInteger(seed) ? seed : 1,
      pins: {
        worldShape: 'sphere',
        planetSize: circumferenceKm,
        quality: 'fast'
      }
    });
    const pipeline = new Pipeline(STAGES);
    let pipelineError = null;
    await pipeline.run(resolved, 'preview', requestId, (message) => {
      if (message.type === 'error') pipelineError = message.message;
      if (message.type === 'stage-start' || message.type === 'stage-done') {
        self.postMessage({
          type: 'progress',
          requestId,
          stage: message.stage,
          label: message.label,
          status: message.type === 'stage-start' ? 'started' : 'completed',
          cached: message.cached === true
        });
      }
    }, () => false);
    if (pipelineError) throw new Error(pipelineError);

    const result = pipeline.output('refine');
    const terrain = result?.extra;
    if (!terrain?.h || !Number.isInteger(terrain.n) ||
        terrain.h.length !== 6 * terrain.n * terrain.n) {
      throw new Error('Procedural generator did not return a valid spherical elevation field.');
    }
    const elevation = terrain.h.slice();
    const radiusM = (circumferenceKm * 1000) / (2 * Math.PI);
    self.postMessage({
      type: 'done',
      requestId,
      shape: 'cube-sphere',
      faceSize: terrain.n,
      radiusM,
      cellKm: terrain.cellKm,
      seed: resolved.seed,
      archetype: resolved.archetype,
      stats: result.stats,
      elevation
    }, [elevation.buffer]);
  } catch (error) {
    self.postMessage({
      type: 'error',
      requestId,
      message: error instanceof Error ? error.message : String(error)
    });
  }
};
