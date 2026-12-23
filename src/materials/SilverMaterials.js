import * as THREE from 'three';
import { createAllProceduralTextures, setProceduralAnisotropy, setProceduralTextureScale } from './ProceduralTextures.js';
import { glslVec3, resolveLookPreset } from '../rendering/LookPresets.js';

function makePeriodicHash2Table(p) {
  const tbl = new Float32Array(p * p);
  for (let y = 0; y < p; y++) {
    for (let x = 0; x < p; x++) {
      const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
      tbl[y * p + x] = s - Math.floor(s);
    }
  }
  return tbl;
}

const _wHashTables = new Map();
function getWHashTable(p) {
  let t = _wHashTables.get(p);
  if (!t) {
    t = makePeriodicHash2Table(p);
    _wHashTables.set(p, t);
  }
  return t;
}

function wHash2P(ix, iy, p) {
  const tbl = getWHashTable(p);
  const x = ((ix % p) + p) % p;
  const y = ((iy % p) + p) % p;
  return tbl[y * p + x];
}

function wNoise2P(u, v, p) {
  const tbl = getWHashTable(p);
  const x = u * p;
  const y = v * p;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const x0 = ((ix % p) + p) % p;
  const x1 = x0 + 1 === p ? 0 : x0 + 1;
  const y0 = ((iy % p) + p) % p;
  const y1 = y0 + 1 === p ? 0 : y0 + 1;
  const r0 = y0 * p;
  const r1 = y1 * p;
  const a = tbl[r0 + x0];
  const b = tbl[r0 + x1];
  const c = tbl[r1 + x0];
  const d = tbl[r1 + x1];
  return (a + (b - a) * ux) * (1.0 - uy) + (c + (d - c) * ux) * uy;
}

function wFbm3P(u, v, baseP = 8) {
  let val = 0.0;
  let amp = 0.5;
  let per = baseP;
  let ox = 0.0;
  let oy = 0.0;
  for (let i = 0; i < 3; i++) {
    val += amp * wNoise2P(u + ox, v + oy, per);
    per *= 2;
    ox += 0.31;
    oy += 0.17;
    amp *= 0.5;
  }
  return val;
}

/**
 * Pre-bakes a seamless tileable 256x256 RGBA8 World-Space Surface Weathering LUT ONCE at boot (0.25 MB VRAM).
 * Replaces 24-60 procedural sin() hashes per pixel across stone, rock, metal, and farRoof materials
 * in Main Pass + ALL Mirror Passes with a single hardware bilinear texture2D fetch!
 *  .r = 3-octave smooth fBM (replaces spFbm)
 *  .g = 3-octave phase-shifted fBM (second independent patina channel)
 *  .b = single-octave value noise (replaces spNoise)
 *  .a = crisp hash variation
 */
