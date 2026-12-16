export const VERTEX_SHADER_SOURCE = `#version 300 es
precision highp float;

const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);

out vec2 vScreenUv;

void main() {
  vec2 p = POS[gl_VertexID];
  vScreenUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;

in vec2 vScreenUv;
out vec4 fragColor;

uniform sampler2D uColorTex;
uniform sampler2D uDepthTex;

uniform vec2  uResolution;       // canvas pixel dimensions
uniform vec2  uTexResolution;    // source image pixel dimensions
uniform float uPan;              // horizontal panoramic pan [0..1]
uniform float uFitMode;          // 0.0 = cover (panoramic rooms), 1.0 = contain (machine close-ups)
uniform float uZoom;             // cinematic camera zoom (>= 1.0)
uniform vec2  uZoomFocus;        // normalized top-down focus point for zoom (default 0.5, 0.5)
uniform vec2  uParallax;         // subtle pointer parallax [-1..1]
uniform float uTime;             // seconds

uniform float uAnaglyph;         // 1.0 = Dubois Red/Cyan ON, 0.0 = 2D OFF
uniform float uConvergence;      // C0 plane: 0.45 rooms, 0.50 close-ups
uniform float uStereoSeparation; // max UV disparity (calibrated by stereoScale)

uniform vec2  uLightUv;          // flashlight screen UV [0..1] (bottom-left origin)
uniform float uLightOn;          // 0.0..1.0 smoothed flashlight intensity
uniform float uLightRadius;      // beam radius in viewport height units
uniform float uAmbientLevel;     // darkness floor (0.14..0.38)
uniform float uFlicker;          // subtle electromagnetic flicker multiplier
uniform float uDustAmount;       // microscopic dust intensity [0..1]
uniform vec2  uShakeOffset;      // camera shake in UV

vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

vec3 linearToSrgb(vec3 c) {
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}

// Eric Dubois (2001) optimal Red-Left / Cyan-Right projection matrices
const mat3 DUBOIS_L = mat3(
   0.456100, -0.0400822, -0.0152161,
   0.500484, -0.0378246, -0.0205971,
   0.176381, -0.0157589, -0.00546856
);

const mat3 DUBOIS_R = mat3(
  -0.0434706,  0.378476, -0.0721527,
  -0.0879388,  0.733640, -0.1129610,
  -0.00155529,-0.0184503, 1.2264000
);

// Convert bottom-left screen UV [0..1] to top-down scene image UV [0..1]
vec2 screenToSceneUv(vec2 screenUv) {
  float viewAspect = uResolution.x / max(uResolution.y, 1.0);
  float texAspect  = uTexResolution.x / max(uTexResolution.y, 1.0);

  // Convert to top-down [0..1] to match WebGL texture row 0 = image top
  vec2 uv = vec2(screenUv.x + uShakeOffset.x, (1.0 - screenUv.y) - uShakeOffset.y);

  // Apply cinematic zoom around focal point
  float z = max(1.0, uZoom);
  if (z > 1.0001) {
    uv = (uv - uZoomFocus) / z + uZoomFocus;
  }

  if (uFitMode > 0.5) {
    // CONTAIN: preserves 100% of machine close-ups on 20:9 phones and 16:10 tablets
    if (viewAspect > texAspect) {
      float widthFrac = texAspect / viewAspect;
      float padX = (1.0 - widthFrac) * 0.5;
      uv.x = (uv.x - padX) / widthFrac;
    } else {
      float heightFrac = viewAspect / texAspect;
      float padY = (1.0 - heightFrac) * 0.5;
      uv.y = (uv.y - padY) / heightFrac;
    }
    return uv;
  }

  // COVER: fills full viewport with smooth horizontal pan for 21:9 panoramic rooms
  if (texAspect > viewAspect) {
    float visibleWidth = viewAspect / texAspect;
    float maxPanOffset = max(0.0, 1.0 - visibleWidth);
    uv.x = uv.x * visibleWidth + clamp(uPan, 0.0, 1.0) * maxPanOffset;
  } else {
    float visibleHeight = texAspect / viewAspect;
    float offsetY = (1.0 - visibleHeight) * 0.5;
    uv.y = uv.y * visibleHeight + offsetY;
  }
  return uv;
}

float sampleSmoothDepth(vec2 uv) {
  vec2 px = 2.0 / max(uTexResolution, vec2(1.0));
  float d0 = texture(uDepthTex, clamp(uv, 0.002, 0.998)).r;
  float d1 = texture(uDepthTex, clamp(uv + vec2( px.x,  0.0), 0.002, 0.998)).r;
  float d2 = texture(uDepthTex, clamp(uv + vec2(-px.x,  0.0), 0.002, 0.998)).r;
  float d3 = texture(uDepthTex, clamp(uv + vec2( 0.0,  px.y), 0.002, 0.998)).r;
  float d4 = texture(uDepthTex, clamp(uv + vec2( 0.0, -px.y), 0.002, 0.998)).r;
  return d0 * 0.40 + (d1 + d2 + d3 + d4) * 0.15;
}

vec3 computeDepthNormal(vec2 uv) {
  vec2 px = 2.5 / max(uTexResolution, vec2(1.0));
  float dL = texture(uDepthTex, clamp(uv - vec2(px.x, 0.0), 0.002, 0.998)).r;
  float dR = texture(uDepthTex, clamp(uv + vec2(px.x, 0.0), 0.002, 0.998)).r;
  float dU = texture(uDepthTex, clamp(uv - vec2(0.0, px.y), 0.002, 0.998)).r;
  float dD = texture(uDepthTex, clamp(uv + vec2(0.0, px.y), 0.002, 0.998)).r;
  return normalize(vec3((dL - dR) * 2.4, (dU - dD) * 2.4, 0.45));
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Microscopic circular blurred dust particles illuminated by the flashlight cone
float dustLayer(vec2 screenUv, float scale, float speed, float depthShift, float time) {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = vec2(screenUv.x * aspect, screenUv.y) * scale;
  p.x += time * speed * 0.18 + uParallax.x * depthShift * 1.4;
  p.y += sin(time * speed * 0.35 + p.x * 0.4) * 0.18 + time * speed * 0.09 + uParallax.y * depthShift;

  vec2 cell = floor(p);
  vec2 local = fract(p) - 0.5;

  float rnd = hash21(cell);
  if (rnd < 0.78) return 0.0;

  vec2 jitter = vec2(hash21(cell + 13.7) - 0.5, hash21(cell + 29.3) - 0.5) * 0.52;
  jitter.x += sin(time * (0.4 + rnd) + rnd * 12.0) * 0.08;
  jitter.y += cos(time * (0.3 + rnd) + rnd * 9.0) * 0.08;

  float dist = length(local - jitter);
  float radius = mix(0.042, 0.088, fract(rnd * 19.7));
  float mote = smoothstep(radius, radius * 0.12, dist);
  float twinkle = 0.65 + 0.35 * sin(time * 1.7 + rnd * 40.0);
  return mote * twinkle * 0.52;
}

vec3 renderEye(vec2 baseSceneUv, vec2 screenUv, float eyeSign) {
  float initialDepth = sampleSmoothDepth(baseSceneUv);
  float relDepth = initialDepth - uConvergence;

  // Slightly gentler head parallax on contain close-ups so control faces remain locked
  float parallaxScale = (uFitMode > 0.5) ? 0.45 : 1.0;
  vec2 parallaxOffset = uParallax * relDepth * vec2(0.008, 0.006) * parallaxScale;
  float stereoShift = (uAnaglyph > 0.5) ? (eyeSign * relDepth * uStereoSeparation) : 0.0;

  vec2 probeUv = clamp(baseSceneUv + parallaxOffset + vec2(stereoShift * 0.55, 0.0), 0.002, 0.998);
  float refinedDepth = sampleSmoothDepth(probeUv);
  float refinedRel = refinedDepth - uConvergence;
  float finalShift = (uAnaglyph > 0.5) ? (eyeSign * refinedRel * uStereoSeparation) : 0.0;

  vec2 sampleUv = clamp(baseSceneUv + parallaxOffset + vec2(finalShift, 0.0), 0.002, 0.998);
  vec3 albedo = srgbToLinear(texture(uColorTex, sampleUv).rgb);

  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 delta = (screenUv - uLightUv) * vec2(aspect, 1.0);
  float dist = length(delta);

  float outerCone = smoothstep(uLightRadius, uLightRadius * 0.12, dist);
  float hotCore   = smoothstep(uLightRadius * 0.42, 0.0, dist);
  float beam = (outerCone * 0.85 + hotCore * 0.45) * uLightOn * uFlicker;

  vec3 normal = computeDepthNormal(sampleUv);
  vec3 lightDir = normalize(vec3((uLightUv.x - screenUv.x) * aspect * 1.4, (screenUv.y - uLightUv.y) * 1.4, 0.55));
  float ndotl = mix(0.74, 1.24, clamp(dot(normal, lightDir) * 0.5 + 0.5, 0.0, 1.0));
  float depthAtten = mix(0.78, 1.16, refinedDepth);

  vec3 lightTint = vec3(1.02, 0.99, 0.93);
  vec3 ambientTint = vec3(0.80, 0.85, 0.90) * uAmbientLevel;

  vec3 lit = albedo * (ambientTint + lightTint * beam * ndotl * depthAtten * 1.38);

  if (uDustAmount > 0.01) {
    vec2 dustUvNear = screenUv + vec2(eyeSign * uAnaglyph * uStereoSeparation * 0.85, 0.0);
    vec2 dustUvMid  = screenUv + vec2(eyeSign * uAnaglyph * uStereoSeparation * 0.30, 0.0);
    float dNear = dustLayer(dustUvNear, 14.0, 0.24, 0.65, uTime);
    float dMid  = dustLayer(dustUvMid,  22.0, 0.14, 0.30, uTime + 11.3);
    float dustVis = (0.12 + beam * 1.12) * uDustAmount;
    lit += vec3(0.84, 0.86, 0.84) * (dNear * 0.55 + dMid * 0.38) * dustVis * 0.40;
  }

  return lit;
}

void main() {
  vec2 baseSceneUv = screenToSceneUv(vScreenUv);

  // Clean charcoal pillarbox/letterbox outside bounds in contain mode
  if (uFitMode > 0.5 && (baseSceneUv.x < 0.0 || baseSceneUv.x > 1.0 || baseSceneUv.y < 0.0 || baseSceneUv.y > 1.0)) {
    fragColor = vec4(0.043, 0.051, 0.059, 1.0);
    return;
  }

  vec3 outLinear;
  if (uAnaglyph > 0.5) {
    vec3 leftLin  = renderEye(baseSceneUv, vScreenUv, -1.0);
    vec3 rightLin = renderEye(baseSceneUv, vScreenUv,  1.0);
    outLinear = clamp(DUBOIS_L * leftLin + DUBOIS_R * rightLin, 0.0, 1.0);
  } else {
    outLinear = renderEye(baseSceneUv, vScreenUv, 0.0);
  }

  vec2 vig = vScreenUv * 2.0 - 1.0;
  float vignette = 1.0 - dot(vig, vig) * 0.20;
  outLinear *= clamp(vignette, 0.48, 1.0);

  float grain = (hash21(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * 0.013;
  vec3 finalSrgb = clamp(linearToSrgb(outLinear) + grain, 0.0, 1.0);

  fragColor = vec4(finalSrgb, 1.0);
}
`;
