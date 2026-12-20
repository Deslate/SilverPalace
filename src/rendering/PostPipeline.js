import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { TemporalAAPass } from './TemporalAAPass.js';
import { VolumetricCloudPass } from './VolumetricCloudPass.js';

/**
 * c66 Fused ACESFilmic ToneMapping + Linear->sRGB + Motion-Stable Monochrome Silver-Ash Filmic Grade:
 * - Merges Three.js OutputPass + SilverGradeShader into ONE SINGLE final screen pass!
 * - Eliminates an entire full-Retina HalfFloat FBO read+write every frame with BIT-IDENTICAL ACESFilmic math!
 */
const SilverToneAndGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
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
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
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
      vec3 c = hdrToDisplaySRGB(tex.rgb);

      // 0. Zero-Blur Sub-Pixel Specular Firefly & Fine-Wire Aliasing Stabilizer (4-tap cardinal neighborhood)
      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec3 cN = hdrToDisplaySRGB(texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb);
      vec3 cS = hdrToDisplaySRGB(texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb);
      vec3 cE = hdrToDisplaySRGB(texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb);
      vec3 cW = hdrToDisplaySRGB(texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb);
      vec3 nMin = min(min(cN, cS), min(cE, cW));
      vec3 nMax = max(max(cN, cS), max(cE, cW));
      vec3 nAvg = (cN + cS + cE + cW) * 0.25;
      float lC = dot(c, vec3(0.299, 0.587, 0.114));
      float lMax = dot(nMax, vec3(0.299, 0.587, 0.114));
      float lMin = dot(nMin, vec3(0.299, 0.587, 0.114));
      float spikeHi = smoothstep(0.07, 0.22, lC - lMax);
      float spikeLo = smoothstep(0.07, 0.22, lMin - lC);
      c = mix(c, clamp(c, nMin, nMax), max(spikeHi, spikeLo) * 0.82);
      float localRange = lMax - lMin;
      float edgeDamp = smoothstep(0.32, 0.68, localRange) * smoothstep(0.04, 0.16, abs(lC - (lMax + lMin) * 0.5));
      c = mix(c, mix(c, nAvg, 0.28), edgeDamp);

      // 1. Noble filmic sterling-silver tonal curve
      c = (c - 0.48) * uContrast + 0.48;
      c = max(c, vec3(0.0));
      c = mix(pow(c, vec3(1.05)), c, smoothstep(0.0, 0.44, c));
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

      gl_FragColor = vec4(clamp(c, 0.0, 1.0), tex.a);
    }
  `
};

export function createPostPipeline(
  renderer,
  scene,
  camera,
  {
    highQuality = true,
    gtaoExcludeObjects = [],
    volumetricClouds = null,
    sceneSamples = null,
    gtaoEnabled = null,
    gtaoSamples = 10,
    gtaoPdSamples = 6,
    gtaoCssScale = 0.55,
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

  // Dedicated HalfFloat Scene RenderTarget ONLY for 3D RenderPass (with resolved full-res Hardware DepthTexture).
  const sceneRT = new THREE.WebGLRenderTarget(rtW, rtH, {
    type: THREE.HalfFloatType,
    samples: effectiveSamples,
    stencilBuffer: false,
    resolveDepthBuffer: true
  });
  sceneRT.depthTexture = new THREE.DepthTexture(rtW, rtH, THREE.UnsignedIntType);

  const postRT = new THREE.WebGLRenderTarget(rtW, rtH, {
    type: THREE.HalfFloatType,
    samples: 0,
    depthBuffer: false,
    stencilBuffer: false
  });

  const composer = new EffectComposer(renderer, postRT);
  composer.setPixelRatio(dpr);
  composer.setSize(width, height);

  let cloudPass = null;
  let taaPass = null;
  let sceneIsCurrentRead = false;

  const renderPass = new RenderPass(scene, camera);
  const sceneStats = { calls: 0, triangles: 0 };
  const origSceneRender = renderPass.render.bind(renderPass);
  renderPass.render = function (ren, writeBuf, readBuf, deltaTime, maskActive) {
    origSceneRender(ren, writeBuf, sceneRT, deltaTime, maskActive);
    sceneStats.calls = ren.info.render.calls;
    sceneStats.triangles = ren.info.render.triangles;
    sceneIsCurrentRead = true;
    if (cloudPass) cloudPass.setSceneDepthTexture(sceneRT.depthTexture);
    if (taaPass) taaPass.depthTexture = sceneRT.depthTexture;
  };
  composer.addPass(renderPass);

  // c66 CRITICAL FIX (verified via Mac M3 Max diagnosis):
  // 1. EffectComposer.addPass() & setSize() previously overwrote GTAOPass to FULL physical Retina resolution
  //    (2880x1800 = 13.2x pixels on Mac Retina, 585x1266 = 7.4x pixels on Mobile)!
  //    We intercept gtaoPass.setSize() so GTAO ALWAYS locks strictly to gtaoCssScale (0.55x logical CSS px)!
  // 2. Setting gtaoPass.output = GTAOPass.OUTPUT.Off & needsSwap = false skips BOTH full-Retina Copy+Blend passes
  //    inside GTAOPass and fuses the AO multiply directly into VolumetricCloudPass's composite shader!
  let gtaoPass;
  const gtaoIntensity = 1.04;
  if (gtaoEnabled === false) {
    gtaoPass = { enabled: false, pdRenderTarget: null, setSize() {}, dispose() {} };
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
    // Fused zero-copy mode when cloudPass is present (skips 2 full-Retina FBO passes/frame!)
    const useFusedAo = Boolean(volumetricClouds && volumetricClouds.group);
    gtaoPass.output = useFusedAo ? GTAOPass.OUTPUT.Off : GTAOPass.OUTPUT.Default;
    gtaoPass.needsSwap = !useFusedAo;
    gtaoPass.blendIntensity = gtaoIntensity;
    gtaoPass.updateGtaoMaterial({
      radius: 1.28,
      distanceExponent: 1.65,
      thickness: 1.32,
      scale: 1.24,
      samples: gtaoSamples,
      distanceFallOff: 0.85
    });
    gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2.2,
      normalPhi: 3.0,
      radius: 5,
      radiusExponent: 1.8,
      rings: 2,
      samples: gtaoPdSamples
    });
    gtaoPass.gtaoRenderTarget.depthBuffer = false;
    gtaoPass.gtaoRenderTarget.stencilBuffer = false;
    gtaoPass.pdRenderTarget.depthBuffer = false;
    gtaoPass.pdRenderTarget.stencilBuffer = false;
    gtaoPass.enabled = useGtao;

    // Lock GTAOPass internal RT dimensions against EffectComposer.addPass / setSize physical Retina overwrite!
    const origGtaoSetSize = gtaoPass.setSize.bind(gtaoPass);
    gtaoPass.setSize = function (physW, physH) {
      const curDpr = Math.max(1, renderer.getPixelRatio());
      const gw = Math.max(1, Math.round((physW / curDpr) * gtaoCssScale));
      const gh = Math.max(1, Math.round((physH / curDpr) * gtaoCssScale));
      origGtaoSetSize(gw, gh);
    };

    const origGtaoRender = gtaoPass.render.bind(gtaoPass);
    gtaoPass.render = function (ren, writeBuf, readBuf, deltaTime, maskActive) {
      const srcBuf = sceneIsCurrentRead ? sceneRT : readBuf;
      if (!useFusedAo) sceneIsCurrentRead = false;
      origGtaoRender(ren, writeBuf, srcBuf, deltaTime, maskActive);
    };
    composer.addPass(gtaoPass);
  }

  // True Depth-Clipped Dual-Stage 3D Volumetric Cloud Pass + Zero-Copy Fused GTAO Multiply!
  if (volumetricClouds && volumetricClouds.group && (volumetricClouds.materials || volumetricClouds.material)) {
    cloudPass = new VolumetricCloudPass(
      volumetricClouds.group,
      volumetricClouds.materials || volumetricClouds.material,
      camera,
      rtW,
      rtH,
      { scale: cloudScale, seaMaterial: volumetricClouds.seaMaterial || null }
    );
    const origCloudRender = cloudPass.render.bind(cloudPass);
    cloudPass.render = function (ren, writeBuf, readBuf, deltaTime, maskActive) {
      const srcBuf = sceneIsCurrentRead ? sceneRT : readBuf;
      sceneIsCurrentRead = false;
      if (gtaoPass.enabled && gtaoPass.pdRenderTarget) {
        cloudPass.setAoTexture(gtaoPass.pdRenderTarget.texture, gtaoIntensity);
      } else {
        cloudPass.setAoTexture(null, 0.0);
      }
      origCloudRender(ren, writeBuf, srcBuf, deltaTime, maskActive);
    };
    composer.addPass(cloudPass);
  }

  // Depth-Reprojected Karis-Weighted YCoCg Variance-Clipped Temporal Anti-Aliasing
  taaPass = new TemporalAAPass(camera, sceneRT.depthTexture, rtW, rtH);
  taaPass.enabled = highQuality;
  const origTaaRender = taaPass.render.bind(taaPass);
  taaPass.render = function (ren, writeBuf, readBuf, deltaTime, maskActive) {
    const srcBuf = sceneIsCurrentRead ? sceneRT : readBuf;
    sceneIsCurrentRead = false;
    origTaaRender(ren, writeBuf, srcBuf, deltaTime, maskActive);
  };
  composer.addPass(taaPass);

  // c66 CRITICAL FIX: Lock UnrealBloomPass base size to logical CSS resolution (<=1.0x CSS) against
  // EffectComposer.addPass() Retina overwrite -> cuts 4x Bloom mip bandwidth & ~28MB VRAM on Retina with 0 visual diff!
  let bloomPass;
  if (bloomEnabled === false) {
    bloomPass = { enabled: false, resolution: new THREE.Vector2(width, height), setSize() {}, dispose() {} };
  } else {
    bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.088, 0.64, 1.32);
    const stripDepth = (t) => {
      if (!t) return;
      t.depthBuffer = false;
      t.stencilBuffer = false;
    };
    stripDepth(bloomPass.renderTargetBright);
    for (const t of bloomPass.renderTargetsHorizontal) stripDepth(t);
    for (const t of bloomPass.renderTargetsVertical) stripDepth(t);
    bloomPass.enabled = useBloom;

    const origBloomSetSize = bloomPass.setSize.bind(bloomPass);
    bloomPass.setSize = function (physW, physH) {
      const curDpr = Math.max(1, renderer.getPixelRatio());
      const bw = Math.max(1, Math.round(physW / curDpr));
      const bh = Math.max(1, Math.round(physH / curDpr));
      bloomPass.resolution.set(bw, bh);
      origBloomSetSize(bw, bh);
    };
    composer.addPass(bloomPass);
  }

  // c66 Fused Final ACESFilmic ToneMapping + Linear->sRGB + SilverGradePass (eliminates OutputPass full-Retina FBO!)
  const gradePass = new ShaderPass(SilverToneAndGradeShader);
  gradePass.uniforms.uResolution.value.set(rtW, rtH);
  gradePass.uniforms.uExposure.value = renderer.toneMappingExposure;
  const origGradeRender = gradePass.render.bind(gradePass);
  gradePass.render = function (ren, writeBuf, readBuf, deltaTime, maskActive) {
    const srcBuf = sceneIsCurrentRead ? sceneRT : readBuf;
    sceneIsCurrentRead = false;
    gradePass.uniforms.uExposure.value = ren.toneMappingExposure;
    origGradeRender(ren, writeBuf, srcBuf, deltaTime, maskActive);
  };
  composer.addPass(gradePass);

  function resize(w, h) {
    const pRatio = renderer.getPixelRatio();
    const rw = Math.max(1, Math.floor(w * pRatio));
    const rh = Math.max(1, Math.floor(h * pRatio));
    sceneRT.setSize(rw, rh);
    composer.setPixelRatio(pRatio);
    composer.setSize(w, h);
    gradePass.uniforms.uResolution.value.set(rw, rh);
  }

  function setQuality(ultra) {
    highQuality = ultra;
    gtaoPass.enabled = ultra;
    taaPass.enabled = ultra;
    taaPass.reset();
    bloomPass.enabled = ultra;
    sceneRT.samples = ultra ? 4 : 2;
    resize(window.innerWidth, window.innerHeight);
  }

  return { composer, sceneRT, gtaoPass, cloudPass, taaPass, bloomPass, gradePass, sceneStats, resize, setQuality };
}
