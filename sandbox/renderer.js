// Sandbox renderer — WebGL2, CS412 hw5/hw6 style. Test harness only: the real
// scene's lighting/camera belong to teammates. Phong with two point lights in
// eye space, inverse-transpose normals, hw5 material uniforms, plus a simple
// distance fog so the sandbox reads as "underwater".

import { createCube, createCylinder, createSphere, createCone, createTorus, createPlane, createHemisphere }
  from '../src/geometry/primitives.js';
import { multiply, perspective, transformPoint, transformDirection} from '../src/math/transforms.js';
import { shaderSettings } from './shaderUI.js';

// Shared GLSL function for water rendering, used in both the main fragment shader 
// and the sky dome shader. It computes a water color based on the view direction, 
// camera depth, and a depth rate that controls how quickly the color changes with depth. 
const SHARED_WATER_GLSL = `
vec3 getDirectionalWaterColor(vec3 dir, vec3 baseWaterColor, float camDepth, float depthRate) {
  // Normalized value based on camDepth and depthRate, 
  // used to fade the surface color into the deep water color
  float surfaceFade = exp(-depthRate * camDepth * 0.6);

  // Dark water color at the bottom, 25% of the base water color (75% darker)
  vec3 abyss = baseWaterColor * 0.25;
  // Bright water color at the surface, 140-240% of the base water color (40%-140% brighter),
  // based on the surfaceFade factor, which goes to 1.0 as the camera approaches the surface
  vec3 zenith = baseWaterColor * (1.0 + 1.4 * surfaceFade);

  // Mix the colors based on the view direction's y component (-1.0 to 1.0), 
  // which represents the vertical angle of the view.
  // Smoothstep clamps dir.y between -0.7 and 0.85
  // giving us a 0.0 - 1.0 value based on that, creating a smooth transition 
  // between the abyss and zenith colors.
  // There are two mixes: for when dir.y is below 0.0 (looking down) 
  // and the other for when dir.y is above 0.0 (looking up).
  //-----------------------------------------------------------------------
  vec3 waterColor = mix(abyss, baseWaterColor, smoothstep(-0.7, 0.0, dir.y));
  waterColor = mix(waterColor, zenith, smoothstep(0.0, 0.85, dir.y));

  // Overhead sun-shaft glow near the surface (tinted by base water color so it fades properly)
  float sunGlare = pow(max(dir.y, 0.0), 6.0) * 0.35 * surfaceFade;
  waterColor += baseWaterColor * sunGlare;

  return waterColor;
}`;

const SHARED_FOG_GLSL = `
// Beer-Lambert Law for light attenuation: I = I_0 * e^(-sigma * depth) 
// Mixes light when it enters a medium, only partially implemented only to return the
// amount of light that survived not the actual color
vec3 transmittance(vec3 sigma, float distance) 
{
  return exp(-sigma * distance);
}

vec3 applyWaterFog(vec3 color, vec3 waterColor, vec3 sigmaView,
                   float fogDensity, float fogScale, float dist) {
    vec3 viewT = transmittance(sigmaView * fogScale, dist);
    vec3 result = mix(waterColor, color, viewT);

    float fogDist = fogDensity * fogScale * dist;
    float fog = 1.0 - exp(-fogDist * fogDist);
    return mix(result, waterColor, clamp(fog, 0.0, 1.0));
}`;

const NIGHT_HORIZON = [0.035, 0.055, 0.095];
const SHARED_HORIZON_GLSL = `
const vec3 HORIZON_COLOR = vec3(${NIGHT_HORIZON.join(', ')});`;

const SKYBOX_VS = `#version 300 es
layout(location=0) in vec3 aPosition;
layout(location=2) in vec2 aTexCoord;

uniform mat4 uModelView;
uniform mat4 uProjection;

out vec2 vTexCoord;
out float vHeight;

void main(){
  vTexCoord = aTexCoord;
  vHeight = aPosition.y;
  gl_Position = uProjection * uModelView * vec4(aPosition, 1.0);
}
`;

const SKYBOX_FS = `#version 300 es
precision mediump float;

in vec2 vTexCoord;
in float vHeight;
uniform sampler2D uTexture;
${SHARED_HORIZON_GLSL}

out vec4 fragColor;

void main(){
  vec3 skyColor = texture(uTexture, vTexCoord).rgb;
  float fade = smoothstep(0.0, 0.2, vHeight);
  fragColor = vec4(mix(HORIZON_COLOR, skyColor, fade), 1.0);
}
`;

