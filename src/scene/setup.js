import * as THREE from 'three';

function buildEnvScene(presetName) {
  const envScene = new THREE.Scene();

  if (presetName === 'neon') {
    envScene.background = new THREE.Color(0x060412);
    const cyan = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 16),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide })
    );
    cyan.position.set(-8, 1, 2);
    cyan.rotation.y = Math.PI / 2;
    envScene.add(cyan);

    const magenta = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 16),
      new THREE.MeshBasicMaterial({ color: 0xff2a9d, side: THREE.DoubleSide })
    );
    magenta.position.set(8, 1, 2);
    magenta.rotation.y = -Math.PI / 2;
    envScene.add(magenta);

    const topStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 3),
      new THREE.MeshBasicMaterial({ color: 0x7b5cff, side: THREE.DoubleSide })
    );
    topStrip.position.set(0, 8, -2);
    topStrip.rotation.x = Math.PI / 2;
    envScene.add(topStrip);

    const rim = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 4),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    );
    rim.position.set(0, 2, -9);
    envScene.add(rim);
    return envScene;
  }

  if (presetName === 'sunset') {
    envScene.background = new THREE.Color(0x160c1f);
    const sun = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 8),
      new THREE.MeshBasicMaterial({ color: 0xff8c42, side: THREE.DoubleSide })
    );
    sun.position.set(-7, 3, 4);
    sun.rotation.y = Math.PI / 2.4;
    envScene.add(sun);

    const sky = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 10),
      new THREE.MeshBasicMaterial({ color: 0xffd194, side: THREE.DoubleSide })
    );
    sky.position.set(0, 8, 1);
    sky.rotation.x = Math.PI / 2;
    envScene.add(sky);

    const dusk = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 14),
      new THREE.MeshBasicMaterial({ color: 0x6b4eff, side: THREE.DoubleSide })
    );
    dusk.position.set(8, 0, -2);
    dusk.rotation.y = -Math.PI / 2;
    envScene.add(dusk);

    const horizon = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 4),
      new THREE.MeshBasicMaterial({ color: 0xff5e7e, side: THREE.DoubleSide })
    );
    horizon.position.set(0, 1, -9);
    envScene.add(horizon);
    return envScene;
  }

  if (presetName === 'void') {
    envScene.background = new THREE.Color(0x020203);
    const blade = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    );
    blade.position.set(-7, 2, 4);
    blade.rotation.y = Math.PI / 2.2;
    envScene.add(blade);

    const rim = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 2.2),
      new THREE.MeshBasicMaterial({ color: 0xd8e8ff, side: THREE.DoubleSide })
    );
    rim.position.set(0, 6, -8);
    envScene.add(rim);
    return envScene;
  }

  // Default: high-contrast Studio Softbox
  envScene.background = new THREE.Color(0x050508);

  const topLight = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  topLight.position.set(0, 8, 2);
  topLight.rotation.x = Math.PI / 2;
  envScene.add(topLight);

  const leftStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(3, 14),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  leftStrip.position.set(-8, 1, 3);
  leftStrip.rotation.y = Math.PI / 2;
  envScene.add(leftStrip);

  const rightStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 12),
    new THREE.MeshBasicMaterial({ color: 0xd8e2ff, side: THREE.DoubleSide })
  );
  rightStrip.position.set(8, -1, 2);
  rightStrip.rotation.y = -Math.PI / 2;
  envScene.add(rightStrip);

  const rimPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 4),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  rimPanel.position.set(0, 3, -9);
  envScene.add(rimPanel);

  const darkBlock = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide })
  );
  darkBlock.position.set(0, -8, 0);
  darkBlock.rotation.x = -Math.PI / 2;
  envScene.add(darkBlock);

  return envScene;
}

