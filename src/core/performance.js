// Runtime performance telemetry and conservative adaptive pixel ratio.
// This measures CPU-side frame duration (including the render call) and Three.js
// draw statistics. GPU time is not claimed unless a timer-query backend is added.
export class RuntimePerformance {
  constructor(renderer, { enabled = true, minScale = 0.7, maxScale = 2, sampleSize = 30 } = {}) {
    this.renderer = renderer;
    this.enabled = enabled;
    this.minScale = minScale;
    this.maxScale = maxScale;
    this.sampleSize = sampleSize;
    this.samples = [];
    this.overBudgetWindows = 0;
    this.headroomWindows = 0;
    this.frameMs = 0;
    this.fps = 0;
    this.scale = renderer.getPixelRatio();
    this.frames = 0;
    this.lastDrawCalls = 0;
    this.lastTriangles = 0;
  }

  record(frameMs, renderInfo) {
    if (!Number.isFinite(frameMs) || frameMs <= 0) return false;
    this.frameMs = frameMs;
    this.fps = 1000 / frameMs;
    this.frames++;
    this.lastDrawCalls = renderInfo?.render?.calls ?? 0;
    this.lastTriangles = renderInfo?.render?.triangles ?? 0;
    this.samples.push(frameMs);
    if (this.samples.length < this.sampleSize) return false;

    const average = this.samples.reduce((sum, value) => sum + value, 0) / this.samples.length;
    this.samples.length = 0;
    if (!this.enabled) return false;

    if (average > 19) {
      this.overBudgetWindows++;
      this.headroomWindows = 0;
    } else if (average < 14.5) {
      this.headroomWindows++;
      this.overBudgetWindows = 0;
    } else {
      this.overBudgetWindows = 0;
      this.headroomWindows = 0;
    }

    let nextScale = this.scale;
    if (this.overBudgetWindows >= 2) {
      nextScale = Math.max(this.minScale, this.scale - 0.1);
      this.overBudgetWindows = 0;
    } else if (this.headroomWindows >= 5) {
      nextScale = Math.min(this.maxScale, this.scale + 0.05);
      this.headroomWindows = 0;
    }
    if (Math.abs(nextScale - this.scale) < 0.001) return false;

    this.scale = nextScale;
    this.renderer.setPixelRatio(nextScale);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    return true;
  }

  snapshot() {
    return {
      fps: Math.round(this.fps * 10) / 10,
      frameMs: Math.round(this.frameMs * 100) / 100,
      pixelRatio: Math.round(this.scale * 100) / 100,
      drawCalls: this.lastDrawCalls,
      triangles: this.lastTriangles,
      frames: this.frames,
      adaptive: this.enabled
    };
  }
}
