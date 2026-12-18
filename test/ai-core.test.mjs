import assert from 'node:assert/strict';
import { StarFrontierAICore } from '../src/ai/aiCore.js';

let now = 123456;
const core = new StarFrontierAICore({
  clock: () => now,
  contextProvider: () => ({
    bodies: [{ id: 'earth', radius: 6371000, position: [0, 0, 0] }],
    assets: [{ id: 'earth-jau', kind: 'glb', path: 'earth/jau/terrain.glb' }],
    scene: { children: [{}, {}] },
    rendererInfo: { memory: { geometries: 12, textures: 4 }, render: { calls: 30 } },
    terrain: { visibleTiles: 6 }
  })
});

const healthy = core.runAnalysis();
assert.equal(healthy.status, 'healthy');
assert.equal(healthy.generatedAt, 123456);
assert.equal(healthy.agents.length, 3);
assert.equal(healthy.metrics.bodies, 1);
assert.equal(healthy.metrics.assets, 1);
assert.equal(healthy.metrics.sceneObjects, 2);
assert.equal(healthy.metrics.visibleTerrainTiles, 6);
assert.equal(healthy.findings.length, 0);

const invalid = core.runAnalysis({
  bodies: [{ id: 'earth', radius: -1 }, { id: 'earth', radius: 10 }],
  assets: [{ id: 'terrain', kind: 'glb', path: 'terrain.obj' }],
  rendererInfo: { memory: { geometries: 13000, textures: 300 }, render: { calls: 1500 } },
  terrain: { lastError: 'tile build failed' }
});
assert.equal(invalid.status, 'degraded');
assert.ok(invalid.findings.some(item => item.severity === 'error'));
assert.ok(invalid.findings.some(item => item.message.includes('caminho .glb')));
assert.ok(invalid.findings.some(item => item.message.includes('geometrias GPU')));
assert.ok(invalid.findings.some(item => item.message.includes('texturas GPU')));
assert.ok(invalid.findings.some(item => item.message.includes('chamadas de desenho')));

const remove = core.registerAgent('test-agent', () => ({ inspected: 2, findings: [] }));
assert.ok(core.getReport().agents.length === 3);
const extended = core.runAnalysis({});
assert.equal(extended.agents.length, 4);
remove();
assert.equal(core.runAnalysis({}).agents.length, 3);
assert.throws(() => core.registerAgent('bad id', () => ({})), TypeError);
assert.throws(() => core.registerAgent('test-agent', null), TypeError);

const snapshot = core.getReport();
const originalFindingCount = snapshot.findings.length;
snapshot.findings.push({ severity: 'error', message: 'external mutation' });
assert.equal(core.getReport().findings.length, originalFindingCount);

const failing = new StarFrontierAICore({ contextProvider: () => { throw new Error('context unavailable'); } });
assert.equal(failing.runAnalysis().status, 'degraded');
assert.ok(failing.getReport().findings.some(item => item.agent === 'core'));

console.log('PASS STAR FRONTIER AI CORE tests');
