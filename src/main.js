import * as THREE from 'three';
import { createSceneSetup } from './scene/setup.js';
import { createModelContainer, loadModelMesh, loadCustomModelFile } from './scene/model.js';
import { createParticleBurstSystem } from './scene/particles.js';
import { createPostProcessing } from './scene/postprocessing.js';
import { createAudioReactive } from './scene/audioReactive.js';
import { createAnnotationsSystem } from './ui/annotations.js';
import { initTextEditor } from './ui/textEditor.js';

const TURNTABLE_PERIOD_SECONDS = 10;
const TURNTABLE_SPEED = (Math.PI * 2) / TURNTABLE_PERIOD_SECONDS;

const PALETTES = {
  slate: {
    domBg: '#0e121a',
    domFg: '#e6e2d8',
    muted: 'rgba(230, 226, 216, 0.72)',
    border: 'rgba(230, 226, 216, 0.24)',
    panel: 'rgba(14, 18, 26, 0.90)',
    shaderDark: '#0e121a',
    shaderLight: '#e6e2d8',
    particleColor: '#e6e2d8'
  },
  paper: {
    domBg: '#f3f1ec',
    domFg: '#14171f',
    muted: 'rgba(20, 23, 31, 0.68)',
    border: 'rgba(20, 23, 31, 0.22)',
    panel: 'rgba(243, 241, 236, 0.92)',
    shaderDark: '#14171f',
    shaderLight: '#f3f1ec',
    particleColor: '#14171f'
  },
  cobalt: {
    domBg: '#101b39',
    domFg: '#dce3f2',
    muted: 'rgba(220, 227, 242, 0.72)',
    border: 'rgba(220, 227, 242, 0.26)',
    panel: 'rgba(16, 27, 57, 0.90)',
    shaderDark: '#101b39',
    shaderLight: '#dce3f2',
    particleColor: '#dce3f2'
  },
  acid: {
    domBg: '#121417',
    domFg: '#c8e64c',
    muted: 'rgba(200, 230, 76, 0.75)',
    border: 'rgba(200, 230, 76, 0.28)',
    panel: 'rgba(18, 20, 23, 0.90)',
    shaderDark: '#121417',
    shaderLight: '#c8e64c',
    particleColor: '#c8e64c'
  },
  oxblood: {
    domBg: '#1d1114',
    domFg: '#eae0d5',
    muted: 'rgba(234, 224, 213, 0.72)',
    border: 'rgba(234, 224, 213, 0.25)',
    panel: 'rgba(29, 17, 20, 0.90)',
    shaderDark: '#1d1114',
    shaderLight: '#eae0d5',
    particleColor: '#eae0d5'
  }
};

function applyThemeToDOM(palette) {
  const root = document.documentElement.style;
  root.setProperty('--bg-dark', palette.domBg);
  root.setProperty('--fg-light', palette.domFg);
  root.setProperty('--fg-muted', palette.muted);
  root.setProperty('--border-subtle', palette.border);
  root.setProperty('--panel-bg', palette.panel);
}

function setRadioSelection(selector, activeBtn) {
  document.querySelectorAll(selector).forEach((btn) => {
    const isSelected = btn === activeBtn;
    btn.classList.toggle('is-active', isSelected);
    btn.setAttribute('aria-checked', String(isSelected));
  });
}

function showWebGLFallback() {
  const fallback = document.getElementById('webgl-fallback');
  if (fallback) {
    fallback.removeAttribute('hidden');
  }
}

