// ============================================================================
// ui.js — HUD, prompts, toasts, inventory panel, ship-builder panel.
//
// OWNS: all DOM overlay elements and their refresh logic.
// DOES NOT OWN: game state — it reads V1 client state and calls actions
//               (shipBuilder.js, save.js). Canon requires important systems to
//               become physically observable; current abstract panels remain
//               migration debt until their server/physical actions exist.
//
// Future agents: add panels with makePanel(); keep the HUD terse. Styles
// live in index.html <style>.
// ============================================================================

import { SLOTS, PART_TYPES } from '../ship/shipParts.js';
import { installPart, removePart, repairPart, loadFuel, readinessReport } from '../ship/shipBuilder.js';
import { getItem, ITEMS } from '../items/items.js';
import { RECIPES, craft } from '../crafting/recipes.js';

export class UI {
  constructor(root, game) {
    this.game = game;
    this.root = root;
    root.innerHTML = '';

    this.hud = el('div', 'syl-hud'); root.appendChild(this.hud);
    this.prompt = el('div', 'syl-prompt'); root.appendChild(this.prompt);
    this.toast = el('div', 'syl-toast'); root.appendChild(this.toast);
    this.centerMsg = el('div', 'syl-center-msg'); root.appendChild(this.centerMsg);

    this.help = el('div', 'syl-help');
    this.help.innerHTML =
      'A PÉ: WASD mover · Shift correr · Espaço pular · E entrar na nave · F coletar<br>' +
      'NAVE: W/S avançar/recuar · A/D deslocar · Q/R inclinar · ↑/↓ inclinar nariz · Z descer · Espaço impulso vertical · X frear · E sair (pousada) · V visão interna · T abrir/fechar porta<br>' +
      'NAVE NO TOUCH: analógico esquerdo subir/avançar · direito inclinar · DESCER para pousar<br>' +
      'B montar nave · I inventário/fabricação · M corpos celestes · O configurações · F8 ajuste · F7 colisões · F5 salvar · F9 carregar · H ocultar ajuda · toque/arraste para olhar';
    root.appendChild(this.help);

    this.invPanel = makePanel(root, 'INVENTÁRIO', 'inv-panel');
    this.shipPanel = makePanel(root, 'MONTAGEM DA NAVE — MODELO FORTIS', 'ship-panel');
    this.mapPanel = makePanel(root, 'CORPOS CELESTES CONHECIDOS', 'map-panel');
    this.settingsPanel = makePanel(root, 'CONFIGURAÇÕES', 'settings-panel');
    this.aiPanel = makePanel(root, 'STAR FRONTIER AI CORE', 'ai-panel');
    this.aiAccessButton = el('button', 'sf-ai-access');
    this.aiAccessButton.type = 'button';
    this.aiAccessButton.textContent = 'AI CORE';
    this.aiAccessButton.setAttribute('aria-label', 'Abrir núcleo de inteligência');
    this.aiAccessButton.style.cssText = 'position:fixed;top:calc(112px + env(safe-area-inset-top, 0px));left:8px;z-index:28;pointer-events:auto;background:rgba(8,12,16,0.88);border:1px solid #64b5f6;color:#d9efff;padding:7px 10px;font:700 10px Segoe UI, sans-serif;letter-spacing:0.08em;border-radius:4px;';
    this.aiAccessButton.addEventListener('click', () => this.togglePanel('ai'));
    root.appendChild(this.aiAccessButton);
    [this.invPanel, this.shipPanel, this.mapPanel, this.settingsPanel, this.aiPanel].forEach((panel) => {
      panel.querySelector('.panel-close').addEventListener('click', () => this.closePanels());
    });
    this.openPanel = null;

    root.appendChild(el('div', 'syl-vignette'));
    this._toastTimer = null;
  }

