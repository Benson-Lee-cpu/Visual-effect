import * as THREE from 'three';
import particleVert from '../shaders/particle.vert';
import particleFrag from '../shaders/particle.frag';

const HOLE_COLS = 64;
const HOLE_ROWS = 40;

function sampleSurfaceFast(targetMesh, particleCount, restPos, currPos, normals, seeds) {
  const geo = targetMesh.geometry;
  const posAttr = geo.attributes.position;
  const normAttr = geo.attributes.normal;
  const indexAttr = geo.index;

  const totalTris = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
  if (totalTris === 0) return;

  // Cap area-table construction to ~24,000 strided triangles so 214k-tri STLs sample in <8ms
  const maxSampleTris = 24000;
  const stride = Math.max(1, Math.floor(totalTris / maxSampleTris));
  const usedTris = Math.ceil(totalTris / stride);

  const cumAreas = new Float32Array(usedTris);
  let totalArea = 0;

  for (let s = 0; s < usedTris; s += 1) {
    const t = s * stride;
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

    const ax = posAttr.getX(i1) - posAttr.getX(i0);
    const ay = posAttr.getY(i1) - posAttr.getY(i0);
    const az = posAttr.getZ(i1) - posAttr.getZ(i0);
    const bx = posAttr.getX(i2) - posAttr.getX(i0);
    const by = posAttr.getY(i2) - posAttr.getY(i0);
    const bz = posAttr.getZ(i2) - posAttr.getZ(i0);

    const cx = ay * bz - az * by;
    const cy = az * bx - ax * bz;
    const cz = ax * by - ay * bx;
    totalArea += 0.5 * Math.hypot(cx, cy, cz);
    cumAreas[s] = totalArea;
  }

  const safeTotal = totalArea > 0 ? totalArea : 1;

  for (let i = 0; i < particleCount; i += 1) {
    const r = Math.random() * safeTotal;
    let lo = 0;
    let hi = usedTris - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cumAreas[mid] < r) lo = mid + 1;
      else hi = mid;
    }

    const t = lo * stride;
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

    let u = Math.random();
    let v = Math.random();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v;

    const px = posAttr.getX(i0) * w + posAttr.getX(i1) * u + posAttr.getX(i2) * v;
    const py = posAttr.getY(i0) * w + posAttr.getY(i1) * u + posAttr.getY(i2) * v;
    const pz = posAttr.getZ(i0) * w + posAttr.getZ(i1) * u + posAttr.getZ(i2) * v;

    let nx = 0;
    let ny = 1;
    let nz = 0;
    if (normAttr) {
      nx = normAttr.getX(i0) * w + normAttr.getX(i1) * u + normAttr.getX(i2) * v;
      ny = normAttr.getY(i0) * w + normAttr.getY(i1) * u + normAttr.getY(i2) * v;
      nz = normAttr.getZ(i0) * w + normAttr.getZ(i1) * u + normAttr.getZ(i2) * v;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;
    }

    const i3 = i * 3;
    restPos[i3] = px;
    restPos[i3 + 1] = py;
    restPos[i3 + 2] = pz;

    currPos[i3] = px;
    currPos[i3 + 1] = py;
    currPos[i3 + 2] = pz;

    normals[i3] = nx;
    normals[i3 + 1] = ny;
    normals[i3 + 2] = nz;

    seeds[i3] = Math.random();
    seeds[i3 + 1] = Math.random();
    seeds[i3 + 2] = Math.random();
  }
}

