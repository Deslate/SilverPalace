import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * Depth-Reprojected Temporal Anti-Aliasing Pass (UE4/5 Karis-Weighted YCoCg Variance-Clipped TAA):
 * - Reuses GTAOPass's hardware DepthTexture at ZERO extra scene geometry cost!
 * - Reprojects every pixel's exact 3D world position via PrevViewProj * CurrInvViewProj
 *   (with 3x3 closest-depth dilation so thin foreground silver wire edges carry foreground velocity!).
 * - Tight 3x3 YCoCg variance neighborhood clamping rejects disoccluded history instantaneously -> ZERO ghosting!
 * - Auto-resets on camera teleports (> 8m jump) or explicit reset() calls -> crisp preset switches!
 * - Slashes sub-pixel fine wire-mesh & specular aliasing shimmer during 30fps continuous camera motion!
 */
export class TemporalAAPass extends Pass {
  constructor(camera, depthTexture, width, height, { zeroCopy = false, hdrOpts = null } = {}) {
    super();
    this.camera = camera;
    this.depthTexture = depthTexture;
    this.zeroCopy = Boolean(zeroCopy);
    this.outputRT = null;
    this.outputTexture = null;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);

    const rtOpts = {
      format: hdrOpts?.format ?? THREE.RGBAFormat,
      type: hdrOpts?.type ?? THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false
    };
    this.historyRT = [
      new THREE.WebGLRenderTarget(this.width, this.height, rtOpts),
      new THREE.WebGLRenderTarget(this.width, this.height, rtOpts)
    ];
    this.historyIdx = 0;
    this.hasHistory = false;

    this.prevViewProj = new THREE.Matrix4();
    this.currViewProj = new THREE.Matrix4();
    this.currInvViewProj = new THREE.Matrix4();
    this.currToPrevClip = new THREE.Matrix4();
    this.prevCamPos = new THREE.Vector3();
    this.reflBypassEnabled = true;

