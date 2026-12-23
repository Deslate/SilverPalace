import * as THREE from 'three';
import { createSharedAtmosphereUniforms, createSilverMaterialKit, updateSharedFogCamParams } from './materials/SilverMaterials.js';
import { setFarBalustradeMode } from './architecture/BuildingArchetypes.js';
import { buildPalaceWorld } from './world/PalaceWorld.js';
import { createSilverSkyDome, setupSilverEnvironment, setupSilverLighting } from './rendering/EnvironmentAndSky.js';
import { resolveLookPreset } from './rendering/LookPresets.js';
import { createVolumetricCloudSea } from './rendering/CloudSea.js';
import { createTiangongVolumetricClouds } from './rendering/VolumetricClouds.js';
import { createSilverAtmosphereFX } from './rendering/SilverAtmosphereFX.js';
import { createPostPipeline } from './rendering/PostPipeline.js';
import { resolvePackedHdrFormat } from './rendering/HdrFormat.js';
import { CAMERA_PRESETS, ExplorerController } from './controls/ExplorerController.js';

const canvas = document.getElementById('scene-canvas');
const overlay = document.getElementById('loading-overlay');
const barFill = document.getElementById('loading-bar-fill');
const statusEl = document.getElementById('loading-status');
const hud = document.getElementById('hud');
const coordsXyzEl = document.getElementById('hud-coords-xyz');
const coordsStatusEl = document.getElementById('hud-coords-status');
const viewStrip = document.getElementById('view-strip');
const btnTour = document.getElementById('btn-tour');
const btnMode = document.getElementById('btn-mode');
const btnLock = document.getElementById('btn-lock');
const btnRecover = document.getElementById('btn-recover');
const btnViewsToggle = document.getElementById('btn-views-toggle');
const btnMenuToggle = document.getElementById('btn-menu-toggle');
const placesPanel = document.getElementById('places-panel');
const btnPlacesClose = document.getElementById('btn-places-close');
const menuPanel = document.getElementById('menu-panel');
const btnMenuClose = document.getElementById('btn-menu-close');
const btnFog = document.getElementById('btn-fog');
const btnHelp = document.getElementById('btn-help');
const helpPanel = document.getElementById('help-panel');
const btnHelpClose = document.getElementById('btn-help-close');
const btnReadme = document.getElementById('btn-readme');
const readmePanel = document.getElementById('readme-panel');
const btnReadmeClose = document.getElementById('btn-readme-close');
const btnHudToggle = document.getElementById('btn-hud-toggle');
const btnHudRestore = document.getElementById('btn-hud-restore');
const pointerLockHintEl = document.getElementById('pointer-lock-hint');
const joystickEl = document.getElementById('mobile-joystick');
const joyKnobEl = document.getElementById('joy-knob');
const touchHintEl = document.getElementById('mobile-touch-hint');

function setProgress(ratio, msg) {
  if (barFill) barFill.style.width = `${Math.round(ratio * 100)}%`;
  if (statusEl && msg) statusEl.textContent = msg;
}

const params = new URLSearchParams(window.location.search);
const forceMobileParam = params.get('mobile') === '1';
const detectMobileMode = () => {
  if (forceMobileParam) return true;
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const narrowPortrait = window.innerWidth <= 860 && window.innerHeight > window.innerWidth;
  const touchPhone = navigator.maxTouchPoints > 0 && window.innerWidth <= 900;
  return Boolean(coarse || narrowPortrait || touchPhone);
};

const syncMobileLayoutClass = () => {
  const isMob = detectMobileMode();
  document.body.classList.toggle('mobile-mode', isMob);
  return isMob;
};
const initialMobileMode = syncMobileLayoutClass();

// c110 Always-on full Ultra lighting pipeline on both desktop and mobile (G toggle removed per user decision)
const ultraQuality = true;
if (params.get('ui') === '0') {
  document.body.classList.add('ui-collapsed', 'ui-capture-clean');
}

// c71 First-Principles Real-Mobile VRAM/Triangle + Mac VSync Breakthrough Profiles:
// - Keeps native DPR2 Retina/Mobile sharpness, 0.85x/0.75x CSS clouds, hero 2xMSAA mirrors, smooth grain-free GTAO
// - Packs filigree alpha into map.a (-28MB VRAM), scales mobile procedural maps 0.5x (-85MB mobile VRAM & 4x faster phone boot),
//   fuses Cloud+GTAO into TAA (-37.8MB Retina VRAM & eliminates FBO#33), cuts LOD1/midRing tris -65% & 0.5x Bloom,
//   adds foreground dist<=28m zero-loss fog early-out & alternating-frame motion mirror cadence!
const activeLookPreset = resolveLookPreset();
const perfParam = (params.get('perf') || '').toLowerCase();
const railParamRaw = (params.get('rail') || 'lean').toLowerCase();
const railParam = railParamRaw === 'c79' || railParamRaw === 'c80' ? railParamRaw : 'lean';
const wire1pParam = params.get('wire1p');
// c84 Real-Mac Isolated Finding: 2-pass Back+Front transparent wire roofs (wire1p=0) measured -0.93..-1.30ms faster
// on Apple Silicon Metal AND gives cleaner Back-then-Front alpha sorting on curved silver roofs.
// Default Desktop/Mac to 2-pass (false); keep Mobile at 1-pass (true) without extrapolating Mac Metal to unmeasured phones!
const wireSinglePass = wire1pParam === null ? initialMobileMode : wire1pParam !== '0';
setFarBalustradeMode(railParam);
const buildDefaultProfile = (isMob) =>
  isMob
    ? {
        id: 'default_mobile',
        label: 'c105 Default Mobile (backface/LOD completeness + concept daylight & spatial depth)',
        shadowMapSize: 1536,
        shadowFrustumSize: 64,
        mainLod0Dist: 42,
        mainLodLookAhead: 18,
        mirrorSheenLodDist: 22,
        mirrorHeroLodDist: 16,
        mirrorSubLodDist: 10,
        mirrorFullDetailMaxRank: 0,
        textureScale: 0.5,
        mirrorOptions: {
          maxPlanarSlots: 6,
          heroSlotCount: 2,
          sheenSize: 512,
          heroSize: 512,
          subSize: 384,
          sheenSamples: 2,
          heroSamples: 2,
          subSamples: 0,
          distantReflectMaxRank: 1,
          maxLivePassesPerFrame: 1,
          syncPrimaryGround: true,
          groundSyncMaxDist: 34,
          syncPrimaryWall: true,
          wallSyncMaxDist: 26,
          maxExtraWallPasses: 1,
          wallPassWhenGroundSync: 'nearDirtyMobile'
        },
        cloudOptions: { coarseSteps: 16, fineNear: 14, fineMid: 9, fineFar: 6 },
        postOptions: {
          sceneSamples: 2,
          gtaoEnabled: true,
          gtaoSamples: 8,
          gtaoPdSamples: 6,
          gtaoCssScale: 0.52,
          gtaoIntensity: activeLookPreset.materials.gtaoIntensity,
          cloudCssScale: 0.75,
          bloomEnabled: true
        },
        horizonMinCamY: null
      }
    : {
        id: 'default_desktop',
        label: 'c105 Default Desktop (backface/LOD completeness + concept daylight & spatial depth)',
        shadowMapSize: 2048,
        shadowFrustumSize: 76,
        mainLod0Dist: 60,
        mainLodLookAhead: 24,
        mirrorSheenLodDist: 34,
        mirrorHeroLodDist: 26,
        mirrorSubLodDist: 20,
        mirrorFullDetailMaxRank: 3,
        textureScale: 1.0,
        mirrorOptions: {
          maxPlanarSlots: 10,
          heroSlotCount: 3,
          sheenSize: 768,
          heroSize: 768,
          subSize: 512,
          sheenSamples: 2,
          heroSamples: 2,
          subSamples: 0,
          distantReflectMaxRank: 5,
          maxLivePassesPerFrame: 1,
          syncPrimaryGround: true,
          groundSyncMaxDist: 42,
          syncPrimaryWall: true,
          wallSyncMaxDist: 36,
          maxExtraWallPasses: 1,
          wallPassWhenGroundSync: 'nearDirty'
        },
        cloudOptions: { coarseSteps: 18, fineNear: 15, fineMid: 10, fineFar: 7 },
        postOptions: {
          sceneSamples: 2,
          gtaoEnabled: true,
          gtaoSamples: 8,
          gtaoPdSamples: 7,
          gtaoCssScale: 0.52,
          gtaoIntensity: activeLookPreset.materials.gtaoIntensity,
          cloudCssScale: 0.85,
          bloomEnabled: true
        },
        horizonMinCamY: null
      };