function bakeWeatheringLUT() {
  const S = 256;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    const v = (y + 0.5) / S;
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S;
      const f1 = wFbm3P(u, v, 8);
      const f2 = wFbm3P(u + 0.43, v + 0.67, 8);
      const n1 = wNoise2P(u, v, 16);
      const h = wHash2P(x, y, S);
      const idx = (y * S + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(f1 * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(f2 * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(n1 * 255)));
      data[idx + 3] = Math.max(0, Math.min(255, Math.round(h * 255)));
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  tex.onUpdate = () => {
    if (tex.image && tex.image.data) tex.image.data = null;
    tex.onUpdate = null;
  };
  _wHashTables.clear();
  return tex;
}

/**
 * Shared atmospheric height-fog & silver-mist uniforms updated every frame.
 */
export function createSharedAtmosphereUniforms(lookPreset = null) {
  const lp = lookPreset || resolveLookPreset();
  return {
    uTime: { value: 0 },
    uWeatherLUT: { value: bakeWeatheringLUT() },
    // Synchronized exactly with CELESTIAL_SUN_DIR (~16.5° golden-hour Northeast-by-East oblique raking sunlight!)
    uSunDir: { value: new THREE.Vector3(0.76, 0.285, -0.58).normalize() },
    // Airy pale celestial sky-blue zenith <-> luminous pearl-blue mist horizon
    uFogHorizon: { value: new THREE.Color(lp.fog.horizon) },
    uFogMid: { value: new THREE.Color(lp.fog.mid) },
    uFogZenith: { value: new THREE.Color(lp.fog.zenith) },
    uMistColor: { value: new THREE.Color(lp.fog.mist) },
    uLookPreset: lp,
    // c112 Pure-Distance Aerial Fog + Low-Altitude Cloud-Mist:
    // 0..32m foreground crystal-crisp -> pure-distance aerial scattering across ALL elevations + low-altitude canal mist
    uFogDistStart: { value: 32.0 },
    uFogDistDensity: { value: 0.00215 },
    uFogDistRolloff: { value: 0.00175 },
    uGroundFogDensity: { value: 0.0024 },
    uGroundFogFalloff: { value: 0.056 },
    uGroundFogWeight: { value: 0.54 },
    uMistTopY: { value: 19.5 },
    uMistDepth: { value: 26.0 },
    uMistStrength: { value: 0.58 },
    uFogCamYOverride: { value: -1e9 },
    // c82 Uniform mirror-pass flag (0.0 in MAIN, 1.0 in PlanarMirrorSystem): zero extra shader programs & 100% SIMD-uniform!
    uIsMirrorPass: { value: 0.0 },
    // Precomputed per-pass camera-elevation fog constants: (fogCamY, startDensity, aerialAtten, highVantage)
    // Eliminates exp() + 3x smoothstep() across ~30M fragments/frame with 0.000 visual difference!
    uFogCamParams: { value: new THREE.Vector4(6.0, 2.13, 1.0, 0.0) },
    // c91 Physical-pixel reciprocal viewport size for instanced screen-space billboard motes & c110 wire-cloud depth occlusion
    uInvViewport: { value: new THREE.Vector2(1 / 2880, 1 / 1720) },
    // c110 True-3D Volumetric Cloud Occlusion on Transparent Openwork Wire Roofs (Layer 4)
    tCloudColor: { value: null },
    tCloudDist: { value: null },
    uCloudOccActive: { value: 0.0 },
    // c117 Crisp Silver-Wire Specular Glint & Metallic Highlight Headroom (Cand D locked)
    uWireSpecBoost: { value: 0.44 },
    uSpecCapKnee: { value: 2.12 }
  };
}

export function updateSharedFogCamParams(sharedUniforms, camY) {
  const overrideY = sharedUniforms.uFogCamYOverride.value;
  const fogCamY = overrideY > -1e8 ? overrideY : camY;
  const k = sharedUniforms.uGroundFogFalloff.value;
  const y0 = fogCamY - sharedUniforms.uMistTopY.value;
  const clamped = Math.max(-2.8, Math.min(7.5, k * y0));
  const startDensity = Math.exp(-clamped);
  const ss = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const aerialAtten = 1.0 - ss(70.0, 108.0, fogCamY);
  const highVantage = ss(52.0, 125.0, fogCamY);
  sharedUniforms.uFogCamParams.value.set(fogCamY, startDensity, aerialAtten, highVantage);
}

/**
 * Injects ethereal height-based cloud-mist + aerial distance perspective
 * into any Three.js MeshStandardMaterial / MeshPhysicalMaterial.
 */
export function injectEtherealFog(material, sharedUniforms, options = {}) {
  const wireMode = options.wireMode || null; // null | 'square' | 'diamond' | 'tile'
  const surfaceMode = options.surfaceMode || null; // null | 'stone' | 'rock' | 'metal' | 'farRoof' | 'farPlinth' | 'farCompound'
  const emissiveGlow = Boolean(options.emissiveGlow);
  const metalPatina = options.metalPatina ?? (surfaceMode === 'metal' ? 1.0 : 0.0);
  const wireScaleU = options.wireScaleU ?? 12.0;
  const wireScaleV = options.wireScaleV ?? 12.0;
  const wireWidth = options.wireWidth ?? 0.14;
  const grazingBoost = options.grazingBoost ?? 0.52;
  const baseFill = options.baseFill ?? 0.06;
  const wireModeId = wireMode === 'diamond' ? 2.0 : wireMode === 'tile' ? 1.0 : 0.0;

  const isLambert = Boolean(material.isMeshLambertMaterial);
  // c107 Per-material physical IBL weight: lets structural satin silver, filigree, wire roofs & stone
  // dial back unshadowed ambient reflection wash while mirrorChrome & brightSilver retain crisp gleam!
  const envIntensityVal = options.envScale ?? 0.86;

  const lp = sharedUniforms.uLookPreset || resolveLookPreset();
  const ibl = lp.ibl;
  const fogCfg = lp.fog;
  // c79/c83/c85-c93/c110 Shader Consolidation + True-3D Wire-Cloud Depth Occlusion:
  material.customProgramCacheKey = () =>
    `silver-ethereal-v40-${lp.id}-${wireMode ? 'wire' : 'solid'}-${surfaceMode || 'std'}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    if (surfaceMode) shader.uniforms.uWeatherLUT = sharedUniforms.uWeatherLUT;
    shader.uniforms.uSilverEnvIntensity = { value: envIntensityVal };
    shader.uniforms.uSoftCapEnabled = { value: emissiveGlow ? 0.0 : 1.0 };
    if (surfaceMode === 'metal') shader.uniforms.uMetalPatina = { value: metalPatina };
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;
    shader.uniforms.uFogHorizon = sharedUniforms.uFogHorizon;
    shader.uniforms.uFogMid = sharedUniforms.uFogMid;
    shader.uniforms.uFogZenith = sharedUniforms.uFogZenith;
    shader.uniforms.uMistColor = sharedUniforms.uMistColor;
    shader.uniforms.uFogDistStart = sharedUniforms.uFogDistStart;
    shader.uniforms.uFogDistDensity = sharedUniforms.uFogDistDensity;
    shader.uniforms.uFogDistRolloff = sharedUniforms.uFogDistRolloff;
    shader.uniforms.uGroundFogDensity = sharedUniforms.uGroundFogDensity;
    shader.uniforms.uGroundFogFalloff = sharedUniforms.uGroundFogFalloff;
    shader.uniforms.uGroundFogWeight = sharedUniforms.uGroundFogWeight;
    shader.uniforms.uMistTopY = sharedUniforms.uMistTopY;
    shader.uniforms.uMistDepth = sharedUniforms.uMistDepth;
    shader.uniforms.uMistStrength = sharedUniforms.uMistStrength;
    shader.uniforms.uFogCamYOverride = sharedUniforms.uFogCamYOverride;
    shader.uniforms.uFogCamParams = sharedUniforms.uFogCamParams;
    shader.uniforms.uIsMirrorPass = sharedUniforms.uIsMirrorPass;
    shader.uniforms.uSpecCapKnee = sharedUniforms.uSpecCapKnee;

    if (wireMode) {
      shader.uniforms.uWireMode = { value: wireModeId };
      shader.uniforms.uWireScale = { value: new THREE.Vector2(wireScaleU, wireScaleV) };
      shader.uniforms.uWireWidth = { value: wireWidth };
      shader.uniforms.uGrazingBoost = { value: grazingBoost };
      shader.uniforms.uBaseFill = { value: baseFill };
      shader.uniforms.uInvViewport = sharedUniforms.uInvViewport;
      shader.uniforms.tCloudColor = sharedUniforms.tCloudColor;
      shader.uniforms.tCloudDist = sharedUniforms.tCloudDist;
      shader.uniforms.uCloudOccActive = sharedUniforms.uCloudOccActive;
      shader.uniforms.uWireSpecBoost = sharedUniforms.uWireSpecBoost;
    }

    // Vertex: pass world position, instancing-aware world normal, and standard UV
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vSilverWorldPos;
         varying vec3 vSilverWorldNorm;
         varying vec2 vWireUv;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vWireUv = uv;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         #if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined( USE_SHADOWMAP ) || defined( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
           vSilverWorldPos = worldPosition.xyz;
         #else
           vec4 silverWp = vec4(transformed, 1.0);
           #ifdef USE_BATCHING
             silverWp = batchingMatrix * silverWp;
           #endif
           #ifdef USE_INSTANCING
             silverWp = instanceMatrix * silverWp;
           #endif
           vSilverWorldPos = (modelMatrix * silverWp).xyz;
         #endif
         vec3 silverWn = objectNormal;
         #ifdef USE_BATCHING
           silverWn = mat3(batchingMatrix) * silverWn;
         #endif
         #ifdef USE_INSTANCING
           silverWn = mat3(instanceMatrix) * silverWn;
         #endif
         vSilverWorldNorm = normalize(mat3(modelMatrix) * silverWn);`
      );

    // Fragment declarations
    const gridHelperGlsl =
      wireMode || surfaceMode === 'farRoof' || surfaceMode === 'farCompound'
        ? `
        // Exact analytical box-filter integral of periodic wire grid over widened anti-aliased pixel footprint!
        // Energy-conserving & Nyquist-damped for silky-smooth 30fps continuous motion from 1m close-ups to 2,000m horizon!
        // c79/c86 Fast Nyquist Early-Out + precomputed-fwidth helper (eliminates duplicate fwidth on wireRoofTile!)
        float evalFilteredGridFw(vec2 p, vec2 fw, float width) {
          float fwMax = max(fw.x, fw.y);
          float avgCov = clamp(width * (2.0 - width), 0.0, 1.0);
          if (fwMax >= 1.6) return avgCov;
          vec2 p0 = p - 0.5 * fw;
          vec2 p1 = p + 0.5 * fw;
          vec2 i0 = floor(p0) * width + min(fract(p0), vec2(width));
          vec2 i1 = floor(p1) * width + min(fract(p1), vec2(width));
          vec2 cov = clamp((i1 - i0) / fw, 0.0, 1.0);
          float raw = cov.x + cov.y - cov.x * cov.y;
          float nyq = smoothstep(0.45, 1.25, fwMax);
          return mix(raw, avgCov, nyq * 0.65);
        }
        float evalFilteredGrid(vec2 p, float width) {
          vec2 fw = max(fwidth(p), vec2(0.0005)) * 1.82;
          return evalFilteredGridFw(p, fw, width);
        }
      `
        : '';

    const wireUniformsGlsl = wireMode
      ? `
        uniform float uWireMode;
        uniform vec2 uWireScale;
        uniform float uWireWidth;
        uniform float uGrazingBoost;
        uniform float uBaseFill;
        uniform vec2 uInvViewport;
        uniform sampler2D tCloudColor;
        uniform sampler2D tCloudDist;
        uniform float uCloudOccActive;
        uniform float uWireSpecBoost;
      `
      : '';

    const surfaceHelperGlsl = surfaceMode
      ? `
        uniform sampler2D uWeatherLUT;
        ${surfaceMode === 'metal' ? 'uniform float uMetalPatina;' : ''}
        float spHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float spNoise(vec2 p) {
          return texture2D(uWeatherLUT, p * 0.0625).b;
        }
        float spFbm(vec2 p) {
          return texture2D(uWeatherLUT, p * 0.125).r;
        }
      `
      : '';

    const analyticalIblGlsl = `
        uniform float uSilverEnvIntensity;
        // c104 Calibrated Analytical Silver IBL (preserves exact Three.js PMREM azimuth orientation so
        // South-facing hero silver facades stay luminous & shadowed courtyard floors never suffer unshadowed sun glare;
        // true shadow-mapped warm sunlight comes cleanly from CELESTIAL_SUN_DIR keyLight!):
        const vec3 SILVER_IBL_SUN = vec3(-0.58139, 0.28568, 0.76182);
        const vec3 SILVER_RIM_DIR = vec3(-0.70810, 0.29182, 0.64373);

        vec3 evalSilverIrrParts(float ny, float ns) {
          return ${glslVec3(ibl.irrBase)}
               + ny * ${glslVec3(ibl.irrUp)}
               + (ny * ny) * vec3(-0.0550, -0.0560, -0.0580)
               + ns * ${glslVec3(ibl.irrSun)}
               + (ns * ns) * vec3(0.3000, 0.2800, 0.2450)
               + (ny * ns) * vec3(0.1100, 0.1040, 0.0940);
        }

        vec3 evalSilverIrr(vec3 n) {
          return evalSilverIrrParts(n.y, dot(n, SILVER_IBL_SUN));
        }
        ${
          !isLambert
            ? wireMode
              ? `
        // Compile-time-constant rough=0.315 analytical radiance for double-sided transparent wire roofs
        vec3 evalSilverRad(vec3 r, float rough) {
          float ny = r.y;
          float ns = dot(r, SILVER_IBL_SUN);
          float sh = 0.5 + 0.5 * ns;
          float upT = clamp((ny + 0.1397) * 3.5791, 0.0, 1.0);
          float upW = upT * upT * (3.0 - 2.0 * upT);
          vec3 sharp = vec3(0.0);
          if (upW > 0.0) {
            float t = sqrt(max(0.0, ny) + 0.00496);
            float sky = (0.94 - 0.44 * t) * (0.64 + 0.52 * sh);
            float hx = ny * 5.571;
            float hx2 = hx * hx;
            float ho = 1.0 - 0.2283 * (1.0 / (1.0 + hx2 * (1.0 + 0.5 * hx2))) * (1.0 - 0.45 * sh);
            sharp = sky * (${glslVec3(ibl.skyTint)} + ${glslVec3(ibl.skyZenithDelta)} * t) * (ho * upW);
          }
          if (upW < 1.0) {
            float down = min(1.0, max(0.0, -ny));
            float bnc = (0.56 - 0.1344 * down) * (0.78 + 0.34 * sh);
            sharp += bnc * ${glslVec3(ibl.bounceTint)} * (1.0 - upW);
          }
          if (ns > 0.0) {
            float sd2 = ns * ns;
            float sd4 = sd2 * sd2;
            float sd24 = sd2 * sqrt(ns + 1e-5);
            float sd10 = sd4 * sd4 * sd2;
            sharp += (1.258 * sd24 * (0.20 + 0.80 * upW) + 1.247 * sd10 * upW) * ${glslVec3(ibl.sunLobeTint)};
          }
          vec3 irr = evalSilverIrrParts(ny, ns);
          return mix(sharp, irr, 0.1747) * 1.0242;
        }
        `
              : `
        vec3 evalSilverRad(vec3 r, float rough) {
          float ny = r.y;
          float ns = dot(r, SILVER_IBL_SUN);
          float sh = 0.5 + 0.5 * ns;
          float r2 = rough * rough;

          float hw = 0.02 + 0.38 * rough;
          float upT = clamp((ny + hw) / (2.0 * hw), 0.0, 1.0);
          float upW = upT * upT * (3.0 - 2.0 * upT);

          vec3 sharp = vec3(0.0);
          if (upW > 0.0) {
            float t = sqrt(max(0.0, ny) + 0.05 * r2);
            float sky = (0.94 - 0.44 * t) * (0.64 + 0.52 * sh);
            float hx = ny / (0.085 + 0.30 * rough);
            float hx2 = hx * hx;
            float ho = 1.0 - (0.48 / ((1.0 + 3.5 * rough) * (1.0 + hx2 * (1.0 + 0.5 * hx2)))) * (1.0 - 0.45 * sh);
            sharp = sky * (${glslVec3(ibl.skyTint)} + ${glslVec3(ibl.skyZenithDelta)} * t) * (ho * upW);
          }
          if (upW < 1.0) {
            float down = min(1.0, max(0.0, -ny));
            float bnc = (0.56 - 0.1344 * down) * (0.78 + 0.34 * sh);
            sharp += bnc * ${glslVec3(ibl.bounceTint)} * (1.0 - upW);
          }

          if (ns > 0.0) {
            float sd2 = ns * ns;
            float sd24 = sd2 * sqrt(ns + 1e-5);
            float w10 = 1.0 / (1.0 + 14.0 * r2);
            float w24 = 1.0 / (1.0 + 1.8 * r2);
            float c24 = (1.12 + 0.62 * (1.0 - w10)) * w24;
            float sunSum = c24 * sd24 * (0.20 + 0.80 * upW);
            if (rough < 0.52) {
              float sd4 = sd2 * sd2;
              float sd8 = sd4 * sd4;
              float w32 = 1.0 / (1.0 + 85.0 * r2);
              float c32 = 3.05 * w32;
              float c10 = (2.15 + 0.92 * (1.0 - w32)) * w10;
              sunSum += (c10 * (sd8 * sd2) + c32 * (sd8 * sd8 * sd8 * sd8)) * upW;
            }
            sharp += sunSum * ${glslVec3(ibl.sunLobeTint)};
          }

          vec3 irr = evalSilverIrrParts(ny, ns);
          float blend = clamp(rough * (0.35 + 0.65 * rough), 0.0, 1.0);
          float energyNorm = 1.0 + 0.085 * rough * (1.0 - 0.30 * rough);
          return mix(sharp, irr, blend) * energyNorm;
        }
        `
            : ''
        }
      `;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
       varying vec3 vSilverWorldPos;
       varying vec3 vSilverWorldNorm;
       varying vec2 vWireUv;
       uniform float uTime;
       uniform vec3 uSunDir;
       uniform vec3 uFogHorizon;
       uniform vec3 uFogMid;
       uniform vec3 uFogZenith;
       uniform vec3 uMistColor;
       uniform float uFogDistStart;
       uniform float uFogDistDensity;
       uniform float uFogDistRolloff;
       uniform float uGroundFogDensity;
       uniform float uGroundFogFalloff;
       uniform float uGroundFogWeight;
       uniform float uMistTopY;
       uniform float uMistDepth;
       uniform float uMistStrength;
       uniform float uFogCamYOverride;
       uniform vec4 uFogCamParams;
       uniform float uIsMirrorPass;
       uniform float uSpecCapKnee;
       uniform float uSoftCapEnabled;
       ${gridHelperGlsl}
       ${wireUniformsGlsl}
       ${surfaceHelperGlsl}
       ${analyticalIblGlsl}`
    );

    // c83 Packed normalMap.a Roughness (1 fetch instead of 2 across Stone, Rock, Metal & Filigree!)
    // Keep local temporaries strictly block-scoped so peak VGPR occupancy across PBR lighting & shadows stays minimal!
    const hasToksvig = surfaceMode !== 'farRoof' && surfaceMode !== 'farPlinth' && surfaceMode !== 'farCompound' && !wireMode;
    const toksvigSnippet = hasToksvig
      ? `{
           vec3 dndu = dFdx(normal);
           vec3 dndv = dFdy(normal);
           float normalVar = dot(dndu, dndu) + dot(dndv, dndv);
           float _d2AA = dot(vViewPosition, vViewPosition);
           float farRoughBoost = _d2AA > 4096.0 ? smoothstep(64.0, 280.0, sqrt(_d2AA)) * 0.22 : 0.0;
           float kernelRough2 = min(3.6 * normalVar, 0.54);
           roughnessFactor = sqrt(clamp(roughnessFactor * roughnessFactor + kernelRough2 + farRoughBoost, 0.044, 1.0));
         }`
      : '';

    // AAA World-Space Procedural Surface Weathering, Damp-Stone Puddles & Granite Cliff Strata!
    if (surfaceMode === 'stone') {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float _spIsFloor;
           float _spMacro = spFbm(vSilverWorldPos.xz * 0.038 + vSilverWorldPos.y * 0.025);
           {
             vec3 wn = normalize(vSilverWorldNorm);
             _spIsFloor = smoothstep(0.55, 0.88, abs(wn.y));
             float floorShade = 1.0;
             if (_spIsFloor > 0.02) {
               float midPat = spFbm(vSilverWorldPos.xz * 0.16 + vec2(vSilverWorldPos.y * 0.11));
               vec2 slabPos = vSilverWorldPos.xz * 0.52;
               vec2 slabFw = fwidth(slabPos);
               float slabAA = 1.0 - smoothstep(0.08, 0.36, max(slabFw.x, slabFw.y));
               vec2 slabUv = fract(slabPos);
               float seamDist = min(min(slabUv.x, 1.0 - slabUv.x), min(slabUv.y, 1.0 - slabUv.y));
               float slabSeam = mix(1.0, mix(0.81, 1.0, smoothstep(0.008, 0.026, seamDist)), slabAA);
               float blockVar = mix(1.0, mix(0.925, 1.075, spHash(floor(slabPos))), slabAA);
               float patina = mix(0.85, 1.07, _spMacro * 0.65 + midPat * 0.35) * blockVar * slabSeam;
               float puddle = smoothstep(0.48, 0.76, _spMacro);
               floorShade = patina * mix(1.0, 0.80, puddle);
             }
             float wallWeight = 1.0;
             if (_spIsFloor < 0.98) {
               float wallCoord = (abs(wn.x) > abs(wn.z)) ? vSilverWorldPos.z : vSilverWorldPos.x;
               vec2 wallGrid = vec2(wallCoord * 0.38, vSilverWorldPos.y * 0.62);
               vec2 wallFw = fwidth(wallGrid);
               float wallAA = 1.0 - smoothstep(0.10, 0.42, max(wallFw.x, wallFw.y));
               // Subtle running-bond stagger on alternating ashlar courses for authentic carved stone masonry!
               float courseRow = floor(wallGrid.y);
               vec2 wallStag = vec2(wallGrid.x + mod(courseRow, 2.0) * 0.5, wallGrid.y);
               vec2 wallCourse = fract(wallStag);
               float wJointH = smoothstep(0.014, 0.044, min(wallCourse.y, 1.0 - wallCourse.y));
               float wJointV = smoothstep(0.010, 0.034, min(wallCourse.x, 1.0 - wallCourse.x));
               float wallAshlar = mix(1.0, mix(0.80, 1.0, min(wJointH, wJointV)), wallAA);
               float wallBlockVar = mix(1.0, mix(0.91, 1.08, spHash(floor(wallStag))), wallAA);
               float wallStreak = spFbm(vec2((vSilverWorldPos.x + vSilverWorldPos.z) * 0.24, vSilverWorldPos.y * 0.045));
               wallWeight = mix(0.83, 1.06, wallStreak) * wallAshlar * wallBlockVar * mix(0.82, 1.03, smoothstep(-10.0, 22.0, vSilverWorldPos.y));
             }
             diffuseColor.rgb *= mix(wallWeight, floorShade, _spIsFloor);
           }`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = roughness;`
        )
        .replace(
          '#include <normal_fragment_begin>',
          `#ifndef USE_ALPHATEST
             float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
             vec3 normal = normalize( vNormal );
             #ifdef DOUBLE_SIDED
               normal *= faceDirection;
             #endif
             vec3 nonPerturbedNormal = normal;
           #else
             #include <normal_fragment_begin>
           #endif`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#if defined( USE_NORMALMAP_TANGENTSPACE )
             if ( uIsMirrorPass < 0.5 || normalScale.x > 1.0 ) {
               mat3 tbn = getTangentFrame( - vViewPosition, normal, vNormalMapUv );
               #ifdef DOUBLE_SIDED
                 tbn[0] *= faceDirection;
                 tbn[1] *= faceDirection;
               #endif
               vec4 _nmSample = texture2D( normalMap, vNormalMapUv );
               roughnessFactor *= _nmSample.a;
               vec3 mapN = _nmSample.xyz * 2.0 - 1.0;
               mapN.xy *= normalScale;
               normal = normalize( tbn * mapN );
             } else {
               roughnessFactor *= 0.305;
             }
           #endif
           if (_spIsFloor > 0.02) {
             float streak = spFbm(vec2(vSilverWorldPos.x * 0.14, vSilverWorldPos.z * 0.028));
             float puddle = smoothstep(0.42, 0.74, _spMacro * 0.68 + streak * 0.32) * _spIsFloor;
             roughnessFactor *= mix(1.0, mix(0.76, 0.14, puddle), _spIsFloor);
           } else {
             // Chiseled vertical silver-slate plinth walls stay authentically matte-satin stone (cleanly separated from metal!)
             roughnessFactor = clamp(roughnessFactor * 2.45, 0.42, 0.78);
           }
           ${toksvigSnippet}`
        );
    } else if (surfaceMode === 'farPlinth') {
      // Lightweight distant mountain foundation (1 LUT fetch vs 5 LUT + 2x 1024px maps + TBN!)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         {
           float fPat = spFbm(vSilverWorldPos.xz * 0.032 + vSilverWorldPos.y * 0.04);
           float baseW = mix(0.84, 1.03, smoothstep(-10.0, 22.0, vSilverWorldPos.y));
           diffuseColor.rgb *= mix(0.86, 1.06, fPat) * baseW;
         }`
      );
    } else if (surfaceMode === 'rock') {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float _spCliffSteep;
           {
             vec3 wn = normalize(vSilverWorldNorm);
             _spCliffSteep = 1.0 - smoothstep(0.42, 0.86, clamp(wn.y, 0.0, 1.0));
             float strataN = spFbm(vec2((vSilverWorldPos.x + vSilverWorldPos.z) * 0.014, vSilverWorldPos.y * 0.068));
             float macroRock = spFbm(vSilverWorldPos.xz * 0.0085);
             // Neutral ethereal silver-quartz Huangshan cliff strata (ZERO cold steel-blue rock!)
             vec3 cliffCol = vec3(0.74, 0.75, 0.78) * mix(0.84, 1.15, strataN);
             vec3 ridgeCol = vec3(0.96, 0.96, 0.96) * mix(0.90, 1.05, macroRock);
             float valleyDeep = smoothstep(-14.0, 26.0, vSilverWorldPos.y);
             diffuseColor.rgb *= mix(ridgeCol, cliffCol, _spCliffSteep * 0.70) * mix(0.86, 1.04, valleyDeep);
           }`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = roughness;`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#if defined( USE_NORMALMAP_TANGENTSPACE )
             {
               vec4 _nmSample = texture2D( normalMap, vNormalMapUv );
               roughnessFactor *= _nmSample.a;
               vec3 mapN = _nmSample.xyz * 2.0 - 1.0;
               mapN.xy *= normalScale;
               normal = normalize( tbn * mapN );
             }
           #endif
           // Slight wet-granite mineral glint on steep cliffs, matte frost on ledges
           roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.72, _spCliffSteep);
           ${toksvigSnippet}`
        );
    } else if (surfaceMode === 'metal') {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float _mPat = 0.5;
           if (uMetalPatina > 0.5) {
             _mPat = spFbm(vSilverWorldPos.xz * 0.085 + vec2(vSilverWorldPos.y * 0.145));
             vec3 wn = normalize(vSilverWorldNorm);
             float vertWeight = mix(0.82, 1.06, wn.y * 0.5 + 0.5);
             #ifndef USE_ALPHATEST
               float mMicro = uIsMirrorPass < 0.5 ? spNoise(vSilverWorldPos.xz * 0.65 + vec2(vSilverWorldPos.y * 1.15)) : 0.5;
             #else
               float mMicro = spNoise(vSilverWorldPos.xz * 0.65 + vec2(vSilverWorldPos.y * 1.15));
             #endif
             diffuseColor.rgb *= mix(0.91, 1.05, _mPat * 0.75 + mMicro * 0.25) * vertWeight;
           }`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = roughness;`
        )
        .replace(
          '#include <normal_fragment_begin>',
          `#ifndef USE_ALPHATEST
             float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
             vec3 normal = normalize( vNormal );
             #ifdef DOUBLE_SIDED
               normal *= faceDirection;
             #endif
             vec3 nonPerturbedNormal = normal;
           #else
             #include <normal_fragment_begin>
           #endif`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#if defined( USE_NORMALMAP_TANGENTSPACE )
             #ifndef USE_ALPHATEST
               // c92 Zero-Diff NormalMap + TBN Skip; c113 normalize packed brushed roughness around mean 65/255 (0.255)
               // so brightSilver (0.16), brushedSilver (0.28) & darkPewter (0.39) preserve true distinct metallic finishes!
               if ( uIsMirrorPass < 0.5 && normalScale.x > 0.001 ) {
                 mat3 tbn = getTangentFrame( - vViewPosition, normal, vNormalMapUv );
                 #ifdef DOUBLE_SIDED
                   tbn[0] *= faceDirection;
                   tbn[1] *= faceDirection;
                 #endif
                 vec4 _nmSample = texture2D( normalMap, vNormalMapUv );
                 roughnessFactor *= (_nmSample.a * 3.9216);
                 vec3 mapN = _nmSample.xyz * 2.0 - 1.0;
                 mapN.xy *= normalScale;
                 normal = normalize( tbn * mapN );
               }
             #else
               {
                 vec4 _nmSample = texture2D( normalMap, vNormalMapUv );
                 roughnessFactor *= (_nmSample.a * 3.9216);
                 vec3 mapN = _nmSample.xyz * 2.0 - 1.0;
                 mapN.xy *= normalScale;
                 normal = normalize( tbn * mapN );
               }
             #endif
           #endif
           if (uMetalPatina > 0.5) {
             roughnessFactor = clamp(roughnessFactor + (_mPat - 0.5) * 0.09, 0.09, 0.86);
           }
           ${toksvigSnippet}`
        );
    } else if (surfaceMode === 'farRoof') {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         {
           vec3 wn = normalize(vSilverWorldNorm);
           float distFar = length(cameraPosition - vSilverWorldPos);
           float nearMask = 1.0 - smoothstep(140.0, 360.0, distFar);
           // c75: Skip fine grid & grazing sqrt completely beyond 360m (nearMask==0 -> ~95% of distant/horizon pixels, 0.000 MAE!)
           float gRib = distFar < 650.0 ? evalFilteredGrid(vWireUv * vec2(2.8, 1.4), 0.16) * 0.85 : 0.250;
           float roofVar = spFbm(vSilverWorldPos.xz * 0.022);
           float slopeShade = mix(0.68, 1.08, clamp(wn.y * 0.72 + 0.28, 0.0, 1.0));
           float tone = mix(0.86, 1.08, gRib * 0.40 + roofVar * 0.60);
           if (nearMask > 0.01) {
             vec3 viewDirW = normalize(cameraPosition - vSilverWorldPos);
             float gFine = evalFilteredGrid(vWireUv * vec2(11.0, 15.0), 0.20);
             float wireMask = max(gFine, gRib);
             float grazingRaw = 1.0 - clamp(abs(dot(wn, viewDirW)), 0.0, 1.0);
             float grazing = grazingRaw * sqrt(max(grazingRaw, 0.0));
             float filigreeTone = mix(0.78, 1.18, wireMask * 0.74 + grazing * 0.26);
             tone = mix(tone, filigreeTone, nearMask);
           }
           diffuseColor.rgb *= tone * slopeShade;
         }`
      );
    } else if (surfaceMode === 'farCompound') {
      // Unified single-draw distant/horizon mountain palace compound shader (c75: skips fwidth/grid/sqrt beyond 360m/650m -> 0.000 MAE!)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         {
           vec3 wn = normalize(vSilverWorldNorm);
           if (vWireUv.x > -5.0) {
             float distFar = length(cameraPosition - vSilverWorldPos);
             float nearMask = 1.0 - smoothstep(140.0, 360.0, distFar);
             float gRib = distFar < 650.0 ? evalFilteredGrid(vWireUv * vec2(2.8, 1.4), 0.16) * 0.85 : 0.250;
             float roofVar = spFbm(vSilverWorldPos.xz * 0.022);
             float slopeShade = mix(0.68, 1.08, clamp(wn.y * 0.72 + 0.28, 0.0, 1.0));
             float tone = mix(0.86, 1.08, gRib * 0.40 + roofVar * 0.60);
             if (nearMask > 0.01) {
               vec3 viewDirW = normalize(cameraPosition - vSilverWorldPos);
               float gFine = evalFilteredGrid(vWireUv * vec2(11.0, 15.0), 0.20);
               float wireMask = max(gFine, gRib);
               float grazingRaw = 1.0 - clamp(abs(dot(wn, viewDirW)), 0.0, 1.0);
               float grazing = grazingRaw * sqrt(max(grazingRaw, 0.0));
               float filigreeTone = mix(0.78, 1.18, wireMask * 0.74 + grazing * 0.26);
               tone = mix(tone, filigreeTone, nearMask);
             }
             diffuseColor.rgb *= tone * slopeShade;
           } else if (vWireUv.x > -15.0) {
             float vertW = mix(0.84, 1.06, wn.y * 0.5 + 0.5);
             diffuseColor.rgb *= vertW;
           } else {
             float fPat = spFbm(vSilverWorldPos.xz * 0.032 + vSilverWorldPos.y * 0.04);
             float baseW = mix(0.84, 1.03, smoothstep(-10.0, 22.0, vSilverWorldPos.y));
             diffuseColor.rgb *= mix(0.86, 1.06, fPat) * baseW;
           }
         }`
      );
    }

    if (wireMode) {
      const patternExpr = `
            vec2 p1 = vWireUv * uWireScale;
            vec2 fw1 = max(fwidth(p1), vec2(0.0005)) * 1.82;
            float wireMask = evalFilteredGridFw(p1, fw1, uWireWidth);
            if (uWireMode > 1.5) {
              vec2 p2 = vec2(p1.x + p1.y, p1.x - p1.y) * 0.5;
              wireMask = max(wireMask, evalFilteredGrid(p2, uWireWidth * 0.72) * 0.82);
            } else if (uWireMode > 0.5) {
              wireMask = max(wireMask, evalFilteredGridFw(p1 * 0.25, max(fw1 * 0.25, vec2(0.00091)), uWireWidth * 0.9) * 0.95);
            }
          `;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <alphamap_fragment>',
        `#include <alphamap_fragment>
         float _spWireStrand = 0.0;
         {
           ${patternExpr}
           _spWireStrand = wireMask;
           vec3 viewDirW = normalize(cameraPosition - vSilverWorldPos);
           vec3 worldNorm = normalize(vSilverWorldNorm);
           float ndotv = abs(dot(worldNorm, viewDirW));
           // Real wire mesh thickens optically at grazing angles (ref8.png / ref11.jpg)
           float gr0 = 1.0 - clamp(ndotv, 0.0, 1.0);
           float grazing = gr0 * sqrt(max(gr0, 0.0));
           float coverage = clamp(wireMask + uBaseFill + grazing * uGrazingBoost * (0.45 + 0.55 * wireMask), 0.0, 1.0);
           diffuseColor.a *= coverage;
           // Luminous airy .925 sterling-silver wire-mesh lace (delicate gleaming spun-silver threads vs airy gaps!)
           diffuseColor.rgb *= mix(0.70, 1.30, wireMask * 0.74 + grazing * 0.26);
         }`
      );
    }

    // Kaplanyan / Toksvig AA for standard non-textured PBR materials (stone/rock/metal already appended it above!)
    if (hasToksvig && surfaceMode !== 'stone' && surfaceMode !== 'rock' && surfaceMode !== 'metal') {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n${toksvigSnippet}`
      );
    }

    // c82 Fast Rotated-Vogel Shadow PCF (MAIN: 1x sin/cos instead of 5x sqrt/sin/cos = 0.000 MAE!)
    // + 1-Tap Hardware 2x2 Bilinear PCF in Planar Mirror Passes (-80% mirror shadow fetches & ALU!)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <shadowmap_pars_fragment>',
      `#include <shadowmap_pars_fragment>
       #if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF )
         float getShadowFastSilver( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
           float shadow = 1.0;
           shadowCoord.xyz /= shadowCoord.w;
           shadowCoord.z += shadowBias;
           if ( shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0 && shadowCoord.z <= 1.0 ) {
             if ( uIsMirrorPass > 0.5 ) {
               shadow = texture( shadowMap, shadowCoord.xyz );
             } else {
               float radius = shadowRadius / shadowMapSize.x;
               float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
               float s = sin( phi );
               float c = cos( phi );
               mat2 rot = mat2( c, s, -s, c ) * radius;
               shadow = (
                 texture( shadowMap, vec3( shadowCoord.xy + rot * vec2( 0.316228,  0.000000 ), shadowCoord.z ) ) +
                 texture( shadowMap, vec3( shadowCoord.xy + rot * vec2(-0.403874,  0.369981 ), shadowCoord.z ) ) +
                 texture( shadowMap, vec3( shadowCoord.xy + rot * vec2( 0.061819, -0.704399 ), shadowCoord.z ) ) +
                 texture( shadowMap, vec3( shadowCoord.xy + rot * vec2( 0.509056,  0.663974 ), shadowCoord.z ) ) +
                 texture( shadowMap, vec3( shadowCoord.xy + rot * vec2(-0.934178, -0.165262 ), shadowCoord.z ) )
               ) * 0.2;
             }
           }
           return mix( 1.0, shadow, shadowIntensity );
         }
         #define getShadow getShadowFastSilver
       #endif`
    );

    // c79 Zero-Cost PointLight Early-Out: skips 2x sqrt + pow(d,1.8) + pow4 + 2x div on 95-100% of PBR pixels
    // whenever activeAccentLight.intensity==0 OR fragment lies beyond cutoff distance (0.0000 MAE!)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_pars_begin>',
      `#include <lights_pars_begin>
       #if NUM_POINT_LIGHTS > 0
         void getPointLightInfoFast( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
           vec3 lVector = pointLight.position - geometryPosition;
           float d2 = dot( lVector, lVector );
           if ( dot( pointLight.color, pointLight.color ) <= 1e-8 || ( pointLight.distance > 0.0 && d2 >= pointLight.distance * pointLight.distance ) ) {
             light.color = vec3( 0.0 );
             light.direction = vec3( 0.0, 1.0, 0.0 );
             light.visible = false;
             return;
           }
           float lightDistance = sqrt( d2 );
           light.direction = lVector / max( lightDistance, 1e-5 );
           light.color = pointLight.color * getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
           light.visible = ( light.color != vec3( 0.0 ) );
         }
         #define getPointLightInfo getPointLightInfoFast
       #endif`
    );

    // c85/c86 Exact Zero-Loss Single-Fetch dfgLUT + Direct Light/Shadow Early-Out:
    // (1) Three.js r170+ RE_IndirectSpecular_Physical calls computeMultiscattering TWICE with the exact same (N, V, roughness),
    //     fetching dfgLUT twice per pixel, AND BRDF_GGX_Multiscatter fetches the EXACT SAME dfgV a 3rd time on sunlit pixels!
    //     Hoisting (_spDotNV, _spDfgV) ONCE per PBR fragment cuts dfgLUT fetches -50% (~15M fetches/frame, 0.000000 MAE!).
    // (2) Gating PointLight & DirectionalLight shadow PCF + RE_Direct on (visible && dotNL > 0.0) & (dot(color,color) > 0.0)
    //     skips ~29M shadow/LUT fetches + ~8.5M GGX BRDFs/frame with 0.000000 MAE!
    if (!isLambert) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <lights_physical_pars_fragment>',
          `#include <lights_physical_pars_fragment>
           vec3 BRDF_GGX_Multiscatter_PreDfg( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material, const in float dotNL, const in float dotNV, const in vec2 dfgV ) {
             float alpha = pow2( material.roughness );
             vec3 halfDir = normalize( lightDir + viewDir );
             float dotNH = saturate( dot( normal, halfDir ) );
             float dotVH = saturate( dot( viewDir, halfDir ) );
             vec3 F = F_Schlick( material.specularColorBlended, material.specularF90, dotVH );
             vec3 singleScatter = F * ( V_GGX_SmithCorrelated( alpha, dotNL, dotNV ) * D_GGX( alpha, dotNH ) );
             vec2 dfgL = texture2D( dfgLUT, vec2( material.roughness, dotNL ) ).rg;
             vec3 FssEss_V = material.specularColorBlended * dfgV.x + material.specularF90 * dfgV.y;
             vec3 FssEss_L = material.specularColorBlended * dfgL.x + material.specularF90 * dfgL.y;
             float Ems_V = 1.0 - ( dfgV.x + dfgV.y );
             float Ems_L = 1.0 - ( dfgL.x + dfgL.y );
             vec3 Favg = material.specularColorBlended + ( 1.0 - material.specularColorBlended ) * 0.047619;
             float comp = Ems_V * Ems_L;
             vec3 multiScatter = ( FssEss_V * FssEss_L * Favg / ( 1.0 - comp * Favg + EPSILON ) ) * comp;
             return singleScatter + multiScatter;
           }
           void RE_Direct_Physical_PreDfg( const in IncidentLight directLight, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in PhysicalMaterial material, inout ReflectedLight reflectedLight, const in float dotNL, const in float dotNV, const in vec2 dfgV ) {
             vec3 irradiance = dotNL * directLight.color;
             reflectedLight.directSpecular += irradiance * BRDF_GGX_Multiscatter_PreDfg( directLight.direction, geometryViewDir, geometryNormal, material, dotNL, dotNV, dfgV );
             reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );
           }
           void RE_IndirectSpecular_Physical_PreDfg( const in vec3 radiance, const in vec3 irradiance, const in PhysicalMaterial material, inout ReflectedLight reflectedLight, const in vec2 dfgV ) {
             // c90 Exact Scalar Dielectric Multiscatter (MeshStandardMaterial has specularColor=vec3(0.04), specularF90=1.0 -> 1 scalar div instead of 3!):
             float Ems = 1.0 - ( dfgV.x + dfgV.y );
             float FssEssD = 0.04 * dfgV.x + dfgV.y;
             float multiD = ( FssEssD * 0.08571429 / ( 1.0 - Ems * 0.08571429 ) ) * Ems;
             vec3 FssEssM = material.diffuseColor * dfgV.x + dfgV.y;
             vec3 FavgM = material.diffuseColor + ( 1.0 - material.diffuseColor ) * 0.047619;
             vec3 multiM = ( FssEssM * FavgM / ( 1.0 - Ems * FavgM ) ) * Ems;
             vec3 singleScattering = mix( vec3( FssEssD ), FssEssM, material.metalness );
             vec3 multiScattering = mix( vec3( multiD ), multiM, material.metalness );
             vec3 diffuse = material.diffuseContribution * ( 1.0 - ( FssEssD + multiD ) );
             vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
             reflectedLight.indirectSpecular += radiance * singleScattering + multiScattering * cosineWeightedIrradiance;
             reflectedLight.indirectDiffuse += diffuse * cosineWeightedIrradiance;
           }`
        )
        .replace(
          '#include <lights_fragment_begin>',
          `vec3 geometryPosition = - vViewPosition;
           vec3 geometryNormal = normal;
           vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
           vec3 geometryClearcoatNormal = vec3( 0.0 );
           float _spDotNV = saturate( dot( geometryNormal, geometryViewDir ) );
           vec2 _spDfgV = texture2D( dfgLUT, vec2( material.roughness, _spDotNV ) ).rg;
           IncidentLight directLight;

           #if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
             PointLight pointLight;
             #pragma unroll_loop_start
             for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
               pointLight = pointLights[ i ];
               getPointLightInfo( pointLight, geometryPosition, directLight );
               float _pDotNL = dot( geometryNormal, directLight.direction );
               if ( directLight.visible && _pDotNL > 0.0 ) {
                 RE_Direct_Physical_PreDfg( directLight, geometryNormal, geometryViewDir, material, reflectedLight, min( _pDotNL, 1.0 ), _spDotNV, _spDfgV );
               }
             }
             #pragma unroll_loop_end
           #endif

           #if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
             DirectionalLight directionalLight;
             #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
             DirectionalLightShadow directionalLightShadow;
             #endif
             #pragma unroll_loop_start
             for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
               directionalLight = directionalLights[ i ];
               getDirectionalLightInfo( directionalLight, directLight );
               float _dDotNL = dot( geometryNormal, directLight.direction );
               if ( directLight.visible && _dDotNL > 0.0 ) {
                 #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
                 directionalLightShadow = directionalLightShadows[ i ];
                 directLight.color *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
                 #endif
                 if ( dot( directLight.color, directLight.color ) > 0.0 ) {
                   RE_Direct_Physical_PreDfg( directLight, geometryNormal, geometryViewDir, material, reflectedLight, min( _dDotNL, 1.0 ), _spDotNV, _spDfgV );
                 }
               }
             }
             #pragma unroll_loop_end
           #endif

           #if defined( RE_IndirectDiffuse )
             vec3 iblIrradiance = vec3( 0.0 );
             vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
             #if ( NUM_HEMI_LIGHTS > 0 )
               #pragma unroll_loop_start
               for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
                 irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
               }
               #pragma unroll_loop_end
             #endif
           #endif
           #if defined( RE_IndirectSpecular )
             vec3 radiance = vec3( 0.0 );
             vec3 clearcoatRadiance = vec3( 0.0 );
           #endif`
        )
        .replace(
          '#include <lights_fragment_end>',
          `#if defined( RE_IndirectDiffuse )
             RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
           #endif
           #if defined( RE_IndirectSpecular )
             RE_IndirectSpecular_Physical_PreDfg( radiance, iblIrradiance, material, reflectedLight, _spDfgV );
           #endif`
        );
    } else {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        `vec3 geometryPosition = - vViewPosition;
         vec3 geometryNormal = normal;
         vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
         vec3 geometryClearcoatNormal = vec3( 0.0 );
         IncidentLight directLight;

         #if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
           PointLight pointLight;
           #pragma unroll_loop_start
           for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
             pointLight = pointLights[ i ];
             getPointLightInfo( pointLight, geometryPosition, directLight );
             if ( directLight.visible && dot( geometryNormal, directLight.direction ) > 0.0 ) {
               RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
             }
           }
           #pragma unroll_loop_end
         #endif

         #if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
           DirectionalLight directionalLight;
           #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
           DirectionalLightShadow directionalLightShadow;
           #endif
           #pragma unroll_loop_start
           for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
             directionalLight = directionalLights[ i ];
             getDirectionalLightInfo( directionalLight, directLight );
             if ( directLight.visible && dot( geometryNormal, directLight.direction ) > 0.0 ) {
               #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
               directionalLightShadow = directionalLightShadows[ i ];
               directLight.color *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
               #endif
               if ( dot( directLight.color, directLight.color ) > 0.0 ) {
                 RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
               }
             }
           }
           #pragma unroll_loop_end
         #endif

         #if defined( RE_IndirectDiffuse )
           vec3 iblIrradiance = vec3( 0.0 );
           vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
           #if ( NUM_HEMI_LIGHTS > 0 )
             #pragma unroll_loop_start
             for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
               irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
             }
             #pragma unroll_loop_end
           #endif
         #endif
         #if defined( RE_IndirectSpecular )
           vec3 radiance = vec3( 0.0 );
           vec3 clearcoatRadiance = vec3( 0.0 );
         #endif`
      );
    }

    // c73/c85 Zero-Fetch Analytical Silver IBL + Folded rimLight Diffuse Fill (exact orthonormal mat3(viewMatrix) -> -2 inversesqrt/px!)
    if (!isLambert) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
         {
           mat3 _invViewRot = mat3( viewMatrix );
           vec3 _wNorm = geometryNormal * _invViewRot;
           iblIrradiance += PI * evalSilverIrr( _wNorm ) * uSilverEnvIntensity;
           // Folded cool skylight opposite-azimuth bounce
           irradiance += ${glslVec3(ibl.rimFill)} * max(0.0, dot(_wNorm, SILVER_RIM_DIR));
           vec3 _reflV = reflect( -geometryViewDir, geometryNormal );
           float _r2 = material.roughness * material.roughness;
           _reflV = normalize( mix( _reflV, geometryNormal, _r2 * _r2 ) ) * _invViewRot;
           radiance += evalSilverRad( _reflV, material.roughness ) * uSilverEnvIntensity;
         }`
      );
    } else {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
         {
           vec3 _wNorm = geometryNormal * mat3( viewMatrix );
           iblIrradiance += PI * evalSilverIrr( _wNorm ) * uSilverEnvIntensity;
           irradiance += ${glslVec3(ibl.rimFill)} * max(0.0, dot(_wNorm, SILVER_RIM_DIR));
         }`
      );
    }

    // Replace standard fog with UE5 / Inigo Quilez Closed-Form Exponential Height-Fog Integral:
    // c70/c85/c89: precomputed frame-constant uFogCamParams + squared-distance early-out & single inversesqrt (0.00 visual diff!)
    const needsRayBeforeFog = Boolean(wireMode || surfaceMode === 'metal' || surfaceMode === 'farRoof' || surfaceMode === 'farCompound');
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      `{
         vec3 camToPos = vSilverWorldPos - cameraPosition;
         float _fogD2 = dot(camToPos, camToPos);
         ${
           needsRayBeforeFog
             ? `float _fogInvD = inversesqrt(max(_fogD2, 1e-6));
         float dist = _fogD2 * _fogInvD;
         vec3 rayDir = camToPos * _fogInvD;`
             : ''
         }

         // Analytical silver metallic sky-bounce & sun sheen for lightweight Lambert farRoof/farCompound (rimLight & IBL already injected in lights_fragment_maps!)
         ${
           surfaceMode === 'farRoof'
             ? `{
           vec3 _frN = normalize(vSilverWorldNorm);
           vec3 _frR = reflect(rayDir, _frN);
           float _frSky = clamp(_frR.y * 0.5 + 0.5, 0.0, 1.0);
           vec3 _frEnv = mix(vec3(0.36, 0.365, 0.38), vec3(0.85, 0.87, 0.90), _frSky);
           float _frSunDot = max(0.0, dot(_frR, uSunDir));
           float _frSun2 = _frSunDot * _frSunDot;
           float _frSun = _frSun2 * _frSun2 * _frSun2 * _frSun2;
           gl_FragColor.rgb = gl_FragColor.rgb * 0.44 + diffuseColor.rgb * (_frEnv * 0.28 + vec3(0.22, 0.19, 0.14) * _frSun);
         }`
             : surfaceMode === 'farCompound'
             ? `if (vWireUv.x > -15.0) {
           vec3 _frN = normalize(vSilverWorldNorm);
           vec3 _frR = reflect(rayDir, _frN);
           float _frSky = clamp(_frR.y * 0.5 + 0.5, 0.0, 1.0);
           vec3 _frEnv = mix(vec3(0.36, 0.365, 0.38), vec3(0.85, 0.87, 0.90), _frSky);
           float _frSunDot = max(0.0, dot(_frR, uSunDir));
           float _frSun2 = _frSunDot * _frSunDot;
           float _frSun = _frSun2 * _frSun2 * _frSun2 * _frSun2;
           float _isCol = vWireUv.x < -5.0 ? 1.0 : 0.0;
           gl_FragColor.rgb = gl_FragColor.rgb * mix(0.44, 0.34, _isCol) + diffuseColor.rgb * (_frEnv * mix(0.28, 0.42, _isCol) + vec3(0.22, 0.19, 0.14) * _frSun);
         }`
             : ''
         }
         ${
           wireMode
             ? `// c117 Physical sun-grazing cylindrical spun-silver wire-strand specular catch (strictly sunlit wire strands, zero shadowed eaves!)
         if (uWireSpecBoost > 0.001 && dist < 240.0) {
           vec3 _wN = normalize(vSilverWorldNorm);
           vec3 _wH = normalize(uSunDir - rayDir);
           float _wNH = abs(dot(_wN, _wH));
           float _wNH2 = _wNH * _wNH;
           float _wNH4 = _wNH2 * _wNH2;
           float _wNH8 = _wNH4 * _wNH4;
           float _wNH16 = _wNH8 * _wNH8;
           float _wSpec = _wNH16 * _wNH8;
           float _wLit = smoothstep(0.26, 0.72, dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)));
           float _wFade = 1.0 - smoothstep(105.0, 235.0, dist);
           gl_FragColor.rgb += vec3(1.04, 1.02, 0.99) * (_wSpec * _spWireStrand * _wLit * _wFade * uWireSpecBoost);
         }`
             : ''
         }
         // Motion-stable smooth specular highlight knee (exact Pade tanh approximation -> saves 2 exp() per pixel!)
         if (uSoftCapEnabled > 0.5) {
           float _capKnee = ${wireMode || surfaceMode === 'metal' ? 'uSpecCapKnee' : '1.75'};
           float maxChan = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
           if (maxChan > _capKnee) {
             float uT = min((maxChan - _capKnee) * 0.869565, 3.0);
             float uT2 = uT * uT;
             float softCap = _capKnee + ${wireMode || surfaceMode === 'metal' ? '0.62' : '0.55'} * (uT * (27.0 + uT2) / (27.0 + 9.0 * uT2));
             gl_FragColor.rgb *= (softCap / maxChan);
           }
         }
         ${
           wireMode || surfaceMode === 'metal'
             ? `// Physical backlit sterling-silver rim sheen
         ${surfaceMode === 'metal' ? 'if (uMetalPatina > 0.5 && dist < 460.0)' : 'if (dist < 460.0)'} {
           float _rimSun = dot(rayDir, uSunDir);
           float _rimSun25 = _rimSun > 0.0 ? (_rimSun * _rimSun * sqrt(_rimSun)) : 0.0;
           vec3 wNormRim = normalize(vSilverWorldNorm);
           float rf0 = 1.0 - clamp(abs(dot(wNormRim, -rayDir)), 0.0, 1.0);
           float rimF = rf0 * rf0 * sqrt(max(rf0, 0.0));
           float rimBoost = rimF * (${wireMode ? '0.058 + 0.32 * _rimSun25' : '0.042 + 0.25 * _rimSun25'}) * (1.0 - smoothstep(160.0, 460.0, dist));
           vec3 rimTone = mix(vec3(0.98, 0.99, 1.01), ${glslVec3(ibl.sunLobeTint)}, _rimSun25);
           gl_FragColor.rgb += rimTone * rimBoost;
         }`
             : ''
         }

         // c71/c89 Exact Zero-Loss Foreground Fog Early-Out:
         // When dist <= 28.0m (_fogD2 <= 784.0), totalFog === 0.0 identically!
         // Non-metal/wire materials also skip sqrt + rayDir normalization completely on foreground pixels (0.000 MAE!)
         if (_fogD2 > 784.0) {
           ${
             needsRayBeforeFog
               ? ''
               : `float _fogInvD = inversesqrt(max(_fogD2, 1e-6));
           float dist = _fogD2 * _fogInvD;
           vec3 rayDir = camToPos * _fogInvD;`
           }
           float sunAlign = max(0.0, dot(rayDir, uSunDir));
           float sunAlign2 = sunAlign * sunAlign;
           float sunAlign25 = sunAlign2 * sqrt(sunAlign);
           float fogCamY = uFogCamParams.x;
           float startDensity = uFogCamParams.y;
           float aerialAtten = uFogCamParams.z;
           float highVantage = uFogCamParams.w;

           float dy = vSilverWorldPos.y - fogCamY;
           float airWave = 0.68 + 0.28 * sin(vSilverWorldPos.x * 0.019 + uTime * 0.09) * cos(vSilverWorldPos.z * 0.017 - uTime * 0.07)
                                + 0.18 * sin((vSilverWorldPos.x - vSilverWorldPos.z) * 0.011 + uTime * 0.05);

           float valleyFog = 0.0;
           if (dist > uFogDistStart) {
             float effDist = dist - uFogDistStart;
             float kDy = uGroundFogFalloff * dy;
             float heightIntegral = abs(kDy) > 0.001
               ? (1.0 - exp(-clamp(kDy, -12.0, 12.0))) / kDy
               : 1.0 - 0.5 * kDy;
             float valleyOptical = effDist * uGroundFogDensity * startDensity * heightIntegral * airWave;
             float aerialValleyRelief = 1.0 - smoothstep(82.0, 138.0, fogCamY) * smoothstep(14.0, 36.0, vSilverWorldPos.y) * 0.56;
             valleyFog = (1.0 - exp(-clamp(valleyOptical, 0.0, 6.0))) * aerialValleyRelief;
           }

           float localFloorY = clamp(fogCamY - 2.6, 4.0, 66.0);
           float aboveLocalFloor = max(0.0, vSilverWorldPos.y - localFloorY);
           float baseHug = exp(-aboveLocalFloor * 0.115);
           float midHug = exp(-aboveLocalFloor * 0.038);
           float midAirOptical = (dist - 28.0) * (0.0058 * baseHug + 0.0016 * midHug + 0.00044) * airWave * aerialAtten;
           float interBuildingFog = 1.0 - exp(-clamp(midAirOptical, 0.0, 3.8));

           float groundFog = clamp(max(valleyFog * 0.66, interBuildingFog * 0.74), 0.0, 0.76);

           float peakRise = smoothstep(22.0, 92.0, vSilverWorldPos.y);
           // c112 Pure-Distance Aerial Perspective (height-independent atmospheric scattering across ALL elevations):
           // Starts cleanly beyond crisp 0..32m foreground with a smooth onset ramp and sub-linear far rolloff,
           // so mid-range towers (120..220m) share credible atmospheric depth with ground architecture while
           // distant mountain palaces (500..1300m) retain readable Shanshui silhouettes without milky whiteout.
           float distFog = 0.0;
           if (dist > uFogDistStart) {
             float pureDist = dist - uFogDistStart;
             float distOnset = smoothstep(uFogDistStart, uFogDistStart + 42.0, dist);
             float effPureDist = pureDist / (1.0 + pureDist * uFogDistRolloff);
             float distX = effPureDist * uFogDistDensity * (0.35 + 0.65 * distOnset);
             distFog = 1.0 - exp(-distX);
           }

           float valleySubmerge = smoothstep(30.0, 4.0, vSilverWorldPos.y) * highVantage;
           float skyPeakVis = smoothstep(28.0, 96.0, vSilverWorldPos.y);
           // Smooth asymptotic cap preserves distant Shanshui palace silhouettes (never abruptly vanishes!)
           float maxFogCap = mix(0.85, 0.78, max(highVantage * peakRise, skyPeakVis * 0.85));
           float effGroundFog = groundFog * clamp(uGroundFogWeight + valleySubmerge * 0.20, 0.0, 0.84);
           float totalFog = clamp(1.0 - (1.0 - effGroundFog) * (1.0 - distFog), 0.0, maxFogCap);

           float fogRayY = (uFogCamYOverride > -1e8) ? (dy / max(dist, 0.001)) : rayDir.y;
           float elevBlend = clamp(fogRayY * 1.35 + 0.14, 0.0, 1.0);
           vec3 farSkyCol = mix(uFogHorizon, uFogZenith, elevBlend);
           float sunMistLit = sunAlign2 * 0.58 + clamp(airWave - 0.50, 0.0, 0.50);
           vec3 alleyMistCol = mix(${glslVec3(fogCfg.alleyShadow)}, uMistColor, clamp(sunMistLit, 0.22, 1.0));
           vec3 depthTint = mix(uFogMid, farSkyCol, smoothstep(80.0, 560.0, dist));
           depthTint = mix(depthTint, alleyMistCol, clamp(groundFog * 0.78, 0.0, 0.72));
           depthTint = mix(depthTint, ${glslVec3(fogCfg.sunScatter)}, sunAlign25 * 0.46 * smoothstep(46.0, 260.0, dist));

           gl_FragColor.rgb = mix(gl_FragColor.rgb, depthTint, totalFog);
         }
         ${
           wireMode
             ? `// c110 True-3D Spatial Depth Occlusion between Openwork Wire Roofs & Volumetric Clouds:
         // Layer 4 wire roofs render AFTER bilateral cloud composite into sceneRT (with exact opaque depth test!).
         // - When wireDist < cloudFrontDist (wire roof IN FRONT of cloud): behindCloud = 0 -> crisp silver wires
         //   blend cleanly over the cloud while openwork lattice gaps reveal 100% of the cloud behind!
         // - When wireDist > cloudFrontDist (cloud IN FRONT of wire roof): wire alpha attenuates by (1 - cloudAlpha)
         //   while algebraically preserving foreground cloud radiance C = clCol.rgb!
         if (uCloudOccActive > 0.5 && uIsMirrorPass < 0.5) {
           vec2 _cUv = clamp(gl_FragCoord.xy * uInvViewport, vec2(0.001), vec2(0.999));
           vec2 _cMeta = texture2D(tCloudDist, _cUv).rg;
           if (_cMeta.g > 0.004) {
             float _cloudFrontDist = (_cMeta.r / max(_cMeta.g, 1e-4)) * 2000.0;
             float _behindCloud = smoothstep(_cloudFrontDist - 2.5, _cloudFrontDist + 5.5, dist);
             if (_behindCloud > 0.001) {
               vec3 _clPremul = texture2D(tCloudColor, _cUv).rgb;
               float _cA = clamp(_cMeta.g, 0.0, 0.985) * _behindCloud;
               gl_FragColor.rgb += _clPremul * _behindCloud;
               gl_FragColor.a *= (1.0 - _cA);
             }
           }
         }`
             : ''
         }
       }`
    );
  };

  return material;
}

