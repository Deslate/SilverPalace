import * as THREE from 'three';
import { CELESTIAL_SUN_DIR } from './EnvironmentAndSky.js';
import { GeometryCollector } from '../geometry/GeometryCollector.js';
import { glslVec3, resolveLookPreset } from './LookPresets.js';

function addMergedFxGroup(parent, geomsWithMatrices, material, renderOrder = 3) {
  const col = new GeometryCollector();
  for (const { geom, matrix, disposeGeom = true } of geomsWithMatrices) {
    col.add('fx', geom, matrix);
    if (disposeGeom) geom.dispose();
  }
  const compiled = col.compile();
  const merged = compiled.get('fx');
  if (!merged) return null;
  GeometryCollector.releaseGeometryCpuArrays(merged);
  const mesh = new THREE.Mesh(merged, material);
  mesh.renderOrder = renderOrder;
  mesh.frustumCulled = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Celestial Volumetric Silver Light-Shafts (天光云隙丁达尔银束) aligned strictly to CELESTIAL_SUN_DIR,
 * drifting meditative pearl-silver atmospheric motes, and animated silver-mist cliff waterfalls!
 */
export function createSilverAtmosphereFX(sharedUniforms) {
  const lp = sharedUniforms.uLookPreset || resolveLookPreset();
  const fx = lp.fx;
  const group = new THREE.Group();
  const mirrorSkipObjects = [];
  group.userData.mirrorSkipObjects = mirrorSkipObjects;

  // 1. Soft Fresnel-faded Volumetric Celestial Sun-Shafts (DoubleSide preserves exact occluded-back-wall depth fade!)
  // c81: Parameterized uDistNearRange + uAlphaScale unifies shaftMat & grazeShaftMat into 1 compiled shader program (-1 program, 0.000 MAE!)
  const shaftMat = new THREE.ShaderMaterial({
    name: 'CelestialSunShaftShader',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uDistNearRange: { value: new THREE.Vector2(14.0, 48.0) },
      uAlphaScale: { value: 0.27 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec2 uDistNearRange;
      uniform float uAlphaScale;

      void main() {
        vec3 toPos = vWorldPos - cameraPosition;
        float dist = length(toPos);
        float distFade = smoothstep(uDistNearRange.x, uDistNearRange.y, dist) * (1.0 - smoothstep(320.0, 680.0, dist));
        if (distFade < 0.004) discard;
        vec3 rayDir = toPos / max(dist, 0.001);
        float e0 = abs(dot(vNormalW, -rayDir));
        float edge = e0 * e0;
        float vFade = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.14, vUv.y);
        // Multi-frequency drifting sun-ray filaments simulating mist parting between elevated temple roofs!
        float rays = 0.56
          + 0.24 * sin(vUv.x * 18.85 + uTime * 0.18 + vWorldPos.x * 0.03)
          + 0.20 * cos(vUv.x * 31.42 - uTime * 0.14 + vWorldPos.z * 0.02);
        float sd = max(0.0, dot(rayDir, uSunDir));
        float scatterBoost = 0.78 + 0.55 * (sd * sd);
        float alpha = edge * vFade * clamp(rays, 0.25, 1.0) * scatterBoost * distFade * uAlphaScale;
        if (alpha < 0.002) discard;
        // Luminous champagne-ivory backlit celestial Tyndall sun-ray shaft cutting through pale sky-blue mist!
        gl_FragColor = vec4(${glslVec3(fx.shaftTint)}, alpha);
      }
    `
  });

  // Align shaft cylinder axis (+Y) EXACTLY with CELESTIAL_SUN_DIR so every beam matches real cast shadows!
  const shaftQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), CELESTIAL_SUN_DIR);

  // Curated architectural locations where slanting celestial shafts sculpt poetic depth & grandeur
  const shaftConfigs = [
    { x: -10, y: 38, z: 22, rTop: 7.0, rBot: 17.5, h: 105 },     // Hero Pavilion & Arrival Stairs
    { x: 0, y: 46, z: -44, rTop: 8.0, rBot: 20.0, h: 115 },      // Dragon Courtyard center
    { x: -34, y: 48, z: -135, rTop: 9.0, rBot: 22.0, h: 125 },   // Cloud-Sea Chasm West
    { x: 34, y: 48, z: -135, rTop: 9.0, rBot: 22.0, h: 125 },    // Cloud-Sea Chasm East
    { x: 0, y: 68, z: -222, rTop: 10.0, rBot: 26.0, h: 135 },    // Grand Imperial Hall Forecourt
    { x: -106, y: 44, z: -44, rTop: 7.5, rBot: 18.0, h: 105 },   // West Mirror-Water Garden
    { x: 106, y: 44, z: -56, rTop: 7.5, rBot: 18.0, h: 105 },    // East Nine-Turn Gallery
    { x: 0, y: 80, z: -348, rTop: 10.5, rBot: 25.0, h: 135 },    // Summit Nine-Tier Staircase
    { x: 0, y: 96, z: -535, rTop: 11.0, rBot: 28.0, h: 150 },    // North Beyond-Summit Cloud Bridge
    { x: -224, y: 58, z: -214, rTop: 8.5, rBot: 20.0, h: 115 },  // NW Circular Silver Rotunda
    { x: 276, y: 58, z: -124, rTop: 8.5, rBot: 20.0, h: 115 },   // Far-East Cliff Citadel
    // Veiled architectural light shafts piercing misty air between midground courtyards & right Paifang sky corridor!
    { x: 24, y: 26, z: 122, rTop: 5.5, rBot: 14.5, h: 86 },     // Upper-right Paifang celestial golden shaft!
    { x: 14, y: 26, z: 96, rTop: 5.2, rBot: 13.5, h: 82 },      // Mid-Arcade sunlit diagonal shaft
    { x: 8, y: 34, z: 68, rTop: 6.0, rBot: 15.0, h: 92 },       // South Arcade arrival mist gap
    { x: 18, y: 42, z: -18, rTop: 7.5, rBot: 18.0, h: 105 },    // Hero Pavilion to Dragon Courtyard transition
    { x: -26, y: 62, z: -206, rTop: 8.5, rBot: 21.0, h: 120 },  // Grand Imperial Hall west stair mist shaft
    { x: 22, y: 92, z: -592, rTop: 9.5, rBot: 24.0, h: 140 }    // North Citadel bastion grand stair shaft
  ];

  const shaftItems = [];
  const _fxDummy = new THREE.Object3D();
  for (const sc of shaftConfigs) {
    const geom = new THREE.CylinderGeometry(sc.rTop, sc.rBot, sc.h, 16, 1, true);
    _fxDummy.position.set(sc.x, sc.y, sc.z);
    _fxDummy.quaternion.copy(shaftQuat);
    _fxDummy.scale.set(1, 1, 1);
    _fxDummy.updateMatrix();
    shaftItems.push({ geom, matrix: _fxDummy.matrix.clone() });
  }
  addMergedFxGroup(group, shaftItems, shaftMat, 3);

  // 1B. Gossamer Foreground Diagonal Golden Sunbeam Ribbons grazing ABOVE the sunlit East balustrade (keeps cast floor shadows razor-sharp!)
  const grazeShaftMat = shaftMat.clone();
  grazeShaftMat.uniforms = {
    uTime: sharedUniforms.uTime,
    uSunDir: sharedUniforms.uSunDir,
    uDistNearRange: { value: new THREE.Vector2(6.0, 14.0) },
    uAlphaScale: { value: 0.105 }
  };
  const grazeItems = [];
  const grazeBaseGeom = new THREE.CylinderGeometry(0.95, 2.05, 22.0, 14, 1, true);
  for (const [gx, gy, gz] of [
    [9.2, 9.4, 178.0],
    [8.8, 9.2, 168.0],
    [8.6, 9.0, 158.0],
    [8.4, 8.8, 148.5]
  ]) {
    _fxDummy.position.set(gx, gy, gz);
    _fxDummy.quaternion.copy(shaftQuat);
    _fxDummy.scale.set(1, 1, 1);
    _fxDummy.updateMatrix();
    grazeItems.push({ geom: grazeBaseGeom, matrix: _fxDummy.matrix.clone(), disposeGeom: false });
  }
  addMergedFxGroup(group, grazeItems, grazeShaftMat, 3);
  grazeBaseGeom.dispose();

  // 1C. Radiant Axial Vanishing-Point Celestial Light-Mist Halo behind Receding Paifang Gates 3-4 (concept_user_20261219.png!)
  // Smoothly fades to ZERO when camera approaches within 50m so flying down the arcade & Danbi stairs stays 100% razor-crisp!
  const vanishingGlowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: sharedUniforms.uTime },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p * vec2(1.0, 1.15));
        float halo = exp(-r * r * 2.8) * smoothstep(1.0, 0.12, r);
        float core = exp(-r * r * 9.5) * 0.45;
        float dist = length(cameraPosition - vWorldPos);
        // Visible only from the South Grand Avenue vista (dist 68..260m), completely invisible during fly-through!
        float distFade = smoothstep(50.0, 108.0, dist) * (1.0 - smoothstep(190.0, 290.0, dist));
        float pulse = 0.96 + 0.04 * sin(uTime * 0.35);
        float a = (halo * 0.36 + core * 0.20) * distFade * pulse;
        if (a < 0.002) discard;
        gl_FragColor = vec4(1.0, 0.972, 0.925, a);
      }
    `
  });
  const vanishingHalo = new THREE.Mesh(new THREE.PlaneGeometry(26.0, 17.0), vanishingGlowMat);
  vanishingHalo.position.set(0.0, 9.2, 60.0);
  vanishingHalo.renderOrder = 3;
  group.add(vanishingHalo);

  // 1D. Gossamer Inter-Paifang Backlit Courtyard Mist Veils (separates receding Paifang gates 2, 3, 4 into dreamy Shanshui planes; fades to 0 when <36m!)
  const interGateMistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: sharedUniforms.uTime },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      void main() {
        float xFade = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.72, vUv.x);
        float yFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
        float wisp = 0.72 + 0.28 * sin(vUv.x * 7.5 + uTime * 0.22 + vWorldPos.z * 0.04) * cos(vUv.y * 5.0 - uTime * 0.16);
        float dist = length(cameraPosition - vWorldPos);
        float distFade = smoothstep(36.0, 68.0, dist) * (1.0 - smoothstep(185.0, 275.0, dist));
        float a = xFade * yFade * wisp * distFade * 0.16;
        if (a < 0.003) discard;
        gl_FragColor = vec4(0.95, 0.968, 0.995, a);
      }
    `
  });
  const interGateItems = [];
  for (const [mz, mw, mh, my] of [
    [104.0, 26.0, 9.5, 7.6],
    [72.0, 28.0, 10.5, 8.0],
    [42.0, 32.0, 11.5, 8.8]
  ]) {
    _fxDummy.position.set(0.0, my, mz);
    _fxDummy.rotation.set(0, 0, 0);
    _fxDummy.scale.set(1, 1, 1);
    _fxDummy.updateMatrix();
    interGateItems.push({ geom: new THREE.PlaneGeometry(mw, mh), matrix: _fxDummy.matrix.clone() });
  }
  const interGateMesh = addMergedFxGroup(group, interGateItems, interGateMistMat, 3);
  if (interGateMesh) mirrorSkipObjects.push(interGateMesh);

  // 1E. Poetic Drifting Ground-Hugging Inter-Building & Courtyard Mist Currents (庭院流岚 / 殿阁间云雾 — c67 LUT + 1 draw call!)
  const courtyardMistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uWeatherLUT: sharedUniforms.uWeatherLUT
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform sampler2D uWeatherLUT;

      void main() {
        vec3 toPos = vWorldPos - cameraPosition;
        float dist = length(toPos);
        vec3 rayDir = toPos / max(dist, 0.001);

        // Strictly zero near camera (<22m) so close silver craftsmanship stays jewel-sharp; peaks across 45..220m midground!
        float distFade = smoothstep(22.0, 52.0, dist) * (1.0 - smoothstep(210.0, 380.0, dist));
        if (distFade < 0.004) discard;

        // Soft Fresnel fade hides plane orientation completely from oblique walking angles
        float angleFade = pow(abs(dot(normalize(vNormalW), -rayDir)), 1.30);

        // Bottom-weighted misty silk ribbon profile + feathered side edges
        float xFade = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.72, vUv.x);
        float yFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.14, vUv.y);
        float drift = uTime * 0.065;
        vec2 p = vec2(vUv.x * 3.2 + vWorldPos.z * 0.018 + drift, vUv.y * 1.9 + vWorldPos.x * 0.015);
        float warp = texture2D(uWeatherLUT, (p * 0.8 - vec2(drift * 0.5, 0.0)) * 0.125).r - 0.5;
        float wisp = smoothstep(0.28, 0.82, texture2D(uWeatherLUT, (p + vec2(warp * 0.9, warp * 0.4)) * 0.125).g);

        // Suppress mist slightly from ultra-high aerial flyovers so palaces stay clearly readable
        float aerialCalm = 1.0 - smoothstep(115.0, 175.0, cameraPosition.y) * 0.65;
        float alpha = xFade * yFade * angleFade * wisp * distFade * aerialCalm * 0.24;
        if (alpha < 0.003) discard;

        // Backlit celestial sun scatter: warm luminous pearl-ivory facing sun vs serene neutral silver-mist in shade!
        float sunAlign = max(0.0, dot(rayDir, uSunDir));
        vec3 coolMist = ${glslVec3(fx.courtyardCool)};
        vec3 sunlitMist = ${glslVec3(fx.courtyardSun)};
        vec3 col = mix(coolMist, sunlitMist, pow(sunAlign, 1.8) * 0.68 + vUv.y * 0.16);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  // Curated inter-building mist planes separating foreground / midground / background courtyards & bridges!
  const courtyardMistPlacements = [
    // Arrival flanking bridges & Hero Pavilion shoulders
    [-34.0, 8.2, 74.0, 44.0, 11.0, 0.22],
    [34.0, 8.2, 74.0, 44.0, 11.0, -0.22],
    [-22.0, 12.2, 26.0, 32.0, 9.5, 0.15],
    [22.0, 12.2, 26.0, 32.0, 9.5, -0.15],
    // Hero Terrace -> Central Dragon Courtyard transition & flanks
    [0.0, 15.6, -8.0, 42.0, 10.0, 0.0],
    [-24.0, 15.8, -32.0, 34.0, 9.5, 0.35],
    [24.0, 15.8, -32.0, 34.0, 9.5, -0.35],
    [0.0, 15.8, -66.0, 46.0, 10.5, 0.0],
    // West Mirror Garden & East Nine-Turn Gallery misty horizon frames
    [-86.0, 16.0, -44.0, 46.0, 10.5, Math.PI * 0.5],
    [-124.0, 16.5, -44.0, 48.0, 11.5, Math.PI * 0.5],
    [-106.0, 16.2, -74.0, 44.0, 10.5, 0.0],
    [86.0, 16.0, -44.0, 46.0, 10.5, Math.PI * 0.5],
    [124.0, 16.5, -44.0, 48.0, 11.5, Math.PI * 0.5],
    [106.0, 16.2, -74.0, 44.0, 10.5, 0.0],
    // Cloud-Sea Chasm bridge gaps (weaving between sky-bridges & Mid-Chasm Island!)
    [0.0, 18.2, -112.0, 62.0, 13.5, 0.0],
    [0.0, 20.5, -158.0, 66.0, 14.5, 0.0],
    // Imperial Forecourt & Triple Staircase layered backdrop mist
    [0.0, 25.0, -206.0, 56.0, 12.0, 0.0],
    [-34.0, 26.0, -236.0, 42.0, 12.0, Math.PI * 0.42],
    [34.0, 26.0, -236.0, 42.0, 12.0, -Math.PI * 0.42],
    [0.0, 32.0, -276.0, 64.0, 14.5, 0.0],
    // Nine-Tier Summit Forecourt, Cliff Stair & Pagoda corridors
    [0.0, 39.5, -326.0, 64.0, 14.0, 0.0],
    [-46.0, 39.0, -354.0, 42.0, 12.5, Math.PI * 0.5],
    [46.0, 39.0, -354.0, 42.0, 12.5, Math.PI * 0.5],
    [0.0, 49.5, -412.0, 62.0, 14.5, 0.0],
    [0.0, 60.0, -476.0, 68.0, 15.5, 0.0],
    // North Sky-Bridge & North Citadel Plaza ethereal curtains
    [0.0, 62.0, -546.0, 74.0, 16.5, 0.0],
    [0.0, 72.0, -634.0, 58.0, 13.5, 0.0],
    [0.0, 75.0, -686.0, 76.0, 17.5, 0.0]
  ];
  const cmItems = [];
  for (const [mx, my, mz, mw, mh, mry] of courtyardMistPlacements) {
    _fxDummy.position.set(mx, my, mz);
    _fxDummy.rotation.set(0, mry, 0);
    _fxDummy.scale.set(1, 1, 1);
    _fxDummy.updateMatrix();
    cmItems.push({ geom: new THREE.PlaneGeometry(mw, mh), matrix: _fxDummy.matrix.clone() });
  }
  const courtyardMistMesh = addMergedFxGroup(group, cmItems, courtyardMistMat, 3);
  if (courtyardMistMesh) mirrorSkipObjects.push(courtyardMistMesh);

  // 2. Slow Drifting Ethereal Silver-Pearl Dust Motes & Floating Mist-Light across walkable realms
  // c91 Hardware Instanced Screen-Space Billboard Quads (replaces gl.POINTS ANGLE geometry-shader emulation stall!)
  const moteCount = 1600;
  const motePos = new Float32Array(moteCount * 3);
  const motePhase = new Float32Array(moteCount);
  let seed = 7717;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (rand() - 0.5) * 620;
    motePos[i * 3 + 1] = 4 + rand() * 82;
    motePos[i * 3 + 2] = 168 - rand() * 860;
    motePhase[i] = rand() * Math.PI * 2;
  }
  const moteGeom = new THREE.InstancedBufferGeometry();
  const qBase = new THREE.PlaneGeometry(1, 1);
  moteGeom.index = qBase.index;
  moteGeom.attributes.position = qBase.attributes.position;
  moteGeom.attributes.uv = qBase.attributes.uv;
  moteGeom.setAttribute('aBasePos', new THREE.InstancedBufferAttribute(motePos, 3));
  moteGeom.setAttribute('aPhase', new THREE.InstancedBufferAttribute(motePhase, 1));
  moteGeom.instanceCount = moteCount;
  GeometryCollector.releaseGeometryCpuArrays(moteGeom, { releaseIndex: false });

  const moteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uInvViewport: sharedUniforms.uInvViewport
    },
    vertexShader: `
      attribute vec3 aBasePos;
      attribute float aPhase;
      uniform float uTime;
      uniform vec2 uInvViewport;
      varying float vAlpha;
      varying vec2 vUv;
      void main() {
        vec3 p = aBasePos;
        p.x += sin(uTime * 0.20 + aPhase) * 1.65;
        p.y += cos(uTime * 0.15 + aPhase * 1.3) * 1.15 + mod(uTime * 0.18 + aPhase * 3.0, 8.0) * 0.15;
        p.z += sin(uTime * 0.14 + aPhase * 0.7) * 1.65;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        // c87/c91 Vertex-Stage Off-Range Culling: collapses ~85% of invisible motes (d<=3 or d>=190) to zero-area clip point!
        if (d <= 3.0 || d >= 190.0) {
          vAlpha = 0.0;
          vUv = vec2(0.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vAlpha = smoothstep(3.0, 14.0, d) * (1.0 - smoothstep(75.0, 190.0, d)) * (0.42 + 0.34 * sin(uTime * 1.1 + aPhase));
        vUv = uv;
        float ptPx = clamp(42.0 / max(d, 1.0), 1.4, 4.4);
        vec4 clip = projectionMatrix * mv;
        gl_Position = vec4(clip.xy + position.xy * (ptPx * 2.0 * uInvViewport) * clip.w, clip.z, clip.w);
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5);
        float soft = smoothstep(0.5, 0.06, r);
        float core = smoothstep(0.22, 0.0, r) * 0.45;
        float a = (soft * 0.65 + core) * vAlpha * 0.56;
        if (a < 0.01) discard;
        gl_FragColor = vec4(0.96, 0.98, 1.0, a);
      }
    `
  });

  const motes = new THREE.Mesh(moteGeom, moteMat);
  motes.frustumCulled = false;
  motes.renderOrder = 4;
  group.add(motes);
  mirrorSkipObjects.push(motes);

  // 3. Animated Ethereal Silver-Mist Cliff Waterfalls (c75: hardware uWeatherLUT replaces procedural sin() vnoise!)
  const waterfallMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uWeatherLUT: sharedUniforms.uWeatherLUT
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform sampler2D uWeatherLUT;

      void main() {
        float dist = length(cameraPosition - vWorldPos);
        float distFade = 1.0 - smoothstep(460.0, 820.0, dist);
        if (distFade < 0.01) discard;
        // Vertical silky cascading filaments scrolling downward via pre-baked LUT
        float flow1 = texture2D(uWeatherLUT, vec2(vUv.x * 14.0, vUv.y * 4.5 + uTime * 1.15) * 0.0625).b;
        float flow2 = texture2D(uWeatherLUT, vec2(vUv.x * 28.0 + 3.7, vUv.y * 9.0 + uTime * 1.95) * 0.0625).b;
        float veil = flow1 * 0.62 + flow2 * 0.38;

        // Soft side feathering & mist-dissolve bottom + bright crest lip
        float edgeX = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
        float topLip = smoothstep(1.0, 0.92, vUv.y);
        float botMist = smoothstep(0.0, 0.32, vUv.y);
        float crestFoam = smoothstep(0.84, 0.98, vUv.y) * 0.25;

        float alpha = (veil * 0.56 + crestFoam) * edgeX * topLip * botMist * distFade * 0.62;
        if (alpha < 0.012) discard;

        // Luminous silver-pearl monochrome waterfall palette matching cloud sea
        vec3 col = mix(vec3(0.78, 0.82, 0.87), vec3(0.96, 0.98, 1.0), clamp(veil + crestFoam, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  const plumeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uSunDir;
      void main() {
        float d = length((vUv - 0.5) * 2.0);
        float soft = smoothstep(1.0, 0.15, d);
        float pulse = 0.85 + 0.15 * sin(uTime * 0.7 + vWorldPos.x * 0.05);
        float distFade = 1.0 - smoothstep(420.0, 780.0, length(cameraPosition - vWorldPos));
        float a = soft * soft * pulse * distFade * 0.28;
        if (a < 0.008) discard;
        gl_FragColor = vec4(0.91, 0.94, 0.98, a);
      }
    `
  });

  const waterfallDefs = [
    // Central Courtyard chasm cliffs flanking Rainbow Sky-Bridge (visible in sky_bridge & summit_panorama!)
    { x: -15.5, yTop: 11.8, z: -92.6, w: 5.4, h: 20.0, ry: Math.PI },
    { x: 15.5, yTop: 11.8, z: -92.6, w: 5.4, h: 20.0, ry: Math.PI },
    // Mid-Chasm Flanking Island cliff cascades plunging directly into the mist chasm (vivid in sky_bridge.png!)
    { x: -12.4, yTop: 11.8, z: -134.0, w: 4.8, h: 20.0, ry: -Math.PI * 0.5 },
    { x: 12.4, yTop: 11.8, z: -134.0, w: 4.8, h: 20.0, ry: Math.PI * 0.5 },
    // Imperial Citadel lower cliff flanks spilling down toward Cloud-Sea Chasm
    { x: -34.0, yTop: 19.8, z: -195.8, w: 6.0, h: 26.0, ry: 0 },
    { x: 34.0, yTop: 19.8, z: -195.8, w: 6.0, h: 26.0, ry: 0 },
    // Summit y=34m twin reflecting-pool cliff spillways (dramatic cascades in summit_panorama!)
    { x: -18.5, yTop: 33.8, z: -291.8, w: 5.8, h: 30.0, ry: 0 },
    { x: 18.5, yTop: 33.8, z: -291.8, w: 5.8, h: 30.0, ry: 0 },
    // Summit y=54m high-altitude cliff flanks pouring into the east/west mountain gorges
    { x: -39.5, yTop: 53.8, z: -448.0, w: 5.8, h: 38.0, ry: -Math.PI * 0.5 },
    { x: 39.5, yTop: 53.8, z: -448.0, w: 5.8, h: 38.0, ry: Math.PI * 0.5 },
    // Far-North Celestial Citadel (北溟天阙) twin cliff cascades plunging off sheer East/West gorges (NOT crossing front waist eaves!)
    { x: -39.6, yTop: 65.8, z: -648.0, w: 5.8, h: 42.0, ry: -Math.PI * 0.5 },
    { x: 39.6, yTop: 65.8, z: -648.0, w: 5.8, h: 42.0, ry: Math.PI * 0.5 }
  ];

  const wfItems = [];
  const plumeItems = [];
  for (const wf of waterfallDefs) {
    const geom = new THREE.PlaneGeometry(wf.w, wf.h, 2, 12);
    // Pre-bake exact outward parabolic spillway arc in local space before merging into 1 draw call!
    const pA = geom.attributes.position;
    const uA = geom.attributes.uv;
    for (let i = 0; i < pA.count; i++) {
      const drop = 1.0 - uA.getY(i);
      pA.setZ(i, pA.getZ(i) + Math.sin(drop * 1.35) * 0.85);
    }
    geom.computeVertexNormals();
    _fxDummy.position.set(wf.x, wf.yTop - wf.h * 0.5, wf.z);
    _fxDummy.rotation.set(0, wf.ry, 0);
    _fxDummy.scale.set(1, 1, 1);
    _fxDummy.updateMatrix();
    wfItems.push({ geom, matrix: _fxDummy.matrix.clone() });

    // Billowing horizontal base mist-plume disk where cascade meets cloud sea
    const pGeom = new THREE.PlaneGeometry(wf.w * 2.5, wf.w * 2.5);
    _fxDummy.position.set(wf.x + Math.sin(wf.ry) * 1.1, wf.yTop - wf.h + 2.2, wf.z + Math.cos(wf.ry) * 1.1);
    _fxDummy.rotation.set(-Math.PI * 0.5, 0, 0);
    _fxDummy.scale.set(1, 1, 1);
    _fxDummy.updateMatrix();
    plumeItems.push({ geom: pGeom, matrix: _fxDummy.matrix.clone() });
  }
  addMergedFxGroup(group, wfItems, waterfallMat, 3);
  addMergedFxGroup(group, plumeItems, plumeMat, 3);

  // 4. Ground-Hugging Courtyard & Inter-Building Drifting Mist Veils (c67: pre-baked LUT + 1 merged draw call instead of 47!)
  const groundMistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uWeatherLUT: sharedUniforms.uWeatherLUT
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform sampler2D uWeatherLUT;

      void main() {
        // Early-out radial & distance masks BEFORE any texture fetch!
        vec2 centered = (vUv - 0.5) * 2.0;
        float radial = smoothstep(1.0, 0.08, length(centered));
        if (radial < 0.01) discard;
        float dist = length(cameraPosition - vWorldPos);
        float distMask = smoothstep(5.5, 19.0, dist) * (1.0 - smoothstep(200.0, 460.0, dist));
        float aerialTaper = 1.0 - smoothstep(75.0, 130.0, cameraPosition.y) * 0.62;
        float baseMask = radial * radial * distMask * aerialTaper * 0.16;
        if (baseMask < 0.004) discard;

        vec2 p = vWorldPos.xz * 0.030;
        float drift = uTime * 0.048;
        vec2 warpUv = p * 0.0875 + vec2(drift * 0.0625, 0.26);
        vec2 warp = texture2D(uWeatherLUT, warpUv).rg;
        vec2 pw = p + (warp - 0.5) * 0.72;
        float n1 = texture2D(uWeatherLUT, (pw + vec2(drift, -drift * 0.55)) * 0.125).r;
        float n2 = texture2D(uWeatherLUT, (pw * 1.95 - vec2(drift * 0.7, drift * 0.85)) * 0.125).g;
        float nSun = texture2D(uWeatherLUT, (pw + vec2(drift, -drift * 0.55) + normalize(uSunDir.xz) * 0.14) * 0.125).r;
        float wisp = smoothstep(0.32, 0.82, n1 * 0.64 + n2 * 0.36);

        float alpha = wisp * baseMask;
        if (alpha < 0.004) discard;
        float sunRelief = clamp(0.5 + (n1 - nSun) * 2.6, 0.0, 1.0);
        vec3 col = mix(vec3(0.76, 0.81, 0.88), vec3(0.98, 0.975, 0.965), clamp(n1 * 0.50 + sunRelief * 0.50, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  // Curated horizontal ground-level mist blankets:
  // - Columned courtyards use single ankle-hugging veil (floorY + 0.35m, strata: 1) -> ZERO horizontal slice lines on column shafts!
  // - Open chasms, bridge piers & cliff bastion feet use rich double-strata curling mist (strata: 2)!
  const groundMistDefs = [
    { x: 0, y: 4.38, z: 108, w: 34, d: 90, strata: 1 },       // South Grand Silver Arcade ankle-hugging floor breath
    { x: 0, y: 9.38, z: 22, w: 38, d: 30, strata: 1 },        // Hero Pavilion stair & plaza mist
    { x: 0, y: 12.38, z: -44, w: 72, d: 76, strata: 1 },      // Central Mirror Courtyard & twin reflecting pools
    { x: -106, y: 12.38, z: -44, w: 66, d: 66, strata: 1 },   // West Mirror-Water Garden pool surface mist
    { x: 106, y: 12.38, z: -44, w: 66, d: 66, strata: 1 },    // East Nine-Turn Gallery twin pool mist
    { x: 0, y: 12.38, z: -134, w: 84, d: 72, strata: 1 },     // Mid-Chasm bridges & island platforms
    { x: 0, y: 20.38, z: -214, w: 98, d: 56, strata: 1 },     // Grand Imperial Hall lower forecourt
    { x: 0, y: 26.38, z: -242, w: 52, d: 40, strata: 1 },     // Imperial Hall main terrace
    { x: 0, y: 34.38, z: -332, w: 88, d: 68, strata: 1 },     // Summit y=34m twin pools & triple stair foot
    { x: 0, y: 44.38, z: -392, w: 62, d: 36, strata: 1 },     // Summit y=44m Dragon terrace
    { x: 0, y: 54.38, z: -452, w: 70, d: 50, strata: 1 },     // Summit y=54m Grand Hall plaza
    { x: 0, y: 51.8, z: -519, w: 46, d: 90, strata: 2 },      // North Cloud Sky-Bridge open gorge mist (below deck!)
    { x: 0, y: 66.38, z: -644, w: 72, d: 60, strata: 1 },     // Far-North Celestial Citadel pools & plaza
    { x: -276, y: 24.38, z: -124, w: 60, d: 60, strata: 1 },  // Far-West Mirror-Labyrinth pools
    { x: 276, y: 24.38, z: -124, w: 60, d: 60, strata: 1 },   // Far-East Cliff Citadel pool
    { x: -224, y: 24.38, z: -220, w: 56, d: 48, strata: 1 },  // NW Circular Silver Rotunda terrace
    { x: 224, y: 24.38, z: -220, w: 56, d: 48, strata: 1 },   // NE Open-Pagoda terrace
    { x: 68, y: 8.38, z: 68, w: 38, d: 48, strata: 1 },       // SE Connector Wing terrace
    { x: -68, y: 8.38, z: 68, w: 38, d: 48, strata: 1 },      // SW Connector Wing terrace
    // 12 Feathered Mid-Altitude Mountain-Gorge Mist Banks curling organically between palace cliffs & outer peaks!
    { x: -165, y: 11.5, z: -72, w: 150, d: 130, strata: 1 },
    { x: 165, y: 11.5, z: -72, w: 150, d: 130, strata: 1 },
    { x: -145, y: 16.5, z: -230, w: 170, d: 140, strata: 1 },
    { x: 145, y: 16.5, z: -230, w: 170, d: 140, strata: 1 },
    { x: -135, y: 24.0, z: -365, w: 190, d: 160, strata: 1 },
    { x: 135, y: 24.0, z: -365, w: 190, d: 160, strata: 1 },
    { x: -120, y: 36.0, z: -535, w: 180, d: 160, strata: 1 },
    { x: 120, y: 36.0, z: -535, w: 180, d: 160, strata: 1 },
    { x: -340, y: 18.0, z: -180, w: 220, d: 210, strata: 1 },
    { x: 340, y: 18.0, z: -180, w: 220, d: 210, strata: 1 },
    { x: 0, y: 28.0, z: -760, w: 280, d: 180, strata: 1 },
    { x: 0, y: 10.5, z: -148, w: 190, d: 110, strata: 1 },
    // Localized architectural base-hugging mist curtains (North Citadel bastion foot + East Cloister, Imperial Hall & Sky-Bridge chasm piers!)
    { x: 0, y: 55.2, z: -592, w: 96, d: 46, strata: 2 },
    { x: 106, y: 12.6, z: -76, w: 68, d: 44, strata: 1 },
    { x: -64, y: 20.6, z: -222, w: 68, d: 52, strata: 1 },
    { x: 64, y: 20.6, z: -222, w: 68, d: 52, strata: 1 },
    { x: 0, y: 6.8, z: -112, w: 120, d: 64, strata: 2 },
    { x: 0, y: 10.2, z: -162, w: 130, d: 64, strata: 2 },
    { x: -56, y: 18.2, z: -354, w: 72, d: 58, strata: 2 },
    { x: 56, y: 18.2, z: -354, w: 72, d: 58, strata: 2 }
  ];
  const gmItems = [];
  for (const gm of groundMistDefs) {
    const gg = new THREE.PlaneGeometry(gm.w, gm.d, 1, 1);
    gg.rotateX(-Math.PI * 0.5);
    _fxDummy.position.set(gm.x, gm.y, gm.z);
    _fxDummy.rotation.set(0, 0, 0);
    _fxDummy.scale.set(1, 1, 1);
    _fxDummy.updateMatrix();
    gmItems.push({ geom: gg, matrix: _fxDummy.matrix.clone() });
    if (gm.strata === 2) {
      const gg2 = new THREE.PlaneGeometry(gm.w * 0.88, gm.d * 0.88, 1, 1);
      gg2.rotateX(-Math.PI * 0.5);
      _fxDummy.position.set(gm.x, gm.y + 1.85, gm.z);
      _fxDummy.updateMatrix();
      gmItems.push({ geom: gg2, matrix: _fxDummy.matrix.clone() });
    }
  }
  const groundMistMesh = addMergedFxGroup(group, gmItems, groundMistMat, 2);
  if (groundMistMesh) mirrorSkipObjects.push(groundMistMesh);

  // 5. Rising Temple Brazier Incense Smoke Plumes (宝鼎袅袅青烟 — Black Myth: Wukong sacred courtyard touch!)
  const incenseMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 p = position;
        // Gentle swaying curl as incense smoke rises upward
        p.x += sin(uv.y * 4.2 + position.z * 0.1) * uv.y * 0.45;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uSunDir;

      float hashI(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noiseI(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hashI(i), hashI(i + vec2(1.0, 0.0)), u.x),
          mix(hashI(i + vec2(0.0, 1.0)), hashI(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        float n1 = noiseI(vec2(vUv.x * 4.5, vUv.y * 3.8 - uTime * 0.42));
        float n2 = noiseI(vec2(vUv.x * 9.0 + 2.3, vUv.y * 7.2 - uTime * 0.68));
        float smoke = smoothstep(0.28, 0.85, n1 * 0.65 + n2 * 0.35);
        float centerW = smoothstep(0.5, 0.05, abs(vUv.x - 0.5) / (0.45 + vUv.y * 0.55));
        float vFade = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
        float distFade = 1.0 - smoothstep(65.0, 150.0, length(cameraPosition - vWorldPos));
        float alpha = smoke * centerW * vFade * distFade * 0.28;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(0.88, 0.90, 0.93, alpha);
      }
    `
  });

  const brazierSmokeCoords = [
    [-8.5, 14.9, -16], [8.5, 14.9, -16], [-8.5, 14.9, -76], [8.5, 14.9, -76],
    [-10.5, 23.2, -201], [10.5, 23.2, -201], [-12.0, 29.0, -224], [12.0, 29.0, -224],
    [-10.5, 37.2, -304], [10.5, 37.2, -304], [-10.5, 47.0, -384], [10.5, 47.0, -384],
    [-10.0, 69.3, -632], [10.0, 69.3, -632], [-60.5, 10.8, 61.5], [60.5, 10.8, 61.5],
    // Outer Curated Sanctuary Braziers (exact West Labyrinth & East Citadel brazier coordinates!)
    [-266.2, 26.9, -110.2], [-266.2, 26.9, -137.8], [278.0, 27.0, -110.0], [278.0, 27.0, -138.0]
  ];
  const smokeGeom = new THREE.PlaneGeometry(2.6, 7.2, 2, 8);
  const smokeItems = [];
  for (const [bx, by, bz] of brazierSmokeCoords) {
    // Crossed billboard pair so rising incense reads volumetrically from every horizontal angle!
    for (const ry of [0.35, 1.92]) {
      _fxDummy.position.set(bx, by + 3.4, bz);
      _fxDummy.rotation.set(0, ry, 0);
      _fxDummy.scale.set(1, 1, 1);
      _fxDummy.updateMatrix();
      smokeItems.push({ geom: smokeGeom, matrix: _fxDummy.matrix.clone(), disposeGeom: false });
    }
  }
  const incenseMesh = addMergedFxGroup(group, smokeItems, incenseMat, 3);
  if (incenseMesh) mirrorSkipObjects.push(incenseMesh);
  smokeGeom.dispose();

  // 6. Rising Mountain-Gorge & Bridge-Pier Vertical Mist Plumes (c67: pre-baked LUT + 1 merged draw call!)
  const chasmPlumeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uWeatherLUT: sharedUniforms.uWeatherLUT
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform sampler2D uWeatherLUT;

      void main() {
        vec3 toCam = cameraPosition - vWorldPos;
        float dist = length(toCam);
        float distFade = smoothstep(14.0, 42.0, dist) * (1.0 - smoothstep(260.0, 540.0, dist));
        if (distFade < 0.005) discard;
        vec3 viewDir = toCam / max(dist, 0.001);
        float angleFade = smoothstep(0.16, 0.58, abs(dot(vNormalW, viewDir)));
        vec2 uvDrift = vec2(vUv.x * 2.3 + uTime * 0.022 + vWorldPos.x * 0.008, vUv.y * 1.8 - uTime * 0.042);
        float n1 = texture2D(uWeatherLUT, uvDrift * 0.125).r;
        float n2 = texture2D(uWeatherLUT, (uvDrift * 2.4 - vec2(uTime * 0.03, uTime * 0.02)) * 0.0625).b;
        float billow = smoothstep(0.30, 0.84, n1 * 0.72 + n2 * 0.28);

        float edgeX = smoothstep(0.0, 0.32, vUv.x) * smoothstep(1.0, 0.68, vUv.x);
        float edgeY = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.24, vUv.y);
        float aerialFade = 1.0 - smoothstep(82.0, 132.0, cameraPosition.y) * 0.68;

        float alpha = billow * edgeX * edgeY * angleFade * distFade * aerialFade * 0.14;
        if (alpha < 0.005) discard;
        float crest = clamp(vUv.y * 0.55 + n1 * 0.45, 0.0, 1.0);
        vec3 col = mix(vec3(0.76, 0.80, 0.85), vec3(0.955, 0.968, 0.985), crest);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  const chasmPlumeDefs = [
    { x: 0, y: 6.5, z: -108, w: 38, h: 15, ry: 0.16 },
    { x: 0, y: 8.5, z: -158, w: 40, h: 16, ry: -0.16 },
    { x: -152, y: 12.0, z: -124, w: 36, h: 17, ry: 0.75 },
    { x: 152, y: 12.0, z: -124, w: 36, h: 17, ry: -0.75 },
    { x: -58, y: 20.0, z: -354, w: 38, h: 20, ry: 0.35 },
    { x: 58, y: 20.0, z: -354, w: 38, h: 20, ry: -0.35 },
    { x: -18, y: 46.0, z: -504, w: 40, h: 20, ry: 0.35 },
    { x: 18, y: 46.0, z: -504, w: 40, h: 20, ry: -0.35 },
    { x: -46, y: 52.0, z: -612, w: 42, h: 24, ry: 0.78 },
    { x: 46, y: 52.0, z: -612, w: 42, h: 24, ry: -0.78 }
  ];
  const cpItems = [];
  for (const cp of chasmPlumeDefs) {
    const pg = new THREE.PlaneGeometry(cp.w, cp.h, 6, 2);
    const posAttr = pg.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const u = posAttr.getX(i) / (cp.w * 0.5);
      posAttr.setZ(i, (1.0 - u * u) * 3.8);
    }
    pg.computeVertexNormals();
    _fxDummy.position.set(cp.x, cp.y, cp.z);
    _fxDummy.rotation.set(0, cp.ry, 0);
    _fxDummy.scale.set(1, 1, 1);
    _fxDummy.updateMatrix();
    cpItems.push({ geom: pg, matrix: _fxDummy.matrix.clone() });
  }
  const chasmPlumeMesh = addMergedFxGroup(group, cpItems, chasmPlumeMat, 3);
  if (chasmPlumeMesh) mirrorSkipObjects.push(chasmPlumeMesh);

  // 7. Distant Gliding Monochrome Silver-Ink Celestial Cranes (仙鹤掠云 — single-draw-call GPU animated flocks!)
  // Adds subtle serene living Shanshui scale high above the cloud-sea chasms & mountain gorges at near-zero GPU cost.
  const craneFlocks = [
    { cx: 0, cy: 48, cz: -145, rx: 68, rz: 46, speed: 0.085, count: 6 },      // Cloud-Sea Chasm & Rainbow Bridges
    { cx: -125, cy: 46, cz: -85, rx: 58, rz: 48, speed: -0.072, count: 5 },   // West Mirror-Water Garden sky
    { cx: 135, cy: 52, cz: -115, rx: 64, rz: 52, speed: 0.076, count: 5 },    // East Nine-Turn & Cliff Citadel sky
    { cx: 0, cy: 86, cz: -520, rx: 82, rz: 64, speed: -0.068, count: 8 }      // Summit & North Beyond-Summit Cloud Gorge
  ];
  const cranePositions = [];
  const craneMeta = []; // [cx, cy, cz, rx, rz, speed, phase, scale]
  for (const fl of craneFlocks) {
    for (let i = 0; i < fl.count; i++) {
      const ph = (i / fl.count) * Math.PI * 2 + (i % 2) * 0.25;
      const sc = 0.85 + (i % 3) * 0.16;
      craneMeta.push([
        fl.cx + Math.cos(ph * 1.7) * 8.0,
        fl.cy + (i % 3 - 1) * 4.5,
        fl.cz + Math.sin(ph * 1.3) * 8.0,
        fl.rx * (0.86 + (i % 3) * 0.11),
        fl.rz * (0.86 + ((i + 1) % 3) * 0.11),
        fl.speed,
        ph,
        sc
      ]);
    }
  }
  // Minimal graceful crane silhouette (6 triangles per bird: slender neck/body + 2 arched tapered wings!)
  const baseBirdVerts = [
    // Body + slender forward neck (+Z forward, X wing span)
    [0, 0, 1.35], [-0.14, 0, -0.35], [0.14, 0, -0.35],
    [0, 0, -0.95], [0.14, 0, -0.35], [-0.14, 0, -0.35],
    // Left inner & outer wing (X < 0)
    [-0.10, 0, 0.32], [-1.05, 0.06, 0.05], [-0.10, 0, -0.24],
    [-1.05, 0.06, 0.05], [-2.15, -0.02, -0.32], [-0.10, 0, -0.24],
    // Right inner & outer wing (X > 0)
    [0.10, 0, 0.32], [0.10, 0, -0.24], [1.05, 0.06, 0.05],
    [1.05, 0.06, 0.05], [0.10, 0, -0.24], [2.15, -0.02, -0.32]
  ];
  const totalCranes = craneMeta.length;
  const vPerBird = baseBirdVerts.length;
  const cPos = new Float32Array(totalCranes * vPerBird * 3);
  const cCenter = new Float32Array(totalCranes * vPerBird * 3);
  const cOrbit = new Float32Array(totalCranes * vPerBird * 4); // rx, rz, speed, phase
  for (let b = 0; b < totalCranes; b++) {
    const [cx, cy, cz, rx, rz, speed, phase, sc] = craneMeta[b];
    for (let v = 0; v < vPerBird; v++) {
      const idx = b * vPerBird + v;
      cPos[idx * 3] = baseBirdVerts[v][0] * sc;
      cPos[idx * 3 + 1] = baseBirdVerts[v][1] * sc;
      cPos[idx * 3 + 2] = baseBirdVerts[v][2] * sc;
      cCenter[idx * 3] = cx;
      cCenter[idx * 3 + 1] = cy;
      cCenter[idx * 3 + 2] = cz;
      cOrbit[idx * 4] = rx;
      cOrbit[idx * 4 + 1] = rz;
      cOrbit[idx * 4 + 2] = speed;
      cOrbit[idx * 4 + 3] = phase;
    }
  }
  const craneGeom = new THREE.BufferGeometry();
  craneGeom.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  craneGeom.setAttribute('aCenter', new THREE.BufferAttribute(cCenter, 3));
  craneGeom.setAttribute('aOrbit', new THREE.BufferAttribute(cOrbit, 4));

  const craneMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uFogHorizon: sharedUniforms.uFogHorizon
    },
    vertexShader: `
      attribute vec3 aCenter;
      attribute vec4 aOrbit;
      uniform float uTime;
      varying float vDist;
      varying float vWing;
      void main() {
        float ang = aOrbit.w + uTime * aOrbit.z;
        float ca = cos(ang);
        float sa = sin(ang);
        vec3 birdWorld = aCenter + vec3(ca * aOrbit.x, sin(ang * 2.0 + aOrbit.w) * 2.8, sa * aOrbit.y);
        // Tangent heading vector along elliptical glide path
        vec2 tang = normalize(vec2(-sa * aOrbit.x, ca * aOrbit.y) * sign(aOrbit.z));
        vec3 fwd = vec3(tang.x, 0.0, tang.y);
        vec3 right = vec3(-fwd.z, 0.0, fwd.x);

        // Slow majestic crane wingbeats alternating with graceful thermal soaring glides!
        float flapPhase = uTime * 2.6 + aOrbit.w * 5.0;
        float glideDuty = smoothstep(-0.35, 0.45, sin(uTime * 0.42 + aOrbit.w * 2.3));
        float wingDist = abs(position.x);
        float flapY = sin(flapPhase - wingDist * 0.55) * wingDist * (0.28 * glideDuty + 0.05);
        vec3 lp = vec3(position.x, position.y + flapY, position.z);
        // Gentle banking roll into the circular turn
        float bank = -0.18 * sign(aOrbit.z);
        float cb = cos(bank);
        float sb = sin(bank);
        vec3 rolled = vec3(lp.x * cb - lp.y * sb, lp.x * sb + lp.y * cb, lp.z);

        vec3 wp = birdWorld + right * rolled.x + vec3(0.0, rolled.y, 0.0) + fwd * rolled.z;
        vDist = length(cameraPosition - wp);
        vWing = clamp(wingDist / 1.8, 0.0, 1.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uFogHorizon;
      varying float vDist;
      varying float vWing;
      void main() {
        // Serene ink-wash silver-slate crane silhouette softening organically into overcast mountain mist
        vec3 baseCol = mix(vec3(0.46, 0.50, 0.56), vec3(0.72, 0.76, 0.81), vWing);
        float fogT = 1.0 - exp(-max(0.0, vDist - 40.0) * 0.0024);
        vec3 col = mix(baseCol, uFogHorizon, clamp(fogT, 0.0, 0.88));
        float farFade = 1.0 - smoothstep(420.0, 760.0, vDist);
        float nearFade = smoothstep(14.0, 32.0, vDist);
        float a = farFade * nearFade * 0.92;
        if (a < 0.02) discard;
        gl_FragColor = vec4(col, a);
      }
    `
  });
  const cranesMesh = new THREE.Mesh(craneGeom, craneMat);
  cranesMesh.frustumCulled = false;
  cranesMesh.renderOrder = 3;
  group.add(cranesMesh);

  return group;
}