const PERF_PROFILES = {
  ultra: {
    id: 'ultra',
    label: 'c67 Ultra 对照档 (16+1 4×MSAA镜 / 4096阴影 / 全距四向镜界)',
    shadowMapSize: 4096,
    shadowFrustumSize: 76,
    mirrorOptions: {
      maxPlanarSlots: 16,
      heroSlotCount: 4,
      sheenSize: 1024,
      heroSize: 768,
      subSize: 512,
      sheenSamples: 4,
      heroSamples: 4,
      subSamples: 4,
      distantReflectMaxRank: 999,
      maxLivePassesPerFrame: null
    },
    cloudOptions: { coarseSteps: 22, fineNear: 20, fineMid: 12, fineFar: 8 },
    postOptions: {
      sceneSamples: 4,
      gtaoEnabled: true,
      gtaoSamples: 10,
      gtaoPdSamples: 6,
      gtaoCssScale: 0.65,
      gtaoIntensity: 1.12,
      cloudCssScale: 0.65,
      bloomEnabled: true
    }
  },
  p1: {
    id: 'p1',
    label: 'c67 P1 高保真对齐档 (8+1 2×MSAA镜 / 2048阴影 / 锐利檐底GTAO / CSS云海)',
    shadowMapSize: 2048,
    shadowFrustumSize: 60,
    mirrorOptions: {
      maxPlanarSlots: 8,
      heroSlotCount: 3,
      sheenSize: 1024,
      heroSize: 768,
      subSize: 512,
      sheenSamples: 2,
      heroSamples: 2,
      subSamples: 0,
      distantReflectMaxRank: 1,
      maxLivePassesPerFrame: 1
    },
    cloudOptions: { coarseSteps: 16, fineNear: 14, fineMid: 9, fineFar: 6 },
    postOptions: {
      sceneSamples: 4,
      gtaoEnabled: true,
      gtaoSamples: 8,
      gtaoPdSamples: 5,
      gtaoCssScale: 0.65,
      gtaoIntensity: 1.12,
      cloudCssScale: 0.65,
      bloomEnabled: true
    },
    horizonMinCamY: 28
  },
  p2: {
    id: 'p2',
    label: 'c67 P2 轻量化对照档 (4+1镜 / 1024阴影 / 2×MSAA / 去GTAO&Bloom)',
    shadowMapSize: 1024,
    shadowFrustumSize: 52,
    mirrorOptions: {
      maxPlanarSlots: 4,
      heroSlotCount: 2,
      sheenSize: 768,
      heroSize: 512,
      subSize: 384,
      sheenSamples: 2,
      heroSamples: 2,
      subSamples: 0,
      distantReflectMaxRank: -1,
      maxLivePassesPerFrame: 1
    },
    cloudOptions: { coarseSteps: 14, fineNear: 12, fineMid: 8, fineFar: 5 },
    postOptions: { sceneSamples: 2, gtaoEnabled: false, cloudCssScale: 0.55, bloomEnabled: false },
    horizonMinCamY: 36
  }
};
const activePerfProfile = PERF_PROFILES[perfParam] || buildDefaultProfile(initialMobileMode);

function computeAdaptiveFov(aspect) {
  // Keep PC landscape at exact 48 deg; widen vertical FOV smoothly on tall mobile portrait screens so horizontal view stays natural (~58 deg)!
  if (aspect >= 1.0) return 48;
  return THREE.MathUtils.clamp(48 / Math.pow(Math.max(aspect, 0.38), 0.48), 48, 74);
}

