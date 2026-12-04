import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const LOOK_PRESETS = {
  chrome: {
    color: 0xffffff,
    metalness: 1.0,
    roughness: 0.07,
    envMapIntensity: 2.4,
    iridescence: 0.0,
    clearcoat: 0.0
  },
  mirror: {
    color: 0xffffff,
    metalness: 1.0,
    roughness: 0.0,
    envMapIntensity: 3.2,
    iridescence: 0.0,
    clearcoat: 1.0
  },
  mercury: {
    color: 0xd5deeb,
    metalness: 1.0,
    roughness: 0.11,
    envMapIntensity: 2.75,
    iridescence: 0.0,
    clearcoat: 0.0
  },
  gold: {
    color: 0xf4c87a,
    metalness: 1.0,
    roughness: 0.11,
    envMapIntensity: 2.3,
    iridescence: 0.0,
    clearcoat: 0.0
  },
  iridescent: {
    color: 0xeaf0ff,
    metalness: 0.92,
    roughness: 0.1,
    envMapIntensity: 2.2,
    iridescence: 1.0,
    clearcoat: 0.0
  }
};

function createLiquidMetalMaterial(dissolveUniforms) {
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 1.0,
    roughness: 0.07,
    envMapIntensity: 2.4,
    iridescence: 0.0,
    iridescenceIOR: 1.35
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHoleMap = dissolveUniforms.uHoleMap;
    shader.uniforms.uMaxBurst = dissolveUniforms.uMaxBurst;
    shader.uniforms.uDissolveEnabled = dissolveUniforms.uDissolveEnabled;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec4 vDissolveClip;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
         vDissolveClip = gl_Position;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform sampler2D uHoleMap;
         uniform float uMaxBurst;
         uniform float uDissolveEnabled;
         varying vec4 vDissolveClip;

         float dissolveHash(vec2 p) {
           return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
         }`
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
         float activeMax = smoothstep(0.0, 0.06, uMaxBurst) * uDissolveEnabled;
         if (activeMax > 0.01) {
           vec2 ndc = vDissolveClip.xy / max(vDissolveClip.w, 0.0001);
           vec2 screenUv = ndc * 0.5 + 0.5;
           if (screenUv.x >= 0.0 && screenUv.x <= 1.0 && screenUv.y >= 0.0 && screenUv.y <= 1.0) {
             float holeStrength = texture2D(uHoleMap, screenUv).r * activeMax;
             if (holeStrength > 0.015) {
               float fineGrain = dissolveHash(floor(gl_FragCoord.xy * 0.5));
               float softGrain = dissolveHash(floor(gl_FragCoord.xy * 0.25));
               float noise = mix(fineGrain, softGrain, 0.45);
               if (holeStrength > noise * 0.92 + 0.02) {
                 discard;
               }
             }
           }
         }`
      );
  };

  return material;
}

function normalizeAndCenterGeometry(geometry, targetSize = 2.25) {
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();

  const box = geometry.boundingBox;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxAxis = Math.max(size.x, size.y, size.z) || 1;
  const scale = targetSize / maxAxis;

  geometry.translate(-center.x, -center.y, -center.z);
  geometry.scale(scale, scale, scale);
  geometry.computeBoundingSphere();

  return geometry;
}

function extractMergedGeometryFromObject(rootObject, material, targetSize = 2.25) {
  rootObject.updateMatrixWorld(true);
  const parts = [];

  rootObject.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;

    child.material = material;
    let geo = child.geometry.clone();
    geo.applyMatrix4(child.matrixWorld);

    if (geo.index) {
      geo = geo.toNonIndexed();
    }
    if (!geo.attributes.normal) {
      geo.computeVertexNormals();
    }

    const cleanGeo = new THREE.BufferGeometry();
    cleanGeo.setAttribute('position', geo.attributes.position);
    cleanGeo.setAttribute('normal', geo.attributes.normal);
    parts.push(cleanGeo);
  });

  if (parts.length === 0) {
    throw new Error('No mesh geometry found in the imported 3D file.');
  }

  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
  parts.forEach((p) => {
    if (p !== merged) p.dispose();
  });

  return normalizeAndCenterGeometry(merged, targetSize);
}

function createFallbackGeometry() {
  const geo = new THREE.TorusKnotGeometry(0.72, 0.24, 240, 48, 2, 3);
  return normalizeAndCenterGeometry(geo, 2.15);
}