  // ------------------------------------------------------------------ HUD
  refreshHUD() {
    const g = this.game;
    const body = g.worldState.bodies.find((b) => b.id === g.worldState.currentBodyId);
    const piloting = g.traversal.mode === 'PILOTING';
    const speed = piloting ? g.ship.speed() : g.player.velocity.length();
    const alt = piloting ? Math.max(0, g.ship.altitude()) : 0;
    const s = g.ship.stats;
    const phaseLabel = piloting ? (g.traversal.phase === 'PILOTING' ? 'PILOTANDO' : g.traversal.phase) : 'A PÉ';
    const lines = [
      `<span class="state">${phaseLabel}</span>  @ ${body ? body.name : '?'}`,
      `altitude ${fmt(alt)} m   velocidade ${fmt(speed)} m/s`,
      `combustível ${Math.round(g.ship.fuel)}/${s.fuelCap}   aceleração ${(g.ship.throttle * 100) | 0}%`,
      `ship ${s.ready ? '<span class="ok">PRONTA</span>' : '<span class="bad">INCOMPLETA</span>'}   gear ${g.ship.gearDown ? 'BAIXO' : 'RECOLHIDO'}`,
    ];
    this.hud.innerHTML = lines.join('\n');
  }

  // ------------------------------------------------------------------ prompt/toast
  showPrompt(text) { this.prompt.textContent = text; this.prompt.style.display = 'block'; }
  hidePrompt() { this.prompt.style.display = 'none'; }