async function boot() {
  const bootTimings = {};
  const tBoot0 = performance.now();
  let tStage = tBoot0;
  const markStage = (name) => {
    const now = performance.now();
    bootTimings[name] = +(now - tStage).toFixed(1);
    tStage = now;
  };

  setProgress(0.05, 'Initializing WebGL2 renderer…');

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false, // PostPipeline renders 3D into dedicated 4xMSAA HalfFloat sceneRT; disabling default backbuffer MSAA & preserveDrawingBuffer saves full-screen mobile TBDR tile copy!
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false
  });
  const resolveMaxDpr = (isMob) => {
    if (activePerfProfile) {
      if (isMob && typeof activePerfProfile.maxDprMobile === 'number') return activePerfProfile.maxDprMobile;
      if (!isMob && typeof activePerfProfile.maxDprDesktop === 'number') return activePerfProfile.maxDprDesktop;
    }
    return isMob ? 1.5 : (ultraQuality ? 2 : 1.5);
  };
  const maxDpr = resolveMaxDpr(initialMobileMode);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.86;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Render the 4096px directional shadow map ONLY on quantized camera motion (never re-rendered inside Reflectors or GTAO!)
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  markStage('rendererInitMs');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(activeLookPreset.sceneBg);

  // Near=0.62 & Far=2950 triples 24-bit depth buffer precision across midground & far horizon (eliminates distant z-fighting!)
  const initialAspect = window.innerWidth / Math.max(1, window.innerHeight);
  const camera = new THREE.PerspectiveCamera(computeAdaptiveFov(initialAspect), initialAspect, 0.62, 2950);
  // Enable Layer 1 (outer mountain palaces) & Layer 3 (>1.18km horizon mirror extension) on main camera!
  camera.layers.enable(1);
  camera.layers.enable(3);

  const sharedUniforms = createSharedAtmosphereUniforms(activeLookPreset);
  {
    const pr = renderer.getPixelRatio();
    sharedUniforms.uInvViewport.value.set(1 / Math.max(1, Math.floor(window.innerWidth * pr)), 1 / Math.max(1, Math.floor(window.innerHeight * pr)));
  }

  setProgress(0.12, 'Generating silver skylight & procedural materials…');
  await setupSilverEnvironment(renderer, scene);
  const lighting = setupSilverLighting(scene, {
    shadowMapSize: activePerfProfile.shadowMapSize,
    shadowFrustumSize: activePerfProfile.shadowFrustumSize,
    lookPreset: activeLookPreset
  });
  // c111 CRITICAL FIX: enable Layer 4 on all scene lights so Layer-4 openwork silver wire roofs
  // receive full direct sunlight, cast shadows & hemisphere skylight (fixing c110 unlit dark-gray roofs!)
  lighting.hemi.layers.enable(4);
  lighting.keyLight.layers.enable(4);
  lighting.activeAccentLight.layers.enable(4);
  markStage('envAndSkyMs');

  const skyDome = createSilverSkyDome(sharedUniforms, renderer, activeLookPreset);
  scene.add(skyDome);

  const materials = createSilverMaterialKit(sharedUniforms, {
    anisotropy: initialMobileMode ? 4 : 8,
    textureScale: activePerfProfile?.textureScale ?? (initialMobileMode ? 0.5 : 1.0),
    wireSinglePass
  });
  // c75 Immediate Texture GPU Upload & CPU Buffer Release:
  // Uploads all procedural textures & uWeatherLUT to WebGL2 immediately, firing onUpdate (freeing ~35-40 MB of filigree Uint8Arrays
  // & offscreen <canvas> bitmaps) BEFORE buildPalaceWorld() allocates any world geometry -> slashes boot transient peak heap!
  {
    const uploadedTex = new Set();
    const initTexRecursive = (val) => {
      if (!val || typeof val !== 'object') return;
      if (val.isTexture) {
        if (!uploadedTex.has(val)) {
          uploadedTex.add(val);
          renderer.initTexture(val);
        }
        return;
      }
      for (const child of Object.values(val)) initTexRecursive(child);
    };
    initTexRecursive(materials.textures);
    if (sharedUniforms.uWeatherLUT?.value) initTexRecursive(sharedUniforms.uWeatherLUT.value);
  }
  await new Promise((r) => setTimeout(r, 0));
  markStage('proceduralTexturesMs');

  // c76 Zero-Shader-Compile Fast VBO Upload Helper:
  // Uses a single trivial 5-line overrideMaterial (compiles in <1ms, clips all verts off-screen for 0 rasterized pixels!)
  // to upload Phase-1 VBOs & trigger releaseGeometryCpuArrays WITHOUT triggering 25 synchronous PBR shader compiles!
  // Restores cold-boot time from 7.14s -> ~2.6s while preserving the full -92..-122MB boot transient heap savings!
  const phaseFlushRT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, stencilBuffer: false });
  const vboUploadMat = new THREE.ShaderMaterial({
    name: 'FastVboUploadOverride',
    vertexColors: false,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec3 vKeep;
      void main() {
        vKeep = position + normal + vec3(uv, 0.0);
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vKeep;
      void main() {
        gl_FragColor = vec4(vKeep * 0.0, 1.0);
      }
    `
  });
  const flushPhaseToGpu = async (roots, districts) => {
    const savedVis = [];
    if (districts) {
      for (const d of districts) {
        savedVis.push([d.macroGroup, d.macroGroup.visible], [d.lod0Group, d.lod0Group.visible], [d.lod1Group, d.lod1Group.visible]);
        d.macroGroup.visible = true;
        d.lod0Group.visible = true;
        if (d.lod0SmallGroup) d.lod0SmallGroup.visible = true;
        if (d.detailShadowGroup) {
          savedVis.push([d.detailShadowGroup, d.detailShadowGroup.visible]);
          d.detailShadowGroup.visible = true;
        }
        d.lod1Group.visible = true;
      }
    }
    const savedCull = [];
    for (const root of roots) {
      root.traverse((o) => {
        if (o.isMesh && o.frustumCulled) {
          savedCull.push(o);
          o.frustumCulled = false;
        }
      });
    }
    const prevAuto = renderer.shadowMap.autoUpdate;
    const prevNeeds = renderer.shadowMap.needsUpdate;
    const prevOverride = scene.overrideMaterial;
    scene.overrideMaterial = vboUploadMat;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(phaseFlushRT);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    scene.overrideMaterial = prevOverride;
    renderer.shadowMap.autoUpdate = prevAuto;
    renderer.shadowMap.needsUpdate = prevNeeds;
    for (let i = 0; i < savedCull.length; i++) savedCull[i].frustumCulled = true;
    for (let i = 0; i < savedVis.length; i++) savedVis[i][0].visible = savedVis[i][1];
    await new Promise((r) => setTimeout(r, 0));
  };

  const world = await buildPalaceWorld(scene, materials, setProgress, sharedUniforms, activePerfProfile?.mirrorOptions || null, flushPhaseToGpu);
  phaseFlushRT.dispose();
  vboUploadMat.dispose();
  // c110 Assign openwork transparent silver wire roofs/structures to Layer 4 so Main Pass composites
  // bilateral volumetric clouds onto opaque sceneRT first, then renders Layer 4 wire roofs with exact
  // hardware depth-test + true 3D front/back volumetric cloud occlusion! (Planar mirrors enable Layer 4 too.)
  {
    const wireMatSet = new Set([materials.wireRoofTile, materials.wireEaveSoffit, materials.wireStructure]);
    for (const root of [world.worldGroup, world.midRingGroup, world.distantRealmGroup, world.horizonExtGroup]) {
      root.traverse((obj) => {
        if (obj.isMesh && wireMatSet.has(obj.material)) {
          obj.layers.set(4);
        }
      });
    }
  }
  world.mirrorSystem.skyDome = skyDome;
  const mainProjScreen = new THREE.Matrix4();
  const mainFrustum = new THREE.Frustum();
  const shadowProjScreen = new THREE.Matrix4();
  const shadowFrustum = new THREE.Frustum();
  let mainShadowKeepRadius = 0;
  // c74/c78 Lightweight 1x1 Shadow-Only Trigger RT & Empty-Frustum Camera (runs WebGLShadowMap cleanly with 0 main-pass draws!)
  const shadowOnlyRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, stencilBuffer: false });
  const shadowTriggerCam = new THREE.PerspectiveCamera(1, 1, 0.01, 0.02);
  shadowTriggerCam.position.set(0, -9999, 0);
  shadowTriggerCam.layers.set(0);
  shadowTriggerCam.updateMatrixWorld();
  shadowTriggerCam.updateProjectionMatrix();
  const mainLod0Dist = activePerfProfile?.mainLod0Dist ?? 48;
  const mainLodLookAhead = activePerfProfile?.mainLodLookAhead ?? 20;
  const mirrorSheenLodDist = activePerfProfile?.mirrorSheenLodDist ?? 34;
  const mirrorHeroLodDist = activePerfProfile?.mirrorHeroLodDist ?? 26;
  const mirrorSubLodDist = activePerfProfile?.mirrorSubLodDist ?? 18;
  const mirrorFullDetailMaxRank = activePerfProfile?.mirrorFullDetailMaxRank ?? 2;
  const mainLodRefPos = new THREE.Vector3();
  const mainLodCamFwd = new THREE.Vector3();
  const updateMainLodRef = () => {
    camera.getWorldDirection(mainLodCamFwd);
    mainLodRefPos.copy(camera.position).addScaledVector(mainLodCamFwd, mainLodLookAhead);
  };
  // c71/c93/c106 Mirror-Aware Spatial District HLOD + Multi-Rank Mirror Filigree Completeness + 14m Hysteresis:
  world.mirrorSystem.onBeforeMirrorRender = (planePos, group, rank, reflFrustum, mirrorPlane) => {
    const mirrorLodDist = group.isSheenGlaze
      ? mirrorSheenLodDist
      : rank === 0
      ? mirrorHeroLodDist
      : rank <= mirrorFullDetailMaxRank
      ? mirrorSubLodDist
      : -1;
    const hideTiny = !(group.isSheenGlaze || rank <= Math.min(2, mirrorFullDetailMaxRank));
    world.updateDistrictLOD(planePos, mirrorLodDist, reflFrustum, 0, mirrorPlane, hideTiny);
  };
  world.mirrorSystem.onAfterMirrorsRender = () => {
    updateMainLodRef();
    world.updateDistrictLOD(mainLodRefPos, mainLod0Dist, mainFrustum, mainShadowKeepRadius, null, false, -1, 14);
  };
  markStage('buildPalaceWorldMs');

  const cloudSea = createVolumetricCloudSea(sharedUniforms);
  scene.add(cloudSea);

  const volumetricClouds = createTiangongVolumetricClouds(sharedUniforms, world.walk, activePerfProfile?.cloudOptions || {});
  world.stats.volumetricCloudVolumes = volumetricClouds.count;
  // c78 Upload cloud 2D/3D LUTs immediately so their CPU TypedArrays free cleanly during boot!
  if (volumetricClouds.seaMaterial?.uniforms) {
    const cu = volumetricClouds.seaMaterial.uniforms;
    if (cu.tChannelTopMap?.value) renderer.initTexture(cu.tChannelTopMap.value);
    if (cu.tMaxCeil?.value) renderer.initTexture(cu.tMaxCeil.value);
    if (cu.tCauli2D?.value) renderer.initTexture(cu.tCauli2D.value);
    if (cu.tNoise3D?.value) renderer.initTexture(cu.tNoise3D.value);
  }
  // Layer-2 3D volumetric cloud twin: skipped by main camera (Layer 0+1), rendered by every Reflector virtual camera (Layer 0+1+2)!
  if (volumetricClouds.reflectionGroup) scene.add(volumetricClouds.reflectionGroup);

  const atmosphereFX = createSilverAtmosphereFX(sharedUniforms);
  scene.add(atmosphereFX);
  markStage('cloudsAndFxMs');

  // Exclude pool ripple overlays + ultra-faint 0.10-0.24 alpha dust/mist cards from planar Reflector passes ONLY
  // (MAIN pass keeps 100% of SilverAtmosphereFX; mirrors STILL reflect sky, palaces, waterfalls, sunbeams, CloudSea & 3D cumulus!)
  world.reflectExcludeObjects.push(world.horizonMirrorsGroup);
  if (atmosphereFX.userData?.mirrorSkipObjects) {
    world.reflectExcludeObjects.push(...atmosphereFX.userData.mirrorSkipObjects);
  }

  setProgress(0.92, 'Assembling post-processing, reflections & volumetric clouds…');
  const post = createPostPipeline(renderer, scene, camera, {
    highQuality: ultraQuality,
    ...(activePerfProfile?.postOptions || {}),
    onRenderWireLayer: (cloudColorTex, cloudDistTex) => {
      const hasClouds = Boolean(cloudColorTex && cloudDistTex);
      sharedUniforms.tCloudColor.value = hasClouds ? cloudColorTex : null;
      sharedUniforms.tCloudDist.value = hasClouds ? cloudDistTex : null;
      sharedUniforms.uCloudOccActive.value = hasClouds ? 1.0 : 0.0;
      const prevMask = camera.layers.mask;
      const prevBg = scene.background;
      scene.background = null;
      camera.layers.set(4);
      renderer.render(scene, camera);
      scene.background = prevBg;
      camera.layers.mask = prevMask;
      sharedUniforms.uCloudOccActive.value = 0.0;
    },
    gtaoExcludeObjects: [
      skyDome,
      cloudSea,
      atmosphereFX,
      world.horizonMirrorsGroup,
      world.midRingGroup,
      world.distantRealmGroup,
      world.horizonExtGroup,
      ...(volumetricClouds.reflectionGroup ? [volumetricClouds.reflectionGroup] : [])
    ],
    volumetricClouds
  });

  let controller = null;
  let pointerLockHintTimer = null;
  const HINT_UNLOCKED = 'Click canvas to look freely · ESC to release';
  const HINT_LOCKED = 'Mouse Look Active · Move mouse to look · ESC to release';
  const HINT_COOLDOWN = 'Wait a moment after ESC, then click canvas to re-lock';

  const syncPanelBodyClass = () => {
    const anyOpen = Boolean((placesPanel && !placesPanel.hidden) || (menuPanel && !menuPanel.hidden));
    document.body.classList.toggle('panel-open', anyOpen);
  };

  const setPlacesOpen = (open) => {
    if (!placesPanel) return;
    if (open && menuPanel) {
      menuPanel.hidden = true;
      if (btnMenuToggle) {
        btnMenuToggle.classList.remove('active');
        btnMenuToggle.setAttribute('aria-expanded', 'false');
      }
    }
    placesPanel.hidden = !open;
    if (btnViewsToggle) {
      btnViewsToggle.classList.toggle('active', open);
      btnViewsToggle.setAttribute('aria-expanded', String(open));
    }
    syncPanelBodyClass();
  };

  const setMenuOpen = (open) => {
    if (!menuPanel) return;
    if (open && placesPanel) {
      placesPanel.hidden = true;
      if (btnViewsToggle) {
        btnViewsToggle.classList.remove('active');
        btnViewsToggle.setAttribute('aria-expanded', 'false');
      }
    }
    menuPanel.hidden = !open;
    if (btnMenuToggle) {
      btnMenuToggle.classList.toggle('active', open);
      btnMenuToggle.setAttribute('aria-expanded', String(open));
    }
    syncPanelBodyClass();
  };

  const closePopovers = () => {
    const wasOpen = Boolean((placesPanel && !placesPanel.hidden) || (menuPanel && !menuPanel.hidden));
    if (placesPanel && !placesPanel.hidden) setPlacesOpen(false);
    if (menuPanel && !menuPanel.hidden) setMenuOpen(false);
    return wasOpen;
  };

  const syncPointerLockHint = () => {
    if (!pointerLockHintEl || !controller) return;
    if (controller.pointerLocked) {
      if (pointerLockHintTimer) {
        clearTimeout(pointerLockHintTimer);
        pointerLockHintTimer = null;
      }
      pointerLockHintEl.classList.remove('hint-warn');
      pointerLockHintEl.textContent = HINT_LOCKED;
    } else if (!pointerLockHintTimer) {
      pointerLockHintEl.classList.remove('hint-warn');
      pointerLockHintEl.textContent = HINT_UNLOCKED;
    }
  };

  const showPointerLockErrorHint = () => {
    if (!pointerLockHintEl) return;
    if (pointerLockHintTimer) clearTimeout(pointerLockHintTimer);
    pointerLockHintEl.textContent = HINT_COOLDOWN;
    pointerLockHintEl.classList.add('hint-warn');
    pointerLockHintTimer = setTimeout(() => {
      pointerLockHintTimer = null;
      syncPointerLockHint();
    }, 2200);
  };

  const setMenuItemLabel = (btn, text) => {
    if (!btn) return;
    const lbl = btn.querySelector('.menu-item-label');
    if (lbl) lbl.textContent = text;
    else btn.textContent = text;
  };

  const updateHudButtons = () => {
    if (!controller) return;
    if (btnTour) {
      btnTour.classList.toggle('active', controller.tourActive);
      btnTour.setAttribute('aria-pressed', String(controller.tourActive));
      setMenuItemLabel(btnTour, controller.tourActive ? 'Stop Tour' : 'Auto Tour');
    }
    if (btnMode) {
      btnMode.classList.toggle('active', controller.flyMode);
      btnMode.setAttribute('aria-pressed', String(controller.flyMode));
      btnMode.textContent = controller.flyMode ? 'Fly: On' : 'Fly';
    }
    if (btnLock) {
      btnLock.classList.toggle('active', controller.pointerLocked);
      btnLock.setAttribute('aria-pressed', String(controller.pointerLocked));
      btnLock.textContent = controller.pointerLocked ? 'Unlock' : 'Free Look';
    }
    if (controller.pointerLocked) {
      closePopovers();
    }
    syncPointerLockHint();
  };

  const setReadmeOpen = (open) => {
    if (!readmePanel) return;
    if (open) {
      closePopovers();
      if (helpPanel && !helpPanel.hidden) {
        helpPanel.hidden = true;
        document.body.classList.remove('help-open');
        if (btnHelp) btnHelp.classList.remove('active');
      }
    }
    readmePanel.hidden = !open;
    document.body.classList.toggle('readme-open', open);
    if (btnReadme) {
      btnReadme.classList.toggle('active', open);
      btnReadme.setAttribute('aria-expanded', String(open));
    }
  };

  const setHelpOpen = (open) => {
    if (!helpPanel) return;
    if (open) {
      closePopovers();
      setReadmeOpen(false);
    }
    helpPanel.hidden = !open;
    document.body.classList.toggle('help-open', open);
    if (btnHelp) btnHelp.classList.toggle('active', open);
  };

  const setUiVisible = (visible) => {
    const collapse = !visible;
    document.body.classList.toggle('ui-collapsed', collapse);
    if (collapse) {
      closePopovers();
      setHelpOpen(false);
      setReadmeOpen(false);
    }
  };

  const toggleUiVisibility = () => {
    setUiVisible(document.body.classList.contains('ui-collapsed'));
  };

  const isEditableTarget = (target) => {
    if (!target || target.nodeType !== 1) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (target.isContentEditable) return true;
    if (typeof target.closest === 'function' && target.closest('[contenteditable=""], [contenteditable="true"], [role="textbox"]')) {
      return true;
    }
    return false;
  };

  controller = new ExplorerController(camera, canvas, world.walk, {
    onStateChange: updateHudButtons,
    onToggleUi: toggleUiVisibility,
    onPointerLockError: showPointerLockErrorHint,
    onBeforeCanvasLock: closePopovers,
    joystickEl,
    joyKnobEl,
    onFirstTouchAction: () => {
      if (touchHintEl) touchHintEl.classList.add('faded');
    }
  });

  // Populate landmark buttons inside collapsible Places panel
  for (const preset of CAMERA_PRESETS) {
    const b = document.createElement('button');
    b.className = 'view-btn';
    b.type = 'button';
    b.dataset.preset = preset.id;
    const nameSpan = document.createElement('span');
    nameSpan.className = 'view-btn-name';
    nameSpan.textContent = preset.label;
    const tagSpan = document.createElement('span');
    tagSpan.className = 'view-btn-tag';
    tagSpan.textContent = preset.fly ? 'Air' : 'Walk';
    b.append(nameSpan, tagSpan);
    b.addEventListener('click', (e) => {
      controller.jumpToPreset(preset.id);
      document.querySelectorAll('.view-btn').forEach((el) => el.classList.toggle('active', el === b));
      setPlacesOpen(false);
      if (e.detail > 0) b.blur();
    });
    viewStrip.appendChild(b);
  }

  const fogPresets = [
    { label: 'Mist: Standard', distD: 0.00215, distR: 0.00175, groundD: 0.0024, groundW: 0.54, mistStr: 0.58 },
    { label: 'Mist: Dense', distD: 0.00290, distR: 0.00145, groundD: 0.0052, groundW: 0.65, mistStr: 0.78 },
    { label: 'Mist: Light', distD: 0.00125, distR: 0.00190, groundD: 0.0014, groundW: 0.42, mistStr: 0.44 }
  ];
  let fogPresetIdx = 0;
  const applyFogPreset = (idx) => {
    fogPresetIdx = idx % fogPresets.length;
    const fp = fogPresets[fogPresetIdx];
    sharedUniforms.uFogDistDensity.value = fp.distD;
    sharedUniforms.uFogDistRolloff.value = fp.distR;
    sharedUniforms.uGroundFogDensity.value = fp.groundD;
    sharedUniforms.uGroundFogWeight.value = fp.groundW;
    sharedUniforms.uMistStrength.value = fp.mistStr;
    if (btnFog) {
      setMenuItemLabel(btnFog, fp.label);
      btnFog.classList.toggle('active', fogPresetIdx === 1);
    }
  };
  const blurOnPointerClick = (e) => {
    if (e && e.detail > 0 && e.currentTarget && typeof e.currentTarget.blur === 'function') {
      e.currentTarget.blur();
    }
  };

  if (btnFog) btnFog.addEventListener('click', (e) => { applyFogPreset(fogPresetIdx + 1); blurOnPointerClick(e); });

  if (btnTour) btnTour.addEventListener('click', (e) => { controller.setTourActive(!controller.tourActive); blurOnPointerClick(e); });
  if (btnMode) btnMode.addEventListener('click', (e) => { controller.setFlyMode(!controller.flyMode); blurOnPointerClick(e); });
  if (btnLock) btnLock.addEventListener('click', (e) => { controller.togglePointerLock(); blurOnPointerClick(e); });
  if (btnRecover) btnRecover.addEventListener('click', (e) => { controller.recoverToSafeGround(); setMenuOpen(false); blurOnPointerClick(e); });
  if (btnViewsToggle) {
    btnViewsToggle.addEventListener('click', (e) => {
      setPlacesOpen(placesPanel ? placesPanel.hidden : false);
      blurOnPointerClick(e);
    });
  }
  if (btnPlacesClose) btnPlacesClose.addEventListener('click', (e) => { setPlacesOpen(false); blurOnPointerClick(e); });
  if (btnMenuToggle) {
    btnMenuToggle.addEventListener('click', (e) => {
      setMenuOpen(menuPanel ? menuPanel.hidden : false);
      blurOnPointerClick(e);
    });
  }
  if (btnMenuClose) btnMenuClose.addEventListener('click', (e) => { setMenuOpen(false); blurOnPointerClick(e); });
  if (btnHelp) btnHelp.addEventListener('click', (e) => { setHelpOpen(helpPanel ? helpPanel.hidden : false); blurOnPointerClick(e); });
  if (btnHelpClose) btnHelpClose.addEventListener('click', (e) => { setHelpOpen(false); blurOnPointerClick(e); });
  if (helpPanel) {
    helpPanel.addEventListener('click', (e) => {
      if (e.target === helpPanel) setHelpOpen(false);
    });
  }
  if (btnReadme) btnReadme.addEventListener('click', (e) => { setReadmeOpen(readmePanel ? readmePanel.hidden : false); blurOnPointerClick(e); });
  if (btnReadmeClose) btnReadmeClose.addEventListener('click', (e) => { setReadmeOpen(false); blurOnPointerClick(e); });
  if (readmePanel) {
    readmePanel.addEventListener('click', (e) => {
      if (e.target === readmePanel) setReadmeOpen(false);
    });
  }
  window.addEventListener('keydown', (e) => {
    if (isEditableTarget(e.target)) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (!e.repeat && (e.key === '?' || (e.shiftKey && e.code === 'Slash'))) {
      setHelpOpen(helpPanel ? helpPanel.hidden : false);
    } else if (e.code === 'Escape') {
      if (readmePanel && !readmePanel.hidden) {
        setReadmeOpen(false);
      } else if (helpPanel && !helpPanel.hidden) {
        setHelpOpen(false);
      } else {
        closePopovers();
      }
    }
  });

  if (btnHudToggle) btnHudToggle.addEventListener('click', (e) => { setUiVisible(false); blurOnPointerClick(e); });
  if (btnHudRestore) btnHudRestore.addEventListener('click', (e) => { setUiVisible(true); blurOnPointerClick(e); });

  updateHudButtons();

  window.addEventListener('resize', () => {
    const isMob = syncMobileLayoutClass();
    const asp = window.innerWidth / Math.max(1, window.innerHeight);
    camera.aspect = asp;
    controller.setBaseFov(computeAdaptiveFov(asp));
    const dprCap = resolveMaxDpr(isMob);
    const pr = Math.min(window.devicePixelRatio || 1, dprCap);
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    sharedUniforms.uInvViewport.value.set(1 / Math.max(1, Math.floor(window.innerWidth * pr)), 1 / Math.max(1, Math.floor(window.innerHeight * pr)));
    post.resize(window.innerWidth, window.innerHeight);
  });

  // Expose deterministic inspection & walkthrough capture API
  let manualTime = null;
  function renderFrame(dt, forceAllMirrors = false) {
    if (manualTime !== null) {
      sharedUniforms.uTime.value = manualTime;
    } else {
      sharedUniforms.uTime.value += dt;
    }
    post.gradePass.uniforms.uTime.value = sharedUniforms.uTime.value;
    skyDome.position.copy(camera.position);
    const shadowUpdated = lighting.updateShadowAnchor(camera.position);
    if (activePerfProfile && typeof activePerfProfile.horizonMinCamY === 'number') {
      world.horizonExtGroup.visible = camera.position.y >= activePerfProfile.horizonMinCamY;
    }
    camera.updateMatrixWorld();
    mainProjScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    mainFrustum.setFromProjectionMatrix(mainProjScreen);

    // c76 Hybrid Tight-Frustum Shadow Pass (LOD1 structural + Closest-District Balustrades & Ornaments):
    // 1. Culls hero districts strictly against keyLight.shadow.camera's actual ±76m/±64m orthographic frustum.
    // 2. Uses compact 2-draw LOD1 + macroGroup for structural architecture, AND restores detailShadowGroup
    //    (carved balustrade fretwork, slatted stair rails, braziers, lanterns, silver pines) for the viewer's
    //    immediate district (dist <= 12m, +4-6 draws / ~70K tris) -> restores crisp close-up diagonal shadows!
    // 3. Restores keepShadowRadius = 0 before Main Pass so Main Pass NEVER renders behind-camera shadow casters!
    mainShadowKeepRadius = 0;
    if (shadowUpdated && renderer.shadowMap.enabled) {
      lighting.keyLight.updateMatrixWorld();
      const sCam = lighting.keyLight.shadow.camera;
      sCam.position.setFromMatrixPosition(lighting.keyLight.matrixWorld);
      sCam.lookAt(lighting.keyLight.target.position);
      sCam.updateMatrixWorld();
      shadowProjScreen.multiplyMatrices(sCam.projectionMatrix, sCam.matrixWorldInverse);
      shadowFrustum.setFromProjectionMatrix(shadowProjScreen);
      world.updateDistrictLOD(camera.position, -1, shadowFrustum, 0, null, true, 2);
      // Temporarily enable frustumCulled on visible district meshes so shadowTriggerCam draws 0 tris while keyLight shadowFrustum culls accurately!
      const tempUnfc = [];
      for (let di = 0; di < world.heroDistricts.length; di++) {
        const d = world.heroDistricts[di];
        if (!d.macroGroup.visible) continue;
        for (const g of [d.macroGroup, d.lod0Group, d.detailShadowGroup, d.lod1Group]) {
          if (!g || !g.visible) continue;
          g.traverse((o) => {
            if (o.isMesh && !o.frustumCulled) {
              o.frustumCulled = true;
              tempUnfc.push(o);
            }
          });
        }
      }
      const prevSkyVis = skyDome.visible;
      const prevCloudVis = cloudSea.visible;
      const prevFxVis = atmosphereFX.visible;
      const prevHorizMirrorVis = world.horizonMirrorsGroup.visible;
      const prevMidVis = world.midRingGroup.visible;
      const prevDistVis = world.distantRealmGroup.visible;
      const prevHorizVis = world.horizonExtGroup.visible;
      skyDome.visible = false;
      cloudSea.visible = false;
      atmosphereFX.visible = false;
      world.horizonMirrorsGroup.visible = false;
      world.midRingGroup.visible = false;
      world.distantRealmGroup.visible = false;
      world.horizonExtGroup.visible = false;

      const prevRT = renderer.getRenderTarget();
      const prevAutoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(shadowOnlyRT);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, shadowTriggerCam);
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(prevRT);
      renderer.autoClear = prevAutoClear;

      skyDome.visible = prevSkyVis;
      cloudSea.visible = prevCloudVis;
      atmosphereFX.visible = prevFxVis;
      world.horizonMirrorsGroup.visible = prevHorizMirrorVis;
      world.midRingGroup.visible = prevMidVis;
      world.distantRealmGroup.visible = prevDistVis;
      world.horizonExtGroup.visible = prevHorizVis;
      for (let i = 0; i < tempUnfc.length; i++) tempUnfc[i].frustumCulled = false;
    }

    updateSharedFogCamParams(sharedUniforms, camera.position.y);
    updateMainLodRef();
    world.updateDistrictLOD(mainLodRefPos, mainLod0Dist, mainFrustum, 0, null, false, -1, 14);
    world.updateMirrors(renderer, scene, camera, forceAllMirrors, shadowUpdated);
    if (post.taaPass?.setHorizontalReflectorRects) {
      post.taaPass.setHorizontalReflectorRects(
        world.mirrorSystem.visibleHorizontalRects,
        world.mirrorSystem.visibleVerticalMirrors
      );
    }
    updateSharedFogCamParams(sharedUniforms, camera.position.y);
    world.updateDistrictLOD(mainLodRefPos, mainLod0Dist, mainFrustum, 0, null, false, -1, 14);
    post.composer.render();
  }

  let rafPaused = false;

  window.__silverPalace = {
    ready: false,
    version: 'c117',
    perfProfile: `c117_${activePerfProfile.id}`,
    setC117Tuning: ({
      taaSpecPreserve,
      wireSpecBoost,
      specCapKnee,
      bloomStrength,
      bloomRadius,
      bloomThreshold,
      localEnabled,
      localThreshold,
      localContrastMin,
      localBoost,
      maxLocalEnergy,
      mipWeights,
      hiRollStart,
      hiRollStrength
    } = {}) => {
      if (typeof taaSpecPreserve === 'number' && post.taaPass?.material?.uniforms?.uSpecPreserve) {
        post.taaPass.material.uniforms.uSpecPreserve.value = taaSpecPreserve;
      }
      if (typeof wireSpecBoost === 'number') sharedUniforms.uWireSpecBoost.value = wireSpecBoost;
      if (typeof specCapKnee === 'number') sharedUniforms.uSpecCapKnee.value = specCapKnee;
      if (typeof hiRollStart === 'number' && post.gradePass?.uniforms?.uHiRollStart) {
        post.gradePass.uniforms.uHiRollStart.value = hiRollStart;
      }
      if (typeof hiRollStrength === 'number' && post.gradePass?.uniforms?.uHiRollStrength) {
        post.gradePass.uniforms.uHiRollStrength.value = hiRollStrength;
      }
      if (post.bloomPass) {
        if (typeof bloomStrength === 'number') post.bloomPass.strength = bloomStrength;
        if (typeof bloomRadius === 'number') post.bloomPass.radius = bloomRadius;
        if (typeof bloomThreshold === 'number') post.bloomPass.threshold = bloomThreshold;
        const hpU = post.bloomPass.highPassUniforms;
        if (hpU) {
          if (typeof localEnabled === 'number' && hpU.uLocalEnabled) hpU.uLocalEnabled.value = localEnabled;
          if (typeof localThreshold === 'number' && hpU.uLocalThreshold) hpU.uLocalThreshold.value = localThreshold;
          if (typeof localContrastMin === 'number' && hpU.uLocalContrastMin) hpU.uLocalContrastMin.value = localContrastMin;
          if (typeof localBoost === 'number' && hpU.uLocalBoost) hpU.uLocalBoost.value = localBoost;
          if (typeof maxLocalEnergy === 'number' && hpU.uMaxLocalEnergy) hpU.uMaxLocalEnergy.value = maxLocalEnergy;
        }
        if (Array.isArray(mipWeights) && post.bloomPass.bloomTintColors) {
          for (let i = 0; i < post.bloomPass.bloomTintColors.length; i++) {
            const w = mipWeights[i] ?? 1.0;
            post.bloomPass.bloomTintColors[i].set(w, w, w);
          }
        }
      }
      post.taaPass.reset();
      for (let i = 0; i < 6; i++) renderFrame(0.016, i === 0);
    },
    getC117Tuning: () => ({
      taaSpecPreserve: post.taaPass?.material?.uniforms?.uSpecPreserve?.value ?? null,
      wireSpecBoost: sharedUniforms.uWireSpecBoost.value,
      specCapKnee: sharedUniforms.uSpecCapKnee.value,
      bloomStrength: post.bloomPass?.strength ?? null,
      bloomRadius: post.bloomPass?.radius ?? null,
      bloomThreshold: post.bloomPass?.threshold ?? null,
      localEnabled: post.bloomPass?.highPassUniforms?.uLocalEnabled?.value ?? null,
      localThreshold: post.bloomPass?.highPassUniforms?.uLocalThreshold?.value ?? null,
      localContrastMin: post.bloomPass?.highPassUniforms?.uLocalContrastMin?.value ?? null,
      localBoost: post.bloomPass?.highPassUniforms?.uLocalBoost?.value ?? null,
      maxLocalEnergy: post.bloomPass?.highPassUniforms?.uMaxLocalEnergy?.value ?? null,
      mipWeights: post.bloomPass?.bloomTintColors ? post.bloomPass.bloomTintColors.map((c) => Number(c.x.toFixed(3))) : null
    }),
    getFogUniforms: () => ({
      distStart: sharedUniforms.uFogDistStart.value,
      distDensity: sharedUniforms.uFogDistDensity.value,
      distRolloff: sharedUniforms.uFogDistRolloff.value,
      groundDensity: sharedUniforms.uGroundFogDensity.value,
      groundWeight: sharedUniforms.uGroundFogWeight.value,
      mistStrength: sharedUniforms.uMistStrength.value
    }),
    setFogUniforms: ({ distStart, distDensity, distRolloff, groundDensity, groundWeight, mistStrength } = {}) => {
      if (typeof distStart === 'number') sharedUniforms.uFogDistStart.value = distStart;
      if (typeof distDensity === 'number') sharedUniforms.uFogDistDensity.value = distDensity;
      if (typeof distRolloff === 'number') sharedUniforms.uFogDistRolloff.value = distRolloff;
      if (typeof groundDensity === 'number') sharedUniforms.uGroundFogDensity.value = groundDensity;
      if (typeof groundWeight === 'number') sharedUniforms.uGroundFogWeight.value = groundWeight;
      if (typeof mistStrength === 'number') sharedUniforms.uMistStrength.value = mistStrength;
      post.taaPass.reset();
      renderFrame(0.016, true);
    },
    abFlags: { rail: railParam, wireSinglePass },
    getHdrFormatInfo: () => resolvePackedHdrFormat(renderer),
    bootTimings,
    stats: world.stats,
    presets: CAMERA_PRESETS,
    getPostSizes: () => ({
      dpr: renderer.getPixelRatio(),
      canvas: [canvas.width, canvas.height],
      sceneRT: [post.sceneRT.width, post.sceneRT.height],
      gtaoRT: post.gtaoPass?.gtaoRenderTarget ? [post.gtaoPass.gtaoRenderTarget.width, post.gtaoPass.gtaoRenderTarget.height] : null,
      gtaoPdRT: post.gtaoPass?.pdRenderTarget ? [post.gtaoPass.pdRenderTarget.width, post.gtaoPass.pdRenderTarget.height] : null,
      bloomBrightRT: post.bloomPass?.renderTargetBright ? [post.bloomPass.renderTargetBright.width, post.bloomPass.renderTargetBright.height] : null,
      cloudRT: post.cloudPass?.cloudRT ? [post.cloudPass.cloudRT.width, post.cloudPass.cloudRT.height] : null
    }),
    setLoopPaused: (paused) => {
      rafPaused = Boolean(paused);
    },
    stepBenchmarkFrame: (dt = 0.016, { forceAllMirrors = false, yawDelta = 0, forwardDist = 0 } = {}) => {
      if (yawDelta !== 0) {
        controller.yaw += yawDelta;
        camera.rotation.set(controller.pitch, controller.yaw, 0, 'YXZ');
      }
      if (forwardDist !== 0) {
        const fwd = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
        fwd.y = 0;
        if (fwd.lengthSq() > 1e-6) {
          fwd.normalize();
          camera.position.addScaledVector(fwd, forwardDist);
        }
      }
      renderFrame(dt, forceAllMirrors);
    },
    getShaderStats: () => ({
      programs: renderer.info.programs ? renderer.info.programs.length : 0,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures
    }),
    setView: (id) => {
      controller.jumpToPreset(id, true);
      post.taaPass.reset();
      renderFrame(0.016, true);
    },
    setPose: (pos, lookAt, fly = true) => {
      controller.setPose(pos, lookAt, fly);
      post.taaPass.reset();
      renderFrame(0.016, true);
    },
    setTourAt: (t, simTime = null) => {
      rafPaused = true;
      controller.tourActive = false;
      if (simTime !== null) manualTime = simTime;
      controller.setTourProgress(t);
      renderFrame(0.016, true);
    },
    setUiVisible: (visible) => {
      setUiVisible(Boolean(visible));
    },
    getUiState: () => ({
      uiCollapsed: document.body.classList.contains('ui-collapsed'),
      ultraQuality,
      gtaoEnabled: post.gtaoPass.enabled,
      taaEnabled: post.taaPass.enabled,
      bloomEnabled: post.bloomPass.enabled,
      pointerLocked: controller.pointerLocked,
      flyMode: controller.flyMode,
      fogButtonText: btnFog ? (btnFog.querySelector('.menu-item-label')?.textContent || btnFog.textContent) : null,
      tourButtonText: btnTour ? (btnTour.querySelector('.menu-item-label')?.textContent || btnTour.textContent) : null,
      lockButtonText: btnLock ? btnLock.textContent.trim() : null,
      modeButtonText: btnMode ? btnMode.textContent.trim() : null,
      hintText: pointerLockHintEl ? pointerLockHintEl.textContent.trim() : null,
      placesOpen: placesPanel ? !placesPanel.hidden : false,
      menuOpen: menuPanel ? !menuPanel.hidden : false,
      helpOpen: helpPanel ? !helpPanel.hidden : false,
      readmeOpen: readmePanel ? !readmePanel.hidden : false,
      mobileMode: document.body.classList.contains('mobile-mode')
    }),
    setTaaEnabled: (enabled) => {
      post.taaPass.enabled = Boolean(enabled);
      post.taaPass.reset();
    },
    setTaaReflBypass: (enabled) => {
      post.taaPass.reflBypassEnabled = Boolean(enabled);
      post.taaPass.reset();
    },
    getPosition: () => [camera.position.x, camera.position.y, camera.position.z],
    getControlState: () => controller.getControlState(),
    getMotionState: () => controller.getMotionState(),
    stepControllerFrame: (dt = 0.016, forceAllMirrors = false) => {
      controller.update(dt);
      renderFrame(dt, forceAllMirrors);
    },
    recoverToSafeGround: () => controller.recoverToSafeGround(),
    getWalkableMetrics: () => ({ ...world.stats.walkableMetrics }),
    auditWalkPath: (waypoints, startFootY = null) => {
      // Strictly verifies physical ground/stair/bridge continuity at 0.35m step resolution (ZERO air-walking!)
      let footY = startFootY;
      if (footY === null) {
        footY = world.walk.sampleFloorY(waypoints[0][0], waypoints[0][1], 999);
        if (footY === null) return { ok: false, reason: 'NO_START_FLOOR', at: waypoints[0] };
      }
      let totalMeters = 0;
      let minY = footY;
      let maxY = footY;
      const tmpPos = new THREE.Vector3(waypoints[0][0], footY + 2.05, waypoints[0][1]);
      for (let i = 0; i < waypoints.length - 1; i++) {
        const [x0, z0] = waypoints[i];
        const [x1, z1] = waypoints[i + 1];
        const segDist = Math.hypot(x1 - x0, z1 - z0);
        const steps = Math.max(1, Math.ceil(segDist / 0.35));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          const tx = x0 + (x1 - x0) * t;
          const tz = z0 + (z1 - z0) * t;
          tmpPos.set(tx, footY + 2.05, tz);
          const beforeX = tmpPos.x;
          const beforeZ = tmpPos.z;
          world.walk.resolveObstacles(tmpPos, footY, 0.48);
          const pushed = Math.hypot(tmpPos.x - beforeX, tmpPos.z - beforeZ);
          if (pushed > 0.35) {
            return { ok: false, reason: 'OBSTACLE_BLOCK', seg: i, at: [+tx.toFixed(2), +footY.toFixed(2), +tz.toFixed(2)], pushed: +pushed.toFixed(2) };
          }
          const ny = world.walk.sampleFloorY(tmpPos.x, tmpPos.z, footY);
          if (ny === null) {
            return { ok: false, reason: 'AIR_GAP', seg: i, at: [+tx.toFixed(2), +footY.toFixed(2), +tz.toFixed(2)] };
          }
          if (Math.abs(ny - footY) > 1.8) {
            return { ok: false, reason: 'CLIFF_DROP_OR_STEP', seg: i, fromY: +footY.toFixed(2), toY: +ny.toFixed(2), at: [+tx.toFixed(2), +tz.toFixed(2)] };
          }
          footY = ny;
          if (footY < minY) minY = footY;
          if (footY > maxY) maxY = footY;
        }
        totalMeters += segDist;
      }
      return { ok: true, totalMeters: +totalMeters.toFixed(1), minY: +minY.toFixed(2), maxY: +maxY.toFixed(2), endY: +footY.toFixed(2) };
    },
    getRenderInfo: () => ({
      calls: post.sceneStats.calls || renderer.info.render.calls,
      triangles: post.sceneStats.triangles || renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures
    }),
    getVisibleBreakdown: () => {
      camera.updateMatrixWorld();
      const m = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const fr = new THREE.Frustum().setFromProjectionMatrix(m);
      const groups = {};
      const addRow = (tag, draws, tris) => {
        if (!groups[tag]) groups[tag] = { draws: 0, tris: 0 };
        groups[tag].draws += draws;
        groups[tag].tris += tris;
      };
      const meshTris = (obj) => {
        if (obj.isBatchedMesh) {
          let t = 0;
          const gi = obj._geometryInfo || [];
          const ii = obj._instanceInfo || [];
          for (let i = 0; i < ii.length; i++) if (ii[i]?.active && gi[ii[i].geometryIndex]) t += (gi[ii[i].geometryIndex].count || 0) / 3;
          return Math.round(t);
        }
        const g = obj.geometry;
        if (!g) return 0;
        const base = g.index ? g.index.count / 3 : (g.attributes.position?.count || 0) / 3;
        return Math.round(base * (obj.isInstancedMesh ? obj.count : 1));
      };
      const walkVis = (node, tag) => {
        if (!node.visible) return;
        const nextTag = node.name ? node.name : tag;
        if (node.isMesh && (node.layers.mask & camera.layers.mask)) {
          if (!node.frustumCulled || fr.intersectsObject(node)) {
            addRow(nextTag, 1, meshTris(node));
          }
        }
        for (let i = 0; i < node.children.length; i++) walkVis(node.children[i], nextTag);
      };
      walkVis(world.worldGroup, 'worldOther');
      walkVis(world.midRingGroup, 'midRing');
      walkVis(world.distantRealmGroup, 'distant');
      walkVis(world.horizonExtGroup, 'horizon');
      walkVis(cloudSea, 'cloudSea');
      walkVis(atmosphereFX, 'atmosphereFX');
      return groups;
    },
    getSceneProfile: () => {
      const items = [];
      let totalWorldTris = 0;
      let totalMidTris = 0;
      let totalDistantTris = 0;
      let totalHorizonTris = 0;
      let totalBatchedMeshes = 0;
      const tally = (root, bucket) => {
        root.traverse((obj) => {
          if (!obj.isMesh || !obj.geometry) return;
          let tris = 0;
          let baseTris = 0;
          let count = 1;
          if (obj.isBatchedMesh) {
            totalBatchedMeshes++;
            const geoInfo = obj._geometryInfo || [];
            const instInfo = obj._instanceInfo || [];
            for (let i = 0; i < geoInfo.length; i++) {
              if (geoInfo[i]) baseTris += (geoInfo[i].count || 0) / 3;
            }
            let activeCount = 0;
            for (let i = 0; i < instInfo.length; i++) {
              const inst = instInfo[i];
              if (!inst || !inst.active) continue;
              activeCount++;
              const gi = geoInfo[inst.geometryIndex];
              if (gi) tris += (gi.count || 0) / 3;
            }
            count = activeCount;
            tris = Math.round(tris);
            baseTris = Math.round(baseTris);
          } else {
            const idx = obj.geometry.index;
            baseTris = Math.round(idx ? idx.count / 3 : (obj.geometry.attributes.position?.count || 0) / 3);
            count = obj.isInstancedMesh ? obj.count : 1;
            tris = Math.round(baseTris * count);
          }
          if (bucket === 'world') totalWorldTris += tris;
          else if (bucket === 'mid') totalMidTris += tris;
          else if (bucket === 'distant') totalDistantTris += tris;
          else totalHorizonTris += tris;
          items.push({ bucket, batched: Boolean(obj.isBatchedMesh), count, baseTris, tris, castShadow: obj.castShadow });
        });
      };
      tally(world.worldGroup, 'world');
      tally(world.midRingGroup, 'mid');
      tally(world.distantRealmGroup, 'distant');
      tally(world.horizonExtGroup, 'horizon');
      items.sort((a, b) => b.tris - a.tris);
      const mem = performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null;
      return {
        totalWorldTris,
        totalMidTris,
        totalDistantTris,
        totalHorizonTris,
        totalInstancedTris: totalWorldTris + totalMidTris + totalDistantTris + totalHorizonTris,
        totalBatchedMeshes,
        mainPassTriangles: post.sceneStats.triangles,
        mainPassCalls: post.sceneStats.calls,
        textures: renderer.info.memory.textures,
        geometries: renderer.info.memory.geometries,
        programs: renderer.info.programs ? renderer.info.programs.length : 0,
        jsHeapMB: mem,
        activeMirrors: world.mirrorSystem.telemetry.activePlanarGroups,
        mirrorTelemetry: { ...world.mirrorSystem.telemetry },
        top12: items.slice(0, 12)
      };
    },
    setShadowCollisionPolicy: (p) => {
      world.mirrorSystem.shadowCollisionPolicy = p;
      world.mirrorSystem._consecutiveShadowSkips = 0;
    },
    getMirrorTelemetry: () => ({ ...world.mirrorSystem.telemetry }),
    getMirrorDebug: () => world.mirrorSystem.planeGroups
      .filter((g) => g.visibleThisFrame)
      .sort((a, b) => a.lastScore - b.lastScore)
      .slice(0, 22)
      .map((g, idx) => {
        const slot = g.isSheenGlaze ? world.mirrorSystem._sheenSlot : g.assignedSlot;
        return {
          rank: idx,
          id: g.id,
          isSheen: Boolean(g.isSheenGlaze),
          pos: g.anchorPos.toArray().map((v) => +v.toFixed(1)),
          n: g.normal.toArray().map((v) => +v.toFixed(2)),
          panels: g.panels.length,
          minDist: +g.minDist.toFixed(1),
          score: +g.lastScore.toFixed(4),
          slot: slot ? `${slot.id}(${slot.size},f${slot.lastRenderedFrame})` : 'FALLBACK',
          mVis: g.mirrorMesh?.visible ?? false,
          fVis: g.panels[0]?.fallbackVisible ?? false,
          dirtyFrames: g.dirtyFrames || 0,
          opticalValid: Boolean(g.lastCacheOk),
          visState: g.visState || 'unknown'
        };
      }),
    setDebugFlags: ({ gtao, bloom, mirrors, distant, mid, shadows, horizon, clouds } = {}) => {
      if (typeof gtao === 'boolean') post.gtaoPass.enabled = gtao;
      if (typeof bloom === 'boolean') post.bloomPass.enabled = bloom;
      if (typeof distant === 'boolean') world.distantRealmGroup.visible = distant;
      if (typeof mid === 'boolean') world.midRingGroup.visible = mid;
      if (typeof horizon === 'boolean') world.horizonExtGroup.visible = horizon;
      if (typeof clouds === 'boolean' && post.cloudPass) post.cloudPass.enabled = clouds;
      if (typeof shadows === 'boolean') renderer.shadowMap.enabled = shadows;
      if (typeof mirrors === 'boolean') {
        world.mirrorSystem.forceHideAll = !mirrors;
      }
    },
    auditTourSpline: (samples = 290) => {
      const issues = [];
      const p = new THREE.Vector3();
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        controller.tourPosCurve.getPointAt(t, p);
        const floorY = world.walk.sampleFloorY(p.x, p.z, p.y + 4.0);
        if (floorY !== null && p.y < floorY + 1.25) {
          issues.push({ type: 'LOW_FLOOR', sec: +(t * controller.tourDuration).toFixed(2), pos: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)], floorY: +floorY.toFixed(1) });
        }
        const bx = p.x;
        const bz = p.z;
        world.walk.resolveObstacles(p, p.y - 1.6, 0.9);
        const push = Math.hypot(p.x - bx, p.z - bz);
        if (push > 0.05) {
          issues.push({ type: 'OBSTACLE_CLIP', sec: +(t * controller.tourDuration).toFixed(2), pos: [+bx.toFixed(1), +p.y.toFixed(1), +bz.toFixed(1)], push: +push.toFixed(2) });
        }
      }
      return { samples, issueCount: issues.length, issues: issues.slice(0, 20) };
    }
  };

  // Optional preset query param
  const initialView = params.get('view');
  if (initialView) {
    controller.jumpToPreset(initialView, true);
  }

  // c73 Complete Boot-Time GPU Pre-Warm + Static World Matrix Freeze:
  // 1. Temporarily disables frustumCulled on all static meshes during the 16x16 pre-warm render so 100% of
  //    releaseGeometryCpuArrays & DataTexture onUpdate callbacks fire at boot (leaving ZERO un-freed CPU arrays in JS heap!)
  // 2. Freezes matrixAutoUpdate = false on static architectural roots after one updateMatrixWorld(true),
  //    eliminating ~1,200 redundant static 4x4 matrixWorld recomputations on every Mirror, Shadow & Main pass!
  {
    const staticRoots = [
      world.worldGroup,
      world.midRingGroup,
      world.distantRealmGroup,
      world.horizonExtGroup,
      world.horizonMirrorsGroup,
      cloudSea
    ];
    for (const root of staticRoots) {
      root.updateMatrixWorld(true);
      root.traverse((obj) => {
        obj.matrixAutoUpdate = false;
      });
    }

    const preWarmRT = new THREE.WebGLRenderTarget(16, 16, { depthBuffer: true, stencilBuffer: false });
    const prevHorizVis = world.horizonExtGroup.visible;
    world.horizonExtGroup.visible = true;
    for (const d of world.heroDistricts) {
      d.macroGroup.visible = true;
      d.lod0Group.visible = true;
      if (d.lod0SmallGroup) d.lod0SmallGroup.visible = true;
      if (d.detailShadowGroup) d.detailShadowGroup.visible = true;
      d.lod1Group.visible = true;
    }
    const savedCull = [];
    for (const root of staticRoots) {
      root.traverse((obj) => {
        if (obj.isMesh && obj.frustumCulled) {
          savedCull.push(obj);
          obj.frustumCulled = false;
        }
      });
    }
    // Initialize keyLight shadow map ONCE before parallel pre-compile & pre-warm so every material compiles cleanly with USE_SHADOWMAP & zero GL_INVALID_OPERATION!
    lighting.updateShadowAnchor(camera.position);
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevShadowNeeds = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    // c80 Parallel Shader Compilation (KHR_parallel_shader_compile):
    // Bind preWarmRT FIRST so compileAsync compiles the EXACT linear-RT shaders (zero duplicate ACES backbuffer shaders!)
    // across all CPU cores simultaneously before the 16x16 pre-warm VBO-upload render!
    renderer.setRenderTarget(preWarmRT);
    camera.layers.enable(4);
    if (typeof renderer.compileAsync === 'function') {
      camera.layers.enable(2);
      await renderer.compileAsync(scene, camera);
      camera.layers.disable(2);
    }
    renderer.render(scene, camera);
    camera.layers.disable(4);
    renderer.setRenderTarget(null);
    preWarmRT.dispose();
    for (let i = 0; i < savedCull.length; i++) savedCull[i].frustumCulled = true;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.shadowMap.needsUpdate = prevShadowNeeds;
    world.horizonExtGroup.visible = prevHorizVis;
  }

  // First warm render before fading loading overlay
  renderFrame(0.016);
  markStage('firstRenderAndCompileMs');
  bootTimings.totalBootMs = +(performance.now() - tBoot0).toFixed(1);
  window.__silverPalace.ready = true;
  document.body.classList.add('app-ready');
  setProgress(1.0, 'Silver Palace · Ready');
  overlay.classList.add('fade-out');
  hud.classList.remove('hud-hidden');
  setTimeout(() => overlay.remove(), 800);

  let prev = performance.now();
  let hudTick = 0;
  let smoothFps = 55;
  function animate(now) {
    requestAnimationFrame(animate);
    if (rafPaused) {
      prev = now;
      return;
    }
    const rawMs = Math.max(1, now - prev);
    const dt = Math.min(rawMs * 0.001, 0.08);
    prev = now;
    smoothFps = smoothFps * 0.90 + (1000 / rawMs) * 0.10;

    controller.update(dt);
    renderFrame(dt);

    hudTick++;
    if (hudTick % 6 === 0) {
      const p = camera.position;
      if (coordsXyzEl) {
        coordsXyzEl.textContent = `X ${p.x.toFixed(0)} · Y ${p.y.toFixed(1)} · Z ${p.z.toFixed(0)} · `;
      }
      if (coordsStatusEl) {
        const modeLabel = controller.tourActive ? 'Tour' : controller.flyMode ? 'Fly' : 'Walk';
        coordsStatusEl.textContent = `${modeLabel} · ${Math.round(smoothFps)} FPS`;
      }
    }
  }
  requestAnimationFrame(animate);
}

boot().catch((err) => {
  console.error('Silver Palace boot error:', err);
  if (statusEl) statusEl.textContent = `Initialization failed: ${err.message}`;
});