export function createModelContainer(scene) {
  const modelGroup = new THREE.Group();
  const axisPivot = new THREE.Group();

  const emptyHoleData = new Uint8Array(4);
  const emptyHoleTex = new THREE.DataTexture(emptyHoleData, 2, 2, THREE.RedFormat);
  emptyHoleTex.needsUpdate = true;

  const dissolveUniforms = {
    uHoleMap: { value: emptyHoleTex },
    uMaxBurst: { value: 1.05 },
    uDissolveEnabled: { value: 1.0 }
  };

  const material = createLiquidMetalMaterial(dissolveUniforms);

  modelGroup.add(axisPivot);
  scene.add(modelGroup);

  let currentMesh = null;

  function setMeshGeometry(geometry) {
    if (currentMesh) {
      axisPivot.remove(currentMesh);
      currentMesh.geometry.dispose();
    }
    currentMesh = new THREE.Mesh(geometry, material);
    axisPivot.add(currentMesh);
    return currentMesh;
  }

  function setLook(lookName) {
    const preset = LOOK_PRESETS[lookName] ?? LOOK_PRESETS.chrome;
    material.color.setHex(preset.color);
    material.metalness = preset.metalness;
    material.roughness = preset.roughness;
    material.envMapIntensity = preset.envMapIntensity;
    material.iridescence = preset.iridescence;
    material.clearcoat = preset.clearcoat ?? 0.0;
    material.clearcoatRoughness = 0.0;
    material.needsUpdate = true;
  }

  function setUpAxis(axis) {
    axisPivot.rotation.x = axis === 'z' ? -Math.PI / 2 : 0;
  }

  function setDissolveEnabled(enabled) {
    dissolveUniforms.uDissolveEnabled.value = enabled ? 1.0 : 0.0;
  }

  function syncDissolveFromParticles(particleSystem) {
    dissolveUniforms.uHoleMap.value = particleSystem.holeTexture;
    dissolveUniforms.uMaxBurst.value = particleSystem.uniforms.uMaxBurst.value;
  }

  return {
    group: modelGroup,
    axisPivot,
    material,
    getMesh: () => currentMesh,
    setMeshGeometry,
    setLook,
    setUpAxis,
    setDissolveEnabled,
    syncDissolveFromParticles
  };
}

const PRESET_MODELS = {
  grace: 'models/gracekeychain.stl',
  kanye: 'models/KanYe.stl'
};

function parseStlBufferInWorker(buffer, { targetSize = 2.25, rotateX = 0 } = {}) {
  return new Promise((resolve) => {
    let worker;
    try {
      worker = new Worker(new URL('../workers/stlWorker.js', import.meta.url), {
        type: 'module'
      });
    } catch {
      resolve(null);
      return;
    }

    worker.onmessage = (event) => {
      worker.terminate();
      const data = event.data;
      if (!data || data.fallback || !data.positions || !data.normals) {
        resolve(null);
        return;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
      geo.computeBoundingSphere();
      resolve(geo);
    };

    worker.onerror = () => {
      worker.terminate();
      resolve(null);
    };

    const copy = buffer.slice(0);
    worker.postMessage({ buffer: copy, targetSize, rotateX }, [copy]);
  });
}

async function fetchArrayBufferWithProgress(url, onProgress) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (!response.body || !contentLength) {
    const buf = await response.arrayBuffer();
    if (onProgress) onProgress(100);
    return buf;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    if (onProgress) {
      onProgress(Math.min(99, Math.round((received / contentLength) * 100)));
    }
  }

  const merged = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  if (onProgress) onProgress(100);
  return merged.buffer;
}

export async function loadModelMesh(container, modelKey = 'grace', onProgress) {
  const relPath = PRESET_MODELS[modelKey] ?? PRESET_MODELS.grace;
  const modelUrl = `${import.meta.env.BASE_URL}${relPath}`;
  const rotateX = modelKey === 'kanye' ? -Math.PI / 2 : 0;

  let geometry;
  try {
    const buffer = await fetchArrayBufferWithProgress(modelUrl, (pct) => {
      if (onProgress) onProgress(pct, 'downloading');
    });
    if (onProgress) onProgress(100, 'parsing');

    geometry = await parseStlBufferInWorker(buffer, { targetSize: 2.25, rotateX });

    if (!geometry) {
      const loader = new STLLoader();
      geometry = loader.parse(buffer);
      if (rotateX !== 0) {
        geometry.rotateX(rotateX);
      }
      normalizeAndCenterGeometry(geometry, 2.25);
    }
  } catch (error) {
    console.warn(
      `[Visual Effect] 找不到模型檔案 ${modelUrl}，已暫時使用高反差幾何體預覽。`,
      error
    );
    geometry = createFallbackGeometry();
  }

  return container.setMeshGeometry(geometry);
}

export async function loadCustomModelFile(container, file) {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const objectUrl = URL.createObjectURL(file);

  try {
    let geometry;

    if (ext === 'stl') {
      const buffer = await file.arrayBuffer();
      geometry = await parseStlBufferInWorker(buffer, { targetSize: 2.25, rotateX: 0 });
      if (!geometry) {
        const loader = new STLLoader();
        geometry = loader.parse(buffer);
        normalizeAndCenterGeometry(geometry, 2.25);
      }
    } else if (ext === 'glb' || ext === 'gltf') {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(objectUrl);
      geometry = extractMergedGeometryFromObject(gltf.scene, container.material, 2.25);
    } else if (ext === 'obj') {
      const loader = new OBJLoader();
      const obj = await loader.loadAsync(objectUrl);
      geometry = extractMergedGeometryFromObject(obj, container.material, 2.25);
    } else {
      throw new Error(`Unsupported file format ".${ext}". Please use .stl, .glb, .gltf, or .obj.`);
    }

    return container.setMeshGeometry(geometry);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
