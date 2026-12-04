// Off-main-thread Binary STL parser + normalizer to prevent UI freezes on large models
self.onmessage = (event) => {
  const { buffer, targetSize = 2.25, rotateX = 0 } = event.data;

  try {
    if (!buffer || buffer.byteLength < 84) {
      self.postMessage({ fallback: true });
      return;
    }

    const view = new DataView(buffer);
    const triCount = view.getUint32(80, true);
    const expectedSize = 84 + triCount * 50;

    // If size doesn't match binary STL, let main-thread STLLoader handle ASCII STL
    if (triCount === 0 || expectedSize !== buffer.byteLength) {
      self.postMessage({ fallback: true });
      return;
    }

    const vertexCount = triCount * 3;
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);

    const cosR = rotateX ? Math.cos(rotateX) : 1;
    const sinR = rotateX ? Math.sin(rotateX) : 0;

    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;

    let offset = 84;
    let outIdx = 0;

    for (let i = 0; i < triCount; i += 1) {
      // Skip stored normal (12 bytes); compute clean face normal from vertices
      offset += 12;

      let x0 = view.getFloat32(offset, true);
      let y0 = view.getFloat32(offset + 4, true);
      let z0 = view.getFloat32(offset + 8, true);

      let x1 = view.getFloat32(offset + 12, true);
      let y1 = view.getFloat32(offset + 16, true);
      let z1 = view.getFloat32(offset + 20, true);

      let x2 = view.getFloat32(offset + 24, true);
      let y2 = view.getFloat32(offset + 28, true);
      let z2 = view.getFloat32(offset + 32, true);

      // 36 bytes vertices + 2 bytes attribute byte count
      offset += 38;

      if (rotateX !== 0) {
        const ny0 = y0 * cosR - z0 * sinR;
        const nz0 = y0 * sinR + z0 * cosR;
        y0 = ny0;
        z0 = nz0;

        const ny1 = y1 * cosR - z1 * sinR;
        const nz1 = y1 * sinR + z1 * cosR;
        y1 = ny1;
        z1 = nz1;

        const ny2 = y2 * cosR - z2 * sinR;
        const nz2 = y2 * sinR + z2 * cosR;
        y2 = ny2;
        z2 = nz2;
      }

      // Face normal via cross product
      const ax = x1 - x0;
      const ay = y1 - y0;
      const az = z1 - z0;
      const bx = x2 - x0;
      const by = y2 - y0;
      const bz = z2 - z0;

      let nx = ay * bz - az * by;
      let ny = az * bx - ax * bz;
      let nz = ax * by - ay * bx;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      positions[outIdx] = x0;
      positions[outIdx + 1] = y0;
      positions[outIdx + 2] = z0;
      positions[outIdx + 3] = x1;
      positions[outIdx + 4] = y1;
      positions[outIdx + 5] = z1;
      positions[outIdx + 6] = x2;
      positions[outIdx + 7] = y2;
      positions[outIdx + 8] = z2;

      normals[outIdx] = nx;
      normals[outIdx + 1] = ny;
      normals[outIdx + 2] = nz;
      normals[outIdx + 3] = nx;
      normals[outIdx + 4] = ny;
      normals[outIdx + 5] = nz;
      normals[outIdx + 6] = nx;
      normals[outIdx + 7] = ny;
      normals[outIdx + 8] = nz;

      outIdx += 9;

      if (x0 < minX) minX = x0;
      if (y0 < minY) minY = y0;
      if (z0 < minZ) minZ = z0;
      if (x0 > maxX) maxX = x0;
      if (y0 > maxY) maxY = y0;
      if (z0 > maxZ) maxZ = z0;

      if (x1 < minX) minX = x1;
      if (y1 < minY) minY = y1;
      if (z1 < minZ) minZ = z1;
      if (x1 > maxX) maxX = x1;
      if (y1 > maxY) maxY = y1;
      if (z1 > maxZ) maxZ = z1;

      if (x2 < minX) minX = x2;
      if (y2 < minY) minY = y2;
      if (z2 < minZ) minZ = z2;
      if (x2 > maxX) maxX = x2;
      if (y2 > maxY) maxY = y2;
      if (z2 > maxZ) maxZ = z2;
    }

    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const maxAxis = Math.max(maxX - minX, maxY - minY, maxZ - minZ) || 1;
    const scale = targetSize / maxAxis;

    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = (positions[i] - cx) * scale;
      positions[i + 1] = (positions[i + 1] - cy) * scale;
      positions[i + 2] = (positions[i + 2] - cz) * scale;
    }

    self.postMessage({ positions, normals }, [positions.buffer, normals.buffer]);
  } catch (err) {
    self.postMessage({ fallback: true, error: String(err) });
  }
};
