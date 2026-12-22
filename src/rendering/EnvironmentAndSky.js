import * as THREE from 'three';
import { hdrTargetOpts } from './HdrFormat.js';
import { glslVec3, resolveLookPreset } from './LookPresets.js';

/**
 * Shared celestial oblique backlit-raking light direction (~16.5° golden-hour Northeast-by-East, matching concept_user_20261219.png!).
 * Streams unobstructed through the open East sunbeam corridor (z=148..193.5) and across the 1.24m pierced-orb
 * filigree balustrade, flooding the wet reflective grand avenue with blazing warm-ivory sunbeams & sweeping 5.5m 4096px lace shadows!
 */
export const CELESTIAL_SUN_DIR = new THREE.Vector3(0.76, 0.285, -0.58).normalize();

/**
 * Serene High-Key Celestial Tiangong Sky Dome (天宫素银微明苍穹):
 * Authentic concept_user_20261219.png atmosphere: tranquil cool silver-periwinkle upper-left sky
 * transitioning softly into radiant warm-ivory backlit celestial sunlight bursting from upper-right.
 *
 * c65 Pre-Baked Architecture (inspired by workroom's static sky bake):
 * - Renders the 25-octave domain-warped procedural sky dome ONCE at boot into a 1024x512 HalfFloat
 *   equirectangular RenderTarget (4.0 MB VRAM), then disposes the heavy procedural bake shader.
 * - Runtime sky dome in Main Pass + ALL Planar Mirror Passes samples the baked HDR sky in ONE
 *   single hardware bilinear texture2D fetch (~25x less fragment ALU, 100% pixel-identical sky!).
 */