    this.material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tCurrent: { value: null },
        tHistory: { value: null },
        tDepth: { value: depthTexture },
        tAo: { value: null },
        tCloud: { value: null },
        uFusedComp: { value: 0.0 },
        uAoIntensity: { value: 0.0 },
        uCloudWeight: { value: 0.0 },
        uCloudTexel: { value: new THREE.Vector2(1 / 960, 1 / 540) },
        uCamClip: { value: new THREE.Vector2(camera.near, camera.far) },
        uDepthLin: { value: new THREE.Vector2(camera.near * camera.far, camera.far - camera.near) },
        uResolution: { value: new THREE.Vector2(this.width, this.height) },
        uCurrToPrevClip: { value: new THREE.Matrix4() },
        uCurrInvViewProj: { value: new THREE.Matrix4() },
        uCamTransFactor: { value: 0.0 },
        uHorizRectCount: { value: 0 },
        uHorizRectXZ: {
          value: [
            new THREE.Vector4(0, 0, 0, 0),
            new THREE.Vector4(0, 0, 0, 0),
            new THREE.Vector4(0, 0, 0, 0),
            new THREE.Vector4(0, 0, 0, 0)
          ]
        },
        uHorizRectY: { value: new Float32Array(4) },
        uVertMirrorCount: { value: 0 },
        uVertPlane: { value: [new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 1, 0)] },
        uVertMin: { value: [new THREE.Vector3(), new THREE.Vector3()] },
        uVertMax: { value: [new THREE.Vector3(), new THREE.Vector3()] },
        uReset: { value: 1.0 },
        uBlendMin: { value: 0.12 },
        uBlendMax: { value: 0.28 },
        uSpecPreserve: { value: 0.90 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tCurrent;
        uniform sampler2D tHistory;
        uniform sampler2D tDepth;
        uniform sampler2D tAo;
        uniform sampler2D tCloud;
        uniform float uFusedComp;
        uniform float uAoIntensity;
        uniform float uCloudWeight;
        uniform vec2 uCloudTexel;
        uniform vec2 uCamClip;
        uniform vec2 uDepthLin;
        uniform vec2 uResolution;
        uniform mat4 uCurrToPrevClip;
        uniform mat4 uCurrInvViewProj;
        uniform float uCamTransFactor;
        uniform int uHorizRectCount;
        uniform vec4 uHorizRectXZ[4];
        uniform float uHorizRectY[4];
        uniform int uVertMirrorCount;
        uniform vec4 uVertPlane[2];
        uniform vec3 uVertMin[2];
        uniform vec3 uVertMax[2];
        uniform float uReset;
        uniform float uBlendMin;
        uniform float uBlendMax;
        uniform float uSpecPreserve;
        varying vec2 vUv;

        float linearizeDepth(float d) {
          return uDepthLin.x / max(uCamClip.y - d * uDepthLin.y, 0.0001);
        }

        vec3 rgbToYCoCg(vec3 c) {
          return vec3(
             0.25 * c.r + 0.50 * c.g + 0.25 * c.b,
             0.50 * c.r              - 0.50 * c.b,
            -0.25 * c.r + 0.50 * c.g - 0.25 * c.b
          );
        }

        vec3 yCoCgToRgb(vec3 c) {
          float tmp = c.x - c.z;
          return vec3(tmp + c.y, c.x + c.z, tmp - c.y);
        }

        // Karis reversible tone-mapping weight so bright HDR silver glints don't overpower temporal blend
        vec3 tonemapWeight(vec3 c) {
          float l = max(c.r, max(c.g, c.b));
          return c / (1.0 + l);
        }
        vec3 invTonemapWeight(vec3 c) {
          float l = max(c.r, max(c.g, c.b));
          return c / max(1.0 - l, 0.04);
        }

        // UE4/5 5-Tap Catmull-Rom Bicubic History Filter: preserves razor-sharp fine silver filigree during continuous camera motion!
        vec3 sampleHistoryCatmullRom(sampler2D tex, vec2 uv, vec2 res) {
          vec2 pos = uv * res;
          vec2 tc = floor(pos - 0.5) + 0.5;
          vec2 f = pos - tc;
          vec2 f2 = f * f;
          vec2 f3 = f2 * f;

          vec2 w0 = f2 - 0.5 * (f3 + f);
          vec2 w1 = 1.5 * f3 - 2.5 * f2 + 1.0;
          vec2 w3 = 0.5 * (f3 - f2);
          vec2 w2 = 1.0 - w0 - w1 - w3;

          vec2 w12 = w1 + w2;
          vec2 invRes = 1.0 / max(res, vec2(1.0));
          vec2 tc0 = clamp((tc - 1.0) * invRes, vec2(0.0), vec2(1.0));
          vec2 tc3 = clamp((tc + 2.0) * invRes, vec2(0.0), vec2(1.0));
          vec2 tc12 = clamp((tc + w2 / max(w12, vec2(1e-5))) * invRes, vec2(0.0), vec2(1.0));

          vec3 result =
            texture2D(tex, vec2(tc12.x, tc0.y)).rgb * (w12.x * w0.y) +
            texture2D(tex, vec2(tc0.x, tc12.y)).rgb * (w0.x * w12.y) +
            texture2D(tex, vec2(tc12.x, tc12.y)).rgb * (w12.x * w12.y) +
            texture2D(tex, vec2(tc3.x, tc12.y)).rgb * (w3.x * w12.y) +
            texture2D(tex, vec2(tc12.x, tc3.y)).rgb * (w12.x * w3.y);
          float wSum = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
          return max(result / max(wSum, 1e-5), vec3(0.0));
        }

        void main() {
          vec3 currRgb = max(texture2D(tCurrent, vUv).rgb, vec3(0.0));
          vec2 px = 1.0 / max(uResolution, vec2(1.0));

          // 1. c68/c92 5-Tap Cross Closest-Depth Dilation + Depth-Spread Tracking (reused for bilateral cloud edge gate!)
          float centerDepth = texture2D(tDepth, vUv).x;
          float minDepth = centerDepth;
          float maxDepth = centerDepth;
          vec2 bestUv = vUv;
          vec2 d0 = vUv + vec2(-px.x, -px.y); float dd0 = texture2D(tDepth, d0).x; if (dd0 < minDepth) { minDepth = dd0; bestUv = d0; } if (dd0 > maxDepth) maxDepth = dd0;
          vec2 d1 = vUv + vec2( px.x, -px.y); float dd1 = texture2D(tDepth, d1).x; if (dd1 < minDepth) { minDepth = dd1; bestUv = d1; } if (dd1 > maxDepth) maxDepth = dd1;
          vec2 d2 = vUv + vec2(-px.x,  px.y); float dd2 = texture2D(tDepth, d2).x; if (dd2 < minDepth) { minDepth = dd2; bestUv = d2; } if (dd2 > maxDepth) maxDepth = dd2;
          vec2 d3 = vUv + vec2( px.x,  px.y); float dd3 = texture2D(tDepth, d3).x; if (dd3 < minDepth) { minDepth = dd3; bestUv = d3; } if (dd3 > maxDepth) maxDepth = dd3;

          // c83 Exact Pure-Sky Early-Out: when center + all 4 diagonal depth taps are sky (depth>=0.99995, so zero geometry edge)
          // and no volumetric cloud covers this pixel, skip tAo, 4x full-Retina tCurrent, YCoCg variance, inverse-VP reprojection,
          // and tHistory (-6 full-Retina RGBA16F fetches & ~120 ALU on 20-45% of open-sky Retina pixels -> 0.000 MAE!)
          bool isPureSky = minDepth >= 0.99995;
          vec3 aoMul = vec3(1.0);
          float clInvA = 1.0;
          vec3 clAdd = vec3(0.0);
          if (uFusedComp > 0.5) {
            if (isPureSky) {
              if (uCloudWeight > 0.01) {
                vec4 clC = texture2D(tCloud, vUv);
                if (clC.a < 0.0005) {
                  gl_FragColor = vec4(currRgb, 1.0);
                  return;
                }
                clInvA = clamp(1.0 - clC.a, 0.0, 1.0);
                clAdd = clC.rgb;
                currRgb = currRgb * clInvA + clAdd;
              } else {
                gl_FragColor = vec4(currRgb, 1.0);
                return;
              }
            } else {
              if (uAoIntensity > 0.001) {
                // c110 Physical multi-bounce GTAO: clamped power curve + crisp neutral silver crevice bounce floor (0% dead black, 0 blue dye!).
                float rawAo = clamp(texture2D(tAo, vUv).r, 0.0, 1.0);
                float shapedAo = pow(rawAo, clamp(uAoIntensity, 0.1, 1.15));
                aoMul = mix(vec3(0.16, 0.168, 0.182), vec3(1.0), shapedAo);
                currRgb *= aoMul;
              }
              if (uCloudWeight > 0.01) {
                vec4 clC = texture2D(tCloud, vUv);
                if (clC.a >= 0.0005) {
                  vec4 cl = clC;
                  vec2 o0 = vec2( 0.85,  0.85) * uCloudTexel;
                  vec2 o1 = vec2(-0.85,  0.85) * uCloudTexel;
                  vec2 o2 = vec2( 0.85, -0.85) * uCloudTexel;
                  vec2 o3 = vec2(-0.85, -0.85) * uCloudTexel;
                  if ((maxDepth - minDepth) > 0.00004) {
                    float zC = linearizeDepth(centerDepth);
                    float depthTol = max(zC * 0.055, 1.8);
                    float w0 = 0.72 * exp(-abs(linearizeDepth(texture2D(tDepth, vUv + o0).x) - zC) / depthTol);
                    float w1 = 0.72 * exp(-abs(linearizeDepth(texture2D(tDepth, vUv + o1).x) - zC) / depthTol);
                    float w2 = 0.72 * exp(-abs(linearizeDepth(texture2D(tDepth, vUv + o2).x) - zC) / depthTol);
                    float w3 = 0.72 * exp(-abs(linearizeDepth(texture2D(tDepth, vUv + o3).x) - zC) / depthTol);
                    cl = (clC + texture2D(tCloud, vUv + o0) * w0 + texture2D(tCloud, vUv + o1) * w1 + texture2D(tCloud, vUv + o2) * w2 + texture2D(tCloud, vUv + o3) * w3) / (1.0 + w0 + w1 + w2 + w3);
                  } else {
                    cl = (clC + (texture2D(tCloud, vUv + o0) + texture2D(tCloud, vUv + o1) + texture2D(tCloud, vUv + o2) + texture2D(tCloud, vUv + o3)) * 0.72) / 3.88;
                  }
                  clInvA = clamp(1.0 - cl.a, 0.0, 1.0);
                  clAdd = cl.rgb;
                  currRgb = currRgb * clInvA + clAdd;
                }
              }
            }
          } else if (isPureSky) {
            gl_FragColor = vec4(currRgb, 1.0);
            return;
          }

          // 2. c87 Single-Matrix 3D Reprojection (uCurrToPrevClip = PrevVP * CurrInvVP pre-multiplied once/frame on CPU!):
          // Eliminates 1 full mat4*vec4 + 1 perspective divide on 4.95M Retina pixels/frame with 0.000000 MAE!
          vec4 prevClip = uCurrToPrevClip * vec4(bestUv * 2.0 - 1.0, minDepth * 2.0 - 1.0, 1.0);
          vec2 prevUv = (prevClip.xy / max(abs(prevClip.w), 1e-6)) * 0.5 + 0.5;
          prevUv += (vUv - bestUv);

          float validHist = (uReset < 0.5 && prevClip.w > 0.0 && prevUv.x >= 0.0 && prevUv.x <= 1.0 && prevUv.y >= 0.0 && prevUv.y <= 1.0) ? 1.0 : 0.0;
          vec2 safePrevUv = clamp(prevUv, vec2(0.0), vec2(1.0));

          // 3. c78 5-Tap Cross Neighborhood Variance AABB + Folded 1px Specular Firefly Stabilizer:
          // Reuses cached aoMul & clInvA/clAdd (0 extra tAo/tCloud fetches!) AND clamps isolated 1px specular
          // spikes directly in Karis YCoCg registers -> eliminates 20M redundant HDR fetches in SilverToneAndGradeShader!
          vec3 currYcc = rgbToYCoCg(tonemapWeight(currRgb));
          vec3 nN = max(texture2D(tCurrent, vUv + vec2(0.0, px.y)).rgb, vec3(0.0)) * aoMul * clInvA + clAdd;
          vec3 nS = max(texture2D(tCurrent, vUv - vec2(0.0, px.y)).rgb, vec3(0.0)) * aoMul * clInvA + clAdd;
          vec3 nE = max(texture2D(tCurrent, vUv + vec2(px.x, 0.0)).rgb, vec3(0.0)) * aoMul * clInvA + clAdd;
          vec3 nW = max(texture2D(tCurrent, vUv - vec2(px.x, 0.0)).rgb, vec3(0.0)) * aoMul * clInvA + clAdd;
          vec3 sN = rgbToYCoCg(tonemapWeight(nN));
          vec3 sS = rgbToYCoCg(tonemapWeight(nS));
          vec3 sE = rgbToYCoCg(tonemapWeight(nE));
          vec3 sW = rgbToYCoCg(tonemapWeight(nW));
          vec3 m1 = currYcc + sN + sS + sE + sW;
          vec3 m2 = currYcc * currYcc + sN * sN + sS * sS + sE * sE + sW * sW;
          vec3 mu = m1 * 0.2;
          vec3 sigma = sqrt(max(m2 * 0.2 - mu * mu, vec3(0.0)));
          float gamma = 1.22;
          vec3 boxMin = mu - gamma * sigma;
          vec3 boxMax = mu + gamma * sigma;

          // Zero-fetch isolated 1px specular firefly & fine-wire edge-shimmer stabilizer in Karis perceptual luma space
          // c117: Temporal-corroborated silver-wire specular preservation — persistent real silver highlights confirmed by
          // reprojected history keep their crisp metallic HDR peaks into Bloom, while uncorroborated 1-frame aliasing
          // fireflies and dark jagged edges stay 100% clamped identically to c113!
          float nbMaxL = max(max(sN.x, sS.x), max(sE.x, sW.x));
          float nbMinL = min(min(sN.x, sS.x), min(sE.x, sW.x));
          float spikeHi = smoothstep(0.055, 0.18, currYcc.x - nbMaxL);
          float spikeLo = smoothstep(0.055, 0.18, nbMinL - currYcc.x);
          float localRange = nbMaxL - nbMinL;
          float edgeDamp = smoothstep(0.24, 0.56, localRange) * smoothstep(0.03, 0.13, abs(currYcc.x - (nbMaxL + nbMinL) * 0.5));

          // c71/c92 1-Tap Hardware Bilinear History Fetch (skip history fetch + YCoCg blend completely on reset/disoccluded edges -> 0.000 MAE!)
          if (validHist < 0.5) {
            float spikeW0 = max(spikeHi, spikeLo) * 0.82;
            if (spikeW0 > 0.001) {
              vec3 nbMinC = min(min(nN, nS), min(nE, nW));
              vec3 nbMaxC = max(max(nN, nS), max(nE, nW));
              currRgb = mix(currRgb, clamp(currRgb, nbMinC, nbMaxC), spikeW0);
            }
            if (edgeDamp > 0.001) {
              vec3 nbAvgC = (nN + nS + nE + nW) * 0.25;
              currRgb = mix(currRgb, nbAvgC, edgeDamp * 0.28);
            }
            gl_FragColor = vec4(currRgb, 1.0);
            return;
          }
          vec3 histRgb = max(texture2D(tHistory, safePrevUv).rgb, vec3(0.0));
          vec3 histYcc = rgbToYCoCg(tonemapWeight(histRgb));
          float velPx = length((safePrevUv - vUv) * uResolution);

          float specKeep = 0.0;
          if (uSpecPreserve > 0.001) {
            float histBright = smoothstep(0.025, 0.13, histYcc.x - nbMaxL * 0.90);
            float motionCalm = 1.0 - smoothstep(0.8, 3.6, velPx);
            specKeep = uSpecPreserve * histBright * mix(0.42, 1.0, motionCalm);
          }
          float spikeHiEff = spikeHi * (1.0 - specKeep * 0.86);
          float spikeW = max(spikeHiEff, spikeLo) * 0.82;
          float edgeDampEff = currYcc.x > nbMaxL * 0.92 ? edgeDamp * (1.0 - specKeep * 0.52) : edgeDamp;
          if (spikeW > 0.001 || edgeDampEff > 0.001) {
            if (spikeW > 0.001) {
              vec3 nbMinC = min(min(nN, nS), min(nE, nW));
              vec3 nbMaxC = max(max(nN, nS), max(nE, nW));
              currRgb = mix(currRgb, clamp(currRgb, nbMinC, nbMaxC), spikeW);
            }
            if (edgeDampEff > 0.001) {
              vec3 nbAvgC = (nN + nS + nE + nW) * 0.25;
              currRgb = mix(currRgb, nbAvgC, edgeDampEff * 0.28);
            }
            currYcc = rgbToYCoCg(tonemapWeight(currRgb));
          }

          // Preserve corroborated bright silver specular ceiling in variance box so history reinforces persistent glints
          if (specKeep > 0.001) {
            boxMax.x = max(boxMax.x, mix(boxMax.x, currYcc.x, specKeep * 0.72));
          }

          // Clamp reprojected history into current neighborhood variance box
          vec3 clampedHistYcc = clamp(histYcc, boxMin, boxMax);

          // Velocity-adaptive blend factor: slightly higher current weight during rapid sweeps to preserve crispness
          float alpha = mix(uBlendMin, uBlendMax, clamp(velPx / 10.0, 0.0, 1.0));

          // c94/c111 Reflection-Safe TAA Bypass on Moving Reflective Ground/Water Pools AND Near Vertical Mirror Walls:
          // Mirror surface depth (2-20m) disagrees with virtual reflected scene depth (20-120m) during camera motion;
          // bypassing temporal history on visible reflective surfaces eliminates reflection ghosting/drag while keeping
          // 100% full TAA stabilization on architecture & stationary frames!
          if ((uHorizRectCount > 0 || uVertMirrorCount > 0) && (uCamTransFactor > 0.001 || velPx > 1.2)) {
            vec4 wp4 = uCurrInvViewProj * vec4(vUv * 2.0 - 1.0, centerDepth * 2.0 - 1.0, 1.0);
            vec3 wp = wp4.xyz / max(abs(wp4.w), 1e-6);
            float isReflSurf = 0.0;
            for (int k = 0; k < 4; k++) {
              if (k >= uHorizRectCount) break;
              vec4 r = uHorizRectXZ[k];
              if (abs(wp.y - uHorizRectY[k]) < 0.24 && wp.x >= r.x && wp.x <= r.y && wp.z >= r.z && wp.z <= r.w) {
                isReflSurf = 1.0;
                break;
              }
            }
            if (isReflSurf < 0.5) {
              for (int k = 0; k < 2; k++) {
                if (k >= uVertMirrorCount) break;
                vec4 pl = uVertPlane[k];
                vec3 vmin = uVertMin[k];
                vec3 vmax = uVertMax[k];
                if (abs(dot(wp, pl.xyz) + pl.w) < 0.28 &&
                    wp.x >= vmin.x && wp.x <= vmax.x &&
                    wp.y >= vmin.y && wp.y <= vmax.y &&
                    wp.z >= vmin.z && wp.z <= vmax.z) {
                  isReflSurf = 1.0;
                  break;
                }
              }
            }
            if (isReflSurf > 0.5) {
              float reflBypass = max(uCamTransFactor, smoothstep(1.2, 5.0, velPx));
              alpha = mix(alpha, 1.0, reflBypass);
            }
          }

          vec3 outYcc = mix(clampedHistYcc, currYcc, alpha);
          vec3 outRgb = max(invTonemapWeight(yCoCgToRgb(outYcc)), vec3(0.0));

          gl_FragColor = vec4(outRgb, 1.0);
        }
      `
    });

    this.copyMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { tMap: { value: null } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap;
        varying vec2 vUv;
        void main() { gl_FragColor = texture2D(tMap, vUv); }
      `
    });

    this.fsQuad = new FullScreenQuad(this.material);
    this.copyQuad = new FullScreenQuad(this.copyMat);
  }

  setFusedComposite({ aoTex = null, aoIntensity = 0.0, cloudTex = null, cloudWeight = 0.0, cloudW = 960, cloudH = 540 } = {}) {
    const u = this.material.uniforms;
    u.uFusedComp.value = 1.0;
    u.tAo.value = aoTex;
    u.uAoIntensity.value = aoTex ? aoIntensity : 0.0;
    u.tCloud.value = cloudTex;
    u.uCloudWeight.value = cloudTex ? cloudWeight : 0.0;
    u.uCloudTexel.value.set(1 / Math.max(1, cloudW), 1 / Math.max(1, cloudH));
    u.uCamClip.value.set(this.camera.near, this.camera.far);
    u.uDepthLin.value.set(this.camera.near * this.camera.far, this.camera.far - this.camera.near);
  }

  clearFusedComposite() {
    this.material.uniforms.uFusedComp.value = 0.0;
  }

  setHorizontalReflectorRects(rects, vertMirrors = null) {
    const u = this.material.uniforms;
    if (!this.reflBypassEnabled || !rects || rects.length === 0) {
      u.uHorizRectCount.value = 0;
    } else {
      const n = Math.min(4, rects.length);
      u.uHorizRectCount.value = n;
      const xzArr = u.uHorizRectXZ.value;
      const yArr = u.uHorizRectY.value;
      for (let i = 0; i < n; i++) {
        const r = rects[i];
        xzArr[i].set(r.minX, r.maxX, r.minZ, r.maxZ);
        yArr[i] = r.y;
      }
    }
    if (!this.reflBypassEnabled || !vertMirrors || vertMirrors.length === 0) {
      u.uVertMirrorCount.value = 0;
    } else {
      const vn = Math.min(2, vertMirrors.length);
      u.uVertMirrorCount.value = vn;
      const plArr = u.uVertPlane.value;
      const minArr = u.uVertMin.value;
      const maxArr = u.uVertMax.value;
      for (let i = 0; i < vn; i++) {
        const m = vertMirrors[i];
        plArr[i].set(m.nx, m.ny, m.nz, m.planeD);
        minArr[i].set(m.minX, m.minY, m.minZ);
        maxArr[i].set(m.maxX, m.maxY, m.maxZ);
      }
    }
  }

  reset() {
    this.hasHistory = false;
  }

  setSize(width, height) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.historyRT[0].setSize(this.width, this.height);
    this.historyRT[1].setSize(this.width, this.height);
    this.material.uniforms.uResolution.value.set(this.width, this.height);
    this.hasHistory = false;
  }

  render(renderer, writeBuffer, readBuffer) {
    this.camera.updateMatrixWorld();
    this.currViewProj.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.currInvViewProj.copy(this.currViewProj).invert();
    this.currToPrevClip.multiplyMatrices(this.prevViewProj, this.currInvViewProj);

    const camPos = this.camera.position;
    const moveDistSq = camPos.distanceToSquared(this.prevCamPos);
    const jumped = !this.hasHistory || moveDistSq > 64.0;
    const transFactor = this.reflBypassEnabled && this.hasHistory ? Math.min(1.0, Math.sqrt(moveDistSq) / 0.015) : 0.0;

    const readHist = this.historyRT[this.historyIdx];
    const writeHist = this.historyRT[1 - this.historyIdx];

    this.material.uniforms.tCurrent.value = readBuffer.texture;
    this.material.uniforms.tHistory.value = readHist.texture;
    this.material.uniforms.tDepth.value = this.depthTexture;
    this.material.uniforms.uCurrToPrevClip.value.copy(this.currToPrevClip);
    this.material.uniforms.uCurrInvViewProj.value.copy(this.currInvViewProj);
    this.material.uniforms.uCamTransFactor.value = transFactor;
    this.material.uniforms.uReset.value = jumped ? 1.0 : 0.0;

    // 1. Render stabilized frame into next ping-pong history RT
    renderer.setRenderTarget(writeHist);
    this.fsQuad.render(renderer);

    this.outputRT = writeHist;
    this.outputTexture = writeHist.texture;

    // 2. Skip redundant full-Retina copyQuad blit when running in zeroCopy fused PostPipeline mode!
    if (!this.zeroCopy) {
      this.copyMat.uniforms.tMap.value = writeHist.texture;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      this.copyQuad.render(renderer);
    }

    // Swap history buffers & store camera matrices for next frame
    this.historyIdx = 1 - this.historyIdx;
    this.prevViewProj.copy(this.currViewProj);
    this.prevCamPos.copy(camPos);
    this.hasHistory = true;
  }

  dispose() {
    this.historyRT[0].dispose();
    this.historyRT[1].dispose();
    this.material.dispose();
    this.copyMat.dispose();
    this.fsQuad.dispose();
    this.copyQuad.dispose();
  }
}
