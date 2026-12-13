const STAGES = Object.freeze({
  'interface-visible': { index: 1, label: 'Interface inicial', message: 'Preparando a interface de entrada...' },
  'device-capabilities': { index: 2, label: 'Mundo e sistemas 3D', message: 'Inicializando corpos celestes, física e renderização...' },
  'input-modes': { index: 3, label: 'Controles e gameplay', message: 'Preparando personagem, nave e controles touch...' }
});

export function getStartupProgressPresentation(snapshot = {}) {
  const status = typeof snapshot.status === 'string' ? snapshot.status : 'created';
  const rawProgress = Number(snapshot.progress);
  const progress = Number.isFinite(rawProgress) ? Math.max(0, Math.min(100, Math.round(rawProgress))) : 0;
  const stage = STAGES[snapshot.currentStage];
  if (status === 'ready') return { progress, stageLabel: 'Sistemas prontos', stageCounter: '03 / 03', statusLabel: 'Preparação concluída. A experiência de entrada está pronta.', state: 'ready' };
  if (status === 'failed') return { progress, stageLabel: 'Inicialização interrompida', stageCounter: '-- / 03', statusLabel: 'Não foi possível concluir uma etapa obrigatória.', state: 'failed' };
  return { progress, stageLabel: stage?.label || 'Aguardando inicialização', stageCounter: stage ? String(stage.index).padStart(2, '0') + ' / 03' : '00 / 03', statusLabel: stage?.message || 'Preparando os sistemas de entrada...', state: status };
}

export function createStartupExperience({ documentRef, slideIntervalMs = 7200, autoRotate = true } = {}) {
  if (!documentRef?.getElementById) throw new TypeError('A experiência inicial precisa de um documento válido.');
  const screen = documentRef.getElementById('loading-screen');
  const slides = Array.from(screen?.querySelectorAll('[data-startup-slide]') || []);
  const indicators = Array.from(screen?.querySelectorAll('[data-startup-slide-select]') || []);
  const progressFill = documentRef.getElementById('loading-progress-fill');
  const progressValue = documentRef.getElementById('loading-progress-value');
  const progressTrack = documentRef.getElementById('loading-progress');
  const statusLabel = documentRef.getElementById('loading-status');
  const stageLabel = documentRef.getElementById('loading-stage-name');
  const stageCounter = documentRef.getElementById('loading-stage-counter');
  const slideEyebrow = documentRef.getElementById('loading-slide-eyebrow');
  const slideTitlePrimary = documentRef.getElementById('loading-slide-title-primary');
  const slideTitleAccent = documentRef.getElementById('loading-slide-title-accent');
  const slideDescription = documentRef.getElementById('loading-slide-description');
  let activeSlide = 0, slideTimer = null;
  function setSlide(index) {
    if (!slides.length) return;
    activeSlide = ((index % slides.length) + slides.length) % slides.length;
    slides.forEach((slide, i) => { const active = i === activeSlide; slide.classList.toggle('is-active', active); slide.setAttribute('aria-hidden', String(!active)); });
    const data = slides[activeSlide]?.dataset || {};
    if (slideEyebrow) slideEyebrow.textContent = data.eyebrow || 'TRANSMISSÃO DE BORDO';
    if (slideTitlePrimary) slideTitlePrimary.textContent = data.titlePrimary || data.titlePrimary || 'Uma galáxia';
    if (slideTitleAccent) slideTitleAccent.textContent = data.titleAccent || 'à sua espera.';
    if (slideDescription) slideDescription.textContent = data.description || 'Explore novos destinos no universo Star Frontier.';
    indicators.forEach((item, i) => { const active = i === activeSlide; item.classList.toggle('is-active', active); item.setAttribute('aria-pressed', String(active)); });
  }
  function stop() { if (slideTimer !== null) { clearInterval(slideTimer); slideTimer = null; } }
  function start() {
    stop(); if (!screen) return;
    screen.dataset.bootState = 'running'; setSlide(0);
    const reduced = documentRef.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
    if (autoRotate && !reduced && slides.length > 1) slideTimer = setInterval(() => setSlide(activeSlide + 1), Math.max(3500, slideIntervalMs));
  }
  function updateProgress(snapshot) {
    const view = getStartupProgressPresentation(snapshot);
    if (screen) screen.dataset.bootState = view.state;
    if (progressFill) progressFill.style.width = view.progress + '%';
    if (progressValue) progressValue.textContent = view.progress + '%';
    if (progressTrack) progressTrack.setAttribute('aria-valuenow', String(view.progress));
    if (statusLabel) statusLabel.textContent = view.statusLabel;
    if (stageLabel) stageLabel.textContent = view.stageLabel;
    if (stageCounter) stageCounter.textContent = view.stageCounter;
    return view;
  }
  indicators.forEach((item, i) => item.addEventListener('click', () => setSlide(i)));
  return Object.freeze({ start, stop, setSlide, updateProgress });
}