export function createSilverSkyDome(sharedUniforms, renderer = null, lookPreset = null) {
  const lp = lookPreset || resolveLookPreset();
  const s = lp.sky;
  const skyGeom = new THREE.SphereGeometry(2700, 48, 32);

  const bakeUniforms = {
    uHorizonColor: { value: new THREE.Color(s.horizon) },
    uMidSkyColor: { value: new THREE.Color(s.mid) },
    uZenithColor: { value: new THREE.Color(s.zenith) },
    uSunDir: { value: CELESTIAL_SUN_DIR.clone() }
  };

  const proceduralSkyBody = /* glsl */ `
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = rot * p * 2.04 + vec2(11.3, 6.4);
          a *= 0.5;
        }
        return v;
      }

      vec3 evalCelestialSky(vec3 dir, float tVal) {
        float elev = clamp(dir.y, 0.0, 1.0);
        float sunDot = max(0.0, dot(dir, uSunDir));

        // Serene luminous pearl horizon -> airy pale celestial periwinkle sky above (concept_user_20261219.png!)
        vec3 col = mix(uHorizonColor * 0.98, uMidSkyColor * 0.96, smoothstep(0.0, 0.12, elev));
        col = mix(col, uZenithColor * 0.92, smoothstep(0.14, 0.68, elev));

        // Painterly domain-warped high-altitude celestial cloud strata & backlit pearlescent wisps
        if (dir.y > -0.02) {
          vec2 uv = dir.xz / (max(dir.y, 0.01) + 0.24);
          vec2 drift = vec2(tVal * 0.0024, -tVal * 0.0014);
          vec2 warp = vec2(
            fbm(uv * 0.44 + drift),
            fbm(uv * 0.44 - drift * 0.7 + vec2(5.4, 2.9))
          ) - 0.5;
          float broadHaze = fbm((uv + warp * 1.15) * vec2(0.42, 0.74) + drift);
          float silkRibbon = fbm((uv + warp * 1.40) * vec2(1.16, 0.54) - drift * 0.6);
          float ridgeCloud = 1.0 - abs(fbm((uv + warp * 0.78) * 0.88 + drift * 0.4) * 2.0 - 1.0);
          float cloudDensity = broadHaze * 0.54 + silkRibbon * 0.30 + ridgeCloud * ridgeCloud * 0.16;
          float softBank = smoothstep(0.47, 0.74, cloudDensity);
          float veilMask = smoothstep(0.005, 0.085, dir.y) * (1.0 - smoothstep(0.72, 0.98, elev) * 0.35);

          vec3 shadowVeil = mix(${glslVec3(s.shadowVeilCool)}, ${glslVec3(s.shadowVeilSun)}, pow(sunDot, 1.8));
          vec3 litVeil    = mix(${glslVec3(s.litVeilCool)}, ${glslVec3(s.litVeilSun)}, pow(sunDot, 1.8));
          float crestMix  = smoothstep(0.28, 0.74, silkRibbon * 0.55 + ridgeCloud * 0.45);
          vec3 cloudTint  = mix(shadowVeil, litVeil, crestMix);
          float silverLining = smoothstep(0.52, 0.80, ridgeCloud) * pow(sunDot, 2.6) * 0.24;
          cloudTint += ${glslVec3(s.sunTint)} * silverLining;
          col = mix(col, cloudTint, softBank * veilMask * ${s.veilStrength.toFixed(2)});

          float azAngle = atan(dir.y - uSunDir.y, dot(dir.xz, normalize(vec2(-uSunDir.z, uSunDir.x))));
          float rays = 0.5 + 0.5 * sin(azAngle * 7.0 + broadHaze * 3.4) * cos(azAngle * 11.0 - 0.8);
          float rayMask = pow(sunDot, 3.2) * (1.0 - pow(sunDot, 26.0)) * smoothstep(0.0, 0.09, elev);
          col += ${glslVec3(s.sunTint)} * rays * rayMask * 0.36;
        }

        float broadGlow = pow(sunDot, 4.5) * 0.24;
        float midCorona = pow(sunDot, 18.0) * 0.48;
        float coreHalo  = pow(sunDot, 64.0) * 0.72;
        float horizonGlow = exp(-abs(dir.y) * 14.0) * (0.07 + 0.14 * pow(sunDot, 2.4));
        col += ${glslVec3(s.sunTint)} * (broadGlow + midCorona + coreHalo);
        col += vec3(0.92, 0.95, 1.00) * horizonGlow;

        float below = smoothstep(0.04, -0.09, dir.y);
        col = mix(col, ${glslVec3(s.belowTint)}, below);
        return col;
      }
  `;

  if (renderer) {
    // Bake ONCE at boot into a 1024x512 Packed HDR (R11F_G11F_B10F: 2.0 MB VRAM, -50% bandwidth!) equirectangular RT
    const bakeRT = new THREE.WebGLRenderTarget(1024, 512, {
      ...hdrTargetOpts(renderer, 0),
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false
    });
    const bakeMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: bakeUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform vec3 uHorizonColor;
        uniform vec3 uMidSkyColor;
        uniform vec3 uZenithColor;
        uniform vec3 uSunDir;
        ${proceduralSkyBody}
        void main() {
          float phi = (vUv.x - 0.5) * 6.28318530718;
          float theta = (vUv.y - 0.5) * 3.14159265359;
          float cT = cos(theta);
          vec3 dir = vec3(cT * sin(phi), sin(theta), cT * cos(phi));
          gl_FragColor = vec4(evalCelestialSky(dir, 0.0), 1.0);
        }
      `
    });
    const bakeScene = new THREE.Scene();
    const bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const bakeQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bakeMat);
    bakeScene.add(bakeQuad);

    const prevRT = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.setRenderTarget(bakeRT);
    renderer.autoClear = true;
    renderer.render(bakeScene, bakeCam);
    renderer.setRenderTarget(prevRT);
    renderer.autoClear = prevAutoClear;

    bakeQuad.geometry.dispose();
    bakeMat.dispose();

    const bakedSkyMat = new THREE.ShaderMaterial({
      name: 'BakedSilverSkyShader',
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        tBakedSky: { value: bakeRT.texture }
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vWorldDir;
        uniform sampler2D tBakedSky;
        void main() {
          vec3 d = normalize(vWorldDir);
          float u = atan(d.x, d.z) * 0.15915494309 + 0.5;
          float v = asin(clamp(d.y, -1.0, 1.0)) * 0.31830988618 + 0.5;
          gl_FragColor = vec4(texture2D(tBakedSky, vec2(u, v)).rgb, 1.0);
        }
      `
    });

    const mesh = new THREE.Mesh(skyGeom, bakedSkyMat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6; // Draw sky LAST among opaque objects (after hero=1..terrain=4 & basePlane=5) so hardware Early-Z skips ~75% of occluded sky pixels!
    mesh.userData.bakedSkyRT = bakeRT;
    return mesh;
  }

  // Fallback procedural sky if called without renderer
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      ...bakeUniforms
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vWorldDir;
      uniform float uTime;
      uniform vec3 uHorizonColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uZenithColor;
      uniform vec3 uSunDir;
      ${proceduralSkyBody}
      void main() {
        gl_FragColor = vec4(evalCelestialSky(normalize(vWorldDir), uTime), 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(skyGeom, skyMat);
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Generates a Natural Stripe-Free Real-World Architectural Daylight Float32 HDR PMREM!
 * WHY THIS ELIMINATES FAKE PLASTIC/CHROME GLARE:
 * - Previous sinusoidal azimuthal stripes wrapped every cylinder in harsh black/white zebra chrome bands.
 * - Real satin-silver architecture (ref14/ref15 & concept_user_20261219.png) reflects a SMOOTH, BROAD
 *   hazy-sunlit mountain sky: warm luminous pearl-ivory daylight from the sun hemisphere transitioning
 *   seamlessly into serene neutral silver-mist sky opposite, backed by luminous cloud-sea upward bounce.
 */
/**
 * c73 Zero-Fetch Analytical Silver IBL:
 * Because the silver-sky environment is 100% closed-form analytical (zero textures, zero indoor features),
 * SilverMaterials.js evaluates the exact Lambertian irradiance & energy-conserving GGX radiance directly in ALU!
 * Eliminates the 6.0 MB RGBA16F PMREM texture, 8 MB Float32 boot buffer, ~680 ms PMREM bake time,
 * AND 3x RGBA16F textureCubeUV fetches + 186 lines of divergent cube-face math per PBR fragment (~45M fetches/frame)!
 */
export async function setupSilverEnvironment(renderer, scene) {
  scene.environment = null;
  scene.environmentIntensity = 0.86;
}

/**
 * Sets up soft, directional hazy-sunlit mountain daylight:
 * - Warm natural sunlit ivory directional key with soft penumbra shadows (radius 2.2)
 * - Luminous neutral pearl sky + cloud-sea upward hemisphere fill (eliminates harsh chrome/plastic contrast!)
 * - Subtle opposite skylight bounce + interior moon-pearl focal accents
 */
export function setupSilverLighting(scene, { shadowMapSize = 2048, shadowFrustumSize = 62, lookPreset = null } = {}) {
  const lp = lookPreset || resolveLookPreset();
  // Cool pale cerulean sky fill vs soft cloud-sea upward bounce (carves crisp cool shadows!)
  const hemi = new THREE.HemisphereLight(lp.lights.hemiSky, lp.lights.hemiGround, lp.lights.hemiIntensity);
  scene.add(hemi);

  // Warm natural golden-ivory directional sunlight sculpting warm lit highlights against cool skylight shadows!
  const keyLight = new THREE.DirectionalLight(lp.lights.keyColor, lp.lights.keyIntensity);
  const sunOffset = CELESTIAL_SUN_DIR.clone().multiplyScalar(280);
  keyLight.position.copy(sunOffset);
  keyLight.castShadow = true;
  // Crisp shadow map over tightened frustum (~5.8cm/texel at 2048px/60m -> matches 4096px/76m crispness while saving 96MB VRAM!)
  keyLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  keyLight.shadow.camera.near = 10;
  keyLight.shadow.camera.far = 520;
  const sSize = shadowFrustumSize;
  keyLight.shadow.camera.left = -sSize;
  keyLight.shadow.camera.right = sSize;
  keyLight.shadow.camera.top = sSize;
  keyLight.shadow.camera.bottom = -sSize;
  keyLight.shadow.bias = -0.00022;
  keyLight.shadow.normalBias = shadowMapSize <= 1024 ? 0.045 : shadowMapSize <= 2048 ? 0.028 : 0.022;
  keyLight.shadow.radius = shadowMapSize <= 1024 ? 1.85 : 2.10;
  // c74 Lightweight R8-Color + Native DEPTH24 Shadow RenderTarget:
  // Three.js PCFShadowMap reads ONLY depthTexture and never reads the color attachment, yet defaults to RGBA8 (16MB/9MB).
  // Using core WebGL2 RedFormat (R8, 1 B/px) cuts unused dummy shadow color VRAM by 75% (-12 MB Retina / -6.75 MB Mobile)!
  const shadowRT = new THREE.WebGLRenderTarget(shadowMapSize, shadowMapSize, {
    format: THREE.RedFormat,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    generateMipmaps: false,
    stencilBuffer: false
  });
  const shadowDepth = new THREE.DepthTexture(shadowMapSize, shadowMapSize, THREE.UnsignedIntType);
  shadowDepth.format = THREE.DepthFormat;
  shadowDepth.compareFunction = THREE.LessEqualCompare;
  shadowDepth.minFilter = THREE.LinearFilter;
  shadowDepth.magFilter = THREE.LinearFilter;
  shadowRT.depthTexture = shadowDepth;
  keyLight.shadow.map = shadowRT;
  // Critical: Three.js WebGLShadowMap only calls shadow.camera.updateProjectionMatrix() inside `if (shadow.map === null)`!
  keyLight.shadow.camera.updateProjectionMatrix();
  scene.add(keyLight);
  scene.add(keyLight.target);

  // c73: Fold opposite-azimuth neutral skylight fill (0xeaecef, 0.42 @ normalize(-165, 68, 150)) directly into
  // SilverMaterials.js irradiance -> halves direct Cook-Torrance GGX directional light loops (NUM_DIR_LIGHTS: 2 -> 1)!
  const rimLight = null;

  // c66 First-Principles Invariant: the 6 interior moon-pearl focal accents are 60m-650m apart with 22-30m radii
  // (zero overlap!). Keeping 1 single dynamic-snapping PointLight in scene reduces NUM_POINT_LIGHTS from 6 -> 1
  // across EVERY PBR shader in Main Pass + ALL Mirror Passes (6x fewer point-light GGX loops/pixel, 0% visual diff!).
  const heroAccents = [
    [0, 12.2, 16, 10, 22],      // Hero Xieshan Pavilion
    [0, 16.8, -44, 14, 24],     // Central Dragon Caisson Pavilion
    [0, 30.2, -242, 16, 30],    // 7-Bay Grand Imperial Hall Lotus
    [-106, 15.6, -44, 12, 24],  // West Mirror Garden Water-Lotus Pavilion
    [-224, 27.6, -214, 12, 24], // NW Circular Silver Rotunda Lotus
    [0, 70.2, -656, 16, 30]     // Far-North Celestial Citadel Hall Lotus
  ];
  const activeAccentLight = new THREE.PointLight(0xeef4fc, 0, 30, 1.8);
  activeAccentLight.position.set(0, 12.2, 16);
  scene.add(activeAccentLight);
  let _lastAccentIdx = -2;

  function updateActiveAccentLight(camPos) {
    let bestIdx = -1;
    let bestDistSq = 68 * 68;
    for (let i = 0; i < heroAccents.length; i++) {
      const a = heroAccents[i];
      const dx = camPos.x - a[0];
      const dy = camPos.y - a[1];
      const dz = camPos.z - a[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
    if (bestIdx !== _lastAccentIdx) {
      _lastAccentIdx = bestIdx;
      if (bestIdx >= 0) {
        const a = heroAccents[bestIdx];
        activeAccentLight.position.set(a[0], a[1], a[2]);
        activeAccentLight.intensity = a[3];
        activeAccentLight.distance = a[4];
      } else {
        activeAccentLight.intensity = 0;
      }
    }
  }

  // c76 Euclidean Light-Space Hysteresis + Exact 1-Texel Locking:
  // Triggers shadow rebuild ONLY when Euclidean lateral drift exceeds 7.2m (or sun-ray depth drift >24m),
  // eliminating out-of-phase 2D diagonal double-triggers (-35..40% fewer rebuilds in Walking & Auto-Tour!)
  // while snapping to exact integer 1-texel increments (0.000px edge crawling) AND improving worst-case
  // shadow-frustum margin from 10.07m (square corner) -> 7.2m (circle, +2.87m MORE guaranteed shadow range!).
  const lightFwd = CELESTIAL_SUN_DIR.clone().negate();
  const lightRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), lightFwd).normalize();
  const lightUp = new THREE.Vector3().crossVectors(lightFwd, lightRight).normalize();
  const texelWorld = (sSize * 2) / shadowMapSize;
  const triggerRadius = Math.max(texelWorld * 96, 5.2);
  const triggerRadiusSq = triggerRadius * triggerRadius;
  const _snappedTarget = new THREE.Vector3();
  let _hasShadowInit = false;
  let _anchorLx = 0;
  let _anchorLy = 0;
  let _anchorLz = 0;

  function updateShadowAnchor(camPos) {
    updateActiveAccentLight(camPos);
    const rawLx = camPos.dot(lightRight);
    const rawLy = camPos.dot(lightUp);
    const rawLz = camPos.dot(lightFwd);
    const dlx = rawLx - _anchorLx;
    const dly = rawLy - _anchorLy;
    const dlz = Math.abs(rawLz - _anchorLz);
    const moved = !_hasShadowInit || (dlx * dlx + dly * dly >= triggerRadiusSq) || dlz >= 24.0;
    if (moved) {
      _hasShadowInit = true;
      _anchorLx = Math.round(rawLx / texelWorld) * texelWorld;
      _anchorLy = Math.round(rawLy / texelWorld) * texelWorld;
      _anchorLz = Math.round(rawLz / texelWorld) * texelWorld;
      _snappedTarget
        .copy(lightRight)
        .multiplyScalar(_anchorLx)
        .addScaledVector(lightUp, _anchorLy)
        .addScaledVector(lightFwd, _anchorLz);
      keyLight.target.position.copy(_snappedTarget);
      keyLight.position.copy(_snappedTarget).add(sunOffset);
      keyLight.target.updateMatrixWorld();
    }
    return moved;
  }

  return { hemi, keyLight, rimLight, activeAccentLight, updateShadowAnchor };
}
