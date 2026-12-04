precision highp float;

uniform vec3 uColor;
uniform float uFade;
uniform float uMaxBurst;
uniform float uShape; // 0.0: Circle, 1.0: Square

varying float vBurst;

void main() {
  if (vBurst < 0.005 || uMaxBurst < 0.02) {
    discard;
  }

  float shapeAlpha = 1.0;
  if (uShape < 0.5) {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) {
      discard;
    }
    shapeAlpha = 1.0 - smoothstep(0.36, 0.5, dist);
  }

  float burstAlpha = smoothstep(0.01, 0.26, vBurst) * (1.0 - uFade * 0.18);
  float alpha = shapeAlpha * burstAlpha;

  if (alpha < 0.03) {
    discard;
  }

  gl_FragColor = vec4(uColor, alpha);
}