export function createParticleBurstSystem(targetMesh, parentGroup, options = {}) {
  const particleCount = options.count ?? 14000;

  const restPos = new Float32Array(particleCount * 3);
  const currPos = new Float32Array(particleCount * 3);
  const vel = new Float32Array(particleCount * 3);
  const normals = new Float32Array(particleCount * 3);
  const seeds = new Float32Array(particleCount * 3);
  const bursts = new Float32Array(particleCount);

  sampleSurfaceFast(targetMesh, particleCount, restPos, currPos, normals, seeds);

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(currPos, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const burstAttr = new THREE.BufferAttribute(bursts, 1);
  burstAttr.setUsage(THREE.DynamicDrawUsage);

  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('aBurst', burstAttr);
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const uniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uMaxBurst: { value: 1.05 },
    uTurbulence: { value: 0.62 },
    uParticleSize: { value: 0.5 },
    uFade: { value: 0.35 },
    uColor: { value: new THREE.Color(0xc8e64c) },
    uShape: { value: 0.0 }
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: particleVert,
    fragmentShader: particleFrag,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  const renderMount = options.overlayGroup ?? parentGroup;
  renderMount.add(points);

  // Real-time screen-space hole map driven by temporally smoothed particle displacement per cell
  const holeSum = new Float32Array(HOLE_COLS * HOLE_ROWS);
  const holeCnt = new Uint16Array(HOLE_COLS * HOLE_ROWS);
  const holeSmooth = new Float32Array(HOLE_COLS * HOLE_ROWS);
  const holeData = new Uint8Array(HOLE_COLS * HOLE_ROWS);
  const holeTexture = new THREE.DataTexture(
    holeData,
    HOLE_COLS,
    HOLE_ROWS,
    THREE.RedFormat,
    THREE.UnsignedByteType
  );
  holeTexture.unpackAlignment = 1;
  holeTexture.minFilter = THREE.LinearFilter;
  holeTexture.magFilter = THREE.LinearFilter;
  holeTexture.generateMipmaps = false;
  holeTexture.needsUpdate = true;

  const targetPointer = new THREE.Vector2(99, 99);
  const prevPointer = new THREE.Vector2(99, 99);
  let pointerActive = false;
  let lastMoveTime = 0;
  let recoverySetting = 0.85;
  let radiusSetting = 0.22;
  let aspectRatio = (window.innerWidth || 1) / Math.max(window.innerHeight || 1, 1);
  let forceMode = 'repel';
  let temporaryAttract = false;
  let pendingSupernova = null;

  const mvpMatrix = new THREE.Matrix4();
  const viewProjMatrix = new THREE.Matrix4();
  const invWorldQuat = new THREE.Quaternion();
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const localRight = new THREE.Vector3();
  const localUp = new THREE.Vector3();

  function updatePointerFromClient(clientX, clientY) {
    const w = Math.max(window.innerWidth || document.documentElement.clientWidth || 1, 1);
    const h = Math.max(window.innerHeight || document.documentElement.clientHeight || 1, 1);
    const ndcX = (clientX / w) * 2 - 1;
    const ndcY = -(clientY / h) * 2 + 1;

    if (!pointerActive) {
      prevPointer.set(ndcX, ndcY);
    }
    targetPointer.set(ndcX, ndcY);
    pointerActive = true;
    lastMoveTime = performance.now();
  }

  function releasePointer() {
    pointerActive = false;
    temporaryAttract = false;
    targetPointer.set(99, 99);
    prevPointer.set(99, 99);
  }

  function setForceMode(mode) {
    forceMode = mode === 'attract' ? 'attract' : 'repel';
  }

  function setTemporaryAttract(active) {
    temporaryAttract = Boolean(active);
    if (temporaryAttract) {
      lastMoveTime = performance.now();
    }
  }

  function triggerSupernova(clientX, clientY, strength = 1.35) {
    const w = Math.max(window.innerWidth || document.documentElement.clientWidth || 1, 1);
    const h = Math.max(window.innerHeight || document.documentElement.clientHeight || 1, 1);
    pendingSupernova = {
      ndcX: (clientX / w) * 2 - 1,
      ndcY: -(clientY / h) * 2 + 1,
      strength
    };
  }

  function setVisible(visible) {
    points.visible = visible;
    if (!visible) {
      releasePointer();
      holeSmooth.fill(0);
      holeData.fill(0);
      holeTexture.needsUpdate = true;
    }
  }

  function setParams(params) {
    if (params.burst !== undefined) uniforms.uMaxBurst.value = params.burst;
    if (params.radius !== undefined) radiusSetting = params.radius;
    if (params.turbulence !== undefined) uniforms.uTurbulence.value = params.turbulence;
    if (params.size !== undefined) uniforms.uParticleSize.value = params.size;
    if (params.recovery !== undefined) recoverySetting = params.recovery;
    if (params.color !== undefined) uniforms.uColor.value.set(params.color);
    if (params.forceMode !== undefined) setForceMode(params.forceMode);
    if (params.shape !== undefined) uniforms.uShape.value = params.shape === 'square' ? 1.0 : 0.0;
  }

  function update(elapsed, delta, camera) {
    uniforms.uTime.value = elapsed;
    if (!points.visible || !camera) return;

    const now = performance.now();
    const effectiveAttract = temporaryAttract || forceMode === 'attract';
    const isMoving = pointerActive && (effectiveAttract || now - lastMoveTime < 140);
    const supernova = pendingSupernova;
    pendingSupernova = null;

    parentGroup.updateWorldMatrix(true, false);
    if (options.overlayGroup) {
      options.overlayGroup.matrixAutoUpdate = false;
      options.overlayGroup.matrix.copy(parentGroup.matrixWorld);
      options.overlayGroup.matrixWorld.copy(parentGroup.matrixWorld);
    }
    camera.updateMatrixWorld();
    viewProjMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    mvpMatrix.multiplyMatrices(viewProjMatrix, parentGroup.matrixWorld);

    parentGroup.getWorldQuaternion(invWorldQuat).invert();
    camRight.setFromMatrixColumn(camera.matrixWorld, 0);
    camUp.setFromMatrixColumn(camera.matrixWorld, 1);
    localRight.copy(camRight).applyQuaternion(invWorldQuat).normalize();
    localUp.copy(camUp).applyQuaternion(invWorldQuat).normalize();

    let swipeVx = 0;
    let swipeVy = 0;
    if (isMoving) {
      swipeVx = THREE.MathUtils.clamp(targetPointer.x - prevPointer.x, -0.22, 0.22);
      swipeVy = THREE.MathUtils.clamp(targetPointer.y - prevPointer.y, -0.22, 0.22);
      prevPointer.copy(targetPointer);
    }

    const swipeSpeed = Math.hypot(swipeVx, swipeVy);
    const maxBurst = uniforms.uMaxBurst.value;
    const radius = radiusSetting;
    const activeRadius = effectiveAttract ? radius * 1.65 : radius;
    const aspect = aspectRatio;
    const turb = uniforms.uTurbulence.value;

    const ptrX = targetPointer.x;
    const ptrY = targetPointer.y;
    const e = mvpMatrix.elements;

    const lrX = localRight.x;
    const lrY = localRight.y;
    const lrZ = localRight.z;
    const luX = localUp.x;
    const luY = localUp.y;
    const luZ = localUp.z;

    const swipeForce = maxBurst * 36.0;
    const radialForce = maxBurst * 7.5;
    const normalForce = maxBurst * 4.2;
    const attractPull = Math.max(maxBurst, 0.55) * 15.0;
    const stiffness = 2.5 + recoverySetting * recoverySetting * 58.0;
    const damping = Math.exp(-(3.2 + recoverySetting * 3.8) * delta);

    holeSum.fill(0);
    holeCnt.fill(0);
    let anyActive = false;

    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3;
      const rx = restPos[i3];
      const ry = restPos[i3 + 1];
      const rz = restPos[i3 + 2];

      let cx = currPos[i3];
      let cy = currPos[i3 + 1];
      let cz = currPos[i3 + 2];

      let vx = vel[i3];
      let vy = vel[i3 + 1];
      let vz = vel[i3 + 2];

      let projected = false;
      let ndcX = 0;
      let ndcY = 0;

      if ((isMoving || supernova) && maxBurst > 0.01) {
        const clipW = e[3] * cx + e[7] * cy + e[11] * cz + e[15];
        if (clipW > 0.001) {
          const invW = 1.0 / clipW;
          const hitNdcX = (e[0] * cx + e[4] * cy + e[8] * cz + e[12]) * invW;
          const hitNdcY = (e[1] * cx + e[5] * cy + e[9] * cz + e[13]) * invW;

          if (supernova) {
            const sdx = (hitNdcX - supernova.ndcX) * aspect;
            const sdy = hitNdcY - supernova.ndcY;
            const sDist = Math.hypot(sdx, sdy);
            const sRadius = radius * 1.9;
            if (sDist < sRadius) {
              const st = sDist / sRadius;
              const sFalloff = 0.35 + 0.65 * (1.0 - st * st);
              const invSDist = 1.0 / Math.max(sDist, 0.012);
              const srX = (sdx / aspect) * invSDist;
              const srY = sdy * invSDist;
              const s1 = seeds[i3];
              const s2 = seeds[i3 + 1];
              const s3 = seeds[i3 + 2];
              const burstAmp = Math.max(maxBurst, 0.65) * supernova.strength * sFalloff * (0.7 + s1 * 0.9);
              vx += (lrX * srX + luX * srY) * burstAmp * 5.2 + normals[i3] * burstAmp * 2.2;
              vy += (lrY * srX + luY * srY) * burstAmp * 5.2 + normals[i3 + 1] * burstAmp * 2.2;
              vz += (lrZ * srX + luZ * srY) * burstAmp * 5.2 + normals[i3 + 2] * burstAmp * 2.2;
              if (turb > 0.01) {
                vx += (s2 - 0.5) * burstAmp * turb * 2.6;
                vy += (s3 - 0.5) * burstAmp * turb * 2.6;
                vz += (s1 - 0.5) * burstAmp * turb * 2.6;
              }
            }
          }

          if (isMoving) {
            const dx = (hitNdcX - ptrX) * aspect;
            const dy = hitNdcY - ptrY;
            const dist = Math.hypot(dx, dy);

            if (dist < activeRadius) {
              const t = dist / activeRadius;
              const falloff = 0.24 + 0.76 * (1.0 - t * t);
              const s1 = seeds[i3];
              const s2 = seeds[i3 + 1];
              const s3 = seeds[i3 + 2];
              const jitter = 0.65 + s1 * 0.8;

              if (effectiveAttract) {
                const invDist = 1.0 / Math.max(dist, 0.02);
                const inX = -(dx / aspect) * invDist;
                const inY = -dy * invDist;
                const swirlX = -inY * 0.35;
                const swirlY = inX * 0.35;
                const pullAmp = falloff * attractPull * delta * (0.65 + s2 * 0.6);

                vx += (lrX * (inX + swirlX) + luX * (inY + swirlY)) * pullAmp;
                vy += (lrY * (inX + swirlX) + luY * (inY + swirlY)) * pullAmp;
                vz += (lrZ * (inX + swirlX) + luZ * (inY + swirlY)) * pullAmp;
              } else {
                if (swipeSpeed > 0.0005) {
                  const swX = lrX * swipeVx + luX * swipeVy;
                  const swY = lrY * swipeVx + luY * swipeVy;
                  const swZ = lrZ * swipeVx + luZ * swipeVy;
                  const swAmp = falloff * swipeForce * jitter;
                  vx += swX * swAmp;
                  vy += swY * swAmp;
                  vz += swZ * swAmp;
                }

                const invDist = 1.0 / Math.max(dist, 0.015);
                const rDirX = (dx / aspect) * invDist;
                const rDirY = dy * invDist;
                const radAmp = falloff * radialForce * delta * 60.0 * (0.4 + s2 * 0.8);

                vx += (lrX * rDirX + luX * rDirY) * radAmp * 0.16;
                vy += (lrY * rDirX + luY * rDirY) * radAmp * 0.16;
                vz += (lrZ * rDirX + luZ * rDirY) * radAmp * 0.16;

                const nAmp = falloff * normalForce * delta * (0.5 + s3);
                vx += normals[i3] * nAmp;
                vy += normals[i3 + 1] * nAmp;
                vz += normals[i3 + 2] * nAmp;
              }

              if (turb > 0.01) {
                const tAmp = falloff * turb * delta * 4.5;
                vx += (s1 - 0.5) * tAmp;
                vy += (s2 - 0.5) * tAmp;
                vz += (s3 - 0.5) * tAmp;
              }
            }
          }
        }
      }

      const offX = rx - cx;
      const offY = ry - cy;
      const offZ = rz - cz;
      const preDispSq = offX * offX + offY * offY + offZ * offZ;

      // Per-particle mass/inertia variation for organic staggered reassembly
      const massVar = 0.62 + seeds[i3] * 0.86;
      const effStiff = (effectiveAttract && isMoving ? stiffness * 0.35 : stiffness) * massVar;
      const pDamp = damping * (0.985 + seeds[i3 + 2] * 0.015);

      // Subtle tangential arc glide while returning so particles flow organically instead of snapping in rigid straight lines
      let curlX = 0;
      let curlY = 0;
      let curlZ = 0;
      if (preDispSq > 0.00025 && !(effectiveAttract && isMoving)) {
        const nx = normals[i3];
        const ny = normals[i3 + 1];
        const nz = normals[i3 + 2];
        const swirlSign = (seeds[i3 + 1] - 0.5) * 2.0;
        const arcFactor = swirlSign * Math.min(effStiff * 0.22, 9.0) * delta;
        curlX = (offY * nz - offZ * ny) * arcFactor;
        curlY = (offZ * nx - offX * nz) * arcFactor;
        curlZ = (offX * ny - offY * nx) * arcFactor;
      }

      vx = (vx + offX * effStiff * delta + curlX) * pDamp;
      vy = (vy + offY * effStiff * delta + curlY) * pDamp;
      vz = (vz + offZ * effStiff * delta + curlZ) * pDamp;

      cx += vx * delta;
      cy += vy * delta;
      cz += vz * delta;

      const dispSq = (cx - rx) * (cx - rx) + (cy - ry) * (cy - ry) + (cz - rz) * (cz - rz);
      const bVal = dispSq > 0.000004 ? Math.min(Math.sqrt(dispSq) * 3.0, 1.0) : 0.0;

      if (dispSq > 0.000004 || vx * vx + vy * vy + vz * vz > 0.000004) {
        anyActive = true;
        bursts[i] = bVal;
      } else {
        cx = rx;
        cy = ry;
        cz = rz;
        vx = 0;
        vy = 0;
        vz = 0;
        bursts[i] = 0;
      }

      // Track average displacement in this cell (aligned with smooth melt-in curve)
      if (bVal > 0.015) {
        if (!projected) {
          const clipW = e[3] * rx + e[7] * ry + e[11] * rz + e[15];
          if (clipW > 0.001) {
            const invW = 1.0 / clipW;
            ndcX = (e[0] * rx + e[4] * ry + e[8] * rz + e[12]) * invW;
            ndcY = (e[1] * rx + e[5] * ry + e[9] * rz + e[13]) * invW;
            projected = true;
          }
        }
        if (projected) {
          const gx = Math.floor((ndcX * 0.5 + 0.5) * HOLE_COLS);
          const gy = Math.floor((ndcY * 0.5 + 0.5) * HOLE_ROWS);
          if (gx >= 0 && gx < HOLE_COLS && gy >= 0 && gy < HOLE_ROWS) {
            const idx = gy * HOLE_COLS + gx;
            holeSum[idx] += Math.min(bVal * 1.85, 1.0);
            holeCnt[idx] += 1;
          }
        }
      }

      currPos[i3] = cx;
      currPos[i3 + 1] = cy;
      currPos[i3 + 2] = cz;

      vel[i3] = vx;
      vel[i3 + 1] = vy;
      vel[i3 + 2] = vz;
    }

    const openRate = 1.0 - Math.exp(-26.0 * delta);
    const healRate = 1.0 - Math.exp(-7.5 * delta);
    let holeDirty = false;
    for (let k = 0; k < holeData.length; k++) {
      const cnt = holeCnt[k];
      const target = cnt > 0 ? Math.min(holeSum[k] / cnt, 1.0) : 0.0;
      const prev = holeSmooth[k];
      if (target > 0.001 || prev > 0.001) {
        const rate = target > prev ? openRate : healRate;
        let next = prev + (target - prev) * rate;
        if (next < 0.004 && target === 0.0) next = 0.0;
        holeSmooth[k] = next;
        const byteVal = Math.min(255, Math.round(next * 255));
        if (holeData[k] !== byteVal) {
          holeData[k] = byteVal;
          holeDirty = true;
        }
      }
    }

    if (anyActive || isMoving || supernova) {
      posAttr.needsUpdate = true;
      burstAttr.needsUpdate = true;
    }
    if (holeDirty) {
      holeTexture.needsUpdate = true;
    }
  }

  function resize(width, height) {
    aspectRatio = width / Math.max(height, 1);
    uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
  }

  function dispose() {
    renderMount.remove(points);
    geometry.dispose();
    material.dispose();
    holeTexture.dispose();
  }

  return {
    points,
    uniforms,
    holeTexture,
    updatePointerFromClient,
    releasePointer,
    setForceMode,
    setTemporaryAttract,
    triggerSupernova,
    setVisible,
    setParams,
    update,
    resize,
    dispose
  };
}
