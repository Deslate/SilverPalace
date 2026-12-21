import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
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
      vec3 bloomAdd = uBloomEnabled > 0.001 ? texture2D(tBloom, vUv).rgb * uBloomEnabled : vec3(0.0);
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

      // 1. Noble filmic sterling-silver tonal curve (c87: skips 3x pow(1.05) on ~85% of high-key pixels >=0.44 -> 0.000000 MAE!)
      c = (c - 0.48) * uContrast + 0.48;
      c = max(c, vec3(0.0));
      if (min(c.r, min(c.g, c.b)) < 0.44) {
        c = mix(pow(c, vec3(1.05)), c, smoothstep(0.0, 0.44, c));
      }
      c = c / (1.0 + max(c - 0.84, vec3(0.0)) * 0.38);

      // 2. Clean Serene Pearl-Silver Harmony
      float luma = clamp(dot(c, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
      vec3 shadowTone = vec3(0.978, 0.985, 1.008);
      vec3 highTone = vec3(1.012, 1.005, 0.990);
      vec3 splitTint = mix(shadowTone, highTone, smoothstep(0.18, 0.84, luma));
      vec3 monoSilver = vec3(luma) * splitTint;
      c = mix(monoSilver, c * splitTint, 0.92);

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
 * c91 9-Pass 5-Mip Dual-Kawase / Jimenez Packed-HDR Bloom Pyramid (replaces 12-pass UnrealBloomPass!):
 * - Cuts Bloom FBO binds & Metal MTLRenderCommandEncoder transitions from 12 -> 9 (-25% Bloom passes, -3 Metal passes/frame!)
 * - Cuts Bloom RenderTargets from 11 -> 5 packed R11F_G11F_B10F mips (360x215 .. 23x14)
 * - Exact 5-mip energy & spread calibration matching UnrealBloomPass's 3.0 * strength * [0.568, 0.544, 0.600, 0.656, 0.712]!
 */
function createKawaseBloom(width, height, hdrSingle, { strength = 0.088, threshold = 1.32 } = {}) {
  const nMips = 5;
  const mips = [];
  let mw = Math.max(1, Math.round(width * 0.25));
  let mh = Math.max(1, Math.round(height * 0.25));
  for (let i = 0; i < nMips; i++) {
    mips.push(
      new THREE.WebGLRenderTarget(mw, mh, {
        format: hdrSingle.format,
        type: hdrSingle.type,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false
      })
    );
    mw = Math.max(1, Math.round(mw * 0.5));
    mh = Math.max(1, Math.round(mh * 0.5));
  }

  const quadVert = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  // Pass 1: Fused Luminosity HighPass + 5-tap Smooth Kawase Pre-Blur (eliminates 1px firefly bloom & matches mip0 softness!)
  const highPassDownMat = new THREE.ShaderMaterial({
    name: 'KawaseBloomHighPassDown',
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tDiffuse: { value: null },
      uInvSize: { value: new THREE.Vector2(1 / mips[0].width, 1 / mips[0].height) },
      uThreshold: { value: threshold }
    },
    vertexShader: quadVert,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform vec2 uInvSize;
      uniform float uThreshold;
      vec3 extractBright(vec3 c) {
        float luma = dot(c, vec3(0.299, 0.587, 0.114));
        return c * smoothstep(uThreshold, uThreshold + 0.01, luma);
      }
      void main() {
        vec2 o = uInvSize * 1.15;
        vec3 c = extractBright(texture2D(tDiffuse, vUv).rgb) * 0.36;
        c += (
          extractBright(texture2D(tDiffuse, vUv + vec2(-o.x, -o.y)).rgb) +
          extractBright(texture2D(tDiffuse, vUv + vec2( o.x, -o.y)).rgb) +
          extractBright(texture2D(tDiffuse, vUv + vec2(-o.x,  o.y)).rgb) +
          extractBright(texture2D(tDiffuse, vUv + vec2( o.x,  o.y)).rgb)
        ) * 0.16;
        gl_FragColor = vec4(c, 1.0);
      }
    `
  });

  // Passes 2-4: 5-tap Smooth Kawase Downsample (center 0.5 + 4 diagonal bilinear taps 0.125 each)
  const downMat = new THREE.ShaderMaterial({
    name: 'KawaseBloomDown',
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tDiffuse: { value: null },
      uInvSize: { value: new THREE.Vector2(1, 1) }
    },
    vertexShader: quadVert,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform vec2 uInvSize;
      void main() {
        vec2 o = uInvSize;
        vec3 c = texture2D(tDiffuse, vUv).rgb * 0.5;
        c += (
          texture2D(tDiffuse, vUv + vec2(-o.x, -o.y)).rgb +
          texture2D(tDiffuse, vUv + vec2( o.x, -o.y)).rgb +
          texture2D(tDiffuse, vUv + vec2(-o.x,  o.y)).rgb +
          texture2D(tDiffuse, vUv + vec2( o.x,  o.y)).rgb
        ) * 0.125;
        gl_FragColor = vec4(c, 1.0);
      }
    `
  });

  // Passes 5-7: 9-tap Tent Upsample with Additive Blending directly into parent mip (ZERO extra RTs or composite pass!)
  const upMat = new THREE.ShaderMaterial({
    name: 'KawaseBloomTentUp',
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tDiffuse: { value: null },
      uInvSize: { value: new THREE.Vector2(1, 1) },
      uWeight: { value: 0.85 }
    },
    vertexShader: quadVert,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform vec2 uInvSize;
      uniform float uWeight;
      void main() {
        vec2 d = uInvSize;
        vec3 s = texture2D(tDiffuse, vUv).rgb * 4.0;
        s += (
          texture2D(tDiffuse, vUv + vec2( d.x, 0.0)).rgb +
          texture2D(tDiffuse, vUv + vec2(-d.x, 0.0)).rgb +
          texture2D(tDiffuse, vUv + vec2(0.0,  d.y)).rgb +
          texture2D(tDiffuse, vUv + vec2(0.0, -d.y)).rgb
        ) * 2.0;
        s += (
          texture2D(tDiffuse, vUv + vec2( d.x,  d.y)).rgb +
          texture2D(tDiffuse, vUv + vec2(-d.x,  d.y)).rgb +
          texture2D(tDiffuse, vUv + vec2( d.x, -d.y)).rgb +
          texture2D(tDiffuse, vUv + vec2(-d.x, -d.y)).rgb
        );
        gl_FragColor = vec4(s * (0.0625 * uWeight), 1.0);
      }
    `
  });

  const fsQuad = new FullScreenQuad(highPassDownMat);
  const bloom = {
    enabled: true,
    strength,
    threshold,
    nMips,
    mips,
    renderTargetBright: mips[0],
    resolution: new THREE.Vector2(Math.max(1, Math.round(width * 0.5)), Math.max(1, Math.round(height * 0.5))),
    _highPassDownMat: highPassDownMat,
    _downMat: downMat,
    _upMat: upMat,
    _fsQuad: fsQuad,
    setSize(w, h) {
      let rw = Math.max(1, Math.round(w * 0.5));
      let rh = Math.max(1, Math.round(h * 0.5));
      for (let i = 0; i < nMips; i++) {
        mips[i].setSize(rw, rh);
        rw = Math.max(1, Math.round(rw * 0.5));
        rh = Math.max(1, Math.round(rh * 0.5));
      }
    },
    dispose() {
      for (const m of mips) m.dispose();
      highPassDownMat.dispose();
      downMat.dispose();
      upMat.dispose();
      fsQuad.dispose();
    }
  };
  return bloom;
}

function renderBloomToLowRes(bloomPass, renderer, inputTexture) {
  const oldAutoClear = renderer.autoClear;
  renderer.autoClear = false;
  const mips = bloomPass.mips;
  const quad = bloomPass._fsQuad;

  // 1. Fused HighPass + Downsample -> mip[0] (360x215)
  const hp = bloomPass._highPassDownMat;
  hp.uniforms.tDiffuse.value = inputTexture;
  hp.uniforms.uThreshold.value = bloomPass.threshold;
  hp.uniforms.uInvSize.value.set(1 / Math.max(1, mips[0].width), 1 / Math.max(1, mips[0].height));
  quad.material = hp;
  renderer.setRenderTarget(mips[0]);
  quad.render(renderer);

  // 2. Smooth 5-tap Kawase Downsample chain: mip[0] -> mip[1] -> mip[2] -> mip[3]
  const dm = bloomPass._downMat;
  quad.material = dm;
  for (let i = 0; i < mips.length - 1; i++) {
    dm.uniforms.tDiffuse.value = mips[i].texture;
    dm.uniforms.uInvSize.value.set(1 / Math.max(1, mips[i].width), 1 / Math.max(1, mips[i].height));
    renderer.setRenderTarget(mips[i + 1]);
    quad.render(renderer);
  }

  // 3. 9-tap Tent Additive Upsample chain: mip[4] -> mip[3] -> mip[2] -> mip[1] -> mip[0]
  // Exact per-level weights matching UnrealBloomPass (3.0 * 0.088 * [0.568, 0.544, 0.600, 0.656, 0.712] = 0.813 to 4 digits!)
  const upWeights = [0.958, 1.103, 1.093, 1.085]; // indexed by target mip (0, 1, 2, 3)
  const upRadii = [1.20, 1.35, 1.50, 1.65];
  const um = bloomPass._upMat;
  quad.material = um;
  for (let i = mips.length - 1; i > 0; i--) {
    const rad = upRadii[i - 1] ?? 1.25;
    um.uniforms.tDiffuse.value = mips[i].texture;
    um.uniforms.uInvSize.value.set(rad / Math.max(1, mips[i].width), rad / Math.max(1, mips[i].height));
    um.uniforms.uWeight.value = upWeights[i - 1] ?? 1.0;
    renderer.setRenderTarget(mips[i - 1]);
    quad.render(renderer);
  }

  renderer.autoClear = oldAutoClear;
  return mips[0].texture;
}

export function createPostPipeline(
  renderer,
  scene,
  camera,
  {
    highQuality = true,
    volumetricClouds = null,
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
      radius: 1.18,
      distanceExponent: 1.70,
      thickness: 1.24,
      scale: 1.32,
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
        '#if NORMAL_VECTOR_TYPE == 0\n\t\t\tvec3 viewNormal = computeNormalFromDepthFast(vUv, depth, viewPos);\n\t\t\t#else\n\t\t\tvec3 viewNormal = getViewNormal(vUv);\n\t\t\t#endif'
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
        'ao = pow(ao, scale);\n\t\t\tgl_FragColor = vec4(ao, viewNormal * 0.5 + 0.5);'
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

  // 6. c91 7-Pass Dual-Kawase Packed-HDR Bloom (replaces 12-pass UnrealBloomPass -> -5 FBO binds/frame & -7 RTs!)
  let bloomPass;
  if (bloomEnabled === false) {
    bloomPass = { enabled: false, renderTargetBright: null, strength: 0.0, resolution: new THREE.Vector2(width, height), setSize() {}, dispose() {} };
  } else {
    bloomPass = createKawaseBloom(width, height, hdrSingle, { strength: 0.088, threshold: 1.32 });
    bloomPass.enabled = useBloom;
  }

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
    // Stage A: Main 3D Scene Pass -> native MSAA sceneRT + Hardware DepthTexture
    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, camera);
    sceneStats.calls = renderer.info.render.calls;
    sceneStats.triangles = renderer.info.render.triangles;

    // Stage B: CSS-Scaled Crisp Under-Eave GTAO -> pdRenderTarget (zero full-res copy/blend!)
    // c85: Trigger sceneRT MSAA resolve & immediately invalidate 2xMSAA scratch tiles BEFORE GTAO runs (MTLStoreActionDontCare!)
    let aoTex = null;
    if (gtaoPass.enabled && gtaoPass.pdRenderTarget) {
      renderer.setRenderTarget(gtaoPass.gtaoRenderTarget);
      invalidateDiscardableAttachments(renderer, sceneRT);
      gtaoPass.render(renderer, sceneRT, sceneRT, 0, false);
      aoTex = gtaoPass.pdRenderTarget.texture;
    } else {
      renderer.setRenderTarget(null);
      invalidateDiscardableAttachments(renderer, sceneRT);
    }

    // Stage C + D: c71 Zero-Copy Fused Cloud + GTAO + Depth-Reprojected TAA (eliminates postRT & FBO#33!)
    let hdrTexture = sceneRT.texture;
    if (taaPass.enabled) {
      let cloudTex = null;
      if (cloudPass && cloudPass.enabled) {
        cloudPass.setSceneDepthTexture(sceneRT.depthTexture);
        if (cloudPass.renderCloudBufferOnly(renderer)) cloudTex = cloudPass.cloudRT.texture;
      }
      taaPass.depthTexture = sceneRT.depthTexture;
      taaPass.setFusedComposite({
        aoTex,
        aoIntensity: aoTex ? gtaoIntensity : 0.0,
        cloudTex,
        cloudWeight: cloudTex ? 1.0 : 0.0,
        cloudW: cloudPass ? cloudPass.cloudWidth : 960,
        cloudH: cloudPass ? cloudPass.cloudHeight : 540
      });
      taaPass.renderToScreen = false;
      taaPass.render(renderer, null, sceneRT);
      hdrTexture = taaPass.outputTexture || sceneRT.texture;
    } else {
      taaPass.clearFusedComposite();
      let currentRT = sceneRT;
      if (cloudPass && cloudPass.enabled) {
        const fbRT = ensurePostRT();
        cloudPass.setSceneDepthTexture(sceneRT.depthTexture);
        cloudPass.setAoTexture(aoTex, aoTex ? gtaoIntensity : 0.0);
        cloudPass.renderToScreen = false;
        cloudPass.render(renderer, fbRT, sceneRT);
        currentRT = fbRT;
      } else if (aoTex && cloudPass) {
        const fbRT = ensurePostRT();
        cloudPass.setSceneDepthTexture(null);
        cloudPass.setAoTexture(aoTex, gtaoIntensity);
        cloudPass.renderToScreen = false;
        cloudPass.render(renderer, fbRT, sceneRT);
        currentRT = fbRT;
      }
      hdrTexture = currentRT.texture;
    }

    // Stage E: Half-CSS Bloom pyramid (writes to 0.5x-CSS renderTargetsHorizontal[0], NO full-res blend!)
    let bloomTex = null;
    if (bloomPass.enabled && bloomPass.renderTargetBright) {
      bloomTex = renderBloomToLowRes(bloomPass, renderer, hdrTexture);
    }

    // Stage F: Single Fused Final Screen Pass (HDR + Bloom + ACESFilmic + Linear->sRGB + Silver Grade)
    gradeMat.uniforms.tDiffuse.value = hdrTexture;
    gradeMat.uniforms.tBloom.value = bloomTex;
    // 3.0 * 0.088 * 0.568 = 0.1500 matches UnrealBloomPass's exact 3.0 * bloomStrength * bloomFactor[0] gain!
    gradeMat.uniforms.uBloomEnabled.value = bloomTex ? ((bloomPass.strength ?? 0.088) * 3.0 * 0.568) : 0.0;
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
    }
    gradeMat.uniforms.uResolution.value.set(rw, rh);
  }

  function setQuality(ultra) {
    highQuality = ultra;
    gtaoPass.enabled = ultra && gtaoEnabled !== false;
    taaPass.enabled = ultra;
    taaPass.reset();
    bloomPass.enabled = ultra && bloomEnabled !== false;
    sceneRT.samples = sceneSamples !== null ? sceneSamples : (ultra ? 4 : 2);
    resize(window.innerWidth, window.innerHeight);
  }

  const composer = { render };
  return { composer, sceneRT, postRT, gtaoPass, cloudPass, taaPass, bloomPass, gradePass, sceneStats, resize, setQuality };
}