const ABOVESEA_VS = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;

uniform mat4 uModelView;
uniform mat4 uWorld;
uniform mat4 uProjection;
uniform float t;

out vec3 vPosition;
out vec3 vNormal;
out vec3 vWorldPos;
out vec2 vLocalXZ;

float random (vec2 st) {
  return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
}

void main() {
  vec4 worldPos = uWorld * vec4(aPosition, 1.0);

  float summation = 0.0;
  float summationX = 0.0;
  float summationZ = 0.0;
  float amp = 0.5;
  float frequency = 2.0 / 5.7;
  float phase = 2.0 * frequency;
  int maxWaves = 12;

  for(int i = 0; i < maxWaves; i++){
    float angle = random(vec2(float(i), 1.0)) * 6.28318;
    vec2 dir = vec2(cos(angle), sin(angle));
    
    float wavePhase = dot(worldPos.xz, dir) * frequency + t * phase;
    summation += amp * sin(wavePhase);
    summationX += frequency * dir.x * amp * cos(wavePhase);
    summationZ += frequency * dir.y * amp * cos(wavePhase);

    amp *= 0.5;
    frequency *= 1.8;
    phase *= 1.1;
  }

  vec3 finalPos = vec3(aPosition.x, aPosition.y + summation, aPosition.z);
  vec3 finalNrm = normalize(vec3(-summationX * 3.0, 1.0, -summationZ * 3.0));

  vec4 p = uModelView * vec4(finalPos, 1.0);
  vPosition = p.xyz;
  vWorldPos = (uWorld * vec4(finalPos, 1.0)).xyz;
  vLocalXZ = aPosition.xz;
  vNormal = mat3(uModelView) * finalNrm;
  gl_Position = uProjection * p;
}
`;

const ABOVESEA_FS = `#version 300 es
precision mediump float;

in vec3 vPosition;
in vec3 vNormal;
in vec3 vWorldPos;
in vec2 vLocalXZ;

uniform vec3 uLightPos;   // eye space
uniform vec3 uColor;

uniform vec3 uCamPos;
uniform vec3 uWaterColor;
uniform vec3 uSigmaView;
uniform float uFogDensity;
uniform float uCamDepth;
uniform float uWaterSurfaceY;
uniform float uColorDepthRate;
uniform float uSurfaceFog;
uniform float uDeepFog;
uniform float uFadeStart;
uniform float uFadeEnd;

${SHARED_FOG_GLSL}
${SHARED_WATER_GLSL}
${SHARED_HORIZON_GLSL}