  showToast(text, ms = 3500) {
    this.toast.innerHTML = text;
    this.toast.style.display = 'block';
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { this.toast.style.display = 'none'; }, ms);
  }

  showCenter(text, ms = 5000) {
    this.centerMsg.innerHTML = text;
    this.centerMsg.style.display = 'block';
    setTimeout(() => { this.centerMsg.style.display = 'none'; }, ms);
  }

  toggleHelp() { this.help.style.display = this.help.style.display === 'none' ? 'block' : 'none'; }
  hideHelp() { this.help.style.display = 'none'; }

  // ------------------------------------------------------------------ panels
  togglePanel(name) {
    const panel = { inv: this.invPanel, ship: this.shipPanel, map: this.mapPanel, settings: this.settingsPanel, ai: this.aiPanel }[name];
    if (this.openPanel && this.openPanel !== panel) this.openPanel.style.display = 'none';
    const opening = panel.style.display !== 'block';
    panel.style.display = opening ? 'block' : 'none';
    this.openPanel = opening ? panel : null;
    if (opening) {
      if (name === 'inv') this.renderInventory();
      if (name === 'ship') this.renderShipBuilder();
      if (name === 'map') this.renderMap();
      if (name === 'settings') this.renderSettings();
      if (name === 'ai') this.renderAICore();
      if (document.pointerLockElement) document.exitPointerLock();
    }
    return opening;
  }

  anyPanelOpen() { return !!this.openPanel; }
  closePanels() {
    if (this.openPanel) { this.openPanel.style.display = 'none'; this.openPanel = null; }
  }

  renderInventory() {
    const inv = this.game.inventory;
    const rows = inv.entries().map(({ item, count }) =>
      `<tr><td>${item.name}</td><td>x${count}</td><td class="dim">${item.description}</td></tr>`).join('');
    const recipeRows = RECIPES.map((recipe) => {
      const canCraft = Object.entries(recipe.inputs).every(([itemId, count]) => inv.has(itemId, count));
      const inputText = Object.entries(recipe.inputs)
        .map(([itemId, count]) => `${count}x ${getItem(itemId).name}`)
        .join(', ');
      const output = getItem(recipe.output.itemId);
      return `<tr><td>${recipe.name}</td><td class="dim">${inputText}</td>
        <td>${recipe.output.count}x ${output.name}</td>
        <td><button data-craft="${recipe.id}" ${canCraft ? '' : 'disabled'}>Fabricar</button></td></tr>`;
    }).join('');
    this.invPanel.querySelector('.body').innerHTML =
      `<table><tr><th>Item</th><th>Qtd.</th><th></th></tr>${rows ||
      '<tr><td class="dim" colspan="3">Vazio. Colete caixas de sucata usando F.</td></tr>'}</table>
       <p class="dim">massa transportada: ${inv.totalMass()} kg</p>
       <h3>FABRICAÇÃO</h3>
       <table><tr><th>Projeto</th><th>Materiais</th><th>Resultado</th><th></th></tr>${recipeRows}</table>`;
    this.invPanel.querySelectorAll('button[data-craft]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = craft(inv, btn.dataset.craft);
        this.showToast(res.msg, 2600);
        this.renderInventory();
      });
    });
  }

  renderShipBuilder() {
    const g = this.game;
    const ship = g.ship, inv = g.inventory;
    const rep = readinessReport(ship);
    const activeStats = [
      `mass ${Math.round(ship.stats.mass)}kg`,
      `thrust ${Math.round(ship.stats.thrust)}N`,
      `TWR@earth ${(ship.stats.thrust / Math.max(1, ship.stats.mass * 9.81)).toFixed(2)}`,
      `fuel ${ship.stats.fuelCap}`,
      `power ${ship.stats.powerSupply}/${ship.stats.powerDraw}`,
      `cargo ${ship.stats.cargoCap}`,
      `armor ${ship.stats.armor}`,
      `turn x${(1 + (ship.stats.torqueBoost || 0)).toFixed(2)}`,
      ship.stats.shieldCap ? `shield ${ship.stats.shieldCap}` : null,
      ship.stats.scanRange ? `scan ${ship.stats.scanRange}m` : null,
      ship.stats.weaponCount ? `weapons ${ship.stats.weaponCount}` : null,
    ].filter(Boolean).join(' · ');
    const header = `<p class="${rep.ready ? 'ok' : 'bad'}">${rep.lines[0]}</p>
                    <p class="dim">${rep.lines.slice(1).join('<br>')}</p>
                    <p class="dim">${activeStats}</p>`;

    const rows = SLOTS.map((slot) => {
      const mod = ship.modules[slot.slotId];
      const t = mod ? PART_TYPES[mod.typeId] : null;
      const hpFrac = mod ? mod.hp / t.maxHp : 0;
      const hpCls = hpFrac >= 0.8 ? 'ok' : hpFrac >= 0.4 ? 'warn' : 'bad';
      const status = mod
        ? `${t.name} <span class="${hpCls}">${Math.round(hpFrac * 100)}%</span>`
        : `<span class="dim">— empty (${slot.accepts}) —</span>`;
      const btns = [];
      if (mod && hpFrac < 1) btns.push(`<button data-act="repair" data-slot="${slot.slotId}">Reparar</button>`);
      if (mod) btns.push(`<button data-act="remove" data-slot="${slot.slotId}">Remover</button>`);
      if (!mod) {
        const itemId = partItemId(slot.accepts);
        const have = itemId && inv.count(itemId) > 0;
        btns.push(`<button data-act="install" data-slot="${slot.slotId}" data-item="${itemId || ''}" ${have ? '' : 'disabled'}>Instalar${have ? '' : ' (indisponível)'}</button>`);
      }
      return `<tr><td class="dim">${slot.slotId}</td><td>${status}</td><td>${btns.join(' ')}</td></tr>`;
    }).join('');

    const fuelBtn = `<button data-act="fuel" ${inv.count('fuel_hydrazine') > 0 ? '' : 'disabled'}>
      Carregar hidrazina (${inv.count('fuel_hydrazine')} carried)</button>
      fuel ${Math.round(ship.fuel)}/${ship.stats.fuelCap}`;

    const bodyEl = this.shipPanel.querySelector('.body');
    bodyEl.innerHTML = `${header}<table>${rows}</table><p>${fuelBtn}</p>
      <p class="dim">reparos: peças estruturais usam liga recuperada e eletrônicos usam chicote de fios (1 unidade = +40 PV)</p>`;

    bodyEl.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        let res;
        if (act === 'repair') res = repairPart(ship, inv, btn.dataset.slot);
        else if (act === 'remove') res = removePart(ship, inv, btn.dataset.slot);
        else if (act === 'install') res = installPart(ship, inv, btn.dataset.slot, btn.dataset.item);
        else if (act === 'fuel') res = loadFuel(ship, inv);
        if (res) this.showToast(res.msg, 2600);
        this.renderShipBuilder();
      });
    });
  }

  renderMap() {
    const g = this.game;
    const rows = g.worldState.bodies.map((b) => {
      const known = g.worldState.discoveredBodies.has(b.id);
      const owner = b.ownerFactionId ? g.factionState.byId[b.ownerFactionId] : null;
      const dist = Math.round(
        Math.hypot(...b.position.map((v, i) => v - g.ship.worldPos.getComponent(i))) / 1000);
      const zones = b.landingZones.map((z) =>
        `${g.worldState.discoveredZones.has(z.id) ? '●' : '○'} ${known ? z.name : '???'}`).join('<br>');
      const detail = b._detailStats && known
        ? `<br><span class="dim">superfície: ${b._detailStats.settlementBuildings} estruturas, ${b._detailStats.naturalProps} elementos naturais</span>`
        : '';
      return `<tr><td>${known ? b.name : '??? (não descoberto)'}</td>
        <td>${known ? `${dist} km` : '—'}</td>
        <td>${owner ? `<span style="color:#${owner.color.toString(16).padStart(6, '0')}">${owner.name}</span>` : '<span class="dim">unclaimed</span>'}</td>
        <td class="dim">${zones}${detail}</td></tr>`;
    }).join('');
    const route = g.civilTransportFleet?.[0]?.routeSummary?.() || [];
    const routeRows = route.map((stop) =>
      `<tr><td>${stop.active ? '▶' : stop.next ? '→' : ''}</td><td>${stop.label}</td><td class="dim">${stop.bodyId}</td></tr>`
    ).join('');
    this.mapPanel.querySelector('.body').innerHTML =
      `<table><tr><th>Corpo celeste</th><th>Distância</th><th>Controlado por</th><th>Zonas</th></tr>${rows}</table>
       <p class="dim">● zona descoberta · ○ conhecida, ainda não visitada. Aproxime-se de um corpo celeste e desça para pousar.</p>
       ${routeRows ? `<h3>LINHA DE TRANSPORTE CIVIL</h3>
       <table><tr><th></th><th>Parada</th><th>Corpo celeste</th></tr>${routeRows}</table>
       <p class="dim">Embarque no transporte público em um terminal civil para visitar planetas sem pilotar.</p>` : ''}`;
  }


  // ------------------------------------------------------------------ AI Core
  renderAICore() {
    const core = this.game.aiCore;
    const body = this.aiPanel.querySelector('.body');
    body.replaceChildren();

    const report = core?.getReport();
    const heading = document.createElement('p');
    heading.className = report?.status === 'healthy' ? 'ok' : report?.status === 'degraded' ? 'bad' : 'warn';
    heading.textContent = report
      ? `STATUS: ${report.status.toUpperCase()} — ${report.summary}`
      : 'Núcleo de IA indisponível.';
    body.appendChild(heading);

    const note = document.createElement('p');
    note.className = 'dim';
    note.textContent = 'Modo local e determinístico. Esta versão analisa registros, ativos 3D e saúde do renderizador; não usa rede nem modelo generativo.';
    body.appendChild(note);

    const metrics = document.createElement('p');
    metrics.textContent = report
      ? `Corpos: ${report.metrics.bodies} · GLBs/ativos: ${report.metrics.assets} · Objetos de cena: ${report.metrics.sceneObjects} · Geometrias GPU: ${report.metrics.geometries} · Texturas GPU: ${report.metrics.textures} · Draw calls: ${report.metrics.drawCalls} · Tiles: ${report.metrics.visibleTerrainTiles}`
      : '';
    body.appendChild(metrics);

    const run = document.createElement('button');
    run.type = 'button';
    run.textContent = 'Executar análise agora';
    run.addEventListener('click', () => {
      core?.runAnalysis();
      this.renderAICore();
    });
    body.appendChild(run);

    const agentTitle = document.createElement('h3');
    agentTitle.textContent = 'AGENTES ATIVOS';
    body.appendChild(agentTitle);
    for (const agent of report?.agents || []) {
      const row = document.createElement('p');
      row.textContent = `${agent.id} — ${agent.status} · ${agent.inspected} inspecionado(s)`;
      body.appendChild(row);
    }

    const findingTitle = document.createElement('h3');
    findingTitle.textContent = 'DIAGNÓSTICOS';
    body.appendChild(findingTitle);
    if (!report?.findings?.length) {
      const empty = document.createElement('p');
      empty.className = 'ok';
      empty.textContent = 'Nenhum alerta encontrado na última análise.';
      body.appendChild(empty);
    } else {
      for (const finding of report.findings) {
        const row = document.createElement('p');
        row.className = finding.severity === 'error' ? 'bad' : finding.severity === 'warning' ? 'warn' : 'dim';
        row.textContent = `[${finding.severity.toUpperCase()}] ${finding.agent}: ${finding.message}`;
        body.appendChild(row);
      }
    }
  }

  renderSettings() {
    const s = this.game.settings;
    const mouse = s.get('mouseSens');
    const touch = s.get('touchSens');
    const ship = s.get('shipSens');
    const graphics = s.get('graphics');
    const sound = s.get('sound');

    this.settingsPanel.querySelector('.body').innerHTML = `
      <div class="settings-row">
        <label>Sensibilidade do mouse</label>
        <input type="range" class="syl-slider" data-setting="mouseSens" min="0.1" max="3.0" step="0.1" value="${mouse}">
        <span class="slider-value">${mouse.toFixed(1)}</span>
      </div>
      <div class="settings-row">
        <label>Sensibilidade da câmera ao toque</label>
        <input type="range" class="syl-slider" data-setting="touchSens" min="0.1" max="3.0" step="0.1" value="${touch}">
        <span class="slider-value">${touch.toFixed(1)}</span>
      </div>
      <div class="settings-row">
        <label>Sensibilidade dos controles da nave</label>
        <input type="range" class="syl-slider" data-setting="shipSens" min="0.1" max="3.0" step="0.1" value="${ship}">
        <span class="slider-value">${ship.toFixed(1)}</span>
      </div>
      <div class="settings-row">
        <label>Qualidade gráfica</label>
        <button class="settings-toggle" data-setting="graphics" data-values="low,high">${graphics === 'high' ? 'ALTA' : 'BAIXA'}</button>
      </div>
      <div class="settings-row">
        <label>Som</label>
        <button class="settings-toggle" data-setting="sound" data-values="off,on">${sound === 'on' ? 'LIGADO' : 'DESLIGADO'}</button>
      </div>
      <div class="settings-row">
        <button id="settings-reset">Restaurar padrões</button>
      </div>
      <p class="dim">As alterações são aplicadas imediatamente. Feche com O ou Esc.</p>`;

    this.settingsPanel.querySelectorAll('.syl-slider').forEach((slider) => {
      slider.addEventListener('input', (e) => {
        s.set(e.target.dataset.setting, e.target.value);
        e.target.nextElementSibling.textContent = parseFloat(e.target.value).toFixed(1);
      });
    });

    this.settingsPanel.querySelectorAll('.settings-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const values = btn.dataset.values.split(',');
        const current = s.get(btn.dataset.setting);
        const next = values[(values.indexOf(current) + 1) % values.length];
        s.set(btn.dataset.setting, next);
        btn.textContent = btn.dataset.setting === 'graphics' ? (next === 'high' ? 'ALTA' : 'BAIXA') : (next === 'on' ? 'LIGADO' : 'DESLIGADO');
      });
    });

    this.settingsPanel.querySelector('#settings-reset').addEventListener('click', () => {
      s.reset();
      this.renderSettings();
    });
  }
}

function partItemId(partTypeId) {
  const it = ITEMS.find((i) => i.kind === 'part' && i.partId === partTypeId);
  return it ? it.id : null;
}

function el(tag, cls) { const e = document.createElement(tag); e.className = cls; return e; }

function makePanel(root, title, cls = '') {
  const p = el('div', `syl-panel ${cls}`.trim());
  p.innerHTML = `<button class="panel-close" type="button" aria-label="Fechar painel">Fechar</button>
    <h2>${title}</h2><div class="body"></div>
    <p class="dim" style="margin-bottom:0">Fechar / Esc / mesma tecla fecha</p>`;
  root.appendChild(p);
  return p;
}

function fmt(n) { return n >= 100 ? Math.round(n).toLocaleString() : n.toFixed(1); }