/**
 * Full cohesive palette of hyper-realistic silver-filigree architectural materials.
 */
export function createSilverMaterialKit(sharedUniforms, { anisotropy = 8, textureScale = 1.0, wireSinglePass = true } = {}) {
  setProceduralAnisotropy(anisotropy);
  setProceduralTextureScale(textureScale);
  const tex = createAllProceduralTextures();

  // c80/c83 1x1 White Neutral Fallback Map (4 bytes VRAM):
  // Unifies plinthSlate & imperialRampMat with terraceStone's compiled [SHD,NM,MAP] program (-2 heavy PBR compiles, 0.000 MAE!)
  // Roughness is now packed directly into normalMap.a across brushed, stone, rock, imperialRamp & all 12 filigree maps!
  const whiteMap1x1 = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  whiteMap1x1.colorSpace = THREE.SRGBColorSpace;
  whiteMap1x1.needsUpdate = true;

  const lp = sharedUniforms.uLookPreset || resolveLookPreset();
  const mc = lp.materials;

  // 1. Forged bead-blasted .925 satin sterling silver (controlled satin-metallic diffuse + crisp specular rim -> clear warm-lit vs cool-shadow volume!)
  const brushedSilver = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(mc.brushed.color),
      metalness: mc.brushed.metalness,
      roughness: mc.brushed.roughness,
      normalMap: tex.brushed.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      envMapIntensity: 1.12
    }),
    sharedUniforms,
    { surfaceMode: 'metal', envScale: mc.brushed.envScale }
  );

  // 2. Refined burnished .925 sterling-silver trim (Dougong rims, lotus capitals, orb finials, ridge crests — stays crisply metallic!)
  const brightSilver = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(mc.bright.color),
      metalness: mc.bright.metalness,
      roughness: mc.bright.roughness,
      normalMap: tex.brushed.normalMap,
      normalScale: new THREE.Vector2(0.20, 0.20),
      envMapIntensity: 1.16
    }),
    sharedUniforms,
    { surfaceMode: 'metal', envScale: mc.bright.envScale }
  );

  // 3. Sculptural mirror-polished silver alloy (pure chrome specular preserved at 0.94 metalness!)
  const mirrorChrome = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(mc.chrome.color),
      metalness: mc.chrome.metalness,
      roughness: mc.chrome.roughness,
      normalMap: tex.brushed.normalMap,
      normalScale: new THREE.Vector2(0.08, 0.08),
      envMapIntensity: 1.24
    }),
    sharedUniforms,
    { surfaceMode: 'metal', metalPatina: 0.0, envScale: mc.chrome.envScale }
  );

  // 3a. Smooth polished silvered-sky glass fallback for peripheral & sibling mirrors (roughness 0.16 avoids dark horizon occlusion band!)
  const mirrorGlassFallback = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xe4eef9),
      metalness: 0.86,
      roughness: 0.16,
      envMapIntensity: 1.22
    }),
    sharedUniforms,
    { envScale: 0.92 }
  );

  // 3c. c77 Zero-Texture / Zero-TBN LOD1 Silver (>36m & distant reflected districts — matched to brushedSilver direct-light response!)
  const lod1Silver = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(mc.lod1.color),
      metalness: mc.lod1.metalness,
      roughness: mc.lod1.roughness,
      envMapIntensity: 1.14
    }),
    sharedUniforms,
    { envScale: mc.lod1.envScale }
  );

  // 3b. Luminous brushed pearl-silver sculpture alloy (shares metal program via uMetalPatina=0!)
  const satinLotusSilver = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xe6e5e3),
      metalness: 0.52,
      roughness: 0.35,
      normalMap: tex.brushed.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      envMapIntensity: 1.00
    }),
    sharedUniforms,
    { surfaceMode: 'metal', metalPatina: 0.0, envScale: mc.brushed.envScale }
  );

  // 4. Sculptural oxidized antique sterling-pewter accents (grounds architectural collars, reveals & balustrade seams!)
  const darkPewter = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(mc.pewter.color),
      metalness: mc.pewter.metalness,
      roughness: mc.pewter.roughness,
      normalMap: tex.brushed.normalMap,
      normalScale: new THREE.Vector2(0.30, 0.30),
      envMapIntensity: 0.96
    }),
    sharedUniforms,
    { surfaceMode: 'metal', envScale: mc.pewter.envScale }
  );

  // 5. Honed Silver-Marble Courtyard Paving (crisp neutral-silver marble -> shadows stay silver-gray, not denim-blue!)
  const terraceStone = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xa6a8ac),
      map: tex.stone.map,
      normalMap: tex.stone.normalMap,
      normalScale: new THREE.Vector2(0.50, 0.50),
      metalness: 0.18,
      roughness: 0.25,
      envMapIntensity: 0.94
    }),
    sharedUniforms,
    { surfaceMode: 'stone', envScale: mc.stone.terraceEnv }
  );

  // 5b. Honed Silver-Slate Wet Mirror-Stone Paving for the South Grand Reflection Avenue
  const avenueWetSlate = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x727478),
      map: tex.stone.map,
      normalMap: tex.stone.normalMap,
      normalScale: new THREE.Vector2(0.30, 0.30),
      metalness: 0.22,
      roughness: 0.14,
      envMapIntensity: 0.30
    }),
    sharedUniforms,
    { surfaceMode: 'stone', envScale: 0.42 }
  );
  const plinthSlate = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xa4a6aa),
      map: whiteMap1x1,
      normalMap: tex.stone.normalMap,
      normalScale: new THREE.Vector2(0.48, 0.48),
      metalness: 0.10,
      roughness: 0.58,
      envMapIntensity: 0.72
    }),
    sharedUniforms,
    { surfaceMode: 'stone', envScale: mc.stone.plinthEnv }
  );

  // 6a. Weathered outer-mountain silver-granite terrace foundation
  const outerPlinthSlate = injectEtherealFog(
    new THREE.MeshLambertMaterial({
      color: new THREE.Color(0x909194)
    }),
    sharedUniforms,
    { surfaceMode: 'farPlinth', envScale: mc.stone.farEnv }
  );

  // 6b. Neutral Misty Silver-Quartz Mountain Cliff Terrain (DoubleSide prevents underside terrain cutout during low cliff-edge flight)
  const mountainRockMat = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xbcbfc4),
      map: tex.rock.map,
      normalMap: tex.rock.normalMap,
      normalScale: new THREE.Vector2(1.02, 1.02),
      metalness: 0.06,
      roughness: 0.88,
      side: THREE.DoubleSide,
      envMapIntensity: 0.64
    }),
    sharedUniforms,
    { surfaceMode: 'rock', envScale: mc.stone.rockEnv }
  );

  // 7. Airy Fine-Spun Luminous .925 Sterling-Silver Wire-Mesh Roof Tiles (responds clearly to sunlit vs shaded roof pitches!)
  const wireRoofTile = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(mc.wire.color),
      metalness: mc.wire.metalness,
      roughness: mc.wire.roughness,
      side: THREE.DoubleSide,
      forceSinglePass: wireSinglePass,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.03,
      envMapIntensity: 1.04
    }),
    sharedUniforms,
    { wireMode: 'tile', wireScaleU: 16.0, wireScaleV: 22.0, wireWidth: 0.135, grazingBoost: 0.42, baseFill: 0.018, envScale: mc.wire.envScale }
  );

  // 8. Airy Multi-Layer Diagonal Eave Soffit Silver Mesh
  const wireEaveSoffit = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xb4b7bc),
      metalness: mc.wire.metalness,
      roughness: mc.wire.roughness + 0.01,
      side: THREE.DoubleSide,
      forceSinglePass: wireSinglePass,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.03,
      envMapIntensity: 1.04
    }),
    sharedUniforms,
    { wireMode: 'diamond', wireScaleU: 22.0, wireScaleV: 22.0, wireWidth: 0.122, grazingBoost: 0.38, baseFill: 0.020, envScale: mc.wire.envScale }
  );

  // 9. Airy Upper-Story Silver Wire-Mesh Columns, Ridge Walls & Dougong Web Infill
  const wireStructure = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(mc.wire.color),
      metalness: mc.wire.metalness,
      roughness: mc.wire.roughness,
      side: THREE.DoubleSide,
      forceSinglePass: wireSinglePass,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.03,
      envMapIntensity: 1.02
    }),
    sharedUniforms,
    { wireMode: 'square', wireScaleU: 14.0, wireScaleV: 20.0, wireWidth: 0.128, grazingBoost: 0.40, baseFill: 0.022, envScale: mc.wire.envScale }
  );

  // 10. Opaque crisp analytical far-LOD metallic filigree roof
  const farRoofSilver = injectEtherealFog(
    new THREE.MeshLambertMaterial({
      color: new THREE.Color(0xcac9c7),
      side: THREE.DoubleSide
    }),
    sharedUniforms,
    { surfaceMode: 'farRoof', envScale: mc.stone.farEnv }
  );

  const farRoofDark = injectEtherealFog(
    new THREE.MeshLambertMaterial({
      color: new THREE.Color(0xb7b7b7),
      side: THREE.DoubleSide
    }),
    sharedUniforms,
    { surfaceMode: 'farRoof', envScale: mc.stone.farEnv }
  );

  const farRoofMist = injectEtherealFog(
    new THREE.MeshLambertMaterial({
      color: new THREE.Color(0xd3d2d1),
      side: THREE.DoubleSide
    }),
    sharedUniforms,
    { surfaceMode: 'farRoof', envScale: mc.stone.farEnv }
  );

  // 10b. Unified 1-draw vertex-colored distant/horizon mountain palace compound material
  const farDistantCompound = injectEtherealFog(
    new THREE.MeshLambertMaterial({
      color: new THREE.Color(0xffffff),
      vertexColors: true,
      side: THREE.DoubleSide
    }),
    sharedUniforms,
    { surfaceMode: 'farCompound', envScale: mc.stone.farEnv }
  );

  // 11. 3D-Beveled Hand-Chased .925 Sterling-Silver Filigree Plates (crisp direct-light bevel relief + silver sheen!)
  const makeFiligreeMat = (texOrPair, tint = 0xd8dce2, envScale = 1.06, rough = 0.28) => {
    const isPair = texOrPair && typeof texOrPair === 'object' && ('alphaMap' in texOrPair || 'packedAlpha' in texOrPair);
    const alphaMap = isPair ? (texOrPair.packedAlpha ? null : texOrPair.alphaMap) : texOrPair;
    const normalMap = isPair ? texOrPair.normalMap : tex.brushed.normalMap;
    const patinaMap = isPair && texOrPair.map ? texOrPair.map : null;
    if (alphaMap) {
      alphaMap.anisotropy = anisotropy;
      alphaMap.minFilter = THREE.LinearMipmapLinearFilter;
      alphaMap.magFilter = THREE.LinearFilter;
      alphaMap.needsUpdate = true;
    }
    const matOpts = {
      color: new THREE.Color(tint),
      map: patinaMap,
      metalness: mc.filigree.metalness,
      roughness: rough + mc.filigree.roughnessAdd,
      normalMap,
      normalScale: isPair ? new THREE.Vector2(mc.filigree.normalScale, mc.filigree.normalScale) : new THREE.Vector2(0.28, 0.28),
      alphaTest: 0.26,
      side: THREE.DoubleSide,
      envMapIntensity: envScale
    };
    if (alphaMap) matOpts.alphaMap = alphaMap;
    return injectEtherealFog(new THREE.MeshStandardMaterial(matOpts), sharedUniforms, { surfaceMode: 'metal', envScale: mc.filigree.envScale });
  };

  const wadangMat = makeFiligreeMat(tex.wadang, 0xd8d8d6, 1.04, 0.28);
  const dishuiMat = makeFiligreeMat(tex.dishui, 0xd4d4d2, 1.04, 0.28);
  const xuanyuMat = makeFiligreeMat(tex.xuanyu, 0xd6d6d4, 1.06, 0.26);
  const fretworkMat = makeFiligreeMat(tex.fretwork, 0xcfcfcd, 1.06, 0.28);
  const portalArchMat = makeFiligreeMat(tex.portalArch, 0xcdcdcb, 1.08, 0.27);
  const chiwenMat = makeFiligreeMat(tex.chiwen, 0xd0d0ce, 1.06, 0.28);
  const lanternPanelMat = makeFiligreeMat(tex.lanternPanel, 0xd8d8d6, 1.04, 0.28);
  const ridgeBeastsMat = makeFiligreeMat(tex.ridgeBeasts, 0xccccca, 1.04, 0.28);
  const beamFriezeMat = makeFiligreeMat(tex.beamFrieze, 0xcfcfcd, 1.06, 0.28);
  const plaqueFrameMat = makeFiligreeMat(tex.plaqueFrame, 0xd0d0ce, 1.06, 0.28);
  const rafterFriezeMat = makeFiligreeMat(tex.rafterFrieze, 0xcfcfcd, 1.04, 0.28);
  const paifangMedallionMat = makeFiligreeMat(tex.paifangMedallion, 0xd8d8d6, 1.12, 0.24);

  // Delicate backlit frosted-silver plum blossom petals (银霜玉梅 — luminous translucent pearl-white blossoms matching concept top-left!)
  const silverBlossomMat = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xffffff),
      emissive: new THREE.Color(0xeef4fc),
      emissiveIntensity: 0.42,
      metalness: 0.08,
      roughness: 0.34,
      envMapIntensity: 0.96
    }),
    sharedUniforms
  );

  // Carved neutral silver-marble Imperial Danbi stair ramp medallion (DoubleSide prevents single-plane ramp from vanishing from underside!)
  const imperialRampMat = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xc7c6c5),
      map: tex.imperialRamp.map,
      normalMap: tex.imperialRamp.normalMap,
      normalScale: new THREE.Vector2(1.95, 1.95),
      metalness: 0.06,
      roughness: 0.84,
      side: THREE.DoubleSide,
      envMapIntensity: 0.36
    }),
    sharedUniforms,
    { surfaceMode: 'stone', envScale: mc.stone.rampEnv }
  );

  // Serene neutral silver-slate shallow reflecting pool basin lining
  const poolBasinMat = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x808286),
      metalness: 0.32,
      roughness: 0.34,
      envMapIntensity: 1.05
    }),
    sharedUniforms
  );

  // Seamless neutral silver liquid-mirror fallback for pools outside active Reflector slots
  const poolFallbackWater = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xa6a8ac),
      metalness: 0.76,
      roughness: 0.20,
      envMapIntensity: 0.92
    }),
    sharedUniforms
  );

  // 12. Ethereal crystalline moon-pearl lantern core, dragon pearl & lotus seedpod orb (ONLY emissive material permitted to bloom!)
  const lanternCore = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xf8fbff),
      emissive: new THREE.Color(0xeef5ff),
      emissiveIntensity: 3.15,
      roughness: 0.2,
      metalness: 0.1
    }),
    sharedUniforms,
    { emissiveGlow: true }
  );

  // 13. Tiny antique champagne-brass eave wind chimes (faithful micro-accent from ref11/ref14/ref17/ref19 & concept_user_20261219.png!)
  const brassChime = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xd4b678),
      metalness: 0.90,
      roughness: 0.24,
      envMapIntensity: 1.50
    }),
    sharedUniforms
  );

  // 14. Reflective architectural glass-mirror frame trim (shares metal program via uMetalPatina=0 & zero normalScale -> -1 heavy PBR compile!)
  const mirrorFrame = injectEtherealFog(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xc2c3c5),
      metalness: 0.78,
      roughness: 0.34,
      normalMap: tex.brushed.normalMap,
      normalScale: new THREE.Vector2(0.0, 0.0),
      envMapIntensity: 1.05
    }),
    sharedUniforms,
    { surfaceMode: 'metal', metalPatina: 0.0 }
  );

  // 15. Ethereal vertical-dissolving Four-Way Horizon Mirror Glass (excluded from GTAO! Soft crystalline seam at ±1185m)
  const horizonMirrorGlass = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSkyColor: sharedUniforms.uFogHorizon,
      uMistColor: sharedUniforms.uMistColor
    },
    vertexShader: `
      varying vec3 vWp;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWp;
      varying vec2 vUv;
      uniform float uTime;
      uniform vec3 uSkyColor;
      uniform vec3 uMistColor;
      void main() {
        float topFade = 1.0 - smoothstep(0.18, 0.72, vUv.y);
        float botFade = smoothstep(0.0, 0.12, vUv.y);
        float edgeFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        float camDist = length(vWp - cameraPosition);
        // Subtle architectural mirror-seam sheen when viewing near boundary, dissolves invisibly from distant aerials
        float distFade = 1.0 - smoothstep(620.0, 1250.0, camDist);
        float mullion = smoothstep(0.9965, 1.0, abs(sin(vUv.x * 3.14159 * 28.0)));
        float shimmer = 0.5 + 0.5 * sin(vUv.x * 22.0 + vUv.y * 8.0 + uTime * 0.3);
        vec3 glassTint = mix(vec3(0.86, 0.90, 0.95), uSkyColor, vUv.y * 0.65);
        glassTint = mix(glassTint, vec3(0.68, 0.75, 0.84), mullion * 0.62);
        glassTint += vec3(0.05, 0.06, 0.08) * shimmer * (1.0 - vUv.y);
        float alpha = topFade * botFade * edgeFade * distFade * (0.12 + 0.28 * mullion);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(glassTint, alpha);
      }
    `
  });

  // 16. Whisper-soft animated Mirror-Water Micro-Ripple Veil (placed in horizonMirrorsGroup -> excluded from GTAO!)
  // Gives all 14 horizontal reflecting pools delicate serene wind-ripples & subtle solar micro-glints while keeping live Reflector crystal clear!
  const waterRippleVeil = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir
    },
    vertexShader: `
      varying vec3 vWp;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWp;
      varying vec2 vUv;
      uniform float uTime;
      uniform vec3 uSunDir;

      void main() {
        vec3 toCam = cameraPosition - vWp;
        float dist = length(toCam);
        vec3 viewDir = toCam / max(dist, 0.001);
        // Physical grazing-angle Fresnel sheen on calm temple mirror-water
        float fresnel = pow(1.0 - clamp(abs(viewDir.y), 0.0, 1.0), 2.6);

        // Gentle interfering breeze capillary ripples across temple reflecting pool
        float w1 = sin(vWp.x * 1.45 + vWp.z * 0.85 + uTime * 0.95);
        float w2 = sin(vWp.x * 0.72 - vWp.z * 1.65 - uTime * 0.72);
        float w3 = cos((vWp.x - vWp.z) * 2.15 + uTime * 1.25);
        float ripple = (w1 * 0.42 + w2 * 0.36 + w3 * 0.22) * 0.5 + 0.5;
        float crest = smoothstep(0.56, 0.96, ripple);

        // Delicate solar water-ripple micro-glint aligned with CELESTIAL_SUN_DIR
        vec3 ripN = normalize(vec3((w1 - w2) * 0.055, 1.0, (w2 + w3) * 0.055));
        float sunSpark = pow(max(0.0, dot(reflect(-viewDir, ripN), uSunDir)), 28.0) * crest;

        // Recessed stone-basin water-meniscus depth shadow right along pool perimeter coping
        float edge = max(
          1.0 - smoothstep(0.0, 0.055, min(vUv.x, 1.0 - vUv.x)),
          1.0 - smoothstep(0.0, 0.055, min(vUv.y, 1.0 - vUv.y))
        );
        float distFade = 1.0 - smoothstep(95.0, 260.0, dist);
        float sheenA = (crest * (0.042 + fresnel * 0.072) + fresnel * 0.045 + sunSpark * 0.22) * distFade;
        float rimA = edge * 0.18 * distFade;
        float alpha = clamp(sheenA + rimA, 0.0, 0.28);
        if (alpha < 0.004) discard;
        vec3 waterRimCol = vec3(0.56, 0.57, 0.585);
        vec3 waterSheenCol = mix(vec3(0.93, 0.935, 0.942), vec3(1.04, 1.01, 0.95), clamp(sunSpark * 2.2, 0.0, 1.0));
        vec3 col = mix(waterSheenCol, waterRimCol, clamp(rimA / max(alpha, 0.001), 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  return {
    textures: tex,
    brushedSilver,
    brightSilver,
    mirrorChrome,
    mirrorGlassFallback,
    lod1Silver,
    satinLotusSilver,
    darkPewter,
    terraceStone,
    avenueWetSlate,
    plinthSlate,
    outerPlinthSlate,
    mountainRockMat,
    wireRoofTile,
    wireEaveSoffit,
    wireStructure,
    farRoofSilver,
    farRoofDark,
    farRoofMist,
    farDistantCompound,
    wadangMat,
    dishuiMat,
    xuanyuMat,
    fretworkMat,
    portalArchMat,
    chiwenMat,
    lanternPanelMat,
    ridgeBeastsMat,
    beamFriezeMat,
    plaqueFrameMat,
    rafterFriezeMat,
    paifangMedallionMat,
    silverBlossomMat,
    imperialRampMat,
    poolBasinMat,
    poolFallbackWater,
    lanternCore,
    brassChime,
    mirrorFrame,
    horizonMirrorGlass,
    waterRippleVeil
  };
}
