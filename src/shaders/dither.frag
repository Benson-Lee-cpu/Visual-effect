precision highp float;

uniform sampler2D tDiffuse;
uniform sampler2D uAsciiAtlas;
uniform float uAsciiCount;
uniform vec2 uResolution;
uniform float uDpr;
uniform float uPixelSize;
uniform vec3 uDarkColor;
uniform vec3 uLightColor;
uniform float uLightBg;
uniform float uContrast;
uniform float uBias;
uniform int uShaderMode; // 0: Dither, 1: ASCII, 2: Halftone, 3: Pixelate, 4: Raw
uniform int uSplitMode;  // 0: Off, 1: Split X (vertical divider), 2: Scan Y (horizontal beam)
uniform float uSplitPos; // 0.0 .. 1.0

varying vec2 vUv;

float bayer4x4(vec2 pos) {
  int x = int(mod(pos.x, 4.0));
  int y = int(mod(pos.y, 4.0));
  int index = y * 4 + x;

  if (index == 0) return 0.0 / 16.0;
  if (index == 1) return 8.0 / 16.0;
  if (index == 2) return 2.0 / 16.0;
  if (index == 3) return 10.0 / 16.0;
  if (index == 4) return 12.0 / 16.0;
  if (index == 5) return 4.0 / 16.0;
  if (index == 6) return 14.0 / 16.0;
  if (index == 7) return 6.0 / 16.0;
  if (index == 8) return 3.0 / 16.0;
  if (index == 9) return 11.0 / 16.0;
  if (index == 10) return 1.0 / 16.0;
  if (index == 11) return 9.0 / 16.0;
  if (index == 12) return 15.0 / 16.0;
  if (index == 13) return 7.0 / 16.0;
  if (index == 14) return 13.0 / 16.0;
  return 5.0 / 16.0;
}

float smoothCircleMask(vec2 centeredUv, float radius, float aa) {
  float dist = length(centeredUv);
  return 1.0 - smoothstep(max(radius - aa, 0.0), radius + aa, dist);
}

void main() {
  vec4 rawTex = texture2D(tDiffuse, vUv);

  // Dual-Shader Split / Scanline Reveal
  bool showRawSide = false;
  float beamGlow = 0.0;
  float hairLine = 0.0;

  if (uSplitMode > 0 && uShaderMode != 4) {
    float coord = (uSplitMode == 1) ? vUv.x : (1.0 - vUv.y);
    float dist = abs(coord - uSplitPos);
    showRawSide = coord < uSplitPos;

    float pxAxis = (uSplitMode == 1) ? uResolution.x : uResolution.y;
    float pxDist = dist * pxAxis / max(uDpr, 1.0);
    hairLine = 1.0 - smoothstep(0.5, 1.6, pxDist);
    beamGlow = exp(-pxDist * 0.22);
  }

  vec3 lineColor = mix(uLightColor, uDarkColor, uLightBg);

  if (uShaderMode == 4 || showRawSide) {
    if (rawTex.a < 0.02) {
      if (hairLine > 0.01) {
        gl_FragColor = vec4(lineColor, hairLine * 0.35);
      } else {
        gl_FragColor = vec4(0.0);
      }
      return;
    }
    vec3 col = mix(rawTex.rgb, lineColor, clamp(beamGlow * 0.55 + hairLine * 0.65, 0.0, 1.0));
    gl_FragColor = vec4(col, rawTex.a);
    return;
  }

  // Keep enough physical pixels per cell even at minimum Cell Size so every dot stays smoothly round
  float baseScale = (uShaderMode == 1)
    ? max(uPixelSize * 4.0, 2.6)
    : (uShaderMode == 2
        ? max(uPixelSize * 2.5, 2.2)
        : (uShaderMode == 3
            ? max(uPixelSize * 2.2, 2.0)
            : max(uPixelSize * 2.0, 1.8)));

  float scale = baseScale * max(uDpr, 1.0);
  vec2 cellSize = (uShaderMode == 1)
    ? vec2(scale * 0.68, scale) / uResolution
    : vec2(scale) / uResolution;

  vec2 cellIndex = floor(vUv / cellSize);
  vec2 quantizedUv = cellIndex * cellSize + cellSize * 0.5;
  vec4 texel = texture2D(tDiffuse, quantizedUv);

  // Transparent background outside the 3D sculpture
  if (texel.a < 0.02) {
    if (hairLine > 0.01) {
      gl_FragColor = vec4(lineColor, hairLine * 0.35);
    } else {
      gl_FragColor = vec4(0.0);
    }
    return;
  }

  float rawLum = dot(texel.rgb, vec3(0.299, 0.587, 0.114));
  float luminance = clamp((rawLum - 0.5) * uContrast + 0.5 + uBias, 0.0, 1.0);

  vec2 cellUv = fract(vUv / cellSize);
  vec2 centeredUv = cellUv - vec2(0.5);
  float aa = clamp(1.15 / max(scale, 2.0), 0.04, 0.22);

  vec3 fgCol = mix(uLightColor, uDarkColor, uLightBg);
  float fgStrength = mix(luminance, 1.0 - luminance, uLightBg);

  vec3 outColor = fgCol;
  float outAlpha = 0.0;

  if (uShaderMode == 1) {
    // ASCII: punchy typographic density ramp with solid ink & gamma lift so highlights never wash out
    float boosted = clamp(0.16 + pow(clamp(fgStrength, 0.0, 1.0), 0.68) * 0.84, 0.0, 0.999);
    float charIndex = floor(boosted * uAsciiCount);
    float atlasU = (charIndex + clamp(cellUv.x, 0.02, 0.98)) / uAsciiCount;
    float glyphAlpha = texture2D(uAsciiAtlas, vec2(atlasU, clamp(cellUv.y, 0.02, 0.98))).a;
    float roundFallback = smoothCircleMask(centeredUv, 0.22 + boosted * 0.24, aa);
    float tinyBlend = 1.0 - smoothstep(4.5, 8.5, scale);
    float shape = mix(glyphAlpha, roundFallback, tinyBlend * 0.65);
    outAlpha = shape * (0.74 + 0.26 * boosted);
  } else if (uShaderMode == 0) {
    // Dither: Bayer 4x4 pattern rendered as crisp anti-aliased circular dots (matching circular particles)
    float threshold = bayer4x4(cellIndex);
    float activeDot = step(threshold, fgStrength);
    float radius = mix(0.32, 0.47, fgStrength);
    outAlpha = activeDot * smoothCircleMask(centeredUv, radius, aa);
  } else if (uShaderMode == 2) {
    // Halftone: variable-radius smooth circular dots with transparent gaps
    float radius = sqrt(clamp(fgStrength, 0.0, 1.0)) * 0.50;
    outAlpha = smoothCircleMask(centeredUv, radius, aa);
  } else {
    // Pixelate: quantized tone rendered as smooth circular dot-matrix beads
    float stepped = floor(luminance * 4.0 + 0.5) / 4.0;
    outColor = mix(uDarkColor, uLightColor, stepped);
    outAlpha = smoothCircleMask(centeredUv, 0.45, aa);
  }

  if (uSplitMode > 0) {
    outColor = mix(outColor, lineColor, clamp(beamGlow * 0.55 + hairLine * 0.65, 0.0, 1.0));
    outAlpha = max(outAlpha, hairLine * 0.35);
  }

  if (outAlpha < 0.02) {
    gl_FragColor = vec4(0.0);
    return;
  }

  gl_FragColor = vec4(outColor, clamp(outAlpha, 0.0, 1.0));
}