out vec4 fragColor;
void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(-vPosition);
  vec3 L = normalize(uLightPos - vPosition);
  vec3 H = normalize(L + V);

  if (dot(N, V) < 0.0) N = -N;

  vec3 Ka = 0.25 * uColor;
  float diff = max(dot(N, L), 0.0);
  vec3 diffuse = 0.45 * uColor * diff;
  vec3 waterColor = Ka + diffuse;
  
  float cosTheta = clamp(dot(N,V), 0.0, 1.0);
  float fresnel =  0.02 + (1.0 - 0.02) * pow(1.0 - cosTheta, 5.0);
  vec3 skyColor = vec3(0.05, 0.10, 0.18);
  vec3 surfaceColor = mix(waterColor, skyColor, fresnel);

  float shininess = 180.0;
  float spec = pow(max(dot(N, H), 0.0), shininess);
  vec3 specular = vec3(0.45, 0.65, 0.85) * spec * 0.75;

  //blend distant water into horizon 
  float dist = length(vPosition);
  float horizonFog = clamp((dist - 120.0) / 180.0, 0.0, 1.0);
  vec3 nightHorizon = HORIZON_COLOR;

  vec3 color = mix(surfaceColor + specular, nightHorizon, horizonFog);

  vec3 toFrag = vWorldPos - uCamPos;
  float viewDistance = length(toFrag);
  vec3 dirWaterColor = getDirectionalWaterColor(toFrag / viewDistance, uWaterColor,
                                                uCamDepth, uColorDepthRate);

  if (uCamPos.y < uWaterSurfaceY) {
    float normalizedCamDepth = 1.0 - exp(-uColorDepthRate * uCamDepth);
    float fogScale = mix(uSurfaceFog, uDeepFog, normalizedCamDepth);

    color = applyWaterFog(color, dirWaterColor, uSigmaView,
                          uFogDensity, fogScale, viewDistance);
  }

  vec3 edgeColor = (uCamPos.y < uWaterSurfaceY) ? dirWaterColor : nightHorizon;
  float edge = smoothstep(0.6, 0.95, length(vLocalXZ) / 120.0);
  fragColor = vec4(mix(color, edgeColor, edge), 1.0);
}`;

const VERTEX_SHADER = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
uniform mat4 uModel;
layout(location=2) in vec2 aTexCoord;   // texture coordinates (slot 2, same as createMesh)
uniform mat4 uModelView;
uniform mat4 uProjection;
out vec3 vPosition;
out vec3 vNormal;
out vec3 vWorldNormal;
out vec3 vWorldPos;
out vec2 vTexCoord;
void main() {
  vTexCoord = aTexCoord;                 // passed through untouched, the fragment shader looks them up
  vec4 p = uModelView * vec4(aPosition, 1.0);
  vPosition = p.xyz;
  vWorldPos = (uModel * vec4(aPosition, 1.0)).xyz;
  // Inverse-transpose keeps normals correct under non-uniform part scaling.
  vWorldNormal = transpose(inverse(mat3(uModel))) * aNormal;
  vNormal = transpose(inverse(mat3(uModelView))) * aNormal;
  gl_Position = uProjection * p;
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec3 vPosition;
in vec3 vNormal;
in vec3 vWorldNormal;
in vec3 vWorldPos;
in vec2 vTexCoord;
uniform sampler2D uTexture;   // the material's image, if it has one
uniform bool uUseTexture;     // false = plain uColor, like before textures existed
vec3 baseColor;               // this pixel's surface color, set at the top of main()
uniform vec3 uColor;
uniform vec3 uEmissive;
uniform float uWaterSurfaceY;
out vec4 fragColor;

// Blinn-Phong lighting model with the coefficients being uniform variables 
uniform float uAmbient;
uniform float uDiffuse;
uniform float uSpecular;
uniform float uShininess;
vec3 blinnPhongShading(vec3 lightPos, vec3 objectColor, vec3 lightColor,
                          vec3 normal, vec3 position) 
{
  vec3 N = normalize(normal);
  vec3 L = normalize(lightPos - position);
  vec3 V = normalize(-position);           // <-- Assuming camera is at origin
  vec3 H = normalize(L + V); // Halfway vector

  float diffuse = max(dot(N, L), 0.0);
  float specular = pow(max(dot(N, H), 0.0), uShininess);

  vec3 ambientColor = uAmbient * objectColor * lightColor;
  vec3 diffuseColor = uDiffuse * diffuse * objectColor * lightColor;
  vec3 specularColor = uSpecular * specular * lightColor;

  vec3 blinnPhongLight = ambientColor + diffuseColor + specularColor;
  return blinnPhongLight;
}

// Pseudo-random number from a 2D point
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// 
float noise(vec2 p) {
  vec2 i = floor(p);               // which grid cell we're in
  vec2 f = fract(p);               // position inside the cell, 0 to 1
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);   // smooth easing curve

  float a = hash21(i);                      // a random value at each of the
  float b = hash21(i + vec2(1.0, 0.0));     // four corners of the cell
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);      // blend the corners
}

// The ridge function takes a 2D point and returns a value that 
// is high where the noise is near 0.5 and low where the noise is near 0 or 1,
// this value is used to brighten spots. Alongside the noise function,
// it creates a pattern that looks like ridges or veins.
// The caustic function "reveals" the ridges inputting a moving point into the ridge function.
// --------------------------------------------------------------------
float ridge(vec2 p) { return 1.0 - abs(2.0 * noise(p) - 1.0); }
float caustic(vec2 p, float t) {
  t *= 0.25 ;   // slow down the animation
  // 1. Swirl coordinates using two offset noise fields
  vec2 warp = vec2(
    noise(p * 0.7 + t * 0.15),
    noise(p * 0.7 - t * 0.12 + 9.0)
  ) - 0.5;
  p += warp * 1.6;

  // 2. Layer two counter-scrolling ridge webs at different scales
  float webA = ridge(p * 1.1 + vec2(t * 0.25, t * 0.18));
  float webB = ridge(p * 1.7 - vec2(t * 0.21, -t * 0.27) + 4.0);

  // 3. Isolate ridge intersections into thin, bright filaments
  float combined = 0.5 * (webA + webB);
  return pow(combined, 9.0) * 2.6;
}


uniform vec3  uSigmaSun;
uniform vec3  uSigmaView;
uniform float uSurfaceFog;
uniform float uDeepFog;
uniform float uColorDepthRate;
uniform vec3  uWaterColor;
uniform vec3 uSunLightViewPos;
uniform vec3 uSunLightColor;
uniform float uFogDensity;
uniform float uFogScale;
uniform float uTime;
uniform vec3 uCamPos;
${SHARED_WATER_GLSL}
${SHARED_FOG_GLSL}

uniform vec3  uSpotPos;     // eye space
uniform vec3  uSpotDir;     // eye space, pointing where the light shines
uniform vec3  uSpotColor;   // intensity baked in, e.g. vec3(3.0, 2.8, 2.3)
uniform vec2  uSpotCone;    // (cos outer, cos inner)
vec3 spotLight(vec3 baseColor, vec3 normal, vec3 position) {
  vec3 toL = uSpotPos - position;
  float d = length(toL);
  vec3 L = toL / d;

  float cone = smoothstep(uSpotCone.x, uSpotCone.y, dot(-L, normalize(uSpotDir)));
  vec3 atten = transmittance(uSigmaView * 3.0, d) / (1.0 + 0.01 * d * d);

  vec3 N = normalize(normal);
  vec3 H = normalize(L + normalize(-position));
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), uShininess);

  return cone * atten * uSpotColor * (uDiffuse * diff * baseColor + uSpecular * spec);
}

vec3 underWaterShading(float fragDepth, float camDepth) 
{
  vec3 toCamera = uCamPos - vWorldPos;
  float viewDistance = length(toCamera);
  float normalizedCamDepth = 1.0 - exp(-uColorDepthRate * camDepth);
  //float fogScale = mix(uSurfaceFog, uDeepFog, normalizedCamDepth);
  vec3 viewDir = normalize(vWorldPos - uCamPos);
  baseColor = uUseTexture ? texture(uTexture, vTexCoord).rgb : uColor;

  vec3 dirWaterColor = getDirectionalWaterColor(viewDir, uWaterColor, camDepth, uColorDepthRate);

  // 1. Caustics
  float facingUp = max(normalize(vWorldNormal).y, 0.0);

  float c = caustic(vWorldPos.xz * 0.15, uTime);
  float causticFade = exp(-0.05 * fragDepth);        

  vec3 attenuatedSunLight = uSunLightColor * transmittance(uSigmaSun, fragDepth);
  attenuatedSunLight *= 1.0 + 0.5 * c * facingUp * causticFade;

  // 2. Shading the object using the attenuated sunlight + blinn phong model
  vec3 objectColor = blinnPhongShading(uSunLightViewPos, baseColor, attenuatedSunLight, vNormal, vPosition);
  objectColor += uEmissive;

  // 3. Mix in water color
  vec3 finalColor = applyWaterFog(objectColor, dirWaterColor, uSigmaView, uFogDensity, uFogScale, viewDistance);
  finalColor += spotLight(baseColor, vNormal, vPosition);
  return finalColor;
}

void main() 
{
  float fragDepth = max(0.0, uWaterSurfaceY - vWorldPos.y);
  float camDepth  = max(0.0, uWaterSurfaceY - uCamPos.y);
  
  if (camDepth > 0.0) {
    vec3 finalColor = underWaterShading(fragDepth, camDepth);
    fragColor = vec4(finalColor, 1.0);
  } else {
      baseColor = uUseTexture ? texture(uTexture, vTexCoord).rgb : uColor;
      vec3 finalColor = blinnPhongShading(uSunLightViewPos, baseColor, uSunLightColor, vNormal, vPosition);
      finalColor += spotLight(baseColor, vNormal, vPosition);
      finalColor += uEmissive;
      fragColor = vec4(finalColor, 1.0);
    }
}
`;

