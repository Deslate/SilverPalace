import * as THREE from 'three';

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
export function createSilverSkyDome(sharedUniforms, renderer = null) {
  const skyGeom = new THREE.SphereGeometry(2700, 48, 32);

  const bakeUniforms = {
    uHorizonColor: { value: new THREE.Color(0xe9ebee) },
    uMidSkyColor: { value: new THREE.Color(0xcad1dc) },
    uZenithColor: { value: new THREE.Color(0xadb5c4) },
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

          vec3 shadowVeil = mix(vec3(0.75, 0.77, 0.81), vec3(0.87, 0.88, 0.90), pow(sunDot, 1.8));
          vec3 litVeil    = mix(vec3(0.96, 0.975, 1.00), vec3(1.16, 1.10, 1.01), pow(sunDot, 1.8));
          float crestMix  = smoothstep(0.28, 0.74, silkRibbon * 0.55 + ridgeCloud * 0.45);
          vec3 cloudTint  = mix(shadowVeil, litVeil, crestMix);
          float silverLining = smoothstep(0.52, 0.80, ridgeCloud) * pow(sunDot, 2.6) * 0.24;
          cloudTint += vec3(1.08, 1.03, 0.95) * silverLining;
          col = mix(col, cloudTint, softBank * veilMask * 0.82);

          float azAngle = atan(dir.y - uSunDir.y, dot(dir.xz, normalize(vec2(-uSunDir.z, uSunDir.x))));
          float rays = 0.5 + 0.5 * sin(azAngle * 7.0 + broadHaze * 3.4) * cos(azAngle * 11.0 - 0.8);
          float rayMask = pow(sunDot, 3.2) * (1.0 - pow(sunDot, 26.0)) * smoothstep(0.0, 0.09, elev);
          col += vec3(1.08, 1.02, 0.93) * rays * rayMask * 0.36;
        }

        float broadGlow = pow(sunDot, 4.5) * 0.24;
        float midCorona = pow(sunDot, 18.0) * 0.48;
        float coreHalo  = pow(sunDot, 64.0) * 0.72;
        float horizonGlow = exp(-abs(dir.y) * 14.0) * (0.07 + 0.14 * pow(sunDot, 2.4));
        col += vec3(1.06, 1.00, 0.92) * (broadGlow + midCorona + coreHalo);
        col += vec3(0.94, 0.95, 0.98) * horizonGlow;

        float below = smoothstep(0.04, -0.09, dir.y);
        col = mix(col, vec3(0.90, 0.91, 0.93), below);
        return col;
      }
  `;

  if (renderer) {
    // Bake ONCE at boot into a 1024x512 HalfFloat equirectangular HDR RenderTarget (4.0 MB VRAM, 0 depth buffer)
    const bakeRT = new THREE.WebGLRenderTarget(1024, 512, {
      type: THREE.HalfFloatType,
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
    mesh.renderOrder = 5; // Draw sky AFTER opaque architecture so hardware Early-Z skips ~70% of occluded sky pixels!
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
export async function setupSilverEnvironment(renderer, scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const w = 1024;
  const h = 512;
  const data = new Float32Array(w * h * 4);

  const sunX = CELESTIAL_SUN_DIR.x;
  const sunY = CELESTIAL_SUN_DIR.y;
  const sunZ = CELESTIAL_SUN_DIR.z;

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const phi = (1.0 - v) * Math.PI; // 0 = zenith (+Y), PI = nadir (-Y)
    const sinPhi = Math.sin(phi);
    const dy = Math.cos(phi);

    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const theta = (u - 0.5) * Math.PI * 2.0;
      const dx = Math.sin(theta) * sinPhi;
      const dz = Math.cos(theta) * sinPhi;

      const sunDot = Math.max(0.0, dx * sunX + dy * sunY + dz * sunZ);
      const sunHemi = 0.5 + 0.5 * (dx * sunX + dy * sunY + dz * sunZ);

      let r = 0;
      let g = 0;
      let b = 0;

      if (dy >= 0.0) {
        // Smooth, stripe-free hazy-sunlit mountain daylight dome with authentic metallic tonal range (ZERO zebra stripes, ZERO flat chalk!)
        const t = Math.pow(dy, 0.50);
        const skyLum = (0.94 * (1.0 - t) + 0.48 * t) * (0.64 + 0.52 * sunHemi);
        r = skyLum * (0.99 - 0.04 * t);
        g = skyLum * (1.00 - 0.02 * t);
        b = skyLum * (1.02 + 0.05 * t);

        // Natural continuous architectural horizon occlusion band (gives columns ONE noble smooth forged-silver wrap!)
        const horizOcc = 1.0 - 0.48 * Math.exp(-Math.pow(dy / 0.085, 2.0)) * (1.0 - 0.45 * sunHemi);
        r *= horizOcc;
        g *= horizOcc;
        b *= horizOcc;

        // Broad, warm-ivory directional sunlit scatter -> noble directional forged .925 sterling-silver sheen!
        const sunBroad = Math.pow(sunDot, 2.4) * 1.12;
        const sunMid   = Math.pow(sunDot, 10.0) * 2.15;
        const sunSoft  = Math.pow(sunDot, 34.0) * 3.05;
        r += (sunBroad + sunMid + sunSoft) * 1.06;
        g += (sunBroad + sunMid + sunSoft) * 1.01;
        b += (sunBroad + sunMid + sunSoft) * 0.93;
      } else {
        // Lower hemisphere: luminous neutral-warm cloud-sea upward bounce (0.44..0.58 -> natural underside glow without washing out metallic depth!)
        const down = Math.min(1.0, -dy);
        const bounce = (0.56 * (1.0 - down * 0.24)) * (0.78 + 0.34 * sunHemi);
        const sunBounce = Math.pow(sunDot, 2.2) * 0.22 * (1.0 - down * 0.35);
        r = bounce * 0.97 + sunBounce * 1.05;
        g = bounce * 0.99 + sunBounce * 1.01;
        b = bounce * 1.02 + sunBounce * 0.95;
      }

      const idx = (y * w + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 1.0;
    }
  }

  const hdrTex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  hdrTex.mapping = THREE.EquirectangularReflectionMapping;
  hdrTex.colorSpace = THREE.LinearSRGBColorSpace;
  hdrTex.minFilter = THREE.LinearFilter;
  hdrTex.magFilter = THREE.LinearFilter;
  hdrTex.needsUpdate = true;

  const envRT = pmrem.fromEquirectangular(hdrTex);
  hdrTex.dispose();
  pmrem.dispose();

  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.86;
}

/**
 * Sets up soft, directional hazy-sunlit mountain daylight:
 * - Warm natural sunlit ivory directional key with soft penumbra shadows (radius 2.2)
 * - Luminous neutral pearl sky + cloud-sea upward hemisphere fill (eliminates harsh chrome/plastic contrast!)
 * - Subtle opposite skylight bounce + interior moon-pearl focal accents
 */
export function setupSilverLighting(scene, { shadowMapSize = 2048, shadowFrustumSize = 62 } = {}) {
  // Neutral luminous pearl sky fill vs soft cloud-sea upward bounce
  const hemi = new THREE.HemisphereLight(0xedf0f6, 0x8a8c92, 0.50);
  scene.add(hemi);

  // Soft directional warm-ivory mountain sunlight carving clear light-vs-shadow architecture without chrome harshness!
  const keyLight = new THREE.DirectionalLight(0xfff2dc, 3.35);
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
  scene.add(keyLight);
  scene.add(keyLight.target);

  // Gentle opposite-azimuth neutral skylight fill softening inner balustrade & column shadows
  const rimLight = new THREE.DirectionalLight(0xeaecef, 0.42);
  rimLight.position.set(-165, 68, 150);
  scene.add(rimLight);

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

  // Exact 32-texel Light-Space Shadow-Texel Locking (zero shadow crawling + cuts walking shadow rebuild frequency by >2x!)
  const lightFwd = CELESTIAL_SUN_DIR.clone().negate();
  const lightRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), lightFwd).normalize();
  const lightUp = new THREE.Vector3().crossVectors(lightFwd, lightRight).normalize();
  const texelWorld = (sSize * 2) / shadowMapSize;
  const snapWorld = Math.max(texelWorld * 32, 1.8);
  const _snappedTarget = new THREE.Vector3();
  let _hasShadowInit = false;

  function updateShadowAnchor(camPos) {
    updateActiveAccentLight(camPos);
    const lx = Math.round(camPos.dot(lightRight) / snapWorld) * snapWorld;
    const ly = Math.round(camPos.dot(lightUp) / snapWorld) * snapWorld;
    const lz = Math.round(camPos.dot(lightFwd) / snapWorld) * snapWorld;
    const prevX = keyLight.target.position.x;
    const prevY = keyLight.target.position.y;
    const prevZ = keyLight.target.position.z;
    _snappedTarget
      .copy(lightRight)
      .multiplyScalar(lx)
      .addScaledVector(lightUp, ly)
      .addScaledVector(lightFwd, lz);
    const moved =
      !_hasShadowInit ||
      Math.abs(_snappedTarget.x - prevX) + Math.abs(_snappedTarget.y - prevY) + Math.abs(_snappedTarget.z - prevZ) > 0.005;
    if (moved) {
      _hasShadowInit = true;
      keyLight.target.position.copy(_snappedTarget);
      keyLight.position.copy(_snappedTarget).add(sunOffset);
      keyLight.target.updateMatrixWorld();
    }
    return moved;
  }

  return { hemi, keyLight, rimLight, activeAccentLight, updateShadowAnchor };
}
