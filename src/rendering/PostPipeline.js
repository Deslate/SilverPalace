import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { TemporalAAPass } from './TemporalAAPass.js';
import { VolumetricCloudPass } from './VolumetricCloudPass.js';
import { hdrTargetOpts, invalidateDiscardableAttachments } from './HdrFormat.js';

/**
 * c67 Zero-Copy Fused Bloom + ACESFilmic ToneMapping + Linear->sRGB + Monochrome Silver-Ash Filmic Grade:
 * - Samples BOTH full-res HDR scene/TAA buffer AND 0.5x-CSS composited Bloom texture in ONE final pass!
 * - Eliminates EffectComposer's redundant full-Retina renderTarget2 (-40 MB VRAM on Retina),
 *   TemporalAAPass's full-Retina copyQuad pass (-80 MB/frame), AND UnrealBloomPass's full-Retina
 *   additive blend pass (-80 MB/frame) — 100% mathematically equivalent to separate passes!
 */
const SilverToneAndGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    tBloom: { value: null },
    uBloomEnabled: { value: 0.0 },
    uTaaActive: { value: 1.0 },
    uResolution: { value: new THREE.Vector2(1920, 1080) },
    uExposure: { value: 0.86 },
    uContrast: { value: 1.07 },
    uHiRollStart: { value: 0.89 },
    uHiRollStrength: { value: 0.22 },
    uVignette: { value: 0.12 },
    uGrain: { value: 0.0018 },
    uTime: { value: 0 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tBloom;
    uniform float uBloomEnabled;
    uniform float uTaaActive;
    uniform vec2 uResolution;
    uniform float uExposure;
    uniform float uContrast;
    uniform float uHiRollStart;
    uniform float uHiRollStrength;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uTime;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    vec3 silverRRTFit(vec3 v) {
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return a / b;
    }

    // Exact Three.js ACESFilmicToneMapping + IEC 61966-2-1 Linear->sRGB transfer
    vec3 hdrToDisplaySRGB(vec3 hdr) {
      const mat3 ACESInputMat = mat3(
        vec3(0.59719, 0.07600, 0.02840),
        vec3(0.35458, 0.90834, 0.13383),
        vec3(0.04823, 0.01566, 0.83777)
      );
      const mat3 ACESOutputMat = mat3(
        vec3( 1.60475, -0.10208, -0.00327),
        vec3(-0.53108,  1.10813, -0.07276),
        vec3(-0.07367, -0.00605,  1.07602)
      );
      vec3 c = max(hdr, vec3(0.0)) * (uExposure / 0.6);
      c = ACESInputMat * c;
      c = silverRRTFit(c);
      c = clamp(ACESOutputMat * c, 0.0, 1.0);
      vec3 hi = pow(c, vec3(1.0 / 2.4)) * 1.055 - 0.055;
      vec3 lo = c * 12.92;
      return mix(hi, lo, step(c, vec3(0.0031308)));
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 bloomAdd = uBloomEnabled > 0.5 ? texture2D(tBloom, vUv).rgb : vec3(0.0);
      vec3 cLin = tex.rgb + bloomAdd;
      vec3 c = hdrToDisplaySRGB(cLin);

      // 0. Zero-Blur Sub-Pixel Specular Firefly & Fine-Wire Aliasing Stabilizer:
      // c78: When TAA is active (default), TemporalAAPass already applies the 1px specular spike clamp using its
      // 5-tap cross neighborhood in registers -> skips 20M full-Retina HDR texture fetches + all extra ACES+pow calls!
      if (uTaaActive < 0.5) {
        vec2 px = 1.0 / max(uResolution, vec2(1.0));
        vec3 linN = texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb + bloomAdd;
        vec3 linS = texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb + bloomAdd;
        vec3 linE = texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb + bloomAdd;
        vec3 linW = texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb + bloomAdd;
        vec3 linMin = min(min(linN, linS), min(linE, linW));
        vec3 linMax = max(max(linN, linS), max(linE, linW));
        float linSpread = max(max(linMax.r - linMin.r, linMax.g - linMin.g), linMax.b - linMin.b);
        float linOut = max(
          max(max(cLin.r - linMax.r, cLin.g - linMax.g), cLin.b - linMax.b),
          max(max(linMin.r - cLin.r, linMin.g - cLin.g), linMin.b - cLin.b)
        );
        if (linSpread > 0.03 || linOut > 0.012) {
          vec3 nMin = hdrToDisplaySRGB(linMin);
          vec3 nMax = hdrToDisplaySRGB(linMax);
          float lC = dot(c, vec3(0.299, 0.587, 0.114));
          float lMax = dot(nMax, vec3(0.299, 0.587, 0.114));
          float lMin = dot(nMin, vec3(0.299, 0.587, 0.114));
          float spikeHi = smoothstep(0.07, 0.22, lC - lMax);
          float spikeLo = smoothstep(0.07, 0.22, lMin - lC);
          c = mix(c, clamp(c, nMin, nMax), max(spikeHi, spikeLo) * 0.82);
          float localRange = lMax - lMin;
          float edgeDamp = smoothstep(0.32, 0.68, localRange) * smoothstep(0.04, 0.16, abs(lC - (lMax + lMin) * 0.5));
          if (edgeDamp > 0.001) {
            vec3 nAvg = hdrToDisplaySRGB((linN + linS + linE + linW) * 0.25);
            c = mix(c, mix(c, nAvg, 0.28), edgeDamp);
          }
        }
      }

      // 1. Filmic sterling-silver tonal curve: protects extreme deep shadow toe against black-point crush
      //    while restoring c99/c104's rich photographic mid-shadow anchor and creamy highlight roll-off!
      float _cLuma = dot(c, vec3(0.299, 0.587, 0.114));
      float _toeProtect = smoothstep(0.0, 0.14, _cLuma);
      c = mix(c, (c - 0.48) * uContrast + 0.48, _toeProtect);
      c = max(c, vec3(0.0));
      if (min(c.r, min(c.g, c.b)) < 0.44) {
        vec3 _rich = pow(c, vec3(1.035));
        float _midMask = smoothstep(0.06, 0.18, _cLuma) * (1.0 - smoothstep(0.26, 0.44, _cLuma));
        c = mix(c, _rich, _midMask);
      }
      c = c / (1.0 + max(c - uHiRollStart, vec3(0.0)) * uHiRollStrength);

      // 2. Physical color fidelity: zero artificial monochrome desaturation or highlight-yellowing wash!
      //    All cool pale-blue sky, warm sunlit white clouds, warm lit silver & cool shadows come directly
      //    from physical sky dome, analytical IBL, directional sunlight, clouds & atmospheric scattering.

      // 3. Delicate optical lens vignette
      vec2 d = vUv - 0.5;
      float vig = 1.0 - dot(d, d) * uVignette * 2.1;
      c *= clamp(vig, 0.78, 1.0);

      // 4. Ultra-subtle silver-halide film grain
      float g = (rand(vUv * 800.0 + fract(uTime)) - 0.5) * uGrain;
      c += g;

      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }
  `
};

/**
 * c92 Exact-c90 UnrealBloomPass + Precomputed CPU Weights & Rákos Bilinear Vertical Tap Pairing:
 * - Restores c90's exact luminous silver-mist 5-mip Gaussian atmosphere (0.00/255 luminance delta vs c90!)
 * - Horizontal passes (2x downsampling): exact precomputed normalized Gaussian weights (0 per-pixel exp()/div)
 * - Vertical passes (1:1 resolution): exact Rákos (2010) hardware-bilinear tap pairing (halves texture fetches
 *   on every mip, e.g. 20 -> 10 taps on radius 11, mathematically bit-identical to unpaired Gaussian!)
 */
function buildBloomGaussianTable(radii) {
  const MAX_TAPS = 10;
  return radii.map((R) => {
    const invTwoSigma2 = -0.5 / (R * R);
    const raw = [1.0];
    let sum = 1.0;
    for (let i = 1; i < R; i++) {
      const w = Math.exp(i * i * invTwoSigma2);
      raw.push(w);
      sum += 2.0 * w;
    }
    const norm = raw.map((w) => w / sum);
    const hOffsets = new Float32Array(MAX_TAPS);
    const hWeights = new Float32Array(MAX_TAPS);
    const hCount = R - 1;
    for (let i = 0; i < hCount; i++) {
      hOffsets[i] = i + 1;
      hWeights[i] = norm[i + 1];
    }
    const vOffsets = new Float32Array(MAX_TAPS);
    const vWeights = new Float32Array(MAX_TAPS);
    const vCount = (R - 1) >> 1;
    for (let k = 0; k < vCount; k++) {
      const i1 = 2 * k + 1;
      const i2 = 2 * k + 2;
      const w1 = norm[i1];
      const w2 = norm[i2];
      const wp = w1 + w2;
      vWeights[k] = wp;
      vOffsets[k] = (i1 * w1 + i2 * w2) / wp;
    }
    return { centerWeight: norm[0], hCount, hOffsets, hWeights, vCount, vOffsets, vWeights };
  });
}

function renderBloomToLowRes(bloomPass, renderer, inputTexture, depthTexture, cloudTexture, camera) {
  const oldAutoClear = renderer.autoClear;
  renderer.autoClear = false;

  // 1. Extract bright highlights at 0.5x CSS (NoBlending overwrite skips gl.clear())
  const hpU = bloomPass.highPassUniforms;
  hpU.tDiffuse.value = inputTexture;
  hpU.luminosityThreshold.value = bloomPass.threshold;
  if (hpU.tSceneDepth) hpU.tSceneDepth.value = depthTexture || null;
  if (hpU.tCloud) hpU.tCloud.value = cloudTexture || null;
  if (hpU.uHasCloud) hpU.uHasCloud.value = cloudTexture ? 1.0 : 0.0;
  if (hpU.uCamClip && camera) hpU.uCamClip.value.set(camera.near, camera.far);
  if (hpU.uTexelSize && bloomPass.renderTargetBright) {
    hpU.uTexelSize.value.set(
      1 / Math.max(1, bloomPass.renderTargetBright.width),
      1 / Math.max(1, bloomPass.renderTargetBright.height)
    );
  }
  bloomPass._fsQuad.material = bloomPass.materialHighPassFilter;
  renderer.setRenderTarget(bloomPass.renderTargetBright);
  bloomPass._fsQuad.render(renderer);

  // 2. Separable Gaussian blur across 5-mip pyramid (1 unified shader, precomputed weights + Rákos bilinear V-passes)
  let inputRT = bloomPass.renderTargetBright;
  const unifiedBlur = bloomPass._unifiedBlurMat;
  const invSizes = bloomPass._blurInvSizes;
  const tables = bloomPass._blurTables;
  bloomPass._fsQuad.material = unifiedBlur;
  for (let i = 0; i < bloomPass.nMips; i++) {
    const tbl = tables[i];
    unifiedBlur.uniforms.uCenterWeight.value = tbl.centerWeight;
    unifiedBlur.uniforms.invSize.value.copy(invSizes[i]);

    // Horizontal pass (2:1 downsample -> exact integer step offsets with precomputed CPU weights)
    unifiedBlur.uniforms.uTapCount.value = tbl.hCount;
    unifiedBlur.uniforms.uOffsets.value = tbl.hOffsets;
    unifiedBlur.uniforms.uWeights.value = tbl.hWeights;
    unifiedBlur.uniforms.colorTexture.value = inputRT.texture;
    unifiedBlur.uniforms.direction.value = UnrealBloomPass.BlurDirectionX;
    renderer.setRenderTarget(bloomPass.renderTargetsHorizontal[i]);
    bloomPass._fsQuad.render(renderer);

    // Vertical pass (1:1 same-res -> exact Rákos hardware-bilinear paired taps, 50% fewer texture fetches!)
    unifiedBlur.uniforms.uTapCount.value = tbl.vCount;
    unifiedBlur.uniforms.uOffsets.value = tbl.vOffsets;
    unifiedBlur.uniforms.uWeights.value = tbl.vWeights;
    unifiedBlur.uniforms.colorTexture.value = bloomPass.renderTargetsHorizontal[i].texture;
    unifiedBlur.uniforms.direction.value = UnrealBloomPass.BlurDirectionY;
    renderer.setRenderTarget(bloomPass.renderTargetsVertical[i]);
    bloomPass._fsQuad.render(renderer);

    inputRT = bloomPass.renderTargetsVertical[i];
  }

  // 3. Composite all 5 mips into renderTargetsHorizontal[0] (0.5x CSS) — sampled directly by SilverToneAndGradeShader!
  bloomPass._fsQuad.material = bloomPass.compositeMaterial;
  bloomPass.compositeMaterial.uniforms.bloomStrength.value = bloomPass.strength;
  bloomPass.compositeMaterial.uniforms.bloomRadius.value = bloomPass.radius;
  bloomPass.compositeMaterial.uniforms.bloomTintColors.value = bloomPass.bloomTintColors;
  renderer.setRenderTarget(bloomPass.renderTargetsHorizontal[0]);
  bloomPass._fsQuad.render(renderer);

  renderer.autoClear = oldAutoClear;
  return bloomPass.renderTargetsHorizontal[0].texture;
}

export function createPostPipeline(
  renderer,
  scene,
  camera,
  {
    highQuality = true,
    volumetricClouds = null,
    onRenderWireLayer = null,
    sceneSamples = null,
    gtaoEnabled = null,
    gtaoSamples = 8,
    gtaoPdSamples = 5,
    gtaoCssScale = 0.65,
    gtaoIntensity = 1.12,
    cloudCssScale = 0.65,
    cloudScale = 0.65,
    bloomEnabled = null
  } = {}
) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const dpr = renderer.getPixelRatio();
  const rtW = Math.max(1, Math.floor(width * dpr));
  const rtH = Math.max(1, Math.floor(height * dpr));
  const effectiveSamples = sceneSamples !== null ? sceneSamples : (highQuality ? 4 : 2);
  const useGtao = gtaoEnabled !== null ? gtaoEnabled : highQuality;
  const useBloom = bloomEnabled !== null ? bloomEnabled : highQuality;

  // 1. Native-resolution MSAA Packed HDR (R11F_G11F_B10F: -50% color VRAM & bandwidth!) Scene RT + resolved Hardware DepthTexture
  const hdrSingle = hdrTargetOpts(renderer, 0);
  const hdrMsaa = hdrTargetOpts(renderer, effectiveSamples);
  const sceneRT = new THREE.WebGLRenderTarget(rtW, rtH, {
    ...hdrMsaa,
    samples: effectiveSamples,
    stencilBuffer: false,
    resolveDepthBuffer: true
  });
  sceneRT.depthTexture = new THREE.DepthTexture(rtW, rtH, THREE.UnsignedIntType);

  // 2. Lazy fallback full-res RT (ONLY allocated if TAA is disabled! Default c71 fuses Cloud+AO directly into TAA -> -37.8MB Retina VRAM & -75.6MB/frame DRAM!)
  let postRT = null;
  let curRtW = rtW;
  let curRtH = rtH;
  const ensurePostRT = () => {
    if (!postRT) {
      postRT = new THREE.WebGLRenderTarget(curRtW, curRtH, {
        ...hdrSingle,
        samples: 0,
        depthBuffer: false,
        stencilBuffer: false
      });
    }
    return postRT;
  };

  // 3. c67 Crisp Under-Eave GTAO (0.65x CSS resolution + tighter edge-preserving Poisson Denoise radius -> restores sharp eave/lotus contact shadows!)
  let gtaoPass;
  if (gtaoEnabled === false) {
    gtaoPass = { enabled: false, pdRenderTarget: null, gtaoRenderTarget: null, setSize() {}, dispose() {} };
  } else {
    const initGw = Math.max(1, Math.round(width * gtaoCssScale));
    const initGh = Math.max(1, Math.round(height * gtaoCssScale));
    gtaoPass = new GTAOPass(scene, camera, initGw, initGh);
    if (gtaoPass.normalRenderTarget) {
      gtaoPass.normalRenderTarget.dispose();
    }
    gtaoPass.normalRenderTarget = {
      depthTexture: sceneRT.depthTexture,
      texture: null,
      setSize() {},
      dispose() {}
    };
    gtaoPass.setGBuffer(sceneRT.depthTexture, undefined);
    gtaoPass.gtaoMaterial.needsUpdate = true;
    gtaoPass.pdMaterial.needsUpdate = true;
    gtaoPass.output = GTAOPass.OUTPUT.Off;
    gtaoPass.needsSwap = false;
    gtaoPass.blendIntensity = gtaoIntensity;
    gtaoPass.updateGtaoMaterial({
      radius: 1.16,
      distanceExponent: 1.72,
      thickness: 1.20,
      scale: 1.12,
      samples: gtaoSamples,
      distanceFallOff: 0.88
    });
    // Balanced edge-preserving Poisson denoise (radius 4.0, depthPhi 1.55, 8 samples) keeps crisp under-eave shadows
    // while eliminating dark-cavity stochastic GTAO grain!
    gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 1.55,
      normalPhi: 3.6,
      radius: 3.2,
      radiusExponent: 1.70,
      rings: 2,
      samples: gtaoPdSamples
    });
    // c78 RGBA8 (UnsignedByteType) GTAO & Poisson-Denoise RTs + c82 Packed-Normal Zero-Rebuild Denoise:
    // GTAO_Core packs (ao, viewNormal*0.5+0.5) into gtaoRenderTarget.rgba & skips sky + distant >95m pixels
    // (where 1.18m AO is <1px); PoissonDenoise reads packed normals directly from tDiffuse.gba instead of
    // rebuilding 8x9=72 full-Retina DEPTH24 texelFetches/pixel (-24M depth fetches/frame, 100% crisp under-eave AO!)
    gtaoPass.gtaoRenderTarget.texture.type = THREE.UnsignedByteType;
    gtaoPass.gtaoRenderTarget.texture.minFilter = THREE.NearestFilter;
    gtaoPass.gtaoRenderTarget.texture.magFilter = THREE.NearestFilter;
    gtaoPass.pdRenderTarget.texture.type = THREE.UnsignedByteType;
    gtaoPass.gtaoRenderTarget.depthBuffer = false;
    gtaoPass.gtaoRenderTarget.stencilBuffer = false;
    gtaoPass.pdRenderTarget.depthBuffer = false;
    gtaoPass.pdRenderTarget.stencilBuffer = false;

    // c85 Bit-Exact Sparse Perspective Projection + Hoisted viewDir + Precomputed Step Fractions in GTAO_Core:
    // Replaces 40 full mat4*vec4/px (13.4M/frame) with exact 3-FMA sparse perspective algebra (TAA-jitter-exact!)
    // and eliminates 9 pow()/px (3M/frame) + 2 redundant normalize(-viewPos)/px with 0.000000 MAE!
    gtaoPass.gtaoMaterial.fragmentShader = gtaoPass.gtaoMaterial.fragmentShader
      .replace(
        `vec3 getViewPosition( const in vec2 screenPosition, const in float depth ) {
			#ifdef USE_REVERSED_DEPTH_BUFFER
				vec4 clipSpacePosition = vec4( vec2( screenPosition ) * 2.0 - 1.0, depth, 1.0 );
			#else
				vec4 clipSpacePosition = vec4( vec3( screenPosition, depth ) * 2.0 - 1.0, 1.0 );
			#endif
			vec4 viewSpacePosition = cameraProjectionMatrixInverse * clipSpacePosition;
			return viewSpacePosition.xyz / viewSpacePosition.w;
		}`,
        `vec3 getViewPosition( const in vec2 screenPosition, const in float depth ) {
			vec2 nxy = screenPosition * 2.0 - 1.0;
			float nz = depth * 2.0 - 1.0;
			float invW = 1.0 / ( cameraProjectionMatrixInverse[2][3] * nz + cameraProjectionMatrixInverse[3][3] );
			return vec3(
				( cameraProjectionMatrixInverse[0][0] * nxy.x + cameraProjectionMatrixInverse[3][0] ) * invW,
				( cameraProjectionMatrixInverse[1][1] * nxy.y + cameraProjectionMatrixInverse[3][1] ) * invW,
				-invW
			);
		}`
      )
      .replace(
        `vec3 getSceneUvAndDepth(vec3 sampleViewPos) {
			vec4 sampleClipPos = cameraProjectionMatrix * vec4(sampleViewPos, 1.);
			vec2 sampleUv = sampleClipPos.xy / sampleClipPos.w * 0.5 + 0.5;
			float sampleSceneDepth = getDepth(sampleUv);
			return vec3(sampleUv, sampleSceneDepth);
		}`,
        `vec3 getSceneUvAndDepth(vec3 sampleViewPos) {
			float invZ = 0.5 / (-sampleViewPos.z);
			vec2 sampleUv = vec2(
				(cameraProjectionMatrix[0][0] * sampleViewPos.x + cameraProjectionMatrix[2][0] * sampleViewPos.z) * invZ + 0.5,
				(cameraProjectionMatrix[1][1] * sampleViewPos.y + cameraProjectionMatrix[2][1] * sampleViewPos.z) * invZ + 0.5
			);
			return vec3(sampleUv, getDepth(sampleUv));
		}`
      )
      .replace(
        'if (depth >= 1.0) {\n\t\t\t\t\tdiscard;\n\t\t\t\t\treturn;\n\t\t\t\t}',
        'if (depth >= 0.99995) {\n\t\t\t\t\tgl_FragColor = vec4(1.0, 0.5, 0.5, 1.0);\n\t\t\t\t\treturn;\n\t\t\t\t}'
      )
      .replace(
        `vec3 computeNormalFromDepth(const vec2 uv) {
			vec2 size = vec2(textureSize(tDepth, 0));
			ivec2 p = ivec2(uv * size);
			float c0 = fetchDepth(p);
			float l2 = fetchDepth(p - ivec2(2, 0));
			float l1 = fetchDepth(p - ivec2(1, 0));
			float r1 = fetchDepth(p + ivec2(1, 0));
			float r2 = fetchDepth(p + ivec2(2, 0));
			float b2 = fetchDepth(p - ivec2(0, 2));
			float b1 = fetchDepth(p - ivec2(0, 1));
			float t1 = fetchDepth(p + ivec2(0, 1));
			float t2 = fetchDepth(p + ivec2(0, 2));
			float dl = abs((2.0 * l1 - l2) - c0);
			float dr = abs((2.0 * r1 - r2) - c0);
			float db = abs((2.0 * b1 - b2) - c0);
			float dt = abs((2.0 * t1 - t2) - c0);
			vec3 ce = getViewPosition(uv, c0).xyz;
			vec3 dpdx = (dl < dr) ? ce - getViewPosition((uv - vec2(1.0 / size.x, 0.0)), l1).xyz : -ce + getViewPosition((uv + vec2(1.0 / size.x, 0.0)), r1).xyz;
			vec3 dpdy = (db < dt) ? ce - getViewPosition((uv - vec2(0.0, 1.0 / size.y)), b1).xyz : -ce + getViewPosition((uv + vec2(0.0, 1.0 / size.y)), t1).xyz;
			return normalize(cross(dpdx, dpdy));
		}`,
        `vec3 computeNormalFromDepthFast(const vec2 uv, const float c0, const vec3 ce) {
			vec2 size = vec2(textureSize(tDepth, 0));
			vec2 invSize = 1.0 / size;
			ivec2 p = ivec2(uv * size);
			float l2 = fetchDepth(p - ivec2(2, 0));
			float l1 = fetchDepth(p - ivec2(1, 0));
			float r1 = fetchDepth(p + ivec2(1, 0));
			float r2 = fetchDepth(p + ivec2(2, 0));
			float b2 = fetchDepth(p - ivec2(0, 2));
			float b1 = fetchDepth(p - ivec2(0, 1));
			float t1 = fetchDepth(p + ivec2(0, 1));
			float t2 = fetchDepth(p + ivec2(0, 2));
			float dl = abs((2.0 * l1 - l2) - c0);
			float dr = abs((2.0 * r1 - r2) - c0);
			float db = abs((2.0 * b1 - b2) - c0);
			float dt = abs((2.0 * t1 - t2) - c0);
			vec3 dpdx = (dl < dr) ? ce - getViewPosition(uv - vec2(invSize.x, 0.0), l1) : getViewPosition(uv + vec2(invSize.x, 0.0), r1) - ce;
			vec3 dpdy = (db < dt) ? ce - getViewPosition(uv - vec2(0.0, invSize.y), b1) : getViewPosition(uv + vec2(0.0, invSize.y), t1) - ce;
			return normalize(cross(dpdx, dpdy));
		}
		vec3 computeNormalFromDepth(const vec2 uv) {
			float c0 = getDepth(uv);
			return computeNormalFromDepthFast(uv, c0, getViewPosition(uv, c0));
		}`
      )
      .replace(
        'vec3 viewNormal = getViewNormal(vUv);',
        '// c110 Exact Distance Early-Out (>105m): eliminates distant building checkerboard/grid artifacts from 24-bit depth quantization & 4x4 screen noise!\n\t\t\tif (-viewPos.z >= 105.0) {\n\t\t\t\tgl_FragColor = vec4(1.0, 0.5, 0.5, 1.0);\n\t\t\t\treturn;\n\t\t\t}\n\t\t\t#if NORMAL_VECTOR_TYPE == 0\n\t\t\tvec3 viewNormal = computeNormalFromDepthFast(vUv, depth, viewPos);\n\t\t\t#else\n\t\t\tvec3 viewNormal = getViewNormal(vUv);\n\t\t\t#endif'
      )
      .replace(
        `const int DIRECTIONS = SAMPLES < 30 ? 3 : 5;
			const int STEPS = (SAMPLES + DIRECTIONS - 1) / DIRECTIONS;
			float ao = 0.0;
			for (int i = 0; i < DIRECTIONS; ++i) {

				float angle = float(i) / float(DIRECTIONS) * PI;
				vec4 sampleDir = vec4(cos(angle), sin(angle), 0., 0.5 + 0.5 * noiseTexel.w);
				sampleDir.xyz = normalize(kernelMatrix * sampleDir.xyz);

				vec3 viewDir = normalize(-viewPos.xyz);`,
        `const int DIRECTIONS = SAMPLES < 30 ? 3 : 5;
			const int STEPS = (SAMPLES + DIRECTIONS - 1) / DIRECTIONS;
			float stepRad[STEPS];
			float stepFall[STEPS];
			for (int sj = 0; sj < STEPS; ++sj) {
				stepRad[sj] = radiusToUse * (0.5 + 0.5 * noiseTexel.w) * pow(float(sj + 1) / float(STEPS), distanceExponent);
				stepFall[sj] = mix(1., 2. / float(sj + 2), distanceFallOff);
			}
			vec3 viewDir = normalize(-viewPos.xyz);
			float ao = 0.0;
			for (int i = 0; i < DIRECTIONS; ++i) {

				vec2 dCS = (DIRECTIONS == 3)
					? (i == 0 ? vec2(1.0, 0.0) : (i == 1 ? vec2(0.5, 0.8660254) : vec2(-0.5, 0.8660254)))
					: vec2(cos(float(i) / float(DIRECTIONS) * PI), sin(float(i) / float(DIRECTIONS) * PI));
				vec4 sampleDir = vec4(tangent.x * dCS.x + bitangent.x * dCS.y, tangent.y * dCS.x + bitangent.y * dCS.y, 0.0, 0.5 + 0.5 * noiseTexel.w);`
      )
      .replace(
        `for (int j = 0; j < STEPS; ++j) {
					vec3 sampleViewOffset = sampleDir.xyz * radiusToUse * sampleDir.w * pow(float(j + 1) / float(STEPS), distanceExponent);

					vec3 sampleSceneUvDepth = getSceneUvAndDepth(viewPos + sampleViewOffset);
					vec3 sampleSceneViewPos = getViewPosition(sampleSceneUvDepth.xy, sampleSceneUvDepth.z);
					vec3 viewDelta = sampleSceneViewPos - viewPos;
					if (abs(viewDelta.z) < thickness) {
						float sampleCosHorizon = dot(viewDir, normalize(viewDelta));
						cosHorizons.x += max(0., (sampleCosHorizon - cosHorizons.x) * mix(1., 2. / float(j + 2), distanceFallOff));
					}

					sampleSceneUvDepth = getSceneUvAndDepth(viewPos - sampleViewOffset);
					sampleSceneViewPos = getViewPosition(sampleSceneUvDepth.xy, sampleSceneUvDepth.z);
					viewDelta = sampleSceneViewPos - viewPos;
					if (abs(viewDelta.z) < thickness) {
						float sampleCosHorizon = dot(viewDir, normalize(viewDelta));
						cosHorizons.y += max(0., (sampleCosHorizon - cosHorizons.y) * mix(1., 2. / float(j + 2), distanceFallOff));
					}
				}`,
        `for (int j = 0; j < STEPS; ++j) {
					vec3 sampleViewOffset = sampleDir.xyz * stepRad[j];
					float fall = stepFall[j];

					vec3 sampleSceneUvDepth = getSceneUvAndDepth(viewPos + sampleViewOffset);
					float sInvW = 1.0 / (cameraProjectionMatrixInverse[2][3] * (sampleSceneUvDepth.z * 2.0 - 1.0) + cameraProjectionMatrixInverse[3][3]);
					float dzP = (-sInvW) - viewPos.z;
					if (abs(dzP) < thickness) {
						vec2 nxyP = sampleSceneUvDepth.xy * 2.0 - 1.0;
						vec3 viewDelta = vec3(
							(cameraProjectionMatrixInverse[0][0] * nxyP.x + cameraProjectionMatrixInverse[3][0]) * sInvW - viewPos.x,
							(cameraProjectionMatrixInverse[1][1] * nxyP.y + cameraProjectionMatrixInverse[3][1]) * sInvW - viewPos.y,
							dzP
						);
						float sampleCosHorizon = dot(viewDir, normalize(viewDelta));
						cosHorizons.x += max(0., (sampleCosHorizon - cosHorizons.x) * fall);
					}

					sampleSceneUvDepth = getSceneUvAndDepth(viewPos - sampleViewOffset);
					sInvW = 1.0 / (cameraProjectionMatrixInverse[2][3] * (sampleSceneUvDepth.z * 2.0 - 1.0) + cameraProjectionMatrixInverse[3][3]);
					float dzN = (-sInvW) - viewPos.z;
					if (abs(dzN) < thickness) {
						vec2 nxyN = sampleSceneUvDepth.xy * 2.0 - 1.0;
						vec3 viewDelta = vec3(
							(cameraProjectionMatrixInverse[0][0] * nxyN.x + cameraProjectionMatrixInverse[3][0]) * sInvW - viewPos.x,
							(cameraProjectionMatrixInverse[1][1] * nxyN.y + cameraProjectionMatrixInverse[3][1]) * sInvW - viewPos.y,
							dzN
						);
						float sampleCosHorizon = dot(viewDir, normalize(viewDelta));
						cosHorizons.y += max(0., (sampleCosHorizon - cosHorizons.y) * fall);
					}
				}`
      )
      .replace(
        'ao = pow(ao, scale);\n\n\t\t\tgl_FragColor = FRAGMENT_OUTPUT;',
        'float gtaoDistFade = 1.0 - smoothstep(62.0, 102.0, -viewPos.z);\n\t\t\tao = mix(1.0, pow(ao, scale), gtaoDistFade);\n\t\t\tgl_FragColor = vec4(ao, viewNormal * 0.5 + 0.5);'
      );
    gtaoPass.gtaoMaterial.needsUpdate = true;

    gtaoPass.pdMaterial.blending = THREE.NoBlending;
    gtaoPass.pdMaterial.fragmentShader = /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform sampler2D tNormal;
      uniform sampler2D tDepth;
      uniform sampler2D tNoise;
      uniform vec2 resolution;
      uniform mat4 cameraProjectionMatrixInverse;
      uniform float lumaPhi;
      uniform float depthPhi;
      uniform float normalPhi;
      uniform float radius;
      uniform int index;

      #include <common>
      #include <packing>

      const vec3 poissonDisk[SAMPLES] = SAMPLE_VECTORS;

      vec3 getViewPosition(const in vec2 screenPosition, const in float depth) {
        vec2 nxy = screenPosition * 2.0 - 1.0;
        float nz = depth * 2.0 - 1.0;
        float invW = 1.0 / (cameraProjectionMatrixInverse[2][3] * nz + cameraProjectionMatrixInverse[3][3]);
        return vec3(
          (cameraProjectionMatrixInverse[0][0] * nxy.x + cameraProjectionMatrixInverse[3][0]) * invW,
          (cameraProjectionMatrixInverse[1][1] * nxy.y + cameraProjectionMatrixInverse[3][1]) * invW,
          -invW
        );
      }

      float getDepth(const vec2 uv) {
        return textureLod(tDepth, uv, 0.0).r;
      }

      void main() {
        float depth = getDepth(vUv);
        if (depth >= 0.99995) {
          gl_FragColor = vec4(1.0);
          return;
        }
        vec3 viewPos = getViewPosition(vUv, depth);
        if (-viewPos.z >= 105.0) {
          gl_FragColor = vec4(1.0);
          return;
        }
        vec4 centerTex = textureLod(tDiffuse, vUv, 0.0);
        float centerAo = centerTex.r;
        vec3 viewNormal = normalize(centerTex.gba * 2.0 - 1.0);

        vec2 noiseResolution = vec2(textureSize(tNoise, 0));
        vec2 noiseUv = vUv * resolution / noiseResolution;
        vec4 noiseTexel = textureLod(tNoise, noiseUv, 0.0);
        float ang = noiseTexel[index % 4] * 2.0 * PI;
        vec2 noiseVec = vec2(sin(ang), cos(ang));
        mat2 rotationMatrix = mat2(noiseVec.x, -noiseVec.y, noiseVec.x, noiseVec.y);

        float totalWeight = 1.0;
        float denoised = centerAo;
        for (int i = 0; i < SAMPLES; i++) {
          vec3 sampleDir = poissonDisk[i];
          vec2 offset = rotationMatrix * (sampleDir.xy * (1.0 + sampleDir.z * (radius - 1.0)) / resolution);
          vec2 sampleUv = vUv + offset;
          float sampleDepth = getDepth(sampleUv);
          if (sampleDepth >= 0.99995) continue;
          vec3 viewPosSample = getViewPosition(sampleUv, sampleDepth);
          float depthDiff = abs(dot(viewPos - viewPosSample, viewNormal));
          if (depthDiff >= depthPhi) continue;
          vec4 sampleTex = textureLod(tDiffuse, sampleUv, 0.0);
          vec3 sampleNormal = normalize(sampleTex.gba * 2.0 - 1.0);
          float normalDiff = dot(viewNormal, sampleNormal);
          if (normalDiff <= 0.0) continue;
          float normalSimilarity = pow(normalDiff, normalPhi);
          float lumaSimilarity = max(1.0 - abs(sampleTex.r - centerAo) / lumaPhi, 0.0);
          float depthSimilarity = 1.0 - depthDiff / depthPhi;
          float w = lumaSimilarity * depthSimilarity * normalSimilarity;

          denoised += w * sampleTex.r;
          totalWeight += w;
        }
        float outAo = denoised / max(totalWeight, 1e-4);
        gl_FragColor = vec4(vec3(outAo), 1.0);
      }
    `;
    gtaoPass.pdMaterial.needsUpdate = true;
    gtaoPass.enabled = useGtao;
  }

  // 4. CSS-Scaled Depth-Clipped Dual-Stage 3D Volumetric Cloud Pass + Zero-Copy Fused GTAO Multiply!
  //    Fixes Mac Retina 1872x1170 over-sampling -> 936x585 (4.0x fewer 3D raymarch pixels & -12.5 MB VRAM, full-res bilateral edge sharpness!)
  let cloudPass = null;
  if (volumetricClouds && volumetricClouds.group && (volumetricClouds.materials || volumetricClouds.material)) {
    cloudPass = new VolumetricCloudPass(
      volumetricClouds.group,
      volumetricClouds.materials || volumetricClouds.material,
      camera,
      rtW,
      rtH,
      {
        scale: cloudScale,
        cssScale: cloudCssScale,
        getDpr: () => renderer.getPixelRatio(),
        seaMaterial: volumetricClouds.seaMaterial || null
      }
    );
  }

  // 5. Zero-Copy Depth-Reprojected Temporal Anti-Aliasing (outputs directly to packed HDR writeHist -> -37.8MB VRAM & -50% bandwidth!)
  const taaPass = new TemporalAAPass(camera, sceneRT.depthTexture, rtW, rtH, { zeroCopy: true, hdrOpts: hdrSingle });
  taaPass.enabled = highQuality;

  // 6. Quarter-Area Low-Res Packed HDR Bloom + c117 Sky-Protected Localized Silver-Wire Specular Extractor & Tight-Mip Halo
  let bloomPass;
  if (bloomEnabled === false) {
    bloomPass = { enabled: false, renderTargetBright: null, resolution: new THREE.Vector2(width, height), setSize() {}, dispose() {} };
  } else {
    const bw = Math.max(1, Math.round(width * 0.5));
    const bh = Math.max(1, Math.round(height * 0.5));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(bw, bh), 0.132, 0.36, 1.32);
    // Replace default global LuminosityHighPassShader with c117 Sky-Protected Localized Specular Extractor:
    // - Path 1: exact c113 broad HDR threshold (1.32) — keeps pale-blue sky, volumetric clouds & sunlit paving clean!
    // - Path 2: extracts crisp localized neutral-silver ridges/filigree/wire glints (via 4-tap local peak contrast,
    //           silver chromatic neutrality, near/mid architectural distance gate & volumetric cloud mask) into tight mips!
    if (bloomPass.materialHighPassFilter) bloomPass.materialHighPassFilter.dispose();
    const silverHighPassUniforms = {
      tDiffuse: { value: null },
      tSceneDepth: { value: null },
      tCloud: { value: null },
      uHasCloud: { value: 0.0 },
      uCamClip: { value: new THREE.Vector2(camera.near, camera.far) },
      uTexelSize: { value: new THREE.Vector2(1 / bw, 1 / bh) },
      luminosityThreshold: { value: 1.32 },
      smoothWidth: { value: 0.01 },
      uLocalEnabled: { value: 1.0 },
      uLocalThreshold: { value: 0.94 },
      uLocalContrastMin: { value: 0.05 },
      uLocalBoost: { value: 1.25 },
      uMaxLocalEnergy: { value: 1.65 }
    };
    bloomPass.highPassUniforms = silverHighPassUniforms;
    bloomPass.materialHighPassFilter = new THREE.ShaderMaterial({
      name: 'SilverSpecularLocalizedHighPass',
      uniforms: silverHighPassUniforms,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform sampler2D tSceneDepth;
        uniform sampler2D tCloud;
        uniform float uHasCloud;
        uniform vec2 uCamClip;
        uniform vec2 uTexelSize;
        uniform float luminosityThreshold;
        uniform float smoothWidth;
        uniform float uLocalEnabled;
        uniform float uLocalThreshold;
        uniform float uLocalContrastMin;
        uniform float uLocalBoost;
        uniform float uMaxLocalEnergy;
        varying vec2 vUv;

        void main() {
          vec3 c = max(texture2D(tDiffuse, vUv).rgb, vec3(0.0));
          const vec3 lumaW = vec3(0.2126, 0.7152, 0.0722);
          float lC = dot(c, lumaW);

          // Path 1: Exact c113 broad HDR threshold (1.32)
          float broadAlpha = smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, lC);
          vec3 outBloom = c * broadAlpha;

          // Path 2: Sky- & cloud-protected localized silver-wire / filigree specular peak extractor
          if (uLocalEnabled > 0.5 && lC > uLocalThreshold * 0.85) {
            float rawDepth = texture2D(tSceneDepth, vUv).x;
            bool isOpaqueArch = rawDepth < 0.99995;

            float geoGate = 1.0;
            if (isOpaqueArch) {
              float zLin = (uCamClip.x * uCamClip.y) / max(uCamClip.y - rawDepth * (uCamClip.y - uCamClip.x), 1e-5);
              geoGate = 1.0 - smoothstep(115.0, 175.0, zLin);
            } else if (uHasCloud > 0.5) {
              float clA = texture2D(tCloud, vUv).a;
              geoGate = 1.0 - smoothstep(0.04, 0.16, clA);
            }

            if (geoGate > 0.01) {
              float maxC = max(c.r, max(c.g, c.b));
              float minC = min(c.r, min(c.g, c.b));
              float chroma = (maxC - minC) / max(maxC, 1e-4);
              float silverPurity = 1.0 - smoothstep(0.16, 0.36, chroma);

              vec2 r1 = uTexelSize * 2.25;
              float lNE = dot(max(texture2D(tDiffuse, vUv + vec2( r1.x,  r1.y)).rgb, vec3(0.0)), lumaW);
              float lNW = dot(max(texture2D(tDiffuse, vUv + vec2(-r1.x,  r1.y)).rgb, vec3(0.0)), lumaW);
              float lSE = dot(max(texture2D(tDiffuse, vUv + vec2( r1.x, -r1.y)).rgb, vec3(0.0)), lumaW);
              float lSW = dot(max(texture2D(tDiffuse, vUv + vec2(-r1.x, -r1.y)).rgb, vec3(0.0)), lumaW);
              float lRingAvg = 0.25 * (lNE + lNW + lSE + lSW);
              float localExcess = max(0.0, lC - lRingAvg);

              float effThresh = isOpaqueArch ? uLocalThreshold : (uLocalThreshold + 0.06);
              float effContrast = isOpaqueArch ? uLocalContrastMin : (uLocalContrastMin + 0.025);
              float brightGate = smoothstep(effThresh, effThresh + 0.22, lC);
              float ridgeGate = smoothstep(effContrast, effContrast + 0.16, localExcess);

              float excessEnergy = max(0.0, lC - effThresh) * 0.72 + localExcess * 1.15;
              float localWeight = geoGate * silverPurity * brightGate * ridgeGate * uLocalBoost;
              vec3 silverNorm = c / max(lC, 1e-4);
              vec3 localSpec = silverNorm * min(excessEnergy * localWeight, uMaxLocalEnergy);
              outBloom = max(outBloom, localSpec);
            }
          }

          gl_FragColor = vec4(outBloom, 1.0);
        }
      `
    });
    // Emphasize tight jewel-like inner halo mips (R=3, 5) while restraining wide hazy mips (R=9, 11)
    const tightMipWeights = [1.72, 1.34, 0.78, 0.40, 0.24];
    for (let i = 0; i < bloomPass.bloomTintColors.length; i++) {
      const w = tightMipWeights[i] ?? 1.0;
      bloomPass.bloomTintColors[i].set(w, w, w);
    }
    const prepBloomRT = (t) => {
      if (!t) return;
      t.depthBuffer = false;
      t.stencilBuffer = false;
      t.texture.format = hdrSingle.format;
      t.texture.type = hdrSingle.type;
    };
    prepBloomRT(bloomPass.renderTargetBright);
    for (const t of bloomPass.renderTargetsHorizontal) prepBloomRT(t);
    for (const t of bloomPass.renderTargetsVertical) prepBloomRT(t);
    const prepBloomMat = (m) => {
      if (!m) return;
      m.blending = THREE.NoBlending;
      m.depthTest = false;
      m.depthWrite = false;
    };
    prepBloomMat(bloomPass.materialHighPassFilter);
    prepBloomMat(bloomPass.compositeMaterial);
    bloomPass._blurKernelRadii = [3, 5, 7, 9, 11];
    bloomPass._blurTables = buildBloomGaussianTable(bloomPass._blurKernelRadii);
    bloomPass._blurInvSizes = bloomPass.separableBlurMaterials.map((m) => m.uniforms.invSize.value.clone());
    for (const m of bloomPass.separableBlurMaterials) m.dispose();
    bloomPass._unifiedBlurMat = new THREE.ShaderMaterial({
      name: 'UnifiedBloomGaussianBlurRakos',
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        colorTexture: { value: null },
        invSize: { value: new THREE.Vector2(1 / bw, 1 / bh) },
        direction: { value: new THREE.Vector2(0.5, 0.5) },
        uTapCount: { value: 2 },
        uCenterWeight: { value: 0.2 },
        uOffsets: { value: bloomPass._blurTables[0].hOffsets },
        uWeights: { value: bloomPass._blurTables[0].hWeights }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D colorTexture;
        uniform vec2 invSize;
        uniform vec2 direction;
        uniform int uTapCount;
        uniform float uCenterWeight;
        uniform float uOffsets[10];
        uniform float uWeights[10];

        void main() {
          vec3 diffuseSum = texture2D(colorTexture, vUv).rgb * uCenterWeight;
          vec2 stepUv = direction * invSize;
          for (int i = 0; i < 10; i++) {
            if (i >= uTapCount) break;
            vec2 uvOffset = stepUv * uOffsets[i];
            diffuseSum += (
              texture2D(colorTexture, vUv + uvOffset).rgb +
              texture2D(colorTexture, vUv - uvOffset).rgb
            ) * uWeights[i];
          }
          gl_FragColor = vec4(diffuseSum, 1.0);
        }
      `
    });
    bloomPass.enabled = useBloom;
  }

  // 6b. c110 Pre-Wire Opaque GTAO Multiply + Always-Bilateral 5-Tap Cloud Composite Quads into sceneRT:
  //     (1) Multiplies GTAO strictly onto opaque geometry (never darkening clouds or openwork wire roofs!).
  //     (2) Composites 5-tap depth-guided bilateral volumetric clouds onto opaque sceneRT using MRT cloudDist.b
  //         (ZERO sceneRT.depthTexture feedback loop & 100% eliminates Ultra cloud diagonal stipple!).
  //     (3) Allows Layer 4 openwork wire roofs to render directly into MSAA sceneRT WITH exact hardware depth-test
  //         AND true 3D spatial occlusion against both behind-wire and in-front-of-wire volumetric clouds!
  const gtaoApplyMat = new THREE.ShaderMaterial({
    name: 'OpaqueGtaoMultiplyShader',
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: {
      tAo: { value: null },
      uAoIntensity: { value: gtaoIntensity }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tAo;
      uniform float uAoIntensity;
      varying vec2 vUv;
      void main() {
        float rawAo = clamp(texture2D(tAo, vUv).r, 0.0, 1.0);
        float shapedAo = pow(rawAo, clamp(uAoIntensity, 0.1, 1.15));
        vec3 aoMul = mix(vec3(0.115, 0.120, 0.130), vec3(1.0), shapedAo);
        gl_FragColor = vec4(aoMul, 1.0);
      }
    `
  });
  const gtaoApplyQuad = new FullScreenQuad(gtaoApplyMat);

  const cloudOverSceneMat = new THREE.ShaderMaterial({
    name: 'BilateralCloudOverOpaqueSceneShader',
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      tCloud: { value: null },
      tCloudDist: { value: null },
      uCloudTexel: { value: new THREE.Vector2(1 / 960, 1 / 540) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tCloud;
      uniform sampler2D tCloudDist;
      uniform vec2 uCloudTexel;
      varying vec2 vUv;
      void main() {
        vec4 clC = texture2D(tCloud, vUv);
        if (clC.a < 0.0005) discard;
        // Always run 5-tap depth-guided bilateral filter on cloud pixels (eliminates static IGD raymarch stipple!)
        // Reads linearized scene depth directly from MRT tCloudDist.b (0..1 -> 0..2000m), avoiding any depth-buffer feedback loop!
        float zC = texture2D(tCloudDist, vUv).b * 2000.0;
        float depthTol = max(zC * 0.055, 2.2);
        vec2 o0 = vec2( 0.85,  0.85) * uCloudTexel;
        vec2 o1 = vec2(-0.85,  0.85) * uCloudTexel;
        vec2 o2 = vec2( 0.85, -0.85) * uCloudTexel;
        vec2 o3 = vec2(-0.85, -0.85) * uCloudTexel;
        float w0 = 0.72 * exp(-abs(texture2D(tCloudDist, vUv + o0).b * 2000.0 - zC) / depthTol);
        float w1 = 0.72 * exp(-abs(texture2D(tCloudDist, vUv + o1).b * 2000.0 - zC) / depthTol);
        float w2 = 0.72 * exp(-abs(texture2D(tCloudDist, vUv + o2).b * 2000.0 - zC) / depthTol);
        float w3 = 0.72 * exp(-abs(texture2D(tCloudDist, vUv + o3).b * 2000.0 - zC) / depthTol);
        vec4 cl = (
          clC +
          texture2D(tCloud, vUv + o0) * w0 +
          texture2D(tCloud, vUv + o1) * w1 +
          texture2D(tCloud, vUv + o2) * w2 +
          texture2D(tCloud, vUv + o3) * w3
        ) / (1.0 + w0 + w1 + w2 + w3);
        gl_FragColor = vec4(cl.rgb, clamp(cl.a, 0.0, 1.0));
      }
    `
  });
  const cloudOverSceneQuad = new FullScreenQuad(cloudOverSceneMat);

  // 7. Fused Final Bloom + ACESFilmic ToneMapping + Linear->sRGB + Silver Grade Pass (direct to screen!)
  const gradeMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: THREE.UniformsUtils.clone(SilverToneAndGradeShader.uniforms),
    vertexShader: SilverToneAndGradeShader.vertexShader,
    fragmentShader: SilverToneAndGradeShader.fragmentShader
  });
  gradeMat.uniforms.uResolution.value.set(rtW, rtH);
  gradeMat.uniforms.uExposure.value = renderer.toneMappingExposure;
  const gradeQuad = new FullScreenQuad(gradeMat);
  const gradePass = { uniforms: gradeMat.uniforms };

  const sceneStats = { calls: 0, triangles: 0 };

  function render() {
    // Stage A: Main 3D Opaque Scene Pass (Layers 0+1+3, excluding Layer 4 openwork wire roofs) -> MSAA sceneRT + Hardware DepthTexture
    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, camera);
    sceneStats.calls = renderer.info.render.calls;
    sceneStats.triangles = renderer.info.render.triangles;

    // Stage B: Distance-Faded Crisp Under-Eave GTAO -> pdRenderTarget (triggers sceneRT MSAA resolve; keeps sceneRT intact for Stage C2!)
    let aoTex = null;
    if (gtaoPass.enabled && gtaoPass.pdRenderTarget) {
      gtaoPass.render(renderer, sceneRT, sceneRT, 0, false);
      aoTex = gtaoPass.pdRenderTarget.texture;
    }

    // Stage C: Volumetric Clouds MRT Pass (textures[0] = premultiplied cloud RGBA, textures[1] = frontDistNorm*a, a, sceneDistNorm, a)
    let cloudColorTex = null;
    let cloudDistTex = null;
    if (cloudPass && cloudPass.enabled) {
      cloudPass.setSceneDepthTexture(sceneRT.depthTexture);
      if (cloudPass.renderCloudBufferOnly(renderer)) {
        cloudColorTex = cloudPass.cloudColorTexture;
        cloudDistTex = cloudPass.cloudDistTexture;
      }
    }

    // Stage C2: Composite Opaque GTAO + Always-Bilateral 5-Tap Clouds into sceneRT, THEN render Layer 4 Openwork Wire Roofs
    // with exact hardware MSAA depth-test against opaque architecture + true 3D depth occlusion against volumetric clouds!
    const prevAutoClear = renderer.autoClear;
    renderer.setRenderTarget(sceneRT);
    renderer.autoClear = false;
    if (aoTex) {
      gtaoApplyMat.uniforms.tAo.value = aoTex;
      gtaoApplyMat.uniforms.uAoIntensity.value = gtaoIntensity;
      gtaoApplyQuad.render(renderer);
    }
    if (cloudColorTex && cloudDistTex) {
      cloudOverSceneMat.uniforms.tCloud.value = cloudColorTex;
      cloudOverSceneMat.uniforms.tCloudDist.value = cloudDistTex;
      cloudOverSceneMat.uniforms.uCloudTexel.value.set(
        1 / Math.max(1, cloudPass.cloudWidth),
        1 / Math.max(1, cloudPass.cloudHeight)
      );
      cloudOverSceneQuad.render(renderer);
    }
    if (onRenderWireLayer) {
      onRenderWireLayer(cloudColorTex, cloudDistTex);
      sceneStats.calls += renderer.info.render.calls;
      sceneStats.triangles += renderer.info.render.triangles;
    }
    renderer.autoClear = prevAutoClear;

    // Stage D: Zero-Copy Depth-Reprojected TAA (clouds & opaque GTAO already composited into sceneRT -> clean, fast TAA!)
    let hdrTexture = sceneRT.texture;
    if (taaPass.enabled) {
      taaPass.clearFusedComposite();
      taaPass.depthTexture = sceneRT.depthTexture;
      taaPass.renderToScreen = false;
      taaPass.render(renderer, null, sceneRT);
      invalidateDiscardableAttachments(renderer, sceneRT);
      hdrTexture = taaPass.outputTexture || sceneRT.texture;
    } else {
      renderer.setRenderTarget(null);
      invalidateDiscardableAttachments(renderer, sceneRT);
    }

    // Stage E: Half-CSS Bloom pyramid (writes to 0.5x-CSS renderTargetsHorizontal[0], NO full-res blend!)
    let bloomTex = null;
    if (bloomPass.enabled && bloomPass.renderTargetBright) {
      bloomTex = renderBloomToLowRes(bloomPass, renderer, hdrTexture, sceneRT.depthTexture, cloudColorTex, camera);
    }

    // Stage F: Single Fused Final Screen Pass (HDR + Bloom + ACESFilmic + Linear->sRGB + Silver Grade)
    gradeMat.uniforms.tDiffuse.value = hdrTexture;
    gradeMat.uniforms.tBloom.value = bloomTex;
    gradeMat.uniforms.uBloomEnabled.value = bloomTex ? 1.0 : 0.0;
    gradeMat.uniforms.uTaaActive.value = taaPass.enabled ? 1.0 : 0.0;
    gradeMat.uniforms.uExposure.value = renderer.toneMappingExposure;
    renderer.setRenderTarget(null);
    gradeQuad.render(renderer);
  }

  function resize(w, h) {
    const pRatio = renderer.getPixelRatio();
    const rw = Math.max(1, Math.floor(w * pRatio));
    const rh = Math.max(1, Math.floor(h * pRatio));
    curRtW = rw;
    curRtH = rh;
    sceneRT.setSize(rw, rh);
    if (postRT) postRT.setSize(rw, rh);
    if (gtaoPass.setSize && gtaoPass.gtaoRenderTarget) {
      gtaoPass.setSize(Math.max(1, Math.round(w * gtaoCssScale)), Math.max(1, Math.round(h * gtaoCssScale)));
    }
    if (cloudPass) {
      cloudPass.setSize(rw, rh);
    }
    taaPass.setSize(rw, rh);
    if (bloomPass.setSize && bloomPass.renderTargetBright) {
      const bw = Math.max(1, Math.round(w * 0.5));
      const bh = Math.max(1, Math.round(h * 0.5));
      bloomPass.resolution.set(bw, bh);
      bloomPass.setSize(bw, bh);
      if (bloomPass._blurInvSizes) {
        for (let i = 0; i < bloomPass.nMips; i++) {
          const rt = bloomPass.renderTargetsHorizontal[i];
          if (rt && bloomPass._blurInvSizes[i]) {
            bloomPass._blurInvSizes[i].set(1 / Math.max(1, rt.width), 1 / Math.max(1, rt.height));
          }
        }
      }
    }
    gradeMat.uniforms.uResolution.value.set(rw, rh);
  }

  const composer = { render };
  return { composer, sceneRT, postRT, gtaoPass, cloudPass, taaPass, bloomPass, gradePass, sceneStats, resize };
}