const SNOW_VS = `#version 300 es
precision highp float;
uniform mat4  uView;
uniform mat4  uProjection;
uniform vec3  uCamPos;
uniform float uTime;
uniform float uBox;            // size of the wrap-around cube
uniform float uAmount;         // 0..1, fraction of particles shown
uniform float uSize;
uniform float uSinkSpeed;
uniform float uFogDensity;
uniform float uFogScale;
uniform float uWaterSurfaceY;
out float vAlpha;

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }

void main() {
  float id = float(gl_VertexID);

  // Hide a fraction of the particles (the "amount" slider)
  if (hash(id + 91.0) > uAmount) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }

  // Fixed random start position inside the box, then drift
  vec3 p = vec3(hash(id), hash(id + 17.0), hash(id + 53.0)) * uBox;
  p.xz += 0.6 * vec2(sin(uTime * 0.3 + id), cos(uTime * 0.25 + id * 1.7));
  p.y  -= uTime * uSinkSpeed * (0.5 + hash(id + 5.0));

  // Wrap into a cube centered on the camera
  vec3 rel = mod(p - uCamPos, uBox) - 0.5 * uBox;
  vec3 world = uCamPos + rel;

  // No snow above the water
  if (world.y > uWaterSurfaceY) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }

  vec4 vp = uView * vec4(world, 1.0);
  float dist = length(vp.xyz);
  gl_Position = uProjection * vp;

  float size = uSize * (0.6 + 0.8 * hash(id + 7.0));
  gl_PointSize = clamp(size * 20.0 / max(dist, 1.0), 1.0, 12.0);

  // Fade: same exp2 fog as the scene, soft edge of the box, and very close up
  float fd  = uFogDensity * uFogScale * dist;
  float fog = 1.0 - exp(-fd * fd);
  float edge = 1.0 - smoothstep(0.35 * uBox, 0.5 * uBox, length(rel));
  float near = smoothstep(0.5, 2.0, dist);
  vAlpha = (1.0 - fog) * edge * near * (0.4 + 0.6 * hash(id + 33.0));
}`;

