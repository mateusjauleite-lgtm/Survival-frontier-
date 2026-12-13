import { RuntimePerformance } from '../src/core/performance.js';

const originalWindow = globalThis.window;
globalThis.window = { innerWidth: 800, innerHeight: 600 };
const renderer = {
  ratio: 2,
  getPixelRatio() { return this.ratio; },
  setPixelRatio(value) { this.ratio = value; },
  setSize() { this.resized = true; }
};
const perf = new RuntimePerformance(renderer, { enabled: true, minScale: 1, maxScale: 2, sampleSize: 3 });
const info = { render: { calls: 12, triangles: 3456 } };
for (let i = 0; i < 6; i++) perf.record(22, info);
if (renderer.ratio >= 2) throw new Error('Adaptive resolution did not reduce scale under sustained frame pressure');
if (!renderer.resized) throw new Error('Renderer size was not refreshed after scale change');
const snapshot = perf.snapshot();
if (snapshot.fps <= 0 || snapshot.drawCalls !== 12 || snapshot.triangles !== 3456) {
  throw new Error('Performance snapshot is missing expected telemetry');
}
const disabledRenderer = { ratio: 1, getPixelRatio() { return this.ratio; }, setPixelRatio(value) { this.ratio = value; }, setSize() {} };
const disabled = new RuntimePerformance(disabledRenderer, { enabled: false, minScale: 1, maxScale: 1, sampleSize: 2 });
for (let i = 0; i < 8; i++) disabled.record(30, info);
if (disabledRenderer.ratio !== 1) throw new Error('Disabled adaptive resolution changed renderer scale');
if (originalWindow === undefined) delete globalThis.window;
else globalThis.window = originalWindow;
console.log('  PASS  runtime performance telemetry and adaptive resolution');