export function createSceneSetup(canvas) {
  const initW = Math.max(window.innerWidth || document.documentElement.clientWidth || 1, 1);
  const initH = Math.max(window.innerHeight || document.documentElement.clientHeight || 1, 1);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    alpha: true,
    preserveDrawingBuffer: true
  });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(initW, initH);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;

  const scene = new THREE.Scene();
  scene.background = null;

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  const presetEnvCache = new Map();
  let customEnvTarget = null;
  let webcamStream = null;
  let webcamVideo = null;
  let webcamCanvas = null;
  let webcamCtx = null;
  let webcamCanvasTex = null;
  let webcamEnvTarget = null;
  let lastWebcamUpdate = 0;

  function stopWebcamEnvironment() {
    if (webcamEnvTarget) {
      webcamEnvTarget.dispose();
      webcamEnvTarget = null;
    }
    if (webcamCanvasTex) {
      webcamCanvasTex.dispose();
      webcamCanvasTex = null;
    }
    if (webcamStream) {
      webcamStream.getTracks().forEach((track) => track.stop());
      webcamStream = null;
    }
    if (webcamVideo) {
      webcamVideo.pause();
      webcamVideo.srcObject = null;
      webcamVideo = null;
    }
    webcamCanvas = null;
    webcamCtx = null;
    if ('environmentIntensity' in scene) {
      scene.environmentIntensity = 1.0;
    }
  }

  function bakeWebcamFrame() {
    if (!webcamVideo || !webcamCtx || !webcamCanvas || !webcamCanvasTex) return;
    if (webcamVideo.readyState < 2) return;

    const w = webcamCanvas.width;
    const h = webcamCanvas.height;

    // Draw mirrored webcam frame with crisp contrast & balanced exposure
    webcamCtx.save();
    if ('filter' in webcamCtx) {
      webcamCtx.filter = 'brightness(1.22) contrast(1.42) saturate(1.25)';
    }
    webcamCtx.translate(w, 0);
    webcamCtx.scale(-1, 1);
    webcamCtx.drawImage(webcamVideo, 0, 0, w, h);
    webcamCtx.restore();

    // Subtle top key rim without washing out dark contrast inside the sculpture
    webcamCtx.save();
    webcamCtx.globalCompositeOperation = 'screen';
    const topGrad = webcamCtx.createLinearGradient(0, 0, 0, h * 0.32);
    topGrad.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
    topGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    webcamCtx.fillStyle = topGrad;
    webcamCtx.fillRect(0, 0, w, h * 0.32);
    webcamCtx.restore();

    webcamCanvasTex.needsUpdate = true;
    const nextTarget = pmremGenerator.fromEquirectangular(webcamCanvasTex);
    if (webcamEnvTarget) {
      webcamEnvTarget.dispose();
    }
    webcamEnvTarget = nextTarget;
    scene.environment = nextTarget.texture;
  }

  function updateWebcamEnvironment(nowMs) {
    if (!webcamStream) return;
    if (nowMs - lastWebcamUpdate < 90) return;
    lastWebcamUpdate = nowMs;
    bakeWebcamFrame();
  }

  function getPresetEnv(name) {
    const key = name || 'studio';
    if (!presetEnvCache.has(key)) {
      const envScene = buildEnvScene(key);
      const rt = pmremGenerator.fromScene(envScene, 0.02);
      presetEnvCache.set(key, rt);
    }
    return presetEnvCache.get(key).texture;
  }

  function setEnvironmentPreset(presetName) {
    stopWebcamEnvironment();
    scene.environment = getPresetEnv(presetName);
  }

  function setEnvironmentFromImage(file) {
    stopWebcamEnvironment();
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const loader = new THREE.TextureLoader();
      loader.load(
        objectUrl,
        (tex) => {
          URL.revokeObjectURL(objectUrl);
          tex.mapping = THREE.EquirectangularReflectionMapping;
          tex.colorSpace = THREE.SRGBColorSpace;
          const rt = pmremGenerator.fromEquirectangular(tex);
          tex.dispose();
          if (customEnvTarget) {
            customEnvTarget.dispose();
          }
          customEnvTarget = rt;
          scene.environment = rt.texture;
          resolve(rt.texture);
        },
        undefined,
        (err) => {
          URL.revokeObjectURL(objectUrl);
          reject(err);
        }
      );
    });
  }

  async function startWebcamEnvironment() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera API unavailable (requires HTTPS or localhost).');
    }
    stopWebcamEnvironment();
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'user',
        width: { ideal: 640 },
        height: { ideal: 360 }
      },
      audio: false
    });
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    await video.play();

    const offCanvas = document.createElement('canvas');
    offCanvas.width = 512;
    offCanvas.height = 256;
    const offCtx = offCanvas.getContext('2d', { willReadFrequently: false });

    const canvasTex = new THREE.CanvasTexture(offCanvas);
    canvasTex.mapping = THREE.EquirectangularReflectionMapping;
    canvasTex.colorSpace = THREE.SRGBColorSpace;
    canvasTex.minFilter = THREE.LinearFilter;
    canvasTex.magFilter = THREE.LinearFilter;

    webcamStream = stream;
    webcamVideo = video;
    webcamCanvas = offCanvas;
    webcamCtx = offCtx;
    webcamCanvasTex = canvasTex;
    lastWebcamUpdate = 0;

    if ('environmentIntensity' in scene) {
      scene.environmentIntensity = 1.18;
    }
    bakeWebcamFrame();
    return video;
  }

  function isWebcamEnvironmentActive() {
    return Boolean(webcamStream);
  }

  function setEnvironmentRotation(rotX = 0, rotY = 0) {
    if (scene.environmentRotation) {
      scene.environmentRotation.set(rotX, rotY, 0);
    }
  }

  setEnvironmentPreset('studio');

  const camera = new THREE.PerspectiveCamera(
    38,
    initW / initH,
    0.1,
    100
  );
  camera.position.set(0, 0.15, 4.4);

  const keyLight = new THREE.DirectionalLight(0xffffff, 3.2);
  keyLight.position.set(3.5, 4.5, 4.0);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xe6eeff, 2.6);
  rimLight.position.set(-4.0, 2.5, -3.5);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0x4d6bff, 0.9);
  fillLight.position.set(-2.5, -3.0, 2.5);
  scene.add(fillLight);

  let lightAngleDeg = 42;
  let lightElevation = 3.6;
  let lightIntensity = 3.2;

  function applyLightPositions() {
    const rad = (lightAngleDeg * Math.PI) / 180;
    const radius = 5.4;
    keyLight.position.set(
      Math.cos(rad) * radius,
      lightElevation,
      Math.sin(rad) * radius
    );
    rimLight.position.set(
      Math.cos(rad + Math.PI * 0.85) * radius,
      lightElevation * 0.6,
      Math.sin(rad + Math.PI * 0.85) * radius
    );
    keyLight.intensity = lightIntensity;
    rimLight.intensity = lightIntensity * 0.82;
  }

  function setLightParams({ angle, elevation, intensity } = {}) {
    if (angle !== undefined) lightAngleDeg = angle;
    if (elevation !== undefined) lightElevation = elevation;
    if (intensity !== undefined) lightIntensity = intensity;
    applyLightPositions();
  }

  applyLightPositions();

  return {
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
  };
}
