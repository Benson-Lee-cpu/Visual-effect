import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import ditherFrag from '../shaders/dither.frag';

const ASCII_DENSE_RAMP = '.:-=+*#%&$@';

const SHADER_MODES = {
  dither: 0,
  ascii: 1,
  halftone: 2,
  pixelate: 3,
  raw: 4
};

const SPLIT_MODES = {
  off: 0,
  splitX: 1,
  scanY: 2
};

function createAsciiAtlasTexture() {
  const cellSize = 64;
  const count = ASCII_DENSE_RAMP.length;
  const canvas = document.createElement('canvas');
  canvas.width = cellSize * count;
  canvas.height = cellSize;
  const ctx = canvas.getContext('2d');

  function drawGlyphs() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(cellSize * 0.86)}px "JetBrains Mono", Menlo, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < count; i++) {
      const ch = ASCII_DENSE_RAMP[i];
      if (ch === ' ') continue;
      ctx.fillText(ch, i * cellSize + cellSize * 0.5, cellSize * 0.52);
    }
  }

  drawGlyphs();

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      drawGlyphs();
      texture.needsUpdate = true;
    });
  }

  return texture;
}

const DitherShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAsciiAtlas: { value: null },
    uAsciiCount: { value: ASCII_DENSE_RAMP.length },
    uResolution: { value: new THREE.Vector2(window.innerWidth || 1, window.innerHeight || 1) },
    uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uPixelSize: { value: 0.6 },
    uDarkColor: { value: new THREE.Color(0x121417) },
    uLightColor: { value: new THREE.Color(0xc8e64c) },
    uLightBg: { value: 0.0 },
    uContrast: { value: 1.38 },
    uBias: { value: 0.0 },
    uShaderMode: { value: 0 },
    uSplitMode: { value: 2 },
    uSplitPos: { value: 0.5 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: ditherFrag
};

export function createPostProcessing(renderer, scene, camera) {
  const initW = Math.max(window.innerWidth || document.documentElement.clientWidth || 1, 1);
  const initH = Math.max(window.innerHeight || document.documentElement.clientHeight || 1, 1);
  const composer = new EffectComposer(renderer);
  const initialDpr = Math.min(window.devicePixelRatio || 1, 2);
  composer.setPixelRatio(initialDpr);
  composer.setSize(initW, initH);

  const renderPass = new RenderPass(scene, camera);
  renderPass.clearAlpha = 0;
  composer.addPass(renderPass);

  const asciiAtlas = createAsciiAtlasTexture();
  const ditherPass = new ShaderPass(DitherShader);
  ditherPass.uniforms.uAsciiAtlas.value = asciiAtlas;
  ditherPass.uniforms.uDpr.value = initialDpr;
  ditherPass.uniforms.uResolution.value.set(
    initW * initialDpr,
    initH * initialDpr
  );
  composer.addPass(ditherPass);

  function setShaderMode(modeName) {
    ditherPass.uniforms.uShaderMode.value = SHADER_MODES[modeName] ?? 0;
  }

  function setSplitMode(modeName) {
    ditherPass.uniforms.uSplitMode.value = SPLIT_MODES[modeName] ?? 0;
  }

  function setSplitPos(pos) {
    ditherPass.uniforms.uSplitPos.value = THREE.MathUtils.clamp(pos, 0, 1);
  }

  function setPalette(darkHex, lightHex, isLightBg = false) {
    ditherPass.uniforms.uDarkColor.value.set(darkHex);
    ditherPass.uniforms.uLightColor.value.set(lightHex);
    ditherPass.uniforms.uLightBg.value = isLightBg ? 1.0 : 0.0;
  }

  function setPixelSize(size) {
    ditherPass.uniforms.uPixelSize.value = size;
  }

  function resize(width, height) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);
    ditherPass.uniforms.uDpr.value = dpr;
    ditherPass.uniforms.uResolution.value.set(width * dpr, height * dpr);
  }

  function render() {
    composer.render();
  }

  return {
    composer,
    ditherPass,
    setShaderMode,
    setSplitMode,
    setSplitPos,
    setPalette,
    setPixelSize,
    resize,
    render
  };
}