const SNOW_FS = `#version 300 es
precision mediump float;
uniform vec3  uWaterColor;
uniform float uBrightness;
in float vAlpha;
out vec4 fragColor;

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float d = dot(c, c);
  if (d > 1.0) discard;                       // round dot
  vec3 color = mix(uWaterColor, vec3(0.85, 0.95, 1.0), uBrightness);
  fragColor = vec4(color, (1.0 - d) * vAlpha); // soft edge
}`;

const SKY_DOME_VS = `#version 300 es
in vec3 aPosition;

uniform mat4 uProjection;
uniform mat4 uView;
uniform vec3 uCamPos;

out vec3 vWorldDir;

void main() {
    vWorldDir = aPosition;
    vec4 worldPos = vec4(uCamPos + aPosition * 100.0, 1.0);
    gl_Position = uProjection * uView * worldPos;
}`;

const SKY_DOME_FS = `#version 300 es
precision highp float;

in vec3 vWorldDir;
out vec4 fragColor;

uniform vec3 uWaterColor;
uniform float uCamDepth;
uniform float uColorDepthRate;

${SHARED_WATER_GLSL}

void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 color = getDirectionalWaterColor(dir, uWaterColor, uCamDepth, uColorDepthRate);
    fragColor = vec4(color, 1.0);
}`;
export const MOON_OFFSET = [-150, 120, -250];
export function createRenderer(canvas) {  
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) throw new Error('WebGL2 is unavailable. Use an up-to-date Chrome, Firefox or Safari.');

  const program = makeProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
  const loc = {};
  for (const k of ['uModel', 'uModelView', 'uProjection', 'uAmbient', 
  'uColor', 'uDiffuse', 'uSpecular', 'uShininess', 'uEmissive',
  'uFogDensity', 'uCamPos', 'uSunLightViewPos', 'uSunLightColor',
  'uSigmaSun', 'uSigmaView', 'uSurfaceFog', 'uDeepFog', 'uColorDepthRate', 
  'uWaterColor', 'uTime', 'uDepthT', 'uTexture', 'uUseTexture', 'uWaterSurfaceY', 
  'uFogScale', 'uSpotPos', 'uSpotDir', 'uSpotColor', 'uSpotCone']) loc[k] = gl.getUniformLocation(program, k);

  const skyDomeProgram = makeProgram(gl, SKY_DOME_VS, SKY_DOME_FS);
  const skyDomeLoc = {};
  for (const k of ['uProjection', 'uView', 'uCamPos', 'uWaterColor', 'uCamDepth', 'uColorDepthRate']) 
    skyDomeLoc[k] = gl.getUniformLocation(skyDomeProgram, k);
  
  const waterProgram = makeProgram(gl, ABOVESEA_VS, ABOVESEA_FS);
  const watLoc = {};
  for (const k of ['uModelView', 'uWorld', 'uProjection', 'uLightPos', 'uColor',
  'uWaterColor', 'uFogDensity', 'uCamDepth', 'uWaterSurfaceY', 't',
  'uCamPos', 'uSigmaView', 'uColorDepthRate', 'uSurfaceFog', 'uDeepFog'])
    watLoc[k] = gl.getUniformLocation(waterProgram, k);

  const skyProgram = makeProgram(gl, SKYBOX_VS, SKYBOX_FS);
  gl.useProgram(skyProgram);
  const skyLoc = {};
  for(const k of ['uModelView', 'uProjection', 'uTexture']) skyLoc[k] = gl.getUniformLocation(skyProgram, k);
  gl.useProgram(waterProgram);

  gl.useProgram(program);

  const snowProgram = makeProgram(gl, SNOW_VS, SNOW_FS);   // your helper, same argument order
  const snowLoc = {};
  for (const n of ['uView', 'uProjection', 'uCamPos', 'uTime', 'uBox', 'uAmount', 'uSize',
                  'uSinkSpeed', 'uFogDensity', 'uFogScale', 'uWaterSurfaceY',
                  'uWaterColor', 'uBrightness'])
    snowLoc[n] = gl.getUniformLocation(snowProgram, n);

  const meshes = {
    cube: createMesh(gl, createCube()),
    cylinder: createMesh(gl, createCylinder(36, 1)),
    sphere: createMesh(gl, createSphere(32, 18)),
    cone: createMesh(gl, createCone(36, 8)),
    torus: createMesh(gl, createTorus(0.77, 0.32, 40, 16)),
    plane: createMesh(gl, createPlane(60000, 600)),
    hemiSphere: createMesh(gl, createHemisphere(1, 32, 16))
  }; 

  // Add custom underwater shapes
 function addMesh(name, shape) {
  const count = shape.positions.length / 3;

  shape.texCoords = shape.texCoords || new Float32Array(count * 2);
  shape.tangents = shape.tangents || new Float32Array(count * 3);

  meshes[name] = createMesh(gl, shape);
  }

  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);

  let view = null;
  let projection = null;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, canvas.width, canvas.height);
    projection = perspective(Math.PI / 3.4, canvas.width / Math.max(1, canvas.height), 0.1, 400);
  }

  const WATER_SURFACE_Y = 40.0;
  let camPos;
  let camDepth;
  let depthT;
  let water;
  // lights: [{ position (world), color }, { ... }]
  function beginFrame(viewMatrix, lights, lamp, camPosition, time) {
    resize();
    view = viewMatrix;

    camPos = camPosition;
    camDepth = Math.max(0, WATER_SURFACE_Y - camPosition[1]);
    depthT = 1 - Math.exp(-shaderSettings.colorDepthRate * camDepth); // one depthT for everything
    water = shaderSettings.shallowWater.map((s, i) => s + (shaderSettings.deepWater[i] - s) * depthT);

    frameState.water = water;
    frameState.fogScale = shaderSettings.surfaceFog + (shaderSettings.deepFog - shaderSettings.surfaceFog) * depthT;
    frameState.camPosition = camPosition;

    // in beginFrame, after computing camDepth/water:
    const aboveWater = camDepth <= 0;
    const bg = aboveWater ? NIGHT_HORIZON : water;
    gl.clearColor(bg[0], bg[1], bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!aboveWater) drawSkyDome();

    gl.useProgram(program);
    gl.uniformMatrix4fv(loc.uProjection, false, projection);
    gl.uniform3fv(loc.uLightPosA, transformPoint(view, lights[0].position));
    gl.uniform3fv(loc.uLightPosB, transformPoint(view, lights[1].position));
    gl.uniform3fv(loc.uLightColorA, lights[0].color);
    gl.uniform3fv(loc.uLightColorB, lights[1].color);
    gl.uniform3fv(loc.uSunLightPos, lights[2].position);
    gl.uniform3fv(loc.uSunLightViewPos, transformPoint(view, lights[2].position));
    gl.uniform3fv(loc.uSunLightColor, lights[2].color);
    gl.uniform1f(loc.uAmbient, shaderSettings.ambient);
    gl.uniform3fv(loc.uCamPos, camPosition);
    gl.uniform3fv(loc.uSigmaSun, shaderSettings.sigmaSun);
    gl.uniform3fv(loc.uSigmaView, shaderSettings.sigmaView);
    gl.uniform1f(loc.uFogDensity, shaderSettings.fogDensity);
    gl.uniform1f(loc.uSurfaceFog, shaderSettings.surfaceFog);
    gl.uniform1f(loc.uDeepFog, shaderSettings.deepFog);
    gl.uniform1f(loc.uColorDepthRate, shaderSettings.colorDepthRate);
    gl.uniform3fv(loc.uWaterColor, water);
    gl.uniform1f(loc.uWaterSurfaceY, WATER_SURFACE_Y);
    gl.uniform1f(loc.uFogScale, frameState.fogScale);
    gl.uniform1f(loc.uTime, time);
    gl.uniform3fv(loc.uSpotPos, transformPoint(view, lamp.position));
    gl.uniform3fv(loc.uSpotDir, transformDirection(view, lamp.direction));
    gl.uniform3fv(loc.uSpotColor, lamp.on ? [3.0, 2.8, 2.3] : [0.0, 0.0, 0.0]);
    gl.uniform2f(loc.uSpotCone, Math.cos(22 * Math.PI/180), Math.cos(12 * Math.PI/180));
  }

  function drawMesh(meshKey, world, mat) {
    const mesh = meshes[meshKey];
    if (!mesh) return;
    gl.uniformMatrix4fv(loc.uModelView, false, multiply(view, world));
    gl.uniformMatrix4fv(loc.uModel, false, world);
    gl.uniform3fv(loc.uColor, mat.color);
    gl.uniform1f(loc.uDiffuse, mat.diffuse);
    gl.uniform1f(loc.uSpecular, mat.specular);
    gl.uniform1f(loc.uShininess, mat.shininess);
    gl.uniform3fv(loc.uEmissive, mat.emissive || [0, 0, 0]);
    // A material can name a texture (mat.texture = a key given to addTexture). Until that image has
    // loaded, or if it names none, the plain color is used.
    const tex = mat.texture && textures[mat.texture];
    gl.uniform1i(loc.uUseTexture, tex ? 1 : 0);
    if (tex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(loc.uTexture, 0);   // the sampler reads from texture unit 0
    }
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  // Loads an image from url and registers it under key, so materials with texture: key get drawn with it.
  // REPEAT lets texture coordinates past 1 wrap around, so one image tiles across a big surface.
  // Mipmaps are smaller copies of the image used for far-away surfaces, so distant sand doesn't flicker.
  const textures = {};
  function addTexture(key, url) {
    const image = new Image();
    image.onload = () => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      textures[key] = tex;
    };
    image.src = url;
  }

  function drawWater(meshKey, world, mat, t) {
    gl.disable(gl.CULL_FACE);
    gl.useProgram(waterProgram);
    const waterMesh = meshes[meshKey]; 
    if(!waterMesh) return;
    gl.uniformMatrix4fv(watLoc.uModelView, false, multiply(view, world));
    gl.uniformMatrix4fv(watLoc.uWorld, false, world);
    gl.uniformMatrix4fv(watLoc.uProjection, false, projection);
    gl.uniform3fv(watLoc.uColor, mat.color);
    gl.uniform3fv(watLoc.uLightPos, transformPoint(view, [world[12] + 
      MOON_OFFSET[0], MOON_OFFSET[1], world[14] + MOON_OFFSET[2]]));
    gl.uniform1f(watLoc.t, t);
    gl.uniform3fv(watLoc.uWaterColor, water);
    gl.uniform1f(watLoc.uFogDensity, shaderSettings.fogDensity);
    gl.uniform1f(watLoc.uCamDepth, camDepth);
    gl.uniform1f(watLoc.uWaterSurfaceY, WATER_SURFACE_Y);
    gl.uniform3fv(watLoc.uCamPos, camPos);
    gl.uniform3fv(watLoc.uSigmaView, shaderSettings.sigmaView);
    gl.uniform1f(watLoc.uColorDepthRate, shaderSettings.colorDepthRate);
    gl.uniform1f(watLoc.uSurfaceFog, shaderSettings.surfaceFog);
    gl.uniform1f(watLoc.uDeepFog, shaderSettings.deepFog);
    gl.uniform1f(watLoc.uFadeStart, (240/2) * 0.55);
    gl.uniform1f(watLoc.uFadeEnd, (240/2) * 0.90);
    gl.bindVertexArray(waterMesh.vao);
    gl.drawElements(gl.TRIANGLES, waterMesh.count, gl.UNSIGNED_SHORT, 0);
    gl.useProgram(program);
  }

  function drawSky(world, textureKey){
    const tex = textures[textureKey];
    if (!tex) return;

    gl.useProgram(skyProgram);
    gl.depthMask(false);

    gl.uniformMatrix4fv(skyLoc.uModelView, false, multiply(view, world));
    gl.uniformMatrix4fv(skyLoc.uProjection, false, projection);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(skyLoc.uTexture, 0);

    gl.bindVertexArray(meshes.hemiSphere.vao);
    gl.drawElements(gl.TRIANGLES, meshes.hemiSphere.count, gl.UNSIGNED_SHORT, 0);

    gl.depthMask(true);
    gl.useProgram(program);
  }

  // Registers an extra shape under a new key so drawMesh can draw it (e.g. the sea life's tapered vent).
  // data is the same format as the primitives: { positions, normals, tangents, texCoords, indices }.
  // function addMesh(key, data) {
  //   meshes[key] = createMesh(gl, data);
  // }

  const frameState = { water: [0, 0, 0], fogScale: 1, camPosition: [0, 0, 0] };
  const SNOW = {
  amount: 1.0,       // 0..1, fraction of the 3000 particles shown
  size: 2.5,         // bigger = larger specks
  brightness: 0.5,   // 0 = same as water color, 1 = pale blue-white
  sinkSpeed: 0.3,    // units per second
  box: 50.0,         // size of the wrap-around cube around the camera
  };

  function drawSnow(time) {
    gl.useProgram(snowProgram);
    gl.uniformMatrix4fv(snowLoc.uView, false, view);
    gl.uniformMatrix4fv(snowLoc.uProjection, false, projection);
    gl.uniform3fv(snowLoc.uCamPos, frameState.camPosition);
    gl.uniform1f(snowLoc.uTime, time);
    gl.uniform1f(snowLoc.uBox, SNOW.box);
    gl.uniform1f(snowLoc.uAmount, SNOW.amount);
    gl.uniform1f(snowLoc.uSize, SNOW.size);
    gl.uniform1f(snowLoc.uSinkSpeed, SNOW.sinkSpeed);
    gl.uniform1f(snowLoc.uFogDensity, shaderSettings.fogDensity);                
    gl.uniform1f(snowLoc.uFogScale, frameState.fogScale);
    gl.uniform1f(snowLoc.uWaterSurfaceY, WATER_SURFACE_Y);
    gl.uniform3fv(snowLoc.uWaterColor, frameState.water);
    gl.uniform1f(snowLoc.uBrightness, SNOW.brightness);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.POINTS, 0, 1000);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    gl.useProgram(program);   // hand the main program back
  }

  function drawSkyDome() {
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    gl.useProgram(skyDomeProgram);
    gl.uniformMatrix4fv(skyDomeLoc.uProjection, false, projection);
    gl.uniformMatrix4fv(skyDomeLoc.uView, false, view);
    gl.uniform3fv(skyDomeLoc.uCamPos, camPos);
    gl.uniform3fv(skyDomeLoc.uWaterColor, water);
    gl.uniform1f(skyDomeLoc.uCamDepth, camDepth);
    gl.uniform1f(skyDomeLoc.uColorDepthRate, shaderSettings.colorDepthRate);

    const skyMesh = meshes.sphere; 
    gl.bindVertexArray(skyMesh.vao);
    gl.drawElements(gl.TRIANGLES, skyMesh.count, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);

    gl.depthMask(true);
  }

  return { gl, beginFrame, drawMesh, drawWater, addMesh, addTexture, drawSnow, drawSkyDome, drawSky};
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const msg = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(msg);
  }
  return shader;
}

function makeProgram(gl, vs, fs) {
  const v = compile(gl, gl.VERTEX_SHADER, vs);
  const f = compile(gl, gl.FRAGMENT_SHADER, fs);
  const p = gl.createProgram();
  gl.attachShader(p, v); gl.attachShader(p, f);
  gl.linkProgram(p);
  gl.deleteShader(v); gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

// Same attribute slots as hw6: 0 position, 1 normal, 2 texCoord, 3 tangent.
const ATTR = [[0, 3, 'positions'], [1, 3, 'normals'], [2, 2, 'texCoords'], [3, 3, 'tangents']];
function createMesh(gl, data) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  for (const [slot, width, prop] of ATTR) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data[prop], gl.STATIC_DRAW);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, width, gl.FLOAT, false, 0, 0);
  }
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: data.indices.length };
}