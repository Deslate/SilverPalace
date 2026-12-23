import * as THREE from 'three';
import { updateSharedFogCamParams } from '../materials/SilverMaterials.js';
import { CELESTIAL_SUN_DIR } from './EnvironmentAndSky.js';
import { hdrTargetOpts, invalidateDiscardableAttachments } from './HdrFormat.js';
import { resolveLookPreset } from './LookPresets.js';

/**
 * Physically-Based Linear HDR Architectural Silver-Mirror Shader:
 * - Replaces Three.js Reflector's Photoshop `blendOverlay` (which severely blue-shifts and distorts
 *   Linear HDR radiance!) with true linear multiplicative spectral reflectance (`base.rgb * refl`).
 * - Authentic .925 silver-backed architectural mirror glass: neutral ~0.915 normal reflectance
 *   rising smoothly toward ~0.97 at grazing Fresnel angles, matching direct-viewed world white balance
 *   and exposure 1:1 while preserving real glass depth & subtle pane-edge bevel shading.
 */
const SILVER_MIRROR_VERT = /* glsl */ `
  uniform mat4 textureMatrix;
  varying vec4 vUv;
  varying vec2 vPlaneUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vPlaneUv = uv;
    vUv = textureMatrix * vec4(position, 1.0);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
    #include <logdepthbuf_vertex>
  }
`;

const SILVER_MIRROR_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec3 uTint;
  uniform float uFresnelBoost;
  uniform float uPaneCount;
  varying vec4 vUv;
  varying vec2 vPlaneUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  #include <logdepthbuf_pars_fragment>

  void main() {
    #include <logdepthbuf_fragment>
    vec4 base = texture2DProj(tDiffuse, vUv);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndotv = clamp(abs(dot(normalize(vWorldNormal), viewDir)), 0.0, 1.0);
    // Physical silvered-glass Fresnel: ~0.915 neutral reflectance head-on -> ~0.975 at grazing angles
    float fresnel = pow(1.0 - ndotv, 3.6);
    vec3 reflFactor = mix(uTint, vec3(0.972, 0.974, 0.976), fresnel * uFresnelBoost);

    // Subtle multi-pane beveled glass edge refraction cue (keeps mirror physically legible as architectural silver glass!)
    float paneU = fract(vPlaneUv.x * max(uPaneCount, 1.0));
    float edgeDist = min(min(paneU, 1.0 - paneU), min(vPlaneUv.y, 1.0 - vPlaneUv.y) * 1.6);
    float bevel = mix(0.90, 1.0, smoothstep(0.0, 0.022, edgeDist));

    gl_FragColor = vec4(base.rgb * reflFactor * bevel, 1.0);
  }
`;

/**
 * Physically-Based Linear HDR Calm Mirror-Water Reflecting Pool Shader:
 * - Replaces `blendOverlay` with true linear Fresnel water reflection blended over serene slate-stone basin depth.
 * - Eliminates the +30 luma abnormal brightening & blue-cyan hue drift on reflected bridges/pavilions.
 */
const SILVER_POOL_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec3 uTint;
  uniform vec3 uBasinCol;
  varying vec4 vUv;
  varying vec2 vPlaneUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  #include <logdepthbuf_pars_fragment>

  void main() {
    #include <logdepthbuf_fragment>
    vec4 base = texture2DProj(tDiffuse, vUv);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndotv = clamp(abs(viewDir.y), 0.0, 1.0);
    // Physical calm temple water Fresnel: deep serene basin hint when looking steep down -> crisp mirror at grazing angles
    float fresnel = mix(0.76, 0.94, pow(1.0 - ndotv, 2.2));
    vec3 col = mix(uBasinCol, base.rgb * uTint, fresnel);
    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * Physically-Calibrated Wet Honed Silver-Marble Avenue Sheen Reflector Shader:
 * - Neutral linear pearl-slate reflectance (eliminates +18 steel-blue shift on wet avenue!)
 * - Preserves crisp vertical Paifang reflections, stone slab tilt, warm champagne sun ribbons & 4096px cast shadows.
 */
const AVENUE_SHEEN_VERT = /* glsl */ `
  uniform mat4 textureMatrix;
  varying vec4 vUv;
  varying vec2 vPlaneUv;
  varying vec3 vWp;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vPlaneUv = uv;
    vUv = textureMatrix * vec4(position, 1.0);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWp = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
    #include <logdepthbuf_vertex>
  }
`;

const AVENUE_SHEEN_FRAG = /* glsl */ `
  uniform vec3 uTint;
  uniform vec3 uSunGlintCol;
  uniform sampler2D tDiffuse;
  uniform vec3 uSunDir;
  varying vec4 vUv;
  varying vec2 vPlaneUv;
  varying vec3 vWp;
  #include <logdepthbuf_pars_fragment>

  float hHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float hNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hHash(i), hHash(i + vec2(1.0, 0.0)), u.x),
      mix(hHash(i + vec2(0.0, 1.0)), hHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    #include <logdepthbuf_fragment>
    // c93 Grazing-Angle fwidth Anti-Aliasing on stone slab seams & slab tilts:
    // Eliminates crawling moire bands & micro-wave jitter when walking/turning down the 140m wet marble avenue!
    vec2 slabCoord = vec2(vWp.x * 0.42, vWp.z * 0.24);
    vec2 slabFw = fwidth(slabCoord);
    float slabAA = 1.0 - smoothstep(0.06, 0.28, max(slabFw.x, slabFw.y));
    vec2 slabId = floor(slabCoord);
    float slabTiltX = (hHash(slabId) - 0.5) * 0.0036 * slabAA;
    float slabTiltY = (hHash(slabId + vec2(7.3, 3.1)) - 0.5) * 0.0040 * slabAA;
    vec2 microWave = vec2(
      (hNoise(vWp.xz * 0.85) - 0.5) * 0.0020 * slabAA + slabTiltX,
      (hNoise(vWp.xz * 0.65 + vec2(5.1, 2.7)) - 0.5) * 0.0024 * slabAA + slabTiltY
    );

    // c93 Balanced Isotropic 5-Tap Quincunx Pre-Filter + 2x Anisotropic Mipmapped 2xMSAA Sheen RT:
    // Sweet spot: preserves crisp vertical architectural reflections while suppressing sub-pixel filigree twinkle in both X and Y!
    vec2 invW = vec2(0.0016, 0.0020) * vUv.w;
    vec4 uv0 = vUv + vec4(microWave * vUv.w, 0.0, 0.0);
    vec3 sC  = min(texture2DProj(tDiffuse, uv0).rgb, vec3(2.4));
    vec3 sNE = min(texture2DProj(tDiffuse, uv0 + vec4( invW.x,  invW.y, 0.0, 0.0)).rgb, vec3(2.4));
    vec3 sNW = min(texture2DProj(tDiffuse, uv0 + vec4(-invW.x,  invW.y, 0.0, 0.0)).rgb, vec3(2.4));
    vec3 sSE = min(texture2DProj(tDiffuse, uv0 + vec4( invW.x, -invW.y, 0.0, 0.0)).rgb, vec3(2.4));
    vec3 sSW = min(texture2DProj(tDiffuse, uv0 + vec4(-invW.x, -invW.y, 0.0, 0.0)).rgb, vec3(2.4));
    vec3 refl = (sC * 0.48 + (sNE + sNW + sSE + sSW) * 0.13) * uTint;

    vec3 toCam = normalize(cameraPosition - vWp);
    float fresnel = pow(1.0 - clamp(abs(toCam.y), 0.0, 1.0), 1.65);
    float wetVar = 0.76 + 0.24 * hNoise(vec2(vWp.x * 0.34, vWp.z * 0.08));
    float fz = fract(vWp.z * 0.26);
    float fx = fract(vWp.x * 0.42 + 0.5);
    float fwZ = fwidth(vWp.z * 0.26);
    float fwX = fwidth(vWp.x * 0.42);
    float seamZ = mix(1.0, smoothstep(0.0, max(0.036, fwZ * 1.4), fz) * smoothstep(1.0, min(0.964, 1.0 - fwZ * 1.4), fz), 1.0 - smoothstep(0.08, 0.32, fwZ));
    float seamX = mix(1.0, smoothstep(0.0, max(0.030, fwX * 1.4), fx) * smoothstep(1.0, min(0.970, 1.0 - fwX * 1.4), fx), 1.0 - smoothstep(0.08, 0.32, fwX));
    float seamAll = min(seamZ, mix(0.65, 1.0, seamX));
    vec3 surfN = normalize(vec3(microWave.x * 8.0, 1.0, microWave.y * 8.0));
    vec3 reflDir = reflect(-toCam, surfN);

    float sunGlint = pow(max(0.0, dot(reflDir, uSunDir)), 8.5) * (0.64 + 0.36 * hNoise(vec2(vWp.x * 0.55, vWp.z * 0.14)));
    float diagCoord = vWp.z * 0.66 + vWp.x * 0.86;
    float beamRib = 0.28 + 0.72 * smoothstep(-0.08, 0.65, sin(diagCoord * 1.12));
    float rightLitBias = smoothstep(-3.2, 4.8, vWp.x);
    float rightForegroundSun = smoothstep(-0.6, 5.2, vWp.x) * smoothstep(148.0, 190.0, vWp.z);
    float leftRimShimmer = smoothstep(-0.8, -5.8, vWp.x) * smoothstep(148.0, 188.0, vWp.z);
    float jointGlow = (1.0 - seamZ) * 0.65 + 0.35 * hNoise(vec2(vWp.x * 1.4, vWp.z * 0.45));

    float rightShadowMask = smoothstep(0.8, 4.4, vWp.x) * smoothstep(144.0, 158.0, vWp.z);
    float rightShadowWindow = mix(1.0, 0.64, rightShadowMask);
    refl *= mix(0.80, 1.04, seamAll);
    refl += uSunGlintCol * sunGlint * (
      beamRib * mix(0.26, 1.38, rightLitBias) +
      rightForegroundSun * beamRib * (0.58 + 0.40 * jointGlow) +
      leftRimShimmer * (1.02 + 0.58 * jointGlow)
    );

    float edgeX = smoothstep(0.0, 0.08, vPlaneUv.x) * smoothstep(1.0, 0.92, vPlaneUv.x);
    float edgeY = smoothstep(0.0, 0.03, vPlaneUv.y) * smoothstep(1.0, 0.97, vPlaneUv.y);
    float alpha = clamp((0.54 + 0.30 * fresnel) * wetVar * rightShadowWindow * edgeX * edgeY, 0.0, 0.82);
    if (alpha < 0.006) discard;

    gl_FragColor = vec4(refl, alpha);
  }
`;

/**
 * Coplanar Real-Time Planar Mirror Pool System:
 * - Automatically groups all coplanar mirror panels (same normal & plane offset within 0.25m) so
 *   multi-bay palace walls, split cloister wings, and same-elevation pools share ONE reflection render!
 * - Manages a reusable pool of 12 HalfFloat 4xMSAA planar WebGLRenderTargets (1x 1024px wet avenue,
 *   4x 768px hero cloisters/pools, 7x 512px architectural palace walls) with sticky slot assignment
 *   so up to 12 distinct mirror planes render genuine view-dependent planar reflections simultaneously!
 * - Fixes horizontal reflection height-fog mismatch via `sharedUniforms.uFogCamYOverride`.
 */
export class PlanarMirrorSystem {
  constructor(
    sharedUniforms,
    {
      maxPlanarSlots = 16,
      heroSlotCount = 4,
      sheenSize = 1024,
      heroSize = 768,
      subSize = 512,
      sheenSamples = 4,
      heroSamples = 4,
      subSamples = 4,
      distantReflectMaxRank = 999, // >= maxPlanarSlots: all mirrors reflect Layer 1 distantRealmGroup (default c63!)
      maxLivePassesPerFrame = null, // null: default c63 behavior; integer (e.g. 1): strict live head-turn spike cap!
      shadowCollisionPolicy = 'C',
      syncPrimaryGround = true, // c94: 100% per-frame synchronous exact-camera render for primary visible ground/water (like native Reflector!)
      groundSyncMaxDist = 40.0, // surface-edge distance within which a visible horizontal ground/water plane gets dedicated sync pass
      syncPrimaryWall = true, // c111: 100% per-frame synchronous exact-camera render for primary visible near vertical mirror wall!
      wallSyncMaxDist = 36.0, // surface-edge distance within which the primary visible vertical mirror wall updates synchronously every moving frame
      maxExtraWallPasses = 1, // bounded extra passes/frame for simultaneous secondary visible vertical mirror walls (desktop=1, mobile=0..1)
      wallPassWhenGroundSync = 1 // 1: dedicated wall pass on non-shadow frames; 'nearDirty': mobile budget guard (wall pass only if close hero wall dirty)
    } = {}
  ) {
    this.sharedUniforms = sharedUniforms;
    this.maxPlanarSlots = maxPlanarSlots;
    this.heroSlotCount = Math.min(heroSlotCount, maxPlanarSlots);
    this.distantReflectMaxRank = distantReflectMaxRank;
    this.maxLivePassesPerFrame = maxLivePassesPerFrame;
    this.syncPrimaryGround = Boolean(syncPrimaryGround);
    this.groundSyncMaxDist = groundSyncMaxDist;
    this.syncPrimaryWall = Boolean(syncPrimaryWall);
    this.wallSyncMaxDist = wallSyncMaxDist;
    this.maxExtraWallPasses = maxExtraWallPasses;
    this.wallPassWhenGroundSync = wallPassWhenGroundSync;
    this.visibleHorizontalRects = [];
    this.visibleVerticalMirrors = [];
    this.planeGroups = [];
    this.panels = [];
    this.excludeObjects = [];
    this.forceHideAll = false;

    this._frame = 0;
    this._lastGlobalLiveMirrorFrame = -999;
    this._consecutiveShadowSkips = 0;
    // Scheduling policy for A/B causality verification: 'A' (c73 urgent collision), 'B' (strict zero-collision), 'C' (zero-collision walk/tour + max-1-skip fly guard)
    this.shadowCollisionPolicy = shadowCollisionPolicy;
    this._prevCamPos = new THREE.Vector3(1e9, 1e9, 1e9);
    this._prevCamQuat = new THREE.Quaternion(0, 0, 0, 1);
    this._slotPool = [];
    this._sheenSlot = null;
    // c91 Shared Scratch MSAA & Shared Non-MSAA Depth RB Pools (eliminates ~20.5 MB Retina / ~4.8 MB Mobile duplicate RBs!)
    this._sharedMsaaAnchors = new Map();
    this._sharedDepthAnchors = new Map();
    this.skyDome = null;
    this.onBeforeMirrorRender = null;
    this.onAfterMirrorsRender = null;
    this._savedSkyPos = new THREE.Vector3();

    // Scratch math objects (zero per-frame GC allocation!)
    this._reflCam = new THREE.PerspectiveCamera();
    this._plane = new THREE.Plane();
    this._clipPlane = new THREE.Vector4();
    this._q = new THREE.Vector4();
    this._view = new THREE.Vector3();
    this._target = new THREE.Vector3();
    this._lookAtPos = new THREE.Vector3();
    this._camFwd = new THREE.Vector3();
    this._toPanel = new THREE.Vector3();
    this._clipPoint = new THREE.Vector3();
    this._projScreen = new THREE.Matrix4();
    this._frustum = new THREE.Frustum();
    this._reflProjScreen = new THREE.Matrix4();
    this._reflFrustum = new THREE.Frustum();
    this._worldClipPlane = new THREE.Plane();
    this._sphere = new THREE.Sphere();
    this._rotMat = new THREE.Matrix4();
    this._biasMat = new THREE.Matrix4().set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );

    // Lazy-allocated HalfFloat planar render target pool (ZERO upfront VRAM for unused slots; resolveDepthBuffer:false saves depth RBs & resolves!)
    this._sheenSlot = {
      id: 'sheen',
      size: sheenSize,
      samples: sheenSamples,
      rt: null,
      ownerGroup: null,
      renderedGroupId: -1,
      lastRenderedFrame: -999,
      lastRenderedTimeMs: -9999,
      renderedCamPos: new THREE.Vector3(1e9, 1e9, 1e9),
      renderedCamQuat: new THREE.Quaternion(),
      renderedFov: 0,
      renderedAspect: 0,
      renderedTexMat: new THREE.Matrix4()
    };

    for (let i = 0; i < this.maxPlanarSlots; i++) {
      const isHero = i < this.heroSlotCount;
      this._slotPool.push({
        id: i,
        size: isHero ? heroSize : subSize,
        samples: isHero ? heroSamples : subSamples,
        rt: null,
        ownerGroup: null,
        renderedGroupId: -1,
        lastRenderedFrame: -999,
        renderedCamPos: new THREE.Vector3(1e9, 1e9, 1e9),
        renderedCamQuat: new THREE.Quaternion(),
        renderedFov: 0,
        renderedAspect: 0,
        renderedTexMat: new THREE.Matrix4()
      });
    }

    this._projCorner = new THREE.Vector4();
    this._mainClip = new THREE.Vector4();
    this._zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    this._fallbackBatches = [];
    this._batchedFinalized = false;

    this.telemetry = {
      totalPanels: 0,
      coplanarPlaneGroups: 0,
      poolCapacity: this.maxPlanarSlots + 1,
      allocatedSlots: 0,
      visiblePlaneGroups: 0,
      activePlanarGroups: 0,
      fallbackPlaneGroups: 0,
      renderedPassesThisFrame: 0,
      homographyCacheHitsThisFrame: 0
    };
  }

  /**
   * Optical-Homography Planar Reflection Cache Validity Test (c65):
   * 1. Stationary Camera Fast-Path: if camera did not translate or rotate, cached slotRT is 100% exact
   *    (even for giant pools/avenues partially extending behind the camera!).
   * 2. Pure Head-Turn Homography Path: for a planar mirror, the reflected optical center O' depends ONLY on
   *    camera.position, NOT camera rotation. Reusing slotRT via its exact renderedTexMat homography is
   *    mathematically pixel-exact as long as every panel sample point currently inside the main screen
   *    projects comfortably inside [0.015, 0.985] of the cached RT (zero UV edge-clamp or parallax lag!).
   */
  _isSlotCacheOpticallyValid(group, slot, camera) {
    if (!slot || !slot.rt || slot.ownerGroup !== group || slot.renderedGroupId !== group.id || slot.lastRenderedFrame <= 0) {
      group.lastTransErrM = 999;
      group.lastAngularErr = 999;
      return false;
    }
    if (Math.abs(slot.renderedFov - camera.fov) > 0.02 || Math.abs(slot.renderedAspect - camera.aspect) > 0.005) {
      group.lastTransErrM = 999;
      group.lastAngularErr = 999;
      return false;
    }

    const transDist = camera.position.distanceTo(slot.renderedCamPos);
    const quatDot = Math.abs(camera.quaternion.dot(slot.renderedCamQuat));
    const effVirtDist = Math.max(group.minDist, 3.0) + 14.0;
    const angularErr = transDist / effVirtDist;
    group.lastTransErrM = transDist;
    group.lastAngularErr = angularErr;

    // Rule 1: Completely stationary camera -> 100% pixel-exact cache hit!
    if (transDist < 0.004 && quatDot > 0.999999) return true;

    // c69 Pixel-Bounded Optical Angular-Parallax Cache:
    // Planar homography (renderedTexMat) tracks mirror-plane pixels with 0.000px error across head-turns and
    // keeps reflected-scene parallax strictly within ~1.5-3.5px during smooth motion (~15-30Hz live reflection updates!),
    // cutting redundant mirror passes by 50-65% during smooth walking/tour with ZERO static baking!
    if (group.isSheenGlaze) {
      // c93 Jitter-Free Ground Sheen Validity:
      // 1. Tight translation threshold (0.045m) prevents step-jumping while walking on the avenue.
      // 2. Uses +14% optical guard-band homography so pure head-turns track with 0.000px parallax error across ~6 deg!
      if (transDist > 0.045) return false;
      return quatDot > 0.9975;
    }

    // Pure optical parallax thresholds (zero artificial frame-skipping starvation!)
    if (group.isHorizontal) {
      // c94 Secondary non-primary pools use tighter parallax thresholds so distant pools stay tightly synced too
      if (group.minDist < 22.0) {
        if (angularErr > 0.0035) return false;
      } else if (group.minDist > 35.0) {
        if (angularErr > 0.009) return false;
      } else {
        if (angularErr > 0.006) return false;
      }
    } else if (group.minDist < 24.0) {
      // c111 Tighter optical parallax threshold on secondary near vertical walls (2.2mrad vs 5.5mrad -> eliminates visible stepping!)
      if (angularErr > 0.0022) return false;
    } else if (group.minDist > 38.0) {
      if (angularErr > 0.0085) return false;
    } else {
      if (angularErr > 0.0045) return false;
    }

    // Rule 2: Verify every ON-SCREEN sample point of every in-frustum panel projects safely inside [0.015, 0.985] of cached RT!
    const m = slot.renderedTexMat;
    const vp = this._projScreen;
    const v = this._projCorner;
    const mc = this._mainClip;
    let testedOnScreen = 0;

    for (let pi = 0; pi < group.panels.length; pi++) {
      const p = group.panels[pi];
      this._sphere.set(p.worldPos, p.boundRadius);
      if (!this._frustum.intersectsSphere(this._sphere)) continue;
      for (let ci = 0; ci < p.samplePts.length; ci++) {
        const c = p.samplePts[ci];
        mc.set(c.x, c.y, c.z, 1.0).applyMatrix4(vp);
        if (mc.w <= 0.001) continue;
        const nx = mc.x / mc.w;
        const ny = mc.y / mc.w;
        const nz = mc.z / mc.w;
        if (nx < -1.02 || nx > 1.02 || ny < -1.02 || ny > 1.02 || nz < -1.0 || nz > 1.0) continue;
        testedOnScreen++;
        v.set(c.x, c.y, c.z, 1.0).applyMatrix4(m);
        if (v.w <= 0.001) return false;
        const u = v.x / v.w;
        const vv = v.y / v.w;
        if (u < 0.015 || u > 0.985 || vv < 0.015 || vv > 0.985) return false;
      }
    }
    // If a giant horizontal pool spans the whole viewport without any sample point falling inside NDC, require tight angle match
    if (testedOnScreen === 0) return quatDot > 0.99992;
    return true;
  }

  _ensureSlotRT(slot, renderer) {
    if (!slot.rt) {
      const canShare = Boolean(renderer?.capabilities?.isWebGL2 && renderer?.properties?.get && typeof renderer.initRenderTarget === 'function');
      // c93 Hardware Mipmaps on Wet Ground Sheen RT (eliminates grazing-angle filigree sparkle/twinkle during motion!)
      const isSheen = slot.id === 'sheen';
      const minFilt = isSheen ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      const genMips = isSheen;
      if (canShare && slot.samples > 0) {
        const msaaKey = `${slot.size}_${slot.samples}`;
        const anchor = this._sharedMsaaAnchors.get(msaaKey);
        if (!anchor) {
          slot.rt = new THREE.WebGLRenderTarget(slot.size, slot.size, {
            ...hdrTargetOpts(renderer, slot.samples),
            samples: slot.samples,
            minFilter: minFilt,
            magFilter: THREE.LinearFilter,
            generateMipmaps: genMips,
            stencilBuffer: false,
            resolveDepthBuffer: false
          });
          this._sharedMsaaAnchors.set(msaaKey, slot);
          slot.msaaAnchor = null;
        } else {
          // Resolved color texture ONLY — shares anchor's MSAA color + depth renderbuffers during sequential passes!
          slot.rt = new THREE.WebGLRenderTarget(slot.size, slot.size, {
            ...hdrTargetOpts(renderer, slot.samples),
            samples: 0,
            minFilter: minFilt,
            magFilter: THREE.LinearFilter,
            generateMipmaps: genMips,
            depthBuffer: false,
            stencilBuffer: false
          });
          slot.msaaAnchor = anchor;
          slot._glInited = false;
        }
      } else if (canShare && slot.samples === 0) {
        const depthKey = `${slot.size}`;
        const anchor = this._sharedDepthAnchors.get(depthKey);
        if (!anchor) {
          slot.rt = new THREE.WebGLRenderTarget(slot.size, slot.size, {
            ...hdrTargetOpts(renderer, 0),
            samples: 0,
            minFilter: minFilt,
            magFilter: THREE.LinearFilter,
            generateMipmaps: genMips,
            stencilBuffer: false,
            resolveDepthBuffer: false
          });
          this._sharedDepthAnchors.set(depthKey, slot);
          slot.depthAnchor = null;
          slot._glInited = false;
        } else {
          // Shares anchor's single DEPTH_COMPONENT24 renderbuffer across all sequential same-size non-MSAA mirror slots!
          slot.rt = new THREE.WebGLRenderTarget(slot.size, slot.size, {
            ...hdrTargetOpts(renderer, 0),
            samples: 0,
            minFilter: minFilt,
            magFilter: THREE.LinearFilter,
            generateMipmaps: genMips,
            depthBuffer: false,
            stencilBuffer: false
          });
          slot.depthAnchor = anchor;
          slot._glInited = false;
          slot._depthAttached = false;
        }
      } else {
        slot.rt = new THREE.WebGLRenderTarget(slot.size, slot.size, {
          ...hdrTargetOpts(renderer, slot.samples),
          samples: slot.samples,
          minFilter: minFilt,
          magFilter: THREE.LinearFilter,
          generateMipmaps: genMips,
          stencilBuffer: false,
          resolveDepthBuffer: false
        });
      }
      if (isSheen && slot.rt?.texture && renderer?.capabilities?.getMaxAnisotropy) {
        // 2x anisotropic mip filtering keeps grazing-angle vertical pillar reflections legible while still filtering horizontal filigree shimmer!
        slot.rt.texture.anisotropy = Math.min(2, Math.max(1, renderer.capabilities.getMaxAnisotropy()));
      }
      this.telemetry.allocatedSlots++;
    }
    return slot.rt;
  }

  /**
   * Registers a vertical mirror wall, horizontal reflecting pool, or wet-avenue sheen reflector.
   * Automatically merges coplanar surfaces into shared PlaneGroups!
   */
  addPanel({
    geometry,
    worldPos,
    normal,
    rotX = 0,
    rotY = 0,
    width = 10,
    height = 5,
    maxDist = 220,
    isHorizontal = false,
    isSheenGlaze = false,
    paneCount = 2,
    fallbackMaterial = null,
    tint = null,
    priority = 1.0,
    clipBias = 0.004
  }) {
    const norm = normal.clone().normalize();
    const planeD = -norm.dot(worldPos);

    // Find or create matching Coplanar MirrorPlaneGroup (same normal dot>0.998, plane offset within 0.25m, same kind)
    let group = null;
    if (!isSheenGlaze) {
      for (const g of this.planeGroups) {
        if (g.isSheenGlaze || g.isHorizontal !== isHorizontal) continue;
        if (g.normal.dot(norm) > 0.998 && Math.abs(g.planeD - planeD) < 0.25) {
          group = g;
          break;
        }
      }
    }

    if (!group) {
      const lp = this.sharedUniforms.uLookPreset || resolveLookPreset();
      let groupMat;
      if (isSheenGlaze) {
        groupMat = new THREE.ShaderMaterial({
          name: 'LinearAvenueSheenShader',
          transparent: true,
          depthWrite: false,
          uniforms: {
            tDiffuse: { value: null },
            textureMatrix: { value: new THREE.Matrix4() },
            uTint: { value: tint ? tint.clone() : new THREE.Vector3(0.84, 0.85, 0.865) },
            uSunGlintCol: { value: new THREE.Vector3(...lp.fx.aveGlint) },
            uSunDir: { value: CELESTIAL_SUN_DIR.clone() }
          },
          vertexShader: AVENUE_SHEEN_VERT,
          fragmentShader: AVENUE_SHEEN_FRAG
        });
      } else if (isHorizontal) {
        groupMat = new THREE.ShaderMaterial({
          name: 'LinearSilverPoolShader',
          uniforms: {
            tDiffuse: { value: null },
            textureMatrix: { value: new THREE.Matrix4() },
            uTint: { value: tint ? tint.clone() : new THREE.Vector3(0.92, 0.926, 0.935) },
            uBasinCol: { value: new THREE.Vector3(...lp.fx.poolBasin) }
          },
          vertexShader: SILVER_MIRROR_VERT,
          fragmentShader: SILVER_POOL_FRAG
        });
      } else {
        groupMat = new THREE.ShaderMaterial({
          name: 'LinearSilverMirrorShader',
          uniforms: {
            tDiffuse: { value: null },
            textureMatrix: { value: new THREE.Matrix4() },
            uTint: { value: tint ? tint.clone() : new THREE.Vector3(0.915, 0.920, 0.926) },
            uFresnelBoost: { value: 0.55 },
            uPaneCount: { value: 1.0 }
          },
          vertexShader: SILVER_MIRROR_VERT,
          fragmentShader: SILVER_MIRROR_FRAG
        });
      }

      group = {
        id: this.planeGroups.length,
        normal: norm.clone(),
        planeD,
        anchorPos: worldPos.clone(),
        isHorizontal,
        isSheenGlaze,
        clipBias,
        panels: [],
        material: groupMat,
        mirrorMesh: null,
        textureMatrix: groupMat.uniforms.textureMatrix.value,
        assignedSlot: null,
        lastScore: 1e9,
        visibleThisFrame: false
      };
      this.planeGroups.push(group);
    }

    // Build panel transform matrix once for merged coplanar geometry + instanced fallback batching!
    const tmpObj = new THREE.Object3D();
    tmpObj.position.copy(worldPos);
    tmpObj.rotation.set(rotX, rotY, 0);
    tmpObj.updateMatrix();
    const worldMat = tmpObj.matrix.clone();

    const fbObj = new THREE.Object3D();
    fbObj.position.copy(worldPos);
    fbObj.rotation.set(rotX, rotY, 0);
    fbObj.scale.set(width, height, 1);
    fbObj.updateMatrix();
    const fallbackMatrix = fbObj.matrix.clone();

    // Precompute 9 world-space sample points (3x3 grid across panel) ONCE for zero-allocation visible-frustum homography checks!
    const hw = width * 0.5;
    const hh = height * 0.5;
    const samplePts = [];
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const sy of [-1, 0, 1]) {
      for (const sx of [-1, 0, 1]) {
        const pt = new THREE.Vector3(sx * hw, sy * hh, 0).applyMatrix4(worldMat);
        samplePts.push(pt);
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
        if (pt.z < minZ) minZ = pt.z;
        if (pt.z > maxZ) maxZ = pt.z;
      }
    }

    const panel = {
      group,
      mirrorMesh: null,
      fallbackMesh: null,
      fallbackMaterial: !isSheenGlaze ? fallbackMaterial : null,
      fallbackMatrix,
      fallbackBatch: null,
      fallbackIdx: -1,
      fallbackVisible: false,
      worldMat,
      width,
      height,
      paneCount: Math.max(1, paneCount),
      worldPos: worldPos.clone(),
      samplePts,
      aabbMinX: minX,
      aabbMaxX: maxX,
      aabbMinY: minY,
      aabbMaxY: maxY,
      aabbMinZ: minZ,
      aabbMaxZ: maxZ,
      normal: norm,
      boundRadius: Math.hypot(width * 0.5, height * 0.5) + 1.5,
      area: width * height,
      maxDist,
      priority,
      isHorizontal,
      isSheenGlaze
    };

    group.panels.push(panel);
    this.panels.push(panel);
    this.telemetry.totalPanels = this.panels.length;
    this.telemetry.coplanarPlaneGroups = this.planeGroups.length;
    return panel;
  }

  /**
   * Batches ALL ~929 mirror panels ONCE at boot (c65 draw-call architecture):
   * 1. Merges every Coplanar MirrorPlaneGroup's panels into ONE single world-space BufferGeometry + 1 ShaderMaterial
   *    (at most 16+1 active mirror draw calls/frame instead of ~60-120; eliminates ~929 duplicate PlaneGeometries & ShaderMaterials!).
   * 2. Batches ALL ~929 fallback panels into 2 shared InstancedMeshes (1 for vertical silver glass, 1 for horizontal pools)
   *    -> slashes ~650-929 individual 2-triangle fallback draw calls per pass down to literally 2 DRAW CALLS TOTAL!
   */
  finalizeBatches(parentGroup) {
    if (this._batchedFinalized) return;
    this._batchedFinalized = true;

    const unitQuadPos = [
      [-0.5, 0.5, 0],
      [0.5, 0.5, 0],
      [-0.5, -0.5, 0],
      [0.5, -0.5, 0]
    ];
    const unitQuadUv = [
      [0, 1],
      [1, 1],
      [0, 0],
      [1, 0]
    ];
    const tmpP = new THREE.Vector3();
    const tmpN = new THREE.Vector3();
    const nMat = new THREE.Matrix3();

    // 1. Build 1 merged world-space mirrorMesh per Coplanar MirrorPlaneGroup
    for (let gi = 0; gi < this.planeGroups.length; gi++) {
      const g = this.planeGroups[gi];
      const nPanels = g.panels.length;
      if (nPanels === 0) continue;
      const positions = new Float32Array(nPanels * 4 * 3);
      const normals = new Float32Array(nPanels * 4 * 3);
      const uvs = new Float32Array(nPanels * 4 * 2);
      const indices = new Uint16Array(nPanels * 6);

      for (let pi = 0; pi < nPanels; pi++) {
        const p = g.panels[pi];
        nMat.getNormalMatrix(p.worldMat);
        tmpN.set(0, 0, 1).applyMatrix3(nMat).normalize();
        const vOff = pi * 4;
        for (let k = 0; k < 4; k++) {
          tmpP.set(unitQuadPos[k][0] * p.width, unitQuadPos[k][1] * p.height, 0).applyMatrix4(p.worldMat);
          positions[(vOff + k) * 3] = tmpP.x;
          positions[(vOff + k) * 3 + 1] = tmpP.y;
          positions[(vOff + k) * 3 + 2] = tmpP.z;
          normals[(vOff + k) * 3] = tmpN.x;
          normals[(vOff + k) * 3 + 1] = tmpN.y;
          normals[(vOff + k) * 3 + 2] = tmpN.z;
          // Pre-scale uv.x by paneCount so merged group ShaderMaterial keeps exact per-panel beveled glass panes!
          uvs[(vOff + k) * 2] = unitQuadUv[k][0] * (g.isHorizontal || g.isSheenGlaze ? 1.0 : p.paneCount);
          uvs[(vOff + k) * 2 + 1] = unitQuadUv[k][1];
        }
        const iOff = pi * 6;
        indices[iOff] = vOff;
        indices[iOff + 1] = vOff + 2;
        indices[iOff + 2] = vOff + 1;
        indices[iOff + 3] = vOff + 2;
        indices[iOff + 4] = vOff + 3;
        indices[iOff + 5] = vOff + 1;
      }

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geom.setIndex(new THREE.BufferAttribute(indices, 1));
      geom.computeBoundingSphere();

      const mesh = new THREE.Mesh(geom, g.material);
      mesh.frustumCulled = true;
      mesh.visible = false;
      // c81 Early-Z Hierarchy: render opaque mirror walls & pools at renderOrder=2 (strictly AFTER foreground hero columns/arches/balustrades=1)
      // so hardware Early-Z skips occluded mirror fragments in MAIN & MIRROR passes (0.000 MAE!); keep transparent sheen glaze at 1.
      mesh.renderOrder = g.isSheenGlaze ? 1 : 2;
      g.mirrorMesh = mesh;
      g.boundSphere = geom.boundingSphere ? geom.boundingSphere.clone() : null;
      if (g.boundSphere) g.boundSphere.radius += 2.0;
      g.dirtyFrames = 0;
      g.lastCacheOk = false;
      g.lastTransErrM = 0;
      g.lastAngularErr = 0;
      g.visState = 'hidden';
      parentGroup.add(mesh);
    }

    // 2. Group ALL fallback panels by fallbackMaterial into shared InstancedMeshes (2 draw calls total!)
    const byMat = new Map();
    for (let i = 0; i < this.panels.length; i++) {
      const p = this.panels[i];
      if (!p.fallbackMaterial) continue;
      if (!byMat.has(p.fallbackMaterial)) byMat.set(p.fallbackMaterial, []);
      byMat.get(p.fallbackMaterial).push(p);
    }
    const unitPlane = new THREE.PlaneGeometry(1, 1);
    for (const [mat, list] of byMat.entries()) {
      const inst = new THREE.InstancedMesh(unitPlane, mat, list.length);
      inst.castShadow = false;
      inst.receiveShadow = false;
      inst.frustumCulled = false;
      inst.renderOrder = 2;
      const batch = { mesh: inst, dirty: false, panels: list };
      for (let idx = 0; idx < list.length; idx++) {
        const p = list[idx];
        p.fallbackBatch = batch;
        p.fallbackIdx = idx;
        p.fallbackVisible = false;
        inst.setMatrixAt(idx, this._zeroMat);
      }
      inst.instanceMatrix.needsUpdate = true;
      this._fallbackBatches.push(batch);
      parentGroup.add(inst);
    }
  }

  _setGroupFallbackVisible(group, vis) {
    for (let pi = 0; pi < group.panels.length; pi++) {
      const p = group.panels[pi];
      if (!p.fallbackBatch || p.fallbackVisible === vis) continue;
      p.fallbackVisible = vis;
      p.fallbackBatch.mesh.setMatrixAt(p.fallbackIdx, vis ? p.fallbackMatrix : this._zeroMat);
      p.fallbackBatch.dirty = true;
    }
  }

  _flushFallbackBatches() {
    for (let i = 0; i < this._fallbackBatches.length; i++) {
      const b = this._fallbackBatches[i];
      if (b.dirty) {
        b.mesh.instanceMatrix.needsUpdate = true;
        b.dirty = false;
      }
    }
  }

  /**
   * Computes reflection camera + oblique near-plane clip matrix and renders ONE shared planar reflection
   * pass for a Coplanar MirrorPlaneGroup into its assigned HalfFloat 4xMSAA RenderTarget!
   */
  _renderPlaneGroup(group, slot, renderer, scene, camera, includeDistant = true, useGuardBand = false, rank = 0) {
    const reflCam = this._reflCam;
    const normal = group.normal;
    const planePos = group.anchorPos;

    // 1. Mirror camera position across the plane
    this._view.subVectors(planePos, camera.position);
    if (this._view.dot(normal) > 0.05) return false; // camera behind plane
    this._view.reflect(normal).negate().add(planePos);

    // 2. Mirror camera lookAt target & up vector across the plane
    this._rotMat.extractRotation(camera.matrixWorld);
    this._lookAtPos.set(0, 0, -1).applyMatrix4(this._rotMat).add(camera.position);
    this._target.subVectors(planePos, this._lookAtPos).reflect(normal).negate().add(planePos);

    reflCam.position.copy(this._view);
    reflCam.up.set(0, 1, 0).applyMatrix4(this._rotMat).reflect(normal);
    reflCam.lookAt(this._target);
    // Keep full camera.far on primary & secondary mirrors (rank <= 4) so skyDome (2700m) & distant mountain palaces never clip inside reflections!
    reflCam.far = !group.isSheenGlaze && rank >= 5 ? Math.min(camera.far, 1450) : camera.far;
    reflCam.near = camera.near;
    // c67/c93 Live Guard-Band Homography Margin (+14% FOV on live renders including sheen!):
    // Gives +7% angular margin on all 4 edges so BOTH mirror walls AND the wet avenue sheen stay optically exact across head-turns!
    const effectiveFov = useGuardBand ? Math.min(camera.fov * 1.14, 86) : camera.fov;
    reflCam.fov = effectiveFov;
    reflCam.aspect = camera.aspect;
    reflCam.updateMatrixWorld();
    if (Math.abs(effectiveFov - camera.fov) > 0.001 || Math.abs(reflCam.far - camera.far) > 1.0) {
      reflCam.updateProjectionMatrix();
    } else {
      reflCam.projectionMatrix.copy(camera.projectionMatrix);
    }

    // 3. Shared world-space projection textureMatrix directly on the merged Coplanar MirrorPlaneGroup!
    const worldTexMat = group.textureMatrix;
    worldTexMat.copy(this._biasMat);
    worldTexMat.multiply(reflCam.projectionMatrix);
    worldTexMat.multiply(reflCam.matrixWorldInverse);

    // Pre-oblique frustum & world mirror plane for exact behind-mirror / behind-frustum district HLOD culling!
    this._reflProjScreen.multiplyMatrices(reflCam.projectionMatrix, reflCam.matrixWorldInverse);
    this._reflFrustum.setFromProjectionMatrix(this._reflProjScreen);
    this._worldClipPlane.setFromNormalAndCoplanarPoint(normal, planePos);

    const slotRT = this._ensureSlotRT(slot, renderer);
    group.material.uniforms.tDiffuse.value = slotRT.texture;

    // 4. Oblique near-plane clipping (Lengyel 2005) — clips geometry strictly behind mirror plane!
    this._clipPoint.copy(planePos).addScaledVector(normal, group.isHorizontal ? 0.008 : 0.028);
    this._plane.setFromNormalAndCoplanarPoint(normal, this._clipPoint);
    this._plane.applyMatrix4(reflCam.matrixWorldInverse);
    const cp = this._clipPlane.set(this._plane.normal.x, this._plane.normal.y, this._plane.normal.z, this._plane.constant);
    const pm = reflCam.projectionMatrix;
    this._q.x = (Math.sign(cp.x) + pm.elements[8]) / pm.elements[0];
    this._q.y = (Math.sign(cp.y) + pm.elements[9]) / pm.elements[5];
    this._q.z = -1.0;
    this._q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    cp.multiplyScalar(2.0 / cp.dot(this._q));
    pm.elements[2] = cp.x;
    pm.elements[6] = cp.y;
    pm.elements[10] = cp.z + 1.0;
    pm.elements[14] = cp.w;

    // 5. Render Layer 0 (hero + midRing) + Layer 4 (openwork silver wire roofs) + Layer 2 (3D volumetric cloud-sea & cumulus twins)
    //    + Layer 1 (2,156 distant mountain palaces & 474 viaducts when includeDistant is enabled)
    reflCam.layers.enable(0);
    reflCam.layers.enable(4);
    if (includeDistant) reflCam.layers.enable(1);
    else reflCam.layers.disable(1);
    reflCam.layers.enable(2);
    reflCam.layers.disable(3);

    // Hide this group's mirrorMesh + excluded overlays during reflection render
    const prevMirrorVis = group.mirrorMesh ? group.mirrorMesh.visible : false;
    if (group.mirrorMesh) group.mirrorMesh.visible = false;
    const prevFbStates = group.panels.map((p) => p.fallbackVisible);
    this._setGroupFallbackVisible(group, false);

    // Guard against unrendered sibling mirror RTs showing black AND main-camera-culled sibling mirrors exposing dark backing slabs!
    const unrenderedSiblings = [];
    const culledSiblingsShown = [];
    for (let gi = 0; gi < this.planeGroups.length; gi++) {
      const og = this.planeGroups[gi];
      if (og === group || og.isSheenGlaze) continue;
      if (og.assignedSlot && og.assignedSlot.lastRenderedFrame <= 0 && og.mirrorMesh && og.mirrorMesh.visible) {
        unrenderedSiblings.push(og);
        og.mirrorMesh.visible = false;
        this._setGroupFallbackVisible(og, true);
      } else if (
        (!og.mirrorMesh || !og.mirrorMesh.visible) &&
        (og.visState === 'backface_culled' || og.visState === 'frustum_culled') &&
        og.normal.dot(reflCam.position) + og.planeD > -0.15 &&
        (!og.boundSphere || this._reflFrustum.intersectsSphere(og.boundSphere))
      ) {
        // Sibling mirror faces AWAY from main camera (so main-pass culled it) yet faces INTO this reflection camera:
        // temporarily show its silvered fallback glass so reflected sibling walls gleam like mirrors instead of bare core slabs!
        culledSiblingsShown.push(og);
        this._setGroupFallbackVisible(og, true);
      }
    }
    this._flushFallbackBatches();

    const prevExcl = this.excludeObjects.map((o) => o.visible);
    for (let i = 0; i < this.excludeObjects.length; i++) this.excludeObjects[i].visible = false;

    if (this.skyDome) {
      this._savedSkyPos.copy(this.skyDome.position);
      this.skyDome.position.copy(reflCam.position);
      this.skyDome.updateMatrixWorld();
    }

    const prevFogOverride = this.sharedUniforms?.uFogCamYOverride ? this.sharedUniforms.uFogCamYOverride.value : -1e9;
    const prevIsMirror = this.sharedUniforms?.uIsMirrorPass ? this.sharedUniforms.uIsMirrorPass.value : 0.0;
    if (this.sharedUniforms?.uIsMirrorPass) this.sharedUniforms.uIsMirrorPass.value = 1.0;
    if (group.isHorizontal && this.sharedUniforms?.uFogCamYOverride) {
      this.sharedUniforms.uFogCamYOverride.value = Math.max(camera.position.y, planePos.y + 0.5);
    }
    if (this.sharedUniforms?.uFogCamParams) {
      updateSharedFogCamParams(this.sharedUniforms, reflCam.position.y);
    }

    if (this.onBeforeMirrorRender) {
      // Project camera position onto this mirror plane so LOD0 radius centers near the viewer's actual sightline on long coplanar walls!
      const signedCamDist = normal.dot(camera.position) + group.planeD;
      this._toPanel.copy(camera.position).addScaledVector(normal, -signedCamDist);
      this.onBeforeMirrorRender(this._toPanel, group, rank, this._reflFrustum, this._worldClipPlane);
    }

    const prevRT = renderer.getRenderTarget();
    const prevXr = renderer.xr.enabled;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevShadowNeeds = renderer.shadowMap.needsUpdate;

    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    if (slot.msaaAnchor && slot.msaaAnchor.rt) {
      // c91 Shared MSAA Scratch Render + Single-Blit Direct Resolve into slotRT (saves -16 MB Retina / -3.5 MB Mobile VRAM, 0 extra copies!)
      const anchorRT = slot.msaaAnchor.rt;
      if (!slot.msaaAnchor._glInited) {
        renderer.initRenderTarget(anchorRT);
        slot.msaaAnchor._glInited = true;
      }
      if (!slot._glInited) {
        renderer.initRenderTarget(slotRT);
        slot._glInited = true;
      }
      const anchorProps = renderer.properties.get(anchorRT);
      const slotProps = renderer.properties.get(slotRT);
      const savedFbo = anchorProps?.__webglFramebuffer;
      const savedGenMip = anchorRT.texture.generateMipmaps;
      anchorRT.texture.generateMipmaps = false;
      if (savedFbo && slotProps?.__webglFramebuffer) {
        // Point anchor's resolve target to slotRT's FBO BEFORE renderer.render() so Three.js's end-of-render
        // updateMultisampleRenderTarget() blits directly from anchor's MSAA RBs into slotRT's color texture!
        anchorProps.__webglFramebuffer = slotProps.__webglFramebuffer;
      }
      renderer.setRenderTarget(anchorRT);
      renderer.state.buffers.depth.setMask(true);
      renderer.clear();
      renderer.render(scene, reflCam);
      renderer.setRenderTarget(prevRT);
      anchorRT.texture.generateMipmaps = savedGenMip;
      if (savedFbo) {
        anchorProps.__webglFramebuffer = savedFbo;
      }
      // c93 Regenerate hardware mipmaps on resolved slotRT color texture when enabled (wet ground sheen RT!)
      if (slotRT.texture.generateMipmaps) {
        const gl = renderer.getContext();
        const texObj = renderer.properties.get(slotRT.texture)?.__webglTexture;
        if (texObj) {
          gl.bindTexture(gl.TEXTURE_2D, texObj);
          gl.generateMipmap(gl.TEXTURE_2D);
          renderer.state.reset();
        }
      }
      invalidateDiscardableAttachments(renderer, anchorRT);
    } else {
      if (slot.depthAnchor && slot.depthAnchor.rt && !slot._depthAttached) {
        const anchorRT = slot.depthAnchor.rt;
        if (!slot.depthAnchor._glInited) {
          renderer.initRenderTarget(anchorRT);
          slot.depthAnchor._glInited = true;
        }
        if (!slot._glInited) {
          renderer.initRenderTarget(slotRT);
          slot._glInited = true;
        }
        const sharedRb = renderer.properties.get(anchorRT)?.__webglDepthbuffer;
        const slotProps = renderer.properties.get(slotRT);
        const slotFbo = slotProps?.__webglFramebuffer;
        if (sharedRb && slotFbo) {
          const gl = renderer.getContext();
          const prevDrawFbo = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, slotFbo);
          gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, sharedRb);
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, prevDrawFbo);
          slotProps.__webglDepthbuffer = sharedRb;
          slotRT.depthBuffer = true;
          slot._sharedDepthRenderer = renderer;
          slot._depthAttached = true;
        }
      }
      renderer.setRenderTarget(slotRT);
      renderer.state.buffers.depth.setMask(true);
      renderer.clear();
      renderer.render(scene, reflCam);
      renderer.setRenderTarget(prevRT);
      // c79 TBDR Tile-Store Hint: discard mirror MSAA scratch / depth renderbuffers after resolve (MTLStoreActionDontCare!)
      invalidateDiscardableAttachments(renderer, slotRT);
    }
    renderer.xr.enabled = prevXr;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.shadowMap.needsUpdate = prevShadowNeeds;

    if (this.skyDome) {
      this.skyDome.position.copy(this._savedSkyPos);
      this.skyDome.updateMatrixWorld();
    }

    if (this.sharedUniforms?.uIsMirrorPass) {
      this.sharedUniforms.uIsMirrorPass.value = prevIsMirror;
    }
    if (this.sharedUniforms?.uFogCamYOverride) {
      this.sharedUniforms.uFogCamYOverride.value = prevFogOverride;
      if (this.sharedUniforms.uFogCamParams) updateSharedFogCamParams(this.sharedUniforms, camera.position.y);
    }

    for (let i = 0; i < this.excludeObjects.length; i++) this.excludeObjects[i].visible = prevExcl[i];
    for (let i = 0; i < unrenderedSiblings.length; i++) {
      const og = unrenderedSiblings[i];
      if (og.mirrorMesh) og.mirrorMesh.visible = true;
      this._setGroupFallbackVisible(og, false);
    }
    for (let i = 0; i < culledSiblingsShown.length; i++) {
      this._setGroupFallbackVisible(culledSiblingsShown[i], false);
    }
    if (group.mirrorMesh) group.mirrorMesh.visible = prevMirrorVis;
    let groupFbRestored = false;
    for (let i = 0; i < group.panels.length; i++) {
      const p = group.panels[i];
      if (p.fallbackBatch && p.fallbackVisible !== prevFbStates[i]) {
        p.fallbackVisible = prevFbStates[i];
        p.fallbackBatch.mesh.setMatrixAt(p.fallbackIdx, prevFbStates[i] ? p.fallbackMatrix : this._zeroMat);
        p.fallbackBatch.dirty = true;
        groupFbRestored = true;
      }
    }
    if (unrenderedSiblings.length > 0 || culledSiblingsShown.length > 0 || groupFbRestored) {
      this._flushFallbackBatches();
    }

    slot.renderedGroupId = group.id;
    slot.lastRenderedFrame = this._frame;
    slot.lastRenderedTimeMs = performance.now();
    slot.renderedCamPos.copy(camera.position);
    slot.renderedCamQuat.copy(camera.quaternion);
    slot.renderedFov = camera.fov;
    slot.renderedAspect = camera.aspect;
    slot.renderedTexMat.copy(worldTexMat);
    group.dirtyFrames = 0;
    group.lastCacheOk = true;
    group.lastTransErrM = 0;
    group.lastAngularErr = 0;
    return true;
  }

  /**
   * Per-frame visibility culling, sticky slot allocation & frame-paced planar rendering.
   * - Static / jumps / recorded video (`forceAll = true`): ALL up to 12+1 active planes render synchronously!
   * - Continuous live exploration: primary foreground plane updates every frame (100%), close secondary
   *   plane (<22m) updates every non-shadow frame, and remaining visible building mirror planes (up to 10 more!)
   *   update round-robin 2/frame (keeping ALL visible building walls genuinely live-reflected at high FPS!).
   */
  update(renderer, scene, camera, { forceAll = false, shadowUpdated = false } = {}) {
    this._frame++;
    camera.updateMatrixWorld();
    const posDeltaSq = this._prevCamPos.distanceToSquared(camera.position);
    const quatDot = Math.abs(this._prevCamQuat.dot(camera.quaternion));
    const camMoved = posDeltaSq > 1e-4 || quatDot < 0.9999985;
    const jumped = posDeltaSq > 25.0;
    const syncAll = forceAll || jumped;
    const shadowBusy = Boolean(shadowUpdated) && !syncAll;
    this._prevCamPos.copy(camera.position);
    this._prevCamQuat.copy(camera.quaternion);
    camera.getWorldDirection(this._camFwd);
    this._projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._projScreen);

    // 1. Reset visibility & score every Coplanar MirrorPlaneGroup based on its closest visible front-facing panel
    const visibleSheen = [];
    const visibleGroups = [];

    for (let gi = 0; gi < this.planeGroups.length; gi++) {
      const g = this.planeGroups[gi];
      g.visibleThisFrame = false;
      g.lastScore = 1e9;
      g.minDist = 1e9;
      g.minSurfaceDist = 1e9;

      if (this.forceHideAll) {
        if (g.mirrorMesh) g.mirrorMesh.visible = false;
        this._setGroupFallbackVisible(g, true);
        continue;
      }

      // Plane-level front-facing test: camera must be on the reflective (+normal) side of the plane!
      const signedDist = g.normal.dot(camera.position) + g.planeD;
      if (signedDist < (g.isHorizontal ? -0.35 : -0.12)) {
        if (g.mirrorMesh) g.mirrorMesh.visible = false;
        this._setGroupFallbackVisible(g, false);
        g.dirtyFrames = 0;
        g.visState = 'backface_culled';
        continue;
      }

      // c73 Group-level bounding-sphere frustum early-out (skips off-frustum mirror plane groups in 1 sphere test -> -70% mirror JS CPU!)
      if (g.boundSphere && !this._frustum.intersectsSphere(g.boundSphere)) {
        if (g.mirrorMesh) g.mirrorMesh.visible = false;
        this._setGroupFallbackVisible(g, false);
        g.dirtyFrames = 0;
        g.visState = 'frustum_culled';
        continue;
      }

      // True projected screen-area + facing-angle + screen-center importance across ALL visible bays in this coplanar plane!
      // Prevents edge-on sliver walls or distant upper tower facets from stealing planar slots from front-facing hero palace halls!
      let importance = 0.0;
      let bestDist = 1e9;
      let bestSurfaceDist = 1e9;
      let anyInFrustum = false;
      let anyWithinMaxDist = false;

      for (let pi = 0; pi < g.panels.length; pi++) {
        const p = g.panels[pi];
        this._toPanel.subVectors(p.worldPos, camera.position);
        const dist = this._toPanel.length();
        this._sphere.set(p.worldPos, p.boundRadius);
        if (!this._frustum.intersectsSphere(this._sphere)) continue;
        anyInFrustum = true;
        if (dist >= p.maxDist) continue;

        const invDist = 1.0 / Math.max(dist, 0.5);
        // Facing cosine: 1.0 when head-on, 0.0 when edge-on
        const facing = Math.max(0.0, -this._toPanel.dot(g.normal) * invDist);
        if (!g.isHorizontal && facing < 0.035 && dist > 26.0) continue; // preserve oblique corridor mirror walls!

        anyWithinMaxDist = true;
        const viewDot = Math.max(0.0, this._toPanel.dot(this._camFwd) * invDist);
        const centerWeight = 0.22 + 1.48 * viewDot * viewDot;
        const facingWeight = g.isHorizontal ? 0.55 + 0.45 * facing : Math.pow(Math.max(facing, 0.12), 0.72);
        const projArea = (p.area * facingWeight) / (dist * dist + 24.0);
        importance += projArea * centerWeight * Math.max(p.priority, 0.2);
        if (dist < bestDist) bestDist = dist;
        const surfDist = Math.max(0.0, dist - p.boundRadius);
        if (surfDist < bestSurfaceDist) bestSurfaceDist = surfDist;
      }

      if (anyWithinMaxDist && importance > 0.0) {
        g.visibleThisFrame = true;
        g.lastScore = -importance;
        g.minDist = bestDist;
        g.minSurfaceDist = bestSurfaceDist;
        if (g.isSheenGlaze) visibleSheen.push(g);
        else visibleGroups.push(g);
      } else {
        if (g.mirrorMesh) g.mirrorMesh.visible = false;
        this._setGroupFallbackVisible(g, anyInFrustum);
      }
    }

    visibleGroups.sort((a, b) => a.lastScore - b.lastScore);
    const activeGroups = visibleGroups.slice(0, this.maxPlanarSlots);
    const fallbackGroups = visibleGroups.slice(this.maxPlanarSlots);
    const activeSet = new Set(activeGroups);

    // 2. Release slots owned by groups no longer in top 12 (c73: ALWAYS reset lastRenderedFrame & renderedGroupId so recycled slots NEVER leak stale textures!)
    for (let si = 0; si < this._slotPool.length; si++) {
      const slot = this._slotPool[si];
      if (slot.ownerGroup && !activeSet.has(slot.ownerGroup)) {
        slot.ownerGroup.assignedSlot = null;
        slot.ownerGroup.dirtyFrames = 0;
        slot.ownerGroup = null;
        slot.renderedGroupId = -1;
        slot.lastRenderedFrame = -999;
      }
    }

    // 3. Sticky slot assignment (keeps existing RT bindings -> ZERO pop/flicker across frames!)
    const newlyAssigned = new Set();
    for (let i = 0; i < activeGroups.length; i++) {
      const g = activeGroups[i];
      if (g.assignedSlot) continue;
      // Prefer high-res slots (0..heroSlotCount-1) for top-ranked groups
      let chosen = null;
      if (i < this.heroSlotCount) {
        for (let si = 0; si < this.heroSlotCount; si++) {
          if (!this._slotPool[si].ownerGroup) { chosen = this._slotPool[si]; break; }
        }
      }
      if (!chosen) {
        for (let si = this._slotPool.length - 1; si >= 0; si--) {
          if (!this._slotPool[si].ownerGroup) { chosen = this._slotPool[si]; break; }
        }
      }
      if (chosen) {
        chosen.ownerGroup = g;
        chosen.renderedGroupId = -1;
        chosen.lastRenderedFrame = -999;
        g.assignedSlot = chosen;
        g.dirtyFrames = 0;
        newlyAssigned.add(g);
      }
    }

    // 4. Toggle visible merged group mirrorMesh vs instanced fallback cleanly (strictly mutually exclusive -> ZERO z-fighting & ZERO stale recycled-slot texture leaks!)
    for (const g of activeGroups) {
      const slot = g.assignedSlot;
      const hasOwnRT = Boolean(slot && slot.rt && slot.renderedGroupId === g.id && slot.lastRenderedFrame > 0);
      const slotReady = Boolean(slot && (syncAll || (!newlyAssigned.has(g) && hasOwnRT)));
      if (g.mirrorMesh) g.mirrorMesh.visible = slotReady;
      this._setGroupFallbackVisible(g, !slotReady);
    }
    for (const g of fallbackGroups) {
      if (g.mirrorMesh) g.mirrorMesh.visible = false;
      this._setGroupFallbackVisible(g, true);
      g.dirtyFrames = 0;
      g.visState = 'fallback_overflow';
    }
    this._flushFallbackBatches();

    // 5 & 6. c94 Synchronous Foreground Ground/Water + Dedicated Wall-Mirror Scheduler:
    // - Primary visible foreground ground/water surface (141m wet avenue OR closest visible reflecting pool within groundSyncMaxDist)
    //   renders 100% SYNCHRONOUSLY EVERY MOVING/ROTATING FRAME with EXACT current camera matrix (useGuardBand=false, like native Reflector!):
    //   ZERO guard-band edge stretching, ZERO slow-walk beat-frequency stepping, ZERO shadowBusy freeze, ZERO wall-mirror starvation!
    // - When camera is 100% stationary (<0.1mm & <0.02deg), reuses exact stationary RT at 0ms cost.
    // - Wall mirrors & secondary pools run in their own separate budget channel so neither starves the other!
    let renderedPasses = 0;
    let groundSyncPasses = 0;
    let wallSyncPasses = 0;
    let wallPasses = 0;
    let homographyCacheHits = 0;
    let primaryGroundGroup = null;
    let primaryWallGroup = null;
    const activeRankMap = new Map();
    for (let i = 0; i < activeGroups.length; i++) activeRankMap.set(activeGroups[i], i);

    // Export up to 4 visible active horizontal reflective AABBs + up to 2 close vertical mirror planes for reflection-safe TAA reprojection!
    this.visibleHorizontalRects.length = 0;
    this.visibleVerticalMirrors.length = 0;
    const pushHorizRects = (g) => {
      if (!g || !g.isHorizontal || this.visibleHorizontalRects.length >= 4) return;
      for (let pi = 0; pi < g.panels.length && this.visibleHorizontalRects.length < 4; pi++) {
        const p = g.panels[pi];
        this._sphere.set(p.worldPos, p.boundRadius);
        if (!this._frustum.intersectsSphere(this._sphere)) continue;
        this.visibleHorizontalRects.push({
          minX: p.aabbMinX - 0.35,
          maxX: p.aabbMaxX + 0.35,
          minZ: p.aabbMinZ - 0.35,
          maxZ: p.aabbMaxZ + 0.35,
          y: p.worldPos.y
        });
      }
    };
    const pushVertMirrors = (g) => {
      if (!g || g.isHorizontal || g.isSheenGlaze || g.minSurfaceDist > this.wallSyncMaxDist || this.visibleVerticalMirrors.length >= 2) return;
      for (let pi = 0; pi < g.panels.length && this.visibleVerticalMirrors.length < 2; pi++) {
        const p = g.panels[pi];
        this._sphere.set(p.worldPos, p.boundRadius);
        if (!this._frustum.intersectsSphere(this._sphere)) continue;
        this.visibleVerticalMirrors.push({
          nx: g.normal.x,
          ny: g.normal.y,
          nz: g.normal.z,
          planeD: g.planeD,
          minX: p.aabbMinX - 0.32,
          maxX: p.aabbMaxX + 0.32,
          minY: p.aabbMinY - 0.32,
          maxY: p.aabbMaxY + 0.32,
          minZ: p.aabbMinZ - 0.32,
          maxZ: p.aabbMaxZ + 0.32
        });
      }
    };
    for (const sg of visibleSheen) pushHorizRects(sg);
    for (const g of activeGroups) {
      if (g.isHorizontal) pushHorizRects(g);
      else pushVertMirrors(g);
    }

    if (syncAll) {
      for (const sg of visibleSheen) {
        if (sg.mirrorMesh) sg.mirrorMesh.visible = true;
        this._sheenSlot.ownerGroup = sg;
        if (this._renderPlaneGroup(sg, this._sheenSlot, renderer, scene, camera, true, false, 0)) {
          renderedPasses++;
          groundSyncPasses++;
        }
      }
      for (let i = 0; i < activeGroups.length; i++) {
        const g = activeGroups[i];
        if (!g.assignedSlot) continue;
        const includeDistant = i <= this.distantReflectMaxRank;
        if (this._renderPlaneGroup(g, g.assignedSlot, renderer, scene, camera, includeDistant, false, i)) {
          renderedPasses++;
          if (g.isHorizontal) groundSyncPasses++;
          else wallPasses++;
          if (g.mirrorMesh) g.mirrorMesh.visible = true;
          this._setGroupFallbackVisible(g, false);
        }
      }
    } else if (this.maxLivePassesPerFrame !== null) {
      // Stage A (c94): Identify primary visible foreground ground/water reflector & sync it 100% per-frame with exact camera!
      if (this.syncPrimaryGround) {
        let primarySlot = null;
        let primaryIsSheen = false;
        let primaryRank = 0;
        for (const sg of visibleSheen) {
          if (sg.minSurfaceDist < this.groundSyncMaxDist) {
            primaryGroundGroup = sg;
            primarySlot = this._sheenSlot;
            primaryIsSheen = true;
            primaryRank = 0;
            break;
          }
        }
        if (!primaryGroundGroup) {
          for (let i = 0; i < activeGroups.length; i++) {
            const g = activeGroups[i];
            if (g.isHorizontal && !g.isSheenGlaze && g.assignedSlot && g.minSurfaceDist < this.groundSyncMaxDist) {
              primaryGroundGroup = g;
              primarySlot = g.assignedSlot;
              primaryIsSheen = false;
              primaryRank = i;
              break;
            }
          }
        }

        if (primaryGroundGroup && primarySlot) {
          if (primaryGroundGroup.mirrorMesh) primaryGroundGroup.mirrorMesh.visible = true;
          if (!primaryIsSheen) this._setGroupFallbackVisible(primaryGroundGroup, false);
          const hasValidRT = Boolean(
            primarySlot.rt &&
            primarySlot.ownerGroup === primaryGroundGroup &&
            primarySlot.renderedGroupId === primaryGroundGroup.id &&
            primarySlot.lastRenderedFrame > 0 &&
            !newlyAssigned.has(primaryGroundGroup)
          );
          // Strict exact-camera stationarity check (<0.1mm translation & <0.02deg rotation):
          // NEVER spoof synchronization with stale frames or guard-band stretching during movement or rotation!
          const exactSameCam =
            hasValidRT &&
            primarySlot.renderedCamPos.distanceToSquared(camera.position) < 1e-8 &&
            Math.abs(primarySlot.renderedCamQuat.dot(camera.quaternion)) > 0.99999995 &&
            Math.abs(primarySlot.renderedFov - camera.fov) < 0.005 &&
            Math.abs(primarySlot.renderedAspect - camera.aspect) < 0.002;
          if (!exactSameCam) {
            primarySlot.ownerGroup = primaryGroundGroup;
            const includeDistant = primaryIsSheen ? true : primaryRank <= this.distantReflectMaxRank;
            if (this._renderPlaneGroup(primaryGroundGroup, primarySlot, renderer, scene, camera, includeDistant, false, primaryRank)) {
              renderedPasses++;
              groundSyncPasses++;
              if (primaryGroundGroup.mirrorMesh) primaryGroundGroup.mirrorMesh.visible = true;
              if (!primaryIsSheen) this._setGroupFallbackVisible(primaryGroundGroup, false);
            }
          } else {
            primaryGroundGroup.dirtyFrames = 0;
            primaryGroundGroup.lastCacheOk = true;
            primaryGroundGroup.lastTransErrM = 0;
            primaryGroundGroup.lastAngularErr = 0;
            homographyCacheHits++;
          }
        }
      }

      // Stage A2 (c111): Synchronous Primary Near Vertical Mirror Wall (exact current camera every moving/turning frame -> ZERO stepping/stutter!)
      // Independent of ground sync so close architectural mirror walls NEVER freeze waiting for dirtyFrames >= 2!
      if (this.syncPrimaryWall) {
        let primaryWallRank = -1;
        for (let i = 0; i < activeGroups.length; i++) {
          const g = activeGroups[i];
          if (!g.isHorizontal && !g.isSheenGlaze && g.assignedSlot && g.minSurfaceDist < this.wallSyncMaxDist) {
            primaryWallGroup = g;
            primaryWallRank = i;
            break;
          }
        }
        if (primaryWallGroup && primaryWallGroup.assignedSlot) {
          const wSlot = primaryWallGroup.assignedSlot;
          const hasValidRT = Boolean(
            wSlot.rt &&
            wSlot.ownerGroup === primaryWallGroup &&
            wSlot.renderedGroupId === primaryWallGroup.id &&
            wSlot.lastRenderedFrame > 0 &&
            !newlyAssigned.has(primaryWallGroup)
          );
          const exactSameCam =
            hasValidRT &&
            wSlot.renderedCamPos.distanceToSquared(camera.position) < 1e-8 &&
            Math.abs(wSlot.renderedCamQuat.dot(camera.quaternion)) > 0.99999995 &&
            Math.abs(wSlot.renderedFov - camera.fov) < 0.005 &&
            Math.abs(wSlot.renderedAspect - camera.aspect) < 0.002;
          if (!exactSameCam) {
            wSlot.ownerGroup = primaryWallGroup;
            const includeDistant = primaryWallRank <= this.distantReflectMaxRank;
            if (this._renderPlaneGroup(primaryWallGroup, wSlot, renderer, scene, camera, includeDistant, false, primaryWallRank)) {
              renderedPasses++;
              wallSyncPasses++;
              wallPasses++;
              if (primaryWallGroup.mirrorMesh) primaryWallGroup.mirrorMesh.visible = true;
              this._setGroupFallbackVisible(primaryWallGroup, false);
            }
          } else {
            primaryWallGroup.dirtyFrames = 0;
            primaryWallGroup.lastCacheOk = true;
            primaryWallGroup.lastTransErrM = 0;
            primaryWallGroup.lastAngularErr = 0;
            homographyCacheHits++;
          }
        }
      }

      // Stage B: Bounded budget channel for simultaneous SECONDARY vertical mirror walls & non-primary pools/sheen!
      const candidates = [];
      const cleanCached = [];
      let hasUrgentDirty = false;
      let hasCloseHeroWallDirty = false;

      for (const sg of visibleSheen) {
        if (sg === primaryGroundGroup) continue;
        if (sg.mirrorMesh) sg.mirrorMesh.visible = true;
        const hasValidRT = Boolean(
          this._sheenSlot.rt &&
          this._sheenSlot.renderedGroupId === sg.id &&
          this._sheenSlot.lastRenderedFrame > 0 &&
          this._sheenSlot.ownerGroup === sg
        );
        const cacheOk = hasValidRT && this._isSlotCacheOpticallyValid(sg, this._sheenSlot, camera);
        sg.lastCacheOk = cacheOk;
        const age = hasValidRT ? this._frame - this._sheenSlot.lastRenderedFrame : 999;
        if (!hasValidRT) {
          sg.dirtyFrames = (sg.dirtyFrames || 0) + 1;
          candidates.push({ g: sg, slot: this._sheenSlot, rank: 0, isSheen: true, urgency: 2200 });
        } else if (!cacheOk) {
          sg.dirtyFrames = (sg.dirtyFrames || 0) + 1;
          candidates.push({ g: sg, slot: this._sheenSlot, rank: 0, isSheen: true, urgency: 240 + sg.dirtyFrames * 140 });
        } else {
          sg.dirtyFrames = 0;
          cleanCached.push({ g: sg, slot: this._sheenSlot, rank: 0, isSheen: true, age });
          homographyCacheHits++;
        }
      }

      for (let i = 0; i < activeGroups.length; i++) {
        const g = activeGroups[i];
        if (g === primaryGroundGroup || g === primaryWallGroup) continue;
        const slot = g.assignedSlot;
        if (!slot) continue;
        const hasValidRT = Boolean(!newlyAssigned.has(g) && slot.rt && slot.renderedGroupId === g.id && slot.lastRenderedFrame > 0);
        if (!hasValidRT) {
          g.lastCacheOk = false;
          g.dirtyFrames = (g.dirtyFrames || 0) + 1;
          if (i <= 1) {
            hasUrgentDirty = true;
            if (g.minSurfaceDist < 24.0) hasCloseHeroWallDirty = true;
          }
          const initUrgency = i <= 1 ? 10000 - i * 10 : Math.min(640, 260 - i * 12 + g.dirtyFrames * 42);
          candidates.push({ g, slot, rank: i, isSheen: false, urgency: initUrgency });
        } else {
          const cacheOk = this._isSlotCacheOpticallyValid(g, slot, camera);
          g.lastCacheOk = cacheOk;
          const age = this._frame - slot.lastRenderedFrame;
          if (!cacheOk || (camMoved && age >= 45)) {
            g.dirtyFrames = cacheOk ? 0 : (g.dirtyFrames || 0) + 1;
            const rankWeight = i === 0 ? 1.80 : i === 1 ? 1.55 : i === 2 ? 1.05 : 0.72;
            const distBoost = g.minDist < 26.0 ? 1.35 : g.minDist < 48.0 ? 1.15 : 1.0;
            const promoBoost = (!cacheOk && i <= 1 && age > 4) ? 2000 + age * 12 : 0;
            const fgPoolBoost = (i === 0 && g.minDist < 18.0 && g.dirtyFrames >= 1) ? 450 : 0;
            const starveBoost =
              (i === 0 && g.minDist < 18.0 && g.dirtyFrames >= 4) ? 4400 + g.dirtyFrames * 80 :
              (i === 0 && g.dirtyFrames >= 5) ? 4300 + g.dirtyFrames * 60 :
              (i === 1 && g.minDist < 26.0 && g.dirtyFrames >= 6) ? 4200 + g.dirtyFrames * 50 :
              (i <= 1 && g.minDist < 22.0 && g.dirtyFrames >= 3) ? 1650 + g.dirtyFrames * 40 :
              (i <= 1 && g.dirtyFrames >= 4) ? 820 + g.dirtyFrames * 20 :
              (i <= 1 && g.dirtyFrames >= 3) ? 620 + g.dirtyFrames * 15 :
              (i === 2 && g.dirtyFrames >= 7) ? 540 + g.dirtyFrames * 18 :
              (i === 3 && g.dirtyFrames >= 10) ? 510 + g.dirtyFrames * 16 :
              (i >= 4 && g.dirtyFrames >= 14) ? 480 + g.dirtyFrames * 14 : 0;
            if (i <= 1 && g.dirtyFrames >= 4) hasUrgentDirty = true;
            if (this.wallPassWhenGroundSync === 'nearDirtyMobile') {
              if (i === 0 && g.minSurfaceDist < 24.0 && g.dirtyFrames >= 3) hasCloseHeroWallDirty = true;
            } else if (i <= 1 && ((g.minSurfaceDist < 28.0 && g.dirtyFrames >= 2) || g.dirtyFrames >= 4)) {
              hasCloseHeroWallDirty = true;
            }
            const urgency = Math.max(g.dirtyFrames, camMoved && age >= 45 ? 12 : 0) * rankWeight * distBoost + fgPoolBoost + starveBoost + promoBoost;
            candidates.push({ g, slot, rank: i, isSheen: false, urgency });
          } else {
            g.dirtyFrames = 0;
            cleanCached.push({ g, slot, rank: i, isSheen: false, age });
            homographyCacheHits++;
          }
        }
      }

      // Compute bounded secondary wall-mirror budget (explicit multi-mirror pacing without GPU melt!):
      // - Desktop: primaryGround (sync) + primaryWall (sync) + up to maxExtraWallPasses (1) for simultaneous 2nd/3rd visible walls!
      // - Mobile: max 2 total planar passes/frame (primaryGround + primaryWall, or primaryWall + 1 secondary when no ground active).
      let extraWallBudget = this.maxExtraWallPasses;
      if (groundSyncPasses > 0 && wallSyncPasses > 0) {
        extraWallBudget = this.wallPassWhenGroundSync === 'nearDirtyMobile' ? 0 : Math.min(extraWallBudget, hasCloseHeroWallDirty ? 1 : 0);
      } else if (groundSyncPasses > 0 && wallSyncPasses === 0) {
        if (this.wallPassWhenGroundSync === 'nearDirtyMobile') {
          extraWallBudget = hasCloseHeroWallDirty ? 1 : 0;
        }
      }
      if (shadowBusy) {
        if (this.shadowCollisionPolicy === 'A') {
          extraWallBudget = hasUrgentDirty ? Math.min(extraWallBudget, 1) : 0;
        } else if (this.shadowCollisionPolicy === 'B') {
          extraWallBudget = 0;
        } else {
          if (hasUrgentDirty && this._consecutiveShadowSkips >= 2) {
            extraWallBudget = Math.min(extraWallBudget, 1);
            this._consecutiveShadowSkips = 0;
          } else {
            extraWallBudget = 0;
            this._consecutiveShadowSkips++;
          }
        }
      } else {
        this._consecutiveShadowSkips = 0;
      }

      let extraWallDone = 0;
      if (extraWallBudget > 0 && candidates.length > 0) {
        candidates.sort((a, b) => b.urgency - a.urgency);
        for (let k = 0; k < candidates.length && extraWallDone < extraWallBudget; k++) {
          const item = candidates[k];
          if (item.isSheen) {
            item.slot.ownerGroup = item.g;
            if (this._renderPlaneGroup(item.g, item.slot, renderer, scene, camera, true, true, 0)) {
              renderedPasses++;
              wallPasses++;
              extraWallDone++;
            }
          } else {
            const includeDistant = item.rank <= this.distantReflectMaxRank;
            if (this._renderPlaneGroup(item.g, item.slot, renderer, scene, camera, includeDistant, true, item.rank)) {
              renderedPasses++;
              wallPasses++;
              extraWallDone++;
              if (item.g.mirrorMesh) item.g.mirrorMesh.visible = true;
              this._setGroupFallbackVisible(item.g, false);
            }
          }
        }
      } else if (extraWallBudget > 0 && groundSyncPasses === 0 && wallSyncPasses === 0 && cleanCached.length > 0 && this._frame % 30 === 0) {
        cleanCached.sort((a, b) => a.slot.lastRenderedFrame - b.slot.lastRenderedFrame);
        const item = cleanCached[0];
        if (item.isSheen) {
          item.slot.ownerGroup = item.g;
          // Keep guard band enabled on cached refreshes so a turn on frame 31 never hits 0-deg edge clamping!
          if (this._renderPlaneGroup(item.g, item.slot, renderer, scene, camera, true, true, 0)) {
            renderedPasses++;
            wallPasses++;
          }
        } else {
          const includeDistant = item.rank <= this.distantReflectMaxRank;
          if (this._renderPlaneGroup(item.g, item.slot, renderer, scene, camera, includeDistant, true, item.rank)) {
            renderedPasses++;
            wallPasses++;
            if (item.g.mirrorMesh) item.g.mirrorMesh.visible = true;
            this._setGroupFallbackVisible(item.g, false);
          }
        }
        homographyCacheHits = Math.max(0, homographyCacheHits - 1);
      }
    } else {
      // Uncapped Ultra mode (maxLivePassesPerFrame === null)
      for (const sg of visibleSheen) {
        if (sg.mirrorMesh) sg.mirrorMesh.visible = true;
        const hasValidRT = Boolean(this._sheenSlot.rt && this._sheenSlot.renderedGroupId === sg.id && this._sheenSlot.lastRenderedFrame > 0 && this._sheenSlot.ownerGroup === sg);
        if (!shadowBusy || !hasValidRT) {
          if (!hasValidRT || !this._isSlotCacheOpticallyValid(sg, this._sheenSlot, camera)) {
            this._sheenSlot.ownerGroup = sg;
            if (this._renderPlaneGroup(sg, this._sheenSlot, renderer, scene, camera, true, false, 0)) renderedPasses++;
          } else {
            homographyCacheHits++;
          }
        }
      }
      const toRender = [];
      for (let i = 0; i < activeGroups.length; i++) {
        const g = activeGroups[i];
        if (!g.assignedSlot) continue;
        if (newlyAssigned.has(g) || !g.assignedSlot.rt || g.assignedSlot.renderedGroupId !== g.id || g.assignedSlot.lastRenderedFrame < 0 || !this._isSlotCacheOpticallyValid(g, g.assignedSlot, camera)) {
          toRender.push(g);
        } else {
          homographyCacheHits++;
        }
      }
      const perFrameBudget = shadowBusy ? 1 : (visibleSheen.length > 0 ? 1 : 2);
      for (let k = 0; k < toRender.length && (k < perFrameBudget || newlyAssigned.has(toRender[k])); k++) {
        const g = toRender[k];
        const rank = activeRankMap.get(g) ?? 99;
        const includeDistant = rank <= this.distantReflectMaxRank;
        if (this._renderPlaneGroup(g, g.assignedSlot, renderer, scene, camera, includeDistant, true, rank)) {
          renderedPasses++;
          if (g.mirrorMesh) g.mirrorMesh.visible = true;
          this._setGroupFallbackVisible(g, false);
        }
      }
    }

    this._flushFallbackBatches();
    if (renderedPasses > 0) {
      if (!syncAll) this._lastGlobalLiveMirrorFrame = this._frame;
      if (this.onAfterMirrorsRender) this.onAfterMirrorsRender();
    }

    // c73 Honest Visibility-Grouped & Optical-Validity-Grouped Telemetry:
    // Distinguishes pixel-exact stationary/homography cache hits (`live_optical_cache`, dirtyFrames=0)
    // from TRUE visible optically-dirty lag (`live_dirty_lag`, dirtyFrames>0) and fallback-waiting re-entries!
    const rankAges = [];
    let sheenAge = null;
    let sheenDirtyAge = null;
    let fallbackWaitingCount = 0;

    for (const sg of visibleSheen) {
      const mVis = Boolean(sg.mirrorMesh && sg.mirrorMesh.visible);
      const valid = this._sheenSlot.ownerGroup === sg && this._sheenSlot.renderedGroupId === sg.id && this._sheenSlot.lastRenderedFrame > 0;
      const age = mVis && valid ? this._frame - this._sheenSlot.lastRenderedFrame : null;
      const dirty = mVis ? (sg.dirtyFrames || 0) : null;
      sg.visState = !mVis ? 'fallback_waiting' : age === 0 ? 'live_fresh' : sg.lastCacheOk ? 'live_optical_cache' : 'live_dirty_lag';
      if (sheenAge === null) sheenAge = age;
      if (sheenDirtyAge === null) sheenDirtyAge = dirty;
      rankAges.push({
        rank: -1,
        id: sg.id,
        isSheen: true,
        mVis,
        minDist: +sg.minDist.toFixed(1),
        ageFrames: age,
        dirtyFrames: dirty,
        opticalValid: Boolean(sg.lastCacheOk),
        transErrM: +(sg.lastTransErrM || 0).toFixed(2),
        visState: sg.visState
      });
    }
    let nearDirtyMax = 0;
    let farDirtyMax = 0;
    for (let i = 0; i < activeGroups.length; i++) {
      const g = activeGroups[i];
      const slot = g.assignedSlot;
      const mVis = Boolean(g.mirrorMesh && g.mirrorMesh.visible);
      const valid = Boolean(slot && slot.renderedGroupId === g.id && slot.lastRenderedFrame > 0);
      const age = mVis && valid ? this._frame - slot.lastRenderedFrame : null;
      const dirty = mVis ? (g.dirtyFrames || 0) : null;
      const isHeroRange = g.minDist < 45.0;
      if (!mVis) fallbackWaitingCount++;
      else if (dirty !== null) {
        if (isHeroRange && dirty > nearDirtyMax) nearDirtyMax = dirty;
        if (!isHeroRange && dirty > farDirtyMax) farDirtyMax = dirty;
      }
      g.visState = !mVis ? 'fallback_waiting' : age === 0 ? 'live_fresh' : g.lastCacheOk ? 'live_optical_cache' : 'live_dirty_lag';
      rankAges.push({
        rank: i,
        id: g.id,
        isSheen: false,
        isHorizontal: Boolean(g.isHorizontal),
        isPrimaryGround: g === primaryGroundGroup,
        isPrimaryWall: g === primaryWallGroup,
        mVis,
        isHeroRange,
        minDist: +g.minDist.toFixed(1),
        importance: +(-g.lastScore).toFixed(4),
        ageFrames: age,
        dirtyFrames: dirty,
        opticalValid: Boolean(g.lastCacheOk),
        transErrM: +(g.lastTransErrM || 0).toFixed(2),
        angularErr: +(g.lastAngularErr || 0).toFixed(4),
        visState: g.visState
      });
    }

    const liveAgeOf = (idx) => {
      const g = activeGroups[idx];
      if (!g || !g.mirrorMesh?.visible || !g.assignedSlot || g.assignedSlot.renderedGroupId !== g.id || g.assignedSlot.lastRenderedFrame <= 0) return null;
      return this._frame - g.assignedSlot.lastRenderedFrame;
    };
    const liveDirtyOf = (idx) => {
      const g = activeGroups[idx];
      if (!g || !g.mirrorMesh?.visible) return null;
      return g.dirtyFrames || 0;
    };

    this.telemetry.visiblePlaneGroups = visibleGroups.length + visibleSheen.length;
    this.telemetry.activePlanarGroups = activeGroups.length + visibleSheen.length;
    this.telemetry.fallbackPlaneGroups = fallbackGroups.length;
    this.telemetry.fallbackWaitingCount = fallbackWaitingCount;
    this.telemetry.camMoving = camMoved;
    this.telemetry.nearDirtyMax = nearDirtyMax;
    this.telemetry.farDirtyMax = farDirtyMax;
    this.telemetry.renderedPassesThisFrame = renderedPasses;
    this.telemetry.groundSyncPassesThisFrame = groundSyncPasses;
    this.telemetry.wallSyncPassesThisFrame = wallSyncPasses;
    this.telemetry.wallPassesThisFrame = wallPasses;
    this.telemetry.primaryGroundGroupId = primaryGroundGroup ? primaryGroundGroup.id : null;
    this.telemetry.primaryWallGroupId = primaryWallGroup ? primaryWallGroup.id : null;
    this.telemetry.homographyCacheHitsThisFrame = homographyCacheHits;
    this.telemetry.sheenAge = sheenAge;
    this.telemetry.sheenDirtyAge = sheenDirtyAge;
    this.telemetry.rank0Age = liveAgeOf(0);
    this.telemetry.rank1Age = liveAgeOf(1);
    this.telemetry.rank2Age = liveAgeOf(2);
    this.telemetry.rank0DirtyAge = liveDirtyOf(0);
    this.telemetry.rank1DirtyAge = liveDirtyOf(1);
    this.telemetry.rank2DirtyAge = liveDirtyOf(2);
    this.telemetry.rankAges = rankAges;
  }

  dispose() {
    const clearSharedDepth = (s) => {
      if (s?.depthAnchor && s?.rt && s?._sharedDepthRenderer) {
        const props = s._sharedDepthRenderer.properties?.get?.(s.rt);
        if (props) props.__webglDepthbuffer = undefined;
      }
    };
    clearSharedDepth(this._sheenSlot);
    if (this._sheenSlot?.rt) this._sheenSlot.rt.dispose();
    for (const s of this._slotPool) {
      clearSharedDepth(s);
      if (s.rt) s.rt.dispose();
    }
    for (const g of this.planeGroups) {
      if (g.mirrorMesh?.geometry) g.mirrorMesh.geometry.dispose();
      if (g.material) g.material.dispose();
    }
    for (const b of this._fallbackBatches) {
      b.mesh.geometry.dispose();
    }
  }
}
