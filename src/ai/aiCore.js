/**
 * STAR FRONTIER AI CORE
 *
 * Offline, deterministic intelligence foundation for runtime diagnostics.
 * It observes registered world/assets/rendering data and reports findings.
 * It never mutates gameplay, physics, assets, or saves.
 *
 * Future model adapters may provide richer analysis, but the runtime contract
 * stays local-first and provider-independent.
 */
export class StarFrontierAICore {
  constructor({ contextProvider = null, clock = () => Date.now() } = {}) {
    if (contextProvider !== null && typeof contextProvider !== 'function') {
      throw new TypeError('contextProvider must be a function.');
    }
    if (typeof clock !== 'function') throw new TypeError('clock must be a function.');
    this.contextProvider = contextProvider;
    this.clock = clock;
    this.agents = new Map();
    this.report = {
      status: 'starting',
      generatedAt: null,
      summary: 'Núcleo de inteligência aguardando a primeira análise.',
      agents: [],
      findings: [],
      metrics: {}
    };

    this.registerAgent('world-integrity', context => this.#inspectWorld(context));
    this.registerAgent('asset-intelligence', context => this.#inspectAssets(context));
    this.registerAgent('render-health', context => this.#inspectRendering(context));
  }

  registerAgent(id, analyze) {
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,47}$/.test(id)) {
      throw new TypeError('Agent id must be a lowercase identifier.');
    }
    if (typeof analyze !== 'function') throw new TypeError('Agent analyze must be a function.');
    if (this.agents.has(id)) throw new Error(`AI agent already registered: ${id}`);
    this.agents.set(id, analyze);
    return () => this.agents.delete(id);
  }

  runAnalysis(context = undefined) {
    let input = context;
    if (input === undefined) {
      try {
        input = this.contextProvider ? this.contextProvider() : {};
      } catch (error) {
        input = {};
        this.report.findings = [{
          id: 'context-provider',
          severity: 'error',
          agent: 'core',
          message: `Falha ao coletar contexto: ${error?.message ?? String(error)}`
        }];
      }
    }
    if (!input || typeof input !== 'object') input = {};

    const findings = [...(this.report.findings || []).filter(item => item.agent === 'core')];
    const agents = [];
    for (const [id, analyze] of this.agents) {
      try {
        const result = analyze(input) ?? {};
        const agentFindings = Array.isArray(result.findings) ? result.findings : [];
        findings.push(...agentFindings.map((item, index) => ({
          id: item.id || `${id}-${index + 1}`,
          severity: ['info', 'warning', 'error'].includes(item.severity) ? item.severity : 'info',
          agent: id,
          message: String(item.message || 'Análise concluída.')
        })));
        agents.push({ id, status: 'ready', inspected: Number(result.inspected) || 0 });
      } catch (error) {
        findings.push({
          id: `${id}-failed`,
          severity: 'error',
          agent: id,
          message: `Agente interrompido: ${error?.message ?? String(error)}`
        });
        agents.push({ id, status: 'error', inspected: 0 });
      }
    }

    const errors = findings.filter(item => item.severity === 'error').length;
    const warnings = findings.filter(item => item.severity === 'warning').length;
    const status = errors ? 'degraded' : warnings ? 'attention' : 'healthy';
    this.report = {
      status,
      generatedAt: this.clock(),
      summary: errors
        ? `${errors} problema(s) e ${warnings} alerta(s) encontrados.`
        : warnings
          ? `Análise concluída com ${warnings} alerta(s).`
          : 'Sistemas observados sem alertas.',
      agents,
      findings,
      metrics: {
        bodies: Array.isArray(input.bodies) ? input.bodies.length : 0,
        assets: Array.isArray(input.assets) ? input.assets.length : 0,
        sceneObjects: Number(input.scene?.children?.length) || 0,
        geometries: Number(input.rendererInfo?.memory?.geometries) || 0,
        textures: Number(input.rendererInfo?.memory?.textures) || 0,
        drawCalls: Number(input.rendererInfo?.render?.calls) || 0,
        visibleTerrainTiles: Number(input.terrain?.visibleTiles) || 0
      }
    };
    return this.getReport();
  }

  getReport() {
    return JSON.parse(JSON.stringify(this.report));
  }

  #inspectWorld(context) {
    const bodies = Array.isArray(context.bodies) ? context.bodies : [];
    const findings = [];
    const ids = new Set();
    for (const body of bodies) {
      if (!body?.id || ids.has(body.id)) {
        findings.push({ severity: 'error', message: 'Registro celeste com identificador ausente ou duplicado.' });
        continue;
      }
      ids.add(body.id);
      if (!Number.isFinite(body.radius) || body.radius <= 0) {
        findings.push({ severity: 'error', message: `Raio inválido no corpo ${body.id}.` });
      }
      if (Array.isArray(body.position) && !body.position.every(Number.isFinite)) {
        findings.push({ severity: 'error', message: `Posição não finita no corpo ${body.id}.` });
      }
    }
    if (!bodies.length) findings.push({ severity: 'warning', message: 'Nenhum corpo celeste foi fornecido para inspeção.' });
    return { inspected: bodies.length, findings };
  }

  #inspectAssets(context) {
    const assets = Array.isArray(context.assets) ? context.assets : [];
    const findings = [];
    const ids = new Set();
    for (const asset of assets) {
      if (!asset?.id || ids.has(asset.id)) {
        findings.push({ severity: 'error', message: 'Ativo 3D com identificador ausente ou duplicado.' });
        continue;
      }
      ids.add(asset.id);
      if (asset.kind === 'glb' && !/\.glb(?:$|[?#])/i.test(String(asset.path || ''))) {
        findings.push({ severity: 'warning', message: `O ativo GLB ${asset.id} não informa um caminho .glb válido.` });
      }
      if (!asset.kind) findings.push({ severity: 'warning', message: `O ativo ${asset.id} não informa sua categoria.` });
    }
    return { inspected: assets.length, findings };
  }

  #inspectRendering(context) {
    const memory = context.rendererInfo?.memory || {};
    const render = context.rendererInfo?.render || {};
    const findings = [];
    if (Number(memory.geometries) > 12000) {
      findings.push({ severity: 'warning', message: 'Quantidade elevada de geometrias GPU; revisar descarte e reutilização.' });
    }
    if (Number(memory.textures) > 256) {
      findings.push({ severity: 'warning', message: 'Quantidade elevada de texturas GPU; revisar cache e orçamento de memória.' });
    }
    if (Number(render.calls) > 1200) {
      findings.push({ severity: 'warning', message: 'Muitas chamadas de desenho; avaliar agrupamento e LOD.' });
    }
    if (context.terrain?.lastError) {
      findings.push({ severity: 'warning', message: `O refinamento de terreno reportou: ${context.terrain.lastError}` });
    }
    return {
      inspected: 1,
      findings
    };
  }
}

export function createStarFrontierAICore(options = {}) {
  return new StarFrontierAICore(options);
}
