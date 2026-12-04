uniform float uTime;
uniform float uPixelRatio;
uniform float uParticleSize;
uniform float uTurbulence;

attribute float aBurst;
attribute vec3 aSeed;

varying float vBurst;

void main() {
  vBurst = aBurst;

  vec3 pos = position;
  if (aBurst > 0.01) {
    float shimmer = sin(uTime * 8.0 + aSeed.x * 24.0) * 0.018 * aBurst * uTurbulence;
    pos.x += shimmer;
    pos.y += cos(uTime * 7.0 + aSeed.y * 24.0) * 0.018 * aBurst * uTurbulence;
  }

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float baseSize = (0.85 + uParticleSize * 8.2) * uPixelRatio;
  float landScale = smoothstep(0.0, 0.24, aBurst);
  float burstScale = mix(0.28, 1.55, landScale * 0.65 + aBurst * 0.35);
  gl_PointSize = clamp((baseSize * burstScale) / max(-mvPosition.z, 0.5), 1.0, 28.0 * uPixelRatio);
}