function init() {
  const canvas = document.getElementById('webgl-canvas');
  const fpsElement = document.getElementById('fps-counter');
  const hudStatus = document.getElementById('hud-status');
  const interactionHint = document.getElementById('interaction-hint');
  const cellSizeRow = document.getElementById('cell-size-row');
  const pixelInput = document.getElementById('param-pixel');
  const burstSubsection = document.getElementById('burst-subsection');
  const burstLegend = document.getElementById('burst-legend');
  const burstInputs = [
    document.getElementById('param-burst'),
    document.getElementById('param-radius'),
    document.getElementById('param-recovery'),
    document.getElementById('param-turbulence')
  ];
  const dropOverlay = document.getElementById('drop-overlay');
  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingLabel = document.getElementById('loading-label');
  const loadingBarFill = document.getElementById('loading-bar-fill');
  const modelFileInput = document.getElementById('model-file-input');
  const importModelBtn = document.getElementById('import-model-btn');
  const attractRing = document.getElementById('attract-ring');
  const mobileModePill = document.getElementById('mobile-mode-pill');
  const forceRow = document.getElementById('force-row');
  const shapeRow = document.getElementById('shape-row');
  const tiltEnvBtn = document.getElementById('tilt-env-btn');
  const envPhotoBtn = document.getElementById('env-photo-btn');
  const envPhotoPreview = document.getElementById('env-photo-preview');
  const envCamBtn = document.getElementById('env-cam-btn');
  const envFileInput = document.getElementById('env-file-input');
  const splitSub = document.getElementById('split-sub');
  const splitPosRow = document.getElementById('split-pos-row');
  const splitPosInput = document.getElementById('param-split-pos');
  const splitPosOutput = document.getElementById('val-split-pos');
  const autoScanBtn = document.getElementById('auto-scan-btn');
  const audioMicBtn = document.getElementById('audio-mic-btn');
  const audioFileBtn = document.getElementById('audio-file-btn');
  const audioStopBtn = document.getElementById('audio-stop-btn');
  const audioFileInput = document.getElementById('audio-file-input');
  const audioMeterFill = document.getElementById('audio-meter-fill');
  const annotationsLayer = document.getElementById('annotations-layer');
  const pinCountEl = document.getElementById('pin-count');
  const pinModeBtn = document.getElementById('pin-mode-btn');
  const pinVisibleBtn = document.getElementById('pin-visible-btn');
  const pinClearBtn = document.getElementById('pin-clear-btn');

  function setLoadingState(visible, text = 'LOADING MODEL...', pct = 0) {
    if (!loadingOverlay) return;
    if (visible) {
      loadingOverlay.removeAttribute('hidden');
      if (loadingLabel) loadingLabel.textContent = text;
      if (loadingBarFill) loadingBarFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    } else {
      loadingOverlay.setAttribute('hidden', '');
    }
  }

  let renderer;
  let scene;
  let camera;
  let setLightParams;
  let setEnvironmentPreset;
  let setEnvironmentFromImage;
  let startWebcamEnvironment;
  let stopWebcamEnvironment;
  let updateWebcamEnvironment;
  let isWebcamEnvironmentActive;
  let setEnvironmentRotation;

  try {
    ({
      renderer,
      scene,
      camera,
      setLightParams,
      setEnvironmentPreset,
      setEnvironmentFromImage,
      startWebcamEnvironment,
      stopWebcamEnvironment,
      updateWebcamEnvironment,
      isWebcamEnvironmentActive,
      setEnvironmentRotation
    } = createSceneSetup(canvas));
  } catch (error) {
    console.error('[Visual Effect] WebGL initialization failed:', error);
    showWebGLFallback();
    return;
  }

  const modelContainer = createModelContainer(scene);
  const postProcessing = createPostProcessing(renderer, scene, camera);
  const particleScene = new THREE.Scene();
  const particleOverlayGroup = new THREE.Group();
  particleOverlayGroup.matrixAutoUpdate = false;
  particleScene.add(particleOverlayGroup);
  const audioReactive = createAudioReactive();
  initTextEditor();

  modelContainer.setLook('mirror');

  let particleSystem = null;
  let currentPalette = PALETTES.acid;
  let currentShaderMode = 'dither';
  let splitMode = 'scanY';
  let splitPos = 0.5;
  let autoScanEnabled = true;
  let interactionMode = 'burst';
  let forceMode = 'repel';
  let pinModeEnabled = false;
  let pinsVisible = true;
  let focusTargetRotY = null;
  let focusTargetRotX = null;
  let isHoldingRotate = false;
  let isLongPressAttract = false;
  let longPressTimer = null;
  let pressStartX = 0;
  let pressStartY = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let lastDragX = 0;
  let lastDragY = 0;
  let rotVelX = 0;
  let rotVelY = 0;

  let lightSweepEnabled = true;
  let currentLightAngle = 42;
  let modelOffsetX = 0;
  let modelOffsetY = 0;
  let modelOffsetZ = 0;
  let isPanningModel = false;

  let tiltEnvEnabled = false;
  let baseBeta = null;
  let baseGamma = null;
  let targetEnvRotX = 0;
  let targetEnvRotY = 0;
  let currEnvRotX = 0;
  let currEnvRotY = 0;

  let currentCellSize = 0.6;

  function computeParticleSize(cellSize) {
    const w = window.innerWidth || document.documentElement.clientWidth || 1024;
    const mobileFactor = w <= 640 ? 0.78 : 1.0;
    return Math.pow(Math.max(cellSize, 0.15), 0.72) * 0.52 * mobileFactor;
  }

  let pendingSliderParams = {
    burst: 1.05,
    radius: 0.22,
    recovery: 0.85,
    turbulence: 0.62,
    size: computeParticleSize(0.6),
    forceMode: 'repel',
    shape: 'circle'
  };

  function updateInteractionHint() {
    if (!interactionHint) return;
    const isRaw = currentShaderMode === 'raw';
    if (isRaw) {
      interactionHint.textContent =
        interactionMode === 'rotate'
          ? 'HOLD & DRAG TO ROTATE · PARTICLES OFF'
          : 'RAW 3D — PARTICLES OFF';
    } else {
      interactionHint.textContent =
        interactionMode === 'rotate'
          ? 'HOLD & DRAG MODEL TO ROTATE · RELEASE FOR PARTICLE BURST'
          : 'MOVE CURSOR OR SWIPE MODEL TO DISINTEGRATE';
    }
  }

  function syncSplitControlsState() {
    const isRaw = currentShaderMode === 'raw';
    const isSplitActive = !isRaw && splitMode !== 'off';
    if (splitSub) splitSub.classList.toggle('is-disabled', isRaw);
    if (splitPosRow) splitPosRow.classList.toggle('is-disabled', !isSplitActive);
    if (splitPosInput) splitPosInput.disabled = !isSplitActive;
    postProcessing.setSplitMode(isRaw ? 'off' : splitMode);
  }

  function syncRawModeState() {
    const isRaw = currentShaderMode === 'raw';
    pixelInput.disabled = isRaw;
    cellSizeRow.classList.toggle('is-disabled', isRaw);

    burstSubsection.classList.toggle('is-disabled', isRaw);
    if (forceRow) {
      forceRow.classList.toggle('is-disabled', isRaw);
    }
    if (shapeRow) {
      shapeRow.classList.toggle('is-disabled', isRaw);
    }
    burstInputs.forEach((input) => {
      if (input) input.disabled = isRaw;
    });

    modelContainer.setDissolveEnabled(!isRaw);
    if (particleSystem) {
      particleSystem.setVisible(!isRaw);
    }
    syncSplitControlsState();
    updateInteractionHint();
  }

  let annotations = null;

  function rebuildParticles(mesh) {
    if (particleSystem) {
      particleSystem.dispose();
    }
    if (annotations) {
      annotations.clearAll();
    }
    particleSystem = createParticleBurstSystem(mesh, modelContainer.axisPivot, {
      count: 14000,
      overlayGroup: particleOverlayGroup
    });
    particleSystem.setParams({
      ...pendingSliderParams,
      color: currentPalette.particleColor
    });
    syncRawModeState();
  }

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motionState = {
    turn: !prefersReducedMotion,
    float: !prefersReducedMotion,
    pulse: false
  };
  const motionParams = {
    turnSpeed: 0.7,
    floatSpeed: 1.1,
    floatAmp: 0.08,
    pulseSpeed: 2.4,
    pulseAmp: 0.04
  };
  let floatPhase = 0;
  let pulsePhase = 0;

  const motionTurnSub = document.getElementById('motion-turn-sub');
  const motionFloatSub = document.getElementById('motion-float-sub');
  const motionPulseSub = document.getElementById('motion-pulse-sub');

  function syncMotionButtons() {
    document.querySelectorAll('[data-motion]').forEach((btn) => {
      const mode = btn.dataset.motion;
      const active = Boolean(motionState[mode]);
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (motionTurnSub) motionTurnSub.hidden = !motionState.turn;
    if (motionFloatSub) motionFloatSub.hidden = !motionState.float;
    if (motionPulseSub) motionPulseSub.hidden = !motionState.pulse;
  }
  syncMotionButtons();

  const turnSpeedInput = document.getElementById('param-turn-speed');
  const turnSpeedOut = document.getElementById('val-turn-speed');
  if (turnSpeedInput) {
    turnSpeedInput.addEventListener('input', () => {
      const v = parseFloat(turnSpeedInput.value);
      motionParams.turnSpeed = v;
      if (turnSpeedOut) turnSpeedOut.textContent = `${v.toFixed(1)}x`;
    });
  }

  const floatSpeedInput = document.getElementById('param-float-speed');
  const floatSpeedOut = document.getElementById('val-float-speed');
  if (floatSpeedInput) {
    floatSpeedInput.addEventListener('input', () => {
      const v = parseFloat(floatSpeedInput.value);
      motionParams.floatSpeed = v;
      if (floatSpeedOut) floatSpeedOut.textContent = v.toFixed(1);
    });
  }

  const floatAmpInput = document.getElementById('param-float-amp');
  const floatAmpOut = document.getElementById('val-float-amp');
  if (floatAmpInput) {
    floatAmpInput.addEventListener('input', () => {
      const v = parseFloat(floatAmpInput.value);
      motionParams.floatAmp = v;
      if (floatAmpOut) floatAmpOut.textContent = v.toFixed(2);
    });
  }

  const pulseSpeedInput = document.getElementById('param-pulse-speed');
  const pulseSpeedOut = document.getElementById('val-pulse-speed');
  if (pulseSpeedInput) {
    pulseSpeedInput.addEventListener('input', () => {
      const v = parseFloat(pulseSpeedInput.value);
      motionParams.pulseSpeed = v;
      if (pulseSpeedOut) pulseSpeedOut.textContent = v.toFixed(1);
    });
  }

  const pulseAmpInput = document.getElementById('param-pulse-amp');
  const pulseAmpOut = document.getElementById('val-pulse-amp');
  if (pulseAmpInput) {
    pulseAmpInput.addEventListener('input', () => {
      const v = parseFloat(pulseAmpInput.value);
      motionParams.pulseAmp = v;
      if (pulseAmpOut) pulseAmpOut.textContent = v.toFixed(2);
    });
  }

  // Studio Controls toggle, close & Esc
  const controlsToggle = document.getElementById('controls-toggle');
  const closeControls = document.getElementById('close-controls');
  const resetControls = document.getElementById('reset-controls');
  const studioPanel = document.getElementById('studio-panel');
  const lightSweepBtn = document.getElementById('light-sweep-btn');
  const lightAngleInput = document.getElementById('param-light-angle');
  const lightAngleOutput = document.getElementById('val-light-angle');

  function setPanelOpen(open) {
    if (open) {
      studioPanel.removeAttribute('hidden');
      studioPanel.scrollTop = 0;
      controlsToggle.setAttribute('aria-expanded', 'true');
    } else {
      studioPanel.setAttribute('hidden', '');
      controlsToggle.setAttribute('aria-expanded', 'false');
    }
  }

  controlsToggle.addEventListener('click', () => {
    setPanelOpen(studioPanel.hasAttribute('hidden'));
  });

  closeControls.addEventListener('click', () => {
    setPanelOpen(false);
    controlsToggle.focus();
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !studioPanel.hasAttribute('hidden')) {
      setPanelOpen(false);
      controlsToggle.focus();
    }
  });

  // Custom 3D model import (button + drag-and-drop)
  async function handleImportedFile(file) {
    if (!file) return;
    if (hudStatus) {
      hudStatus.textContent = `IMPORTING ${file.name.toUpperCase()}...`;
    }
    setLoadingState(true, `IMPORTING ${file.name.toUpperCase()}`, 45);
    try {
      const mesh = await loadCustomModelFile(modelContainer, file);
      rebuildParticles(mesh);
      if (hudStatus) {
        hudStatus.textContent = `CUSTOM: ${file.name.toUpperCase()}`;
      }
    } catch (error) {
      console.error('[Visual Effect] Failed to load custom model:', error);
      if (hudStatus) {
        hudStatus.textContent = 'IMPORT FAILED — CHECK FORMAT (.STL/.GLB/.OBJ)';
      }
    } finally {
      setLoadingState(false);
    }
  }

  importModelBtn.addEventListener('click', () => {
    modelFileInput.click();
  });

  modelFileInput.addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    if (file) {
      handleImportedFile(file);
      modelFileInput.value = '';
    }
  });

  let dragDepth = 0;
  window.addEventListener('dragenter', (event) => {
    event.preventDefault();
    dragDepth += 1;
    dropOverlay.removeAttribute('hidden');
  });

  window.addEventListener('dragover', (event) => {
    event.preventDefault();
  });

  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      dropOverlay.setAttribute('hidden', '');
    }
  });

  window.addEventListener('drop', (event) => {
    event.preventDefault();
    dragDepth = 0;
    dropOverlay.setAttribute('hidden', '');
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      handleImportedFile(file);
    }
  });

  // Preset model switching (Grace / KanYe)
  document.querySelectorAll('[data-model]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      setRadioSelection('[data-model]', btn);
      const modelKey = btn.dataset.model;
      if (hudStatus) {
        hudStatus.textContent = `LOADING ${modelKey.toUpperCase()}...`;
      }
      setLoadingState(true, `LOADING ${modelKey.toUpperCase()} 0%`, 0);
      const mesh = await loadModelMesh(modelContainer, modelKey, (pct, phase) => {
        const label =
          phase === 'parsing'
            ? `PARSING ${modelKey.toUpperCase()}...`
            : `LOADING ${modelKey.toUpperCase()} ${pct}%`;
        if (hudStatus) hudStatus.textContent = label;
        setLoadingState(true, label, pct);
      });
      rebuildParticles(mesh);
      setLoadingState(false);
      if (hudStatus) {
        hudStatus.textContent = '0.002s / NEURAL RESPONSE';
      }
    });
  });

  // Interaction mode switching (synced between Studio Controls & Mobile HUD pill)
  function setInteractionMode(mode) {
    interactionMode = mode === 'rotate' ? 'rotate' : 'burst';
    const targetBtn = document.querySelector(`[data-interact="${interactionMode}"]`);
    if (targetBtn) setRadioSelection('[data-interact]', targetBtn);
    isHoldingRotate = false;
    cancelLongPressAttract(false);
    if (burstLegend) {
      burstLegend.textContent =
        interactionMode === 'rotate' ? 'RELEASE BURST' : 'HOVER BURST';
    }
    if (mobileModePill) {
      const isRot = interactionMode === 'rotate';
      mobileModePill.classList.toggle('is-rotate', isRot);
      mobileModePill.textContent = isRot ? 'Burst ⇄ ● Rotate' : '● Burst ⇄ Rotate';
    }
    if (interactionHint) {
      interactionHint.classList.remove('is-faded');
    }
    updateInteractionHint();
  }

  document.querySelectorAll('[data-interact]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setInteractionMode(btn.dataset.interact);
    });
  });

  if (mobileModePill) {
    mobileModePill.addEventListener('click', () => {
      setInteractionMode(interactionMode === 'rotate' ? 'burst' : 'rotate');
      if (navigator.vibrate) navigator.vibrate(10);
    });
  }

  // Particle Force mode (Repel vs Attract)
  document.querySelectorAll('[data-force]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setRadioSelection('[data-force]', btn);
      forceMode = btn.dataset.force === 'attract' ? 'attract' : 'repel';
      pendingSliderParams.forceMode = forceMode;
      if (particleSystem) {
        particleSystem.setForceMode(forceMode);
      }
    });
  });

  document.querySelectorAll('[data-shape]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setRadioSelection('[data-shape]', btn);
      const shape = btn.dataset.shape === 'square' ? 'square' : 'circle';
      pendingSliderParams.shape = shape;
      if (particleSystem) {
        particleSystem.setParams({ shape });
      }
    });
  });

  // Environment Reflection Map presets + Mobile Photo upload + Tilt Env gyroscope
  function setActiveEnvOrb(activeEl) {
    document.querySelectorAll('.env-orb-btn').forEach((el) => {
      const isSelected = el === activeEl;
      el.classList.toggle('is-active', isSelected);
      if (el !== envCamBtn || !isSelected) {
        el.classList.remove('is-live');
      }
      if (el.getAttribute('role') === 'radio') {
        el.setAttribute('aria-checked', String(isSelected));
      }
    });
  }

  document.querySelectorAll('[data-env]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setActiveEnvOrb(btn);
      setEnvironmentPreset(btn.dataset.env);
    });
  });

  let customEnvPreviewUrl = null;
  if (envPhotoBtn && envFileInput) {
    envPhotoBtn.addEventListener('click', () => {
      envFileInput.click();
    });

    envFileInput.addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        await setEnvironmentFromImage(file);
        setActiveEnvOrb(envPhotoBtn);
        if (envPhotoPreview) {
          if (customEnvPreviewUrl) URL.revokeObjectURL(customEnvPreviewUrl);
          customEnvPreviewUrl = URL.createObjectURL(file);
          envPhotoPreview.style.backgroundImage = `url(${customEnvPreviewUrl})`;
          envPhotoPreview.textContent = '';
        }
        if (hudStatus) hudStatus.textContent = 'CUSTOM ENV REFLECTION APPLIED';
      } catch (err) {
        console.error('[Visual Effect] Failed to load custom environment image:', err);
      } finally {
        envFileInput.value = '';
      }
    });
  }

  // #2 Live Webcam Reflection Environment
  if (envCamBtn) {
    envCamBtn.addEventListener('click', async () => {
      if (isWebcamEnvironmentActive()) {
        stopWebcamEnvironment();
        setEnvironmentPreset('studio');
        setActiveEnvOrb(document.querySelector('[data-env="studio"]'));
        if (hudStatus) hudStatus.textContent = 'STUDIO ENV RESTORED';
        return;
      }
      try {
        await startWebcamEnvironment();
        setActiveEnvOrb(envCamBtn);
        envCamBtn.classList.add('is-live');
        if (hudStatus) hudStatus.textContent = 'LIVE CAMERA REFLECTION ACTIVE';
      } catch (err) {
        console.error('[Visual Effect] Webcam reflection error:', err);
        if (hudStatus) hudStatus.textContent = 'CAMERA PERMISSION DENIED OR UNAVAILABLE';
      }
    });
  }

  // #4 Dual-Shader Split / Scanline Reveal
  function setAutoScan(enabled) {
    autoScanEnabled = Boolean(enabled);
    if (autoScanBtn) {
      autoScanBtn.classList.toggle('is-active', autoScanEnabled);
      autoScanBtn.setAttribute('aria-pressed', String(autoScanEnabled));
    }
    if (autoScanEnabled && splitMode === 'off') {
      splitMode = 'scanY';
      const scanBtn = document.querySelector('[data-split="scanY"]');
      if (scanBtn) setRadioSelection('[data-split]', scanBtn);
      syncSplitControlsState();
    }
  }

  document.querySelectorAll('[data-split]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setRadioSelection('[data-split]', btn);
      splitMode = btn.dataset.split || 'off';
      if (splitMode === 'off' && autoScanEnabled) {
        setAutoScan(false);
      }
      syncSplitControlsState();
    });
  });

  if (autoScanBtn) {
    autoScanBtn.addEventListener('click', () => {
      setAutoScan(!autoScanEnabled);
    });
  }

  if (splitPosInput) {
    splitPosInput.addEventListener('input', () => {
      if (autoScanEnabled) setAutoScan(false);
      const pct = parseFloat(splitPosInput.value);
      splitPos = pct / 100;
      if (splitPosOutput) splitPosOutput.textContent = `${Math.round(pct)}%`;
      postProcessing.setSplitPos(splitPos);
    });
  }

  // #1 Audio-Reactive Controls (Mic & Audio File)
  function syncAudioUi() {
    const mode = audioReactive.getMode();
    if (audioMicBtn) {
      const micOn = mode === 'mic';
      audioMicBtn.classList.toggle('is-active', micOn);
      audioMicBtn.setAttribute('aria-pressed', String(micOn));
    }
    if (audioFileBtn) {
      const fileOn = mode === 'file';
      audioFileBtn.classList.toggle('is-active', fileOn);
      audioFileBtn.textContent = fileOn
        ? audioReactive.isActive()
          ? 'Pause Audio'
          : 'Resume Audio'
        : 'Audio File';
    }
    if (audioStopBtn) {
      audioStopBtn.hidden = mode === 'off';
    }
  }

  if (audioMicBtn) {
    audioMicBtn.addEventListener('click', async () => {
      if (audioReactive.getMode() === 'mic') {
        audioReactive.stop();
        syncAudioUi();
        if (hudStatus) hudStatus.textContent = 'AUDIO REACTIVE OFF';
        return;
      }
      try {
        await audioReactive.startMic();
        syncAudioUi();
        if (hudStatus) hudStatus.textContent = 'AUDIO REACTIVE — LIVE MIC';
      } catch (err) {
        console.error('[Visual Effect] Mic error:', err);
        if (hudStatus) hudStatus.textContent = 'MIC PERMISSION DENIED OR UNAVAILABLE';
      }
    });
  }

  if (audioFileBtn && audioFileInput) {
    audioFileBtn.addEventListener('click', () => {
      if (audioReactive.getMode() === 'file') {
        audioReactive.toggleFilePlayback();
        syncAudioUi();
        return;
      }
      audioFileInput.click();
    });

    audioFileInput.addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        await audioReactive.startFile(file);
        syncAudioUi();
        if (hudStatus) hudStatus.textContent = `AUDIO: ${file.name.toUpperCase()}`;
      } catch (err) {
        console.error('[Visual Effect] Audio file error:', err);
        if (hudStatus) hudStatus.textContent = 'AUDIO PLAYBACK FAILED';
      } finally {
        audioFileInput.value = '';
      }
    });
  }

  if (audioStopBtn) {
    audioStopBtn.addEventListener('click', () => {
      audioReactive.stop();
      syncAudioUi();
      if (audioMeterFill) audioMeterFill.style.width = '0%';
      if (hudStatus) hudStatus.textContent = 'AUDIO REACTIVE OFF';
    });
  }

  const audioSensInput = document.getElementById('param-audio-sens');
  const audioSensOut = document.getElementById('val-audio-sens');
  if (audioSensInput) {
    audioSensInput.addEventListener('input', () => {
      const v = parseFloat(audioSensInput.value);
      if (audioSensOut) audioSensOut.textContent = v.toFixed(1);
      audioReactive.setSensitivity(v);
    });
  }

  // #3 3D Surface Annotations
  function setPinMode(enabled) {
    pinModeEnabled = Boolean(enabled);
    document.body.classList.toggle('is-pin-mode', pinModeEnabled);
    if (pinModeBtn) {
      pinModeBtn.classList.toggle('is-active', pinModeEnabled);
      pinModeBtn.setAttribute('aria-pressed', String(pinModeEnabled));
    }
    if (pinModeEnabled && hudStatus) {
      hudStatus.textContent = 'PIN MODE — CLICK MODEL SURFACE TO ANNOTATE';
    }
  }

  annotations = createAnnotationsSystem({
    layerEl: annotationsLayer,
    camera,
    modelContainer,
    onFocusRequest: (localPos, localNormal) => {
      const dir = localNormal.clone().add(localPos.clone().multiplyScalar(0.35)).normalize();
      focusTargetRotY = -Math.atan2(dir.x, dir.z);
      focusTargetRotX = THREE.MathUtils.clamp(
        Math.asin(THREE.MathUtils.clamp(dir.y, -0.8, 0.8)),
        -0.75,
        0.75
      );
    },
    onCountChange: (count) => {
      if (pinCountEl) pinCountEl.textContent = `(${count})`;
    }
  });

  if (pinModeBtn) {
    pinModeBtn.addEventListener('click', () => {
      setPinMode(!pinModeEnabled);
    });
  }

  if (pinVisibleBtn) {
    pinVisibleBtn.addEventListener('click', () => {
      pinsVisible = !pinsVisible;
      pinVisibleBtn.classList.toggle('is-active', pinsVisible);
      pinVisibleBtn.setAttribute('aria-pressed', String(pinsVisible));
      annotations.setVisible(pinsVisible);
    });
  }

  if (pinClearBtn) {
    pinClearBtn.addEventListener('click', () => {
      annotations.clearAll();
    });
  }

  function handleDeviceOrientation(event) {
    if (event.beta === null || event.gamma === null) return;
    if (baseBeta === null || baseGamma === null) {
      baseBeta = event.beta;
      baseGamma = event.gamma;
    }
    const dBeta = THREE.MathUtils.clamp(event.beta - baseBeta, -45, 45);
    const dGamma = THREE.MathUtils.clamp(event.gamma - baseGamma, -45, 45);
    targetEnvRotX = THREE.MathUtils.degToRad(dBeta * 0.9);
    targetEnvRotY = THREE.MathUtils.degToRad(dGamma * 1.1);
  }

  function setTiltEnv(enabled) {
    tiltEnvEnabled = enabled;
    if (tiltEnvBtn) {
      tiltEnvBtn.classList.toggle('is-active', enabled);
      tiltEnvBtn.setAttribute('aria-pressed', String(enabled));
    }
    if (enabled) {
      baseBeta = null;
      baseGamma = null;
      window.addEventListener('deviceorientation', handleDeviceOrientation);
    } else {
      window.removeEventListener('deviceorientation', handleDeviceOrientation);
      targetEnvRotX = 0;
      targetEnvRotY = 0;
    }
  }

  if (tiltEnvBtn) {
    tiltEnvBtn.addEventListener('click', async () => {
      if (tiltEnvEnabled) {
        setTiltEnv(false);
        return;
      }
      if (typeof DeviceOrientationEvent === 'undefined') {
        if (hudStatus) hudStatus.textContent = 'GYROSCOPE UNAVAILABLE ON THIS DEVICE';
        return;
      }
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        try {
          const perm = await DeviceOrientationEvent.requestPermission();
          if (perm !== 'granted') {
            if (hudStatus) hudStatus.textContent = 'MOTION PERMISSION DENIED';
            return;
          }
        } catch {
          if (hudStatus) hudStatus.textContent = 'MOTION PERMISSION DENIED';
          return;
        }
      }
      setTiltEnv(true);
    });
  }

  function applyPalette(palette) {
    currentPalette = palette;
    applyThemeToDOM(palette);
    const isLightBg = palette === PALETTES.paper;
    postProcessing.setPalette(palette.shaderDark, palette.shaderLight, isLightBg);
    if (particleSystem) {
      particleSystem.setParams({ color: palette.particleColor });
    }
  }
  applyPalette(PALETTES.acid);

  document.querySelectorAll('[data-palette]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setRadioSelection('[data-palette]', btn);
      applyPalette(PALETTES[btn.dataset.palette] ?? PALETTES.slate);
    });
  });

  document.querySelectorAll('[data-look]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setRadioSelection('[data-look]', btn);
      modelContainer.setLook(btn.dataset.look);
    });
  });

  document.querySelectorAll('[data-shader]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setRadioSelection('[data-shader]', btn);
      currentShaderMode = btn.dataset.shader;
      postProcessing.setShaderMode(currentShaderMode);
      syncRawModeState();
    });
  });

  // Lighting controls
  function setAutoSweep(enabled) {
    lightSweepEnabled = enabled;
    lightSweepBtn.classList.toggle('is-active', enabled);
    lightSweepBtn.setAttribute('aria-pressed', String(enabled));
  }

  lightSweepBtn.addEventListener('click', () => {
    setAutoSweep(!lightSweepEnabled);
  });

  lightAngleInput.addEventListener('input', () => {
    if (lightSweepEnabled) {
      setAutoSweep(false);
    }
    currentLightAngle = parseFloat(lightAngleInput.value);
    lightAngleOutput.textContent = `${Math.round(currentLightAngle)}°`;
    setLightParams({ angle: currentLightAngle });
  });

  const lightElevInput = document.getElementById('param-light-elev');
  const lightElevOutput = document.getElementById('val-light-elev');
  lightElevInput.addEventListener('input', () => {
    const val = parseFloat(lightElevInput.value);
    lightElevOutput.textContent = val.toFixed(1);
    setLightParams({ elevation: val });
  });

  const lightIntInput = document.getElementById('param-light-intensity');
  const lightIntOutput = document.getElementById('val-light-intensity');
  lightIntInput.addEventListener('input', () => {
    const val = parseFloat(lightIntInput.value);
    lightIntOutput.textContent = val.toFixed(1);
    setLightParams({ intensity: val });
  });

  document.querySelectorAll('[data-motion]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.motion;
      motionState[mode] = !motionState[mode];
      syncMotionButtons();
    });
  });

  document.querySelectorAll('[data-axis]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setRadioSelection('[data-axis]', btn);
      modelContainer.setUpAxis(btn.dataset.axis);
    });
  });

  const bindSlider = (inputId, outputId, decimals, onChange) => {
    const input = document.getElementById(inputId);
    const output = document.getElementById(outputId);
    input.addEventListener('input', () => {
      const val = parseFloat(input.value);
      output.textContent = val.toFixed(decimals);
      onChange(val);
    });
  };

  bindSlider('param-burst', 'val-burst', 2, (v) => {
    pendingSliderParams.burst = v;
    if (particleSystem) particleSystem.setParams({ burst: v });
  });
  bindSlider('param-radius', 'val-radius', 2, (v) => {
    pendingSliderParams.radius = v;
    if (particleSystem) particleSystem.setParams({ radius: v });
  });
  bindSlider('param-recovery', 'val-recovery', 2, (v) => {
    pendingSliderParams.recovery = v;
    if (particleSystem) particleSystem.setParams({ recovery: v });
  });
  bindSlider('param-turbulence', 'val-turbulence', 2, (v) => {
    pendingSliderParams.turbulence = v;
    if (particleSystem) particleSystem.setParams({ turbulence: v });
  });
  bindSlider('param-pixel', 'val-pixel', 2, (v) => {
    currentCellSize = v;
    postProcessing.setPixelSize(v);
    const pSize = computeParticleSize(v);
    pendingSliderParams.size = pSize;
    if (particleSystem) particleSystem.setParams({ size: pSize });
  });

  const posXInput = document.getElementById('param-pos-x');
  const posYInput = document.getElementById('param-pos-y');
  const posZInput = document.getElementById('param-pos-z');
  const posXOut = document.getElementById('val-pos-x');
  const posYOut = document.getElementById('val-pos-y');
  const posZOut = document.getElementById('val-pos-z');
  const resetPosBtn = document.getElementById('reset-pos-btn');

  function setModelPosition(x, y, z) {
    modelOffsetX = THREE.MathUtils.clamp(x, -2.2, 2.2);
    modelOffsetY = THREE.MathUtils.clamp(y, -1.6, 1.6);
    modelOffsetZ = THREE.MathUtils.clamp(z, -2.5, 2.0);
    if (posXInput) posXInput.value = String(modelOffsetX);
    if (posYInput) posYInput.value = String(modelOffsetY);
    if (posZInput) posZInput.value = String(modelOffsetZ);
    if (posXOut) posXOut.textContent = modelOffsetX.toFixed(2);
    if (posYOut) posYOut.textContent = modelOffsetY.toFixed(2);
    if (posZOut) posZOut.textContent = modelOffsetZ.toFixed(2);
  }

  bindSlider('param-pos-x', 'val-pos-x', 2, (v) => {
    modelOffsetX = v;
  });
  bindSlider('param-pos-y', 'val-pos-y', 2, (v) => {
    modelOffsetY = v;
  });
  bindSlider('param-pos-z', 'val-pos-z', 2, (v) => {
    modelOffsetZ = v;
  });

  if (resetPosBtn) {
    resetPosBtn.addEventListener('click', () => {
      setModelPosition(0, 0, 0);
    });
  }

  resetControls.addEventListener('click', () => {
    setInteractionMode('burst');
    setRadioSelection('[data-force]', document.querySelector('[data-force="repel"]'));
    setRadioSelection('[data-shape]', document.querySelector('[data-shape="circle"]'));
    setRadioSelection('[data-palette]', document.querySelector('[data-palette="acid"]'));
    setRadioSelection('[data-look]', document.querySelector('[data-look="mirror"]'));
    setRadioSelection('[data-shader]', document.querySelector('[data-shader="dither"]'));
    setRadioSelection('[data-split]', document.querySelector('[data-split="scanY"]'));
    setRadioSelection('[data-axis]', document.querySelector('[data-axis="y"]'));

    forceMode = 'repel';
    splitMode = 'scanY';
    splitPos = 0.5;
    setAutoScan(true);
    if (splitPosInput) splitPosInput.value = '50';
    if (splitPosOutput) splitPosOutput.textContent = '50%';
    postProcessing.setSplitPos(0.5);

    audioReactive.stop();
    syncAudioUi();
    if (audioMeterFill) audioMeterFill.style.width = '0%';
    if (audioSensInput) audioSensInput.value = '1.0';
    if (audioSensOut) audioSensOut.textContent = '1.0';
    audioReactive.setSensitivity(1.0);

    setPinMode(false);
    focusTargetRotX = null;
    focusTargetRotY = null;

    rotVelX = 0;
    rotVelY = 0;
    modelContainer.group.rotation.set(0, 0, 0);
    setModelPosition(0, 0, 0);

    applyPalette(PALETTES.acid);

    modelContainer.setLook('mirror');
    setEnvironmentPreset('studio');
    setActiveEnvOrb(document.querySelector('[data-env="studio"]'));
    setTiltEnv(false);
    modelContainer.setUpAxis('y');
    currentShaderMode = 'dither';
    postProcessing.setShaderMode('dither');
    postProcessing.setPixelSize(0.6);
    syncRawModeState();

    setAutoSweep(true);
    currentLightAngle = 42;
    lightAngleInput.value = '42';
    lightAngleOutput.textContent = '42°';
    lightElevInput.value = '3.6';
    lightElevOutput.textContent = '3.6';
    lightIntInput.value = '3.2';
    lightIntOutput.textContent = '3.2';
    setLightParams({ angle: 42, elevation: 3.6, intensity: 3.2 });

    motionState.turn = !prefersReducedMotion;
    motionState.float = !prefersReducedMotion;
    motionState.pulse = false;
    motionParams.turnSpeed = 0.7;
    motionParams.floatSpeed = 1.1;
    motionParams.floatAmp = 0.08;
    motionParams.pulseSpeed = 2.4;
    motionParams.pulseAmp = 0.04;
    floatPhase = 0;
    pulsePhase = 0;
    if (turnSpeedInput) turnSpeedInput.value = '0.7';
    if (turnSpeedOut) turnSpeedOut.textContent = '0.7x';
    if (floatSpeedInput) floatSpeedInput.value = '1.1';
    if (floatSpeedOut) floatSpeedOut.textContent = '1.1';
    if (floatAmpInput) floatAmpInput.value = '0.08';
    if (floatAmpOut) floatAmpOut.textContent = '0.08';
    if (pulseSpeedInput) pulseSpeedInput.value = '2.4';
    if (pulseSpeedOut) pulseSpeedOut.textContent = '2.4';
    if (pulseAmpInput) pulseAmpInput.value = '0.04';
    if (pulseAmpOut) pulseAmpOut.textContent = '0.04';
    syncMotionButtons();

    const defaults = [
      ['param-burst', 'val-burst', 1.05, 2],
      ['param-radius', 'val-radius', 0.22, 2],
      ['param-recovery', 'val-recovery', 0.85, 2],
      ['param-turbulence', 'val-turbulence', 0.62, 2],
      ['param-pixel', 'val-pixel', 0.6, 2]
    ];
    defaults.forEach(([inId, outId, val, dec]) => {
      document.getElementById(inId).value = String(val);
      document.getElementById(outId).textContent = val.toFixed(dec);
    });

    currentCellSize = 0.6;
    pendingSliderParams = {
      burst: 1.05,
      radius: 0.22,
      recovery: 0.85,
      turbulence: 0.62,
      size: computeParticleSize(0.6),
      forceMode: 'repel',
      shape: 'circle'
    };
    if (particleSystem) {
      particleSystem.setParams({ ...pendingSliderParams, color: currentPalette.particleColor });
    }
  });

  // Pointer & keyboard interaction
  function triggerHintFade() {
    if (interactionHint && !interactionHint.classList.contains('is-faded')) {
      interactionHint.classList.add('is-faded');
    }
  }

  function showAttractRing(x, y) {
    if (!attractRing) return;
    attractRing.style.left = `${x}px`;
    attractRing.style.top = `${y}px`;
    attractRing.removeAttribute('hidden');
  }

  function hideAttractRing() {
    if (attractRing) attractRing.setAttribute('hidden', '');
  }

  function cancelLongPressAttract(triggerBurst = false) {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
    if (isLongPressAttract) {
      isLongPressAttract = false;
      hideAttractRing();
      if (particleSystem) {
        particleSystem.setTemporaryAttract(false);
        if (triggerBurst && currentShaderMode !== 'raw') {
          particleSystem.triggerSupernova(lastPointerX, lastPointerY, 1.35);
          if (navigator.vibrate) navigator.vibrate(15);
        }
      }
    }
  }

  let isCanvasPointerDown = false;

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const dz = -event.deltaY * 0.0022;
      setModelPosition(modelOffsetX, modelOffsetY, modelOffsetZ + dz);
    },
    { passive: false }
  );

  canvas.addEventListener('pointerdown', (event) => {
    focusTargetRotX = null;
    focusTargetRotY = null;

    if (pinModeEnabled && !event.shiftKey && event.button !== 2) {
      const placed = annotations.tryAddPinFromClient(event.clientX, event.clientY);
      if (placed && hudStatus) {
        hudStatus.textContent = 'PIN ADDED — CLICK CARD TO EDIT';
      }
      return;
    }

    if (annotations) {
      annotations.setActivePin(null);
    }

    isCanvasPointerDown = true;
    triggerHintFade();
    pressStartX = event.clientX;
    pressStartY = event.clientY;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;

    if (event.shiftKey || event.button === 2) {
      isPanningModel = true;
      lastDragX = event.clientX;
      lastDragY = event.clientY;
      if (particleSystem) particleSystem.releasePointer();
      return;
    }

    if (interactionMode === 'rotate') {
      isHoldingRotate = true;
      lastDragX = event.clientX;
      lastDragY = event.clientY;
      if (particleSystem) particleSystem.releasePointer();
      return;
    }

    if (particleSystem && currentShaderMode !== 'raw') {
      particleSystem.updatePointerFromClient(event.clientX, event.clientY);
      if (forceMode === 'attract') {
        showAttractRing(event.clientX, event.clientY);
      }
      if (longPressTimer) clearTimeout(longPressTimer);
      longPressTimer = window.setTimeout(() => {
        longPressTimer = null;
        if (!isCanvasPointerDown || interactionMode !== 'burst' || currentShaderMode === 'raw' || !particleSystem) {
          return;
        }
        isLongPressAttract = true;
        particleSystem.setTemporaryAttract(true);
        particleSystem.updatePointerFromClient(lastPointerX, lastPointerY);
        showAttractRing(lastPointerX, lastPointerY);
        if (navigator.vibrate) navigator.vibrate(12);
      }, 350);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;

    if (isPanningModel) {
      const dx = event.clientX - lastDragX;
      const dy = event.clientY - lastDragY;
      lastDragX = event.clientX;
      lastDragY = event.clientY;
      const scale = 3.2 / Math.max(window.innerHeight || 600, 300);
      setModelPosition(modelOffsetX + dx * scale, modelOffsetY - dy * scale, modelOffsetZ);
      return;
    }

    if (interactionMode === 'rotate' && isHoldingRotate) {
      const dx = event.clientX - lastDragX;
      const dy = event.clientY - lastDragY;
      lastDragX = event.clientX;
      lastDragY = event.clientY;

      rotVelY = dx * 0.008;
      rotVelX = dy * 0.008;
      modelContainer.group.rotation.y += rotVelY;
      modelContainer.group.rotation.x = THREE.MathUtils.clamp(
        modelContainer.group.rotation.x + rotVelX,
        -Math.PI * 0.45,
        Math.PI * 0.45
      );
      return;
    }

    if (longPressTimer && Math.hypot(event.clientX - pressStartX, event.clientY - pressStartY) > 12) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }

    if (!particleSystem || currentShaderMode === 'raw') return;
    triggerHintFade();
    particleSystem.updatePointerFromClient(event.clientX, event.clientY);
    if (isLongPressAttract || (forceMode === 'attract' && isCanvasPointerDown)) {
      showAttractRing(event.clientX, event.clientY);
    }
  });

  function handlePointerRelease(event) {
    if (isPanningModel) {
      isPanningModel = false;
      isCanvasPointerDown = false;
      return;
    }
    if (!isCanvasPointerDown && !isHoldingRotate && !isLongPressAttract) return;
    isCanvasPointerDown = false;

    if (event && event.clientX !== undefined) {
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
    }

    if (interactionMode === 'rotate' && isHoldingRotate) {
      isHoldingRotate = false;
      if (particleSystem && currentShaderMode !== 'raw' && event.clientX !== undefined) {
        particleSystem.triggerSupernova(event.clientX, event.clientY, 1.1);
      }
      return;
    }

    const wasAttract = isLongPressAttract;
    cancelLongPressAttract(true);
    hideAttractRing();
    if (particleSystem) {
      if (!wasAttract && forceMode === 'attract' && currentShaderMode !== 'raw') {
        particleSystem.triggerSupernova(lastPointerX, lastPointerY, 1.15);
      }
      particleSystem.releasePointer();
    }
  }

  window.addEventListener('pointerup', handlePointerRelease);
  window.addEventListener('pointercancel', handlePointerRelease);

  canvas.addEventListener('pointerleave', () => {
    if (!isHoldingRotate && !isPanningModel) {
      isCanvasPointerDown = false;
      cancelLongPressAttract(false);
      hideAttractRing();
      if (particleSystem) particleSystem.releasePointer();
    }
  });

  canvas.addEventListener('keydown', (event) => {
    if (!particleSystem || currentShaderMode === 'raw') return;
    if (event.code === 'Space' || event.code === 'Enter') {
      event.preventDefault();
      triggerHintFade();
      particleSystem.updatePointerFromClient(window.innerWidth * 0.5, window.innerHeight * 0.5);
      window.setTimeout(() => particleSystem.releasePointer(), 220);
    }
  });

  // Lock iOS Safari pinch-zoom & accidental long-press page text selection
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
    document.addEventListener(
      evt,
      (event) => {
        event.preventDefault();
      },
      { passive: false }
    );
  });

  document.addEventListener('selectstart', (event) => {
    const target = event.target;
    const el = target instanceof Element ? target : target?.parentElement;
    if (el && (el.isContentEditable || el.closest('[contenteditable="true"], input, textarea'))) {
      return;
    }
    event.preventDefault();
  });

  canvas.addEventListener(
    'touchstart',
    (event) => {
      if (!pinModeEnabled) {
        event.preventDefault();
      }
    },
    { passive: false }
  );

  function handleResize() {
    const width = window.innerWidth || document.documentElement.clientWidth;
    const height = window.innerHeight || document.documentElement.clientHeight;
    if (width <= 0 || height <= 0) return;

    const aspect = width / height;
    camera.aspect = aspect;
    // Pull camera back on tall portrait screens (e.g. iPhone 17 Pro Max 440x956) so sculpture frames cleanly above bottom copy
    if (aspect < 0.8) {
      const portraitZoom = Math.min(1.52, Math.max(1.08, 0.72 / aspect));
      camera.position.z = 4.4 * portraitZoom;
      camera.position.y = -0.22;
    } else {
      camera.position.z = 4.4;
      camera.position.y = 0.15;
    }
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);

    const pSize = computeParticleSize(currentCellSize);
    pendingSliderParams.size = pSize;
    if (particleSystem) {
      particleSystem.resize(width, height);
      particleSystem.setParams({ size: pSize });
    }
    postProcessing.resize(width, height);
  }

  window.addEventListener('resize', handleResize);
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => handleResize());
    ro.observe(document.documentElement);
  }
  handleResize();

  // Start render loop immediately
  let lastNow = performance.now();
  let elapsed = 0;
  let frameCount = 0;
  let fpsTimer = 0;

  function animate() {
    requestAnimationFrame(animate);

    const now = performance.now();
    const realDelta = (now - lastNow) / 1000;
    lastNow = now;
    const clampedDelta = Math.min(realDelta, 0.05);
    elapsed += clampedDelta;

    updateWebcamEnvironment(now);

    const audio = audioReactive.update(now);
    if (audioMeterFill) {
      audioMeterFill.style.width = `${Math.round(audio.level * 100)}%`;
    }

    if (focusTargetRotY !== null && focusTargetRotX !== null) {
      const lerp = 1 - Math.exp(-6.5 * clampedDelta);
      const diffY = Math.atan2(
        Math.sin(focusTargetRotY - modelContainer.group.rotation.y),
        Math.cos(focusTargetRotY - modelContainer.group.rotation.y)
      );
      modelContainer.group.rotation.y += diffY * lerp;
      modelContainer.group.rotation.x += (focusTargetRotX - modelContainer.group.rotation.x) * lerp;
      if (
        Math.abs(diffY) < 0.005 &&
        Math.abs(focusTargetRotX - modelContainer.group.rotation.x) < 0.005
      ) {
        focusTargetRotY = null;
        focusTargetRotX = null;
      }
    } else if (motionState.turn && !isHoldingRotate && !(annotations && annotations.hasOpenPin())) {
      modelContainer.group.rotation.y -= TURNTABLE_SPEED * motionParams.turnSpeed * clampedDelta;
    }

    if (!isHoldingRotate && (Math.abs(rotVelX) > 0.0001 || Math.abs(rotVelY) > 0.0001)) {
      modelContainer.group.rotation.y += rotVelY;
      modelContainer.group.rotation.x = THREE.MathUtils.clamp(
        modelContainer.group.rotation.x + rotVelX,
        -Math.PI * 0.45,
        Math.PI * 0.45
      );
      const damping = Math.exp(-7.0 * clampedDelta);
      rotVelX *= damping;
      rotVelY *= damping;
    }

    if (lightSweepEnabled || (audio.active && audio.high > 0.08)) {
      const speed = (lightSweepEnabled ? 36 : 0) + (audio.active ? audio.high * 95 : 0);
      currentLightAngle = (currentLightAngle + clampedDelta * speed) % 360;
      lightAngleInput.value = String(Math.round(currentLightAngle));
      lightAngleOutput.textContent = `${Math.round(currentLightAngle)}°`;
      setLightParams({ angle: currentLightAngle });
    }

    if (autoScanEnabled && splitMode !== 'off' && currentShaderMode !== 'raw') {
      splitPos = 0.5 + Math.sin(elapsed * 1.15) * 0.42;
      postProcessing.setSplitPos(splitPos);
      if (splitPosInput) splitPosInput.value = String(Math.round(splitPos * 100));
      if (splitPosOutput) splitPosOutput.textContent = `${Math.round(splitPos * 100)}%`;
    }

    if (motionState.float) {
      floatPhase += clampedDelta * motionParams.floatSpeed;
    }
    if (motionState.pulse) {
      pulsePhase += clampedDelta * motionParams.pulseSpeed;
    }

    modelContainer.group.position.set(
      modelOffsetX,
      modelOffsetY + (motionState.float ? Math.sin(floatPhase) * motionParams.floatAmp : 0),
      modelOffsetZ
    );

    const basePulse = motionState.pulse ? Math.sin(pulsePhase) * motionParams.pulseAmp : 0;
    const audioPulse = audio.active ? audio.bass * 0.14 : 0;
    modelContainer.group.scale.setScalar(1.0 + basePulse + audioPulse);

    if (
      Math.abs(targetEnvRotX - currEnvRotX) > 0.0005 ||
      Math.abs(targetEnvRotY - currEnvRotY) > 0.0005
    ) {
      const envLerp = 1 - Math.exp(-8.0 * clampedDelta);
      currEnvRotX += (targetEnvRotX - currEnvRotX) * envLerp;
      currEnvRotY += (targetEnvRotY - currEnvRotY) * envLerp;
      setEnvironmentRotation(currEnvRotX, currEnvRotY);
    }

    if (particleSystem) {
      if (audio.beat && currentShaderMode !== 'raw') {
        const cx = (window.innerWidth || 600) * (0.42 + Math.random() * 0.16);
        const cy = (window.innerHeight || 600) * (0.42 + Math.random() * 0.16);
        particleSystem.triggerSupernova(cx, cy, 0.55 + audio.bass * 0.65);
      }
      particleSystem.update(elapsed, clampedDelta, camera);
      modelContainer.syncDissolveFromParticles(particleSystem);
    }
    postProcessing.render();
    if (particleSystem && currentShaderMode !== 'raw') {
      const prevAutoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(particleScene, camera);
      renderer.autoClear = prevAutoClear;
    }
    if (annotations) {
      annotations.update();
    }

    frameCount += 1;
    fpsTimer += realDelta;
    if (fpsTimer >= 0.5) {
      const currentFps = Math.round(frameCount / fpsTimer);
      if (fpsElement) {
        fpsElement.textContent = `${currentFps} fps`;
      }
      frameCount = 0;
      fpsTimer = 0;
    }
  }

  animate();

  setLoadingState(true, 'LOADING MODEL 0%', 0);
  loadModelMesh(modelContainer, 'grace', (pct, phase) => {
    const label = phase === 'parsing' ? 'PARSING MESH...' : `LOADING MODEL ${pct}%`;
    if (hudStatus) hudStatus.textContent = label;
    setLoadingState(true, label, pct);
  }).then((mesh) => {
    rebuildParticles(mesh);
    if (annotations) {
      annotations.addPinByLocalRay(
        0.35,
        0.45,
        1.0,
        'LIQUID METAL',
        'Real-time mirror PBR sliced dynamically by a live circular-dot shader.'
      );
      annotations.addPinByLocalRay(
        -0.42,
        -0.2,
        1.0,
        'KINETIC DISSOLVE',
        'Swipe to scatter 14,000 circular particles, or hold 0.35s for gravity attract.'
      );
    }
    setLoadingState(false);
    frameCount = 0;
    fpsTimer = 0;
    if (hudStatus) {
      hudStatus.textContent = '0.002s / NEURAL RESPONSE';
    }
  });
}

init();
