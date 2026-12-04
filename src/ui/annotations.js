import * as THREE from 'three';

// 3D Surface Annotations (Curatorial Hotspots pinned to local model coordinates)
export function createAnnotationsSystem({
  layerEl,
  camera,
  modelContainer,
  onFocusRequest,
  onCountChange
}) {
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const worldPos = new THREE.Vector3();
  const worldNormal = new THREE.Vector3();
  const toCamera = new THREE.Vector3();
  const proj = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();

  let pins = [];
  let activePinId = null;
  let visible = true;
  let nextId = 1;

  function notifyCount() {
    if (onCountChange) onCountChange(pins.length);
  }

  function renumberPins() {
    pins.forEach((pin, idx) => {
      const label = String(idx + 1).padStart(2, '0');
      pin.badgeEl.textContent = label;
    });
  }

  function setActivePin(id) {
    activePinId = id;
    pins.forEach((pin) => {
      const isActive = pin.id === activePinId;
      pin.rootEl.classList.toggle('is-open', isActive);
      pin.badgeEl.setAttribute('aria-expanded', String(isActive));
    });
  }

  function removePin(id) {
    const idx = pins.findIndex((p) => p.id === id);
    if (idx === -1) return;
    pins[idx].rootEl.remove();
    pins.splice(idx, 1);
    if (activePinId === id) activePinId = null;
    renumberPins();
    notifyCount();
  }

  function clearAll() {
    pins.forEach((p) => p.rootEl.remove());
    pins = [];
    activePinId = null;
    notifyCount();
  }

  function setVisible(show) {
    visible = Boolean(show);
    if (layerEl) {
      layerEl.hidden = !visible;
    }
    if (!visible) {
      setActivePin(null);
    }
  }

  function addPinAtLocal(localPoint, localNormal, title, body) {
    if (!layerEl) return null;
    const id = nextId++;
    const numStr = String(pins.length + 1).padStart(2, '0');

    const rootEl = document.createElement('div');
    rootEl.className = 'pin-anchor';

    const badgeEl = document.createElement('button');
    badgeEl.type = 'button';
    badgeEl.className = 'pin-dot';
    badgeEl.textContent = numStr;
    badgeEl.setAttribute('aria-label', `Annotation ${numStr}`);
    badgeEl.setAttribute('aria-expanded', 'false');

    const cardEl = document.createElement('div');
    cardEl.className = 'pin-card';

    const headerEl = document.createElement('div');
    headerEl.className = 'pin-card-head';

    const titleEl = document.createElement('div');
    titleEl.className = 'pin-card-title';
    titleEl.contentEditable = 'true';
    titleEl.spellcheck = false;
    titleEl.textContent = title || `Detail ${numStr}`;

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'pin-card-del';
    delBtn.textContent = '×';
    delBtn.setAttribute('aria-label', 'Delete annotation');

    const bodyEl = document.createElement('div');
    bodyEl.className = 'pin-card-body';
    bodyEl.contentEditable = 'true';
    bodyEl.spellcheck = false;
    bodyEl.textContent = body || 'Click to edit material note, dimensions, or curatorial story.';

    headerEl.appendChild(titleEl);
    headerEl.appendChild(delBtn);
    cardEl.appendChild(headerEl);
    cardEl.appendChild(bodyEl);
    rootEl.appendChild(badgeEl);
    rootEl.appendChild(cardEl);
    layerEl.appendChild(rootEl);

    const pin = {
      id,
      localPos: localPoint.clone(),
      localNormal: localNormal.clone().normalize(),
      rootEl,
      badgeEl,
      cardEl
    };

    badgeEl.addEventListener('click', (event) => {
      event.stopPropagation();
      const willOpen = activePinId !== id;
      setActivePin(willOpen ? id : null);
      if (willOpen && onFocusRequest) {
        onFocusRequest(pin.localPos, pin.localNormal);
      }
    });

    cardEl.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });

    delBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      removePin(id);
    });

    pins.push(pin);
    notifyCount();
    return pin;
  }

  function tryAddPinFromClient(clientX, clientY) {
    const mesh = modelContainer.getMesh ? modelContainer.getMesh() : null;
    if (!mesh) return false;

    const w = Math.max(window.innerWidth || document.documentElement.clientWidth || 1, 1);
    const h = Math.max(window.innerHeight || document.documentElement.clientHeight || 1, 1);
    ndc.set((clientX / w) * 2 - 1, -(clientY / h) * 2 + 1);

    modelContainer.group.updateWorldMatrix(true, true);
    camera.updateMatrixWorld();
    raycaster.setFromCamera(ndc, camera);

    const hits = raycaster.intersectObject(mesh, false);
    if (!hits.length) return false;

    const hit = hits[0];
    const localPoint = modelContainer.group.worldToLocal(hit.point.clone());

    let localNormal = new THREE.Vector3(0, 0, 1);
    if (hit.face && hit.face.normal) {
      localNormal.copy(hit.face.normal);
      if (modelContainer.axisPivot) {
        localNormal.applyQuaternion(modelContainer.axisPivot.quaternion);
      }
      localNormal.normalize();
    }

    const pin = addPinAtLocal(localPoint, localNormal);
    if (pin) {
      setVisible(true);
      setActivePin(pin.id);
    }
    return Boolean(pin);
  }

  function update() {
    if (!visible || !pins.length) return;
    const w = window.innerWidth || document.documentElement.clientWidth;
    const h = window.innerHeight || document.documentElement.clientHeight;
    if (w <= 0 || h <= 0) return;

    modelContainer.group.updateWorldMatrix(true, false);
    normalMatrix.getNormalMatrix(modelContainer.group.matrixWorld);

    for (let i = 0; i < pins.length; i += 1) {
      const pin = pins[i];
      worldPos.copy(pin.localPos).applyMatrix4(modelContainer.group.matrixWorld);
      worldNormal.copy(pin.localNormal).applyMatrix3(normalMatrix).normalize();

      toCamera.copy(camera.position).sub(worldPos).normalize();
      const facing = worldNormal.dot(toCamera);

      proj.copy(worldPos).project(camera);
      const sx = (proj.x * 0.5 + 0.5) * w;
      const sy = (-proj.y * 0.5 + 0.5) * h;

      const inFront = proj.z >= -1 && proj.z <= 1;
      pin.rootEl.style.display = inFront ? '' : 'none';
      if (!inFront) continue;

      pin.rootEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      pin.rootEl.classList.toggle('is-occluded', facing < -0.05 && pin.id !== activePinId);

      // Flip card to left side if near right edge of viewport
      const flipLeft = sx > w - 260;
      pin.rootEl.classList.toggle('is-card-left', flipLeft);
    }
  }

  function addPinByLocalRay(dirX, dirY, dirZ, title, body) {
    const mesh = modelContainer.getMesh ? modelContainer.getMesh() : null;
    if (!mesh) return null;

    modelContainer.group.updateWorldMatrix(true, true);
    const dir = new THREE.Vector3(dirX, dirY, dirZ).normalize();
    const localOrigin = dir.clone().multiplyScalar(4.0);
    const localTarget = new THREE.Vector3(0, dirY * 0.35, 0);
    const worldOrigin = modelContainer.group.localToWorld(localOrigin.clone());
    const worldTarget = modelContainer.group.localToWorld(localTarget.clone());
    const worldDir = worldTarget.sub(worldOrigin).normalize();

    raycaster.set(worldOrigin, worldDir);
    const hits = raycaster.intersectObject(mesh, false);
    if (!hits.length) return null;

    const hit = hits[0];
    const localPoint = modelContainer.group.worldToLocal(hit.point.clone());
    let localNormal = dir.clone();
    if (hit.face && hit.face.normal) {
      localNormal.copy(hit.face.normal);
      if (modelContainer.axisPivot) {
        localNormal.applyQuaternion(modelContainer.axisPivot.quaternion);
      }
      localNormal.normalize();
    }
    return addPinAtLocal(localPoint, localNormal, title, body);
  }

  return {
    tryAddPinFromClient,
    addPinAtLocal,
    addPinByLocalRay,
    clearAll,
    setVisible,
    setActivePin,
    hasOpenPin: () => activePinId !== null,
    getCount: () => pins.length,
    update
  };
}
