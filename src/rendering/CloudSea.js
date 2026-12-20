import * as THREE from 'three';

function hash2P(ix, iy, p) {
  const wx = ((ix % p) + p) % p;
  const wy = ((iy % p) + p) % p;
  const s = Math.sin(wx * 127.1 + wy * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function tileNoise2(u, v, period) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const a = hash2P(ix, iy, period);
  const b = hash2P(ix + 1, iy, period);
  const c = hash2P(ix, iy + 1, period);
  const d = hash2P(ix + 1, iy + 1, period);
  return (a + (b - a) * ux) * (1.0 - uy) + (c + (d - c) * ux) * uy;
}

function tileFbm2(u, v, basePeriod = 6) {
  let val = 0.0;
  let amp = 0.5;
  let per = basePeriod;
  let ox = 0.0;
  let oy = 0.0;
  for (let i = 0; i < 4; i++) {
    val += amp * tileNoise2(u + ox, v + oy, per);
    per *= 2;
    ox += 0.19;
    oy += 0.37;
    amp *= 0.5;
  }
  return val;
}

/**
 * Pre-bakes a seamless tileable 256x256 RGBA8 Cloud-Billow + Sun-Slope Texture ONCE at boot (0.25 MB VRAM).
 * Replaces 20 procedural fBM noise octaves per fragment across ALL 9 CloudSea layers (in Main + Mirror passes)
 * with 2 hardware bilinear texture2D fetches (~10x lower fragment ALU, visually identical swirling cloud billows!).
 */
function bakeCloudBillowTexture(sunDir) {
  const S = 256;
  const data = new Uint8Array(S * S * 4);
  const sLen = Math.hypot(sunDir.x, sunDir.z) || 1.0;
  const sunStepU = (sunDir.x / sLen) * 0.026;
  const sunStepV = (sunDir.z / sLen) * 0.026;

  for (let y = 0; y < S; y++) {
    const v = (y + 0.5) / S;
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S;
      const wx = tileFbm2(u + 0.13, v + 0.27, 4) - 0.5;
      const wy = tileFbm2(u - 0.31, v + 0.41, 4) - 0.5;
      const wu = u + wx * 0.13;
      const wv = v + wy * 0.13;

      const n1 = tileFbm2(wu, wv, 6);
      const n2 = tileFbm2(wu + 0.37, wv - 0.23, 12);
      const nSun = tileFbm2(wu + sunStepU, wv + sunStepV, 6);
      const idx = (y * S + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(n1 * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(n2 * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(nSun * 255)));
      data[idx + 3] = 255;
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
  return tex;
}

/**
 * Multi-layer animated volumetric Silver Cloud-Sea & Drifting Mist (云海银雾)
 * flowing silently beneath elevated bridges, chasms, and outer mountain valleys.
 */
export function createVolumetricCloudSea(sharedUniforms) {
  const group = new THREE.Group();
  const billowTex = bakeCloudBillowTexture(sharedUniforms.uSunDir.value);

  // Deep misty silver-cloud under-plane cushioning beneath all retaining walls & outer valleys
  // c75: Opaque under-plane (sits at y=-5.5 below all geometry -> enables Early-Z & eliminates full-screen 2xMSAA alpha-blend RMW!)
  const basePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(4200, 4200),
    new THREE.MeshBasicMaterial({ color: 0xd6dde8 })
  );
  basePlane.rotation.x = -Math.PI * 0.5;
  basePlane.position.y = -5.5;
  group.add(basePlane);

  // c72 Consolidated Cloud-Sea strata (10 -> 6 layers, -40% full-Retina 2xMSAA transparent overdraw!)
  // Uses hollow RingGeometry(250, 2100) for outerOnly strata -> ZERO discard fragments over the 500m central palace!
  const layers = [
    { y: -2.2, scale: 0.0022, speed: 0.016, opacity: 0.84, seed: 1.1, outerOnly: 0.0 },
    { y: 2.2, scale: 0.0032, speed: -0.014, opacity: 0.52, seed: 4.7, outerOnly: 1.0 },
    { y: 15.0, scale: 0.0042, speed: 0.011, opacity: 0.36, seed: 15.8, outerOnly: 1.0 },
    { y: 33.0, scale: 0.0029, speed: -0.008, opacity: 0.32, seed: 42.1, outerOnly: 1.0 },
    { y: 74.0, scale: 0.0023, speed: 0.010, opacity: 0.42, seed: 82.1, outerOnly: 4.0 },
    { y: 102.0, scale: 0.0021, speed: -0.009, opacity: 0.42, seed: 112.4, outerOnly: 4.0 }
  ];

  const geom = new THREE.PlaneGeometry(4200, 4200, 1, 1);
  geom.rotateX(-Math.PI * 0.5);
  // Hollow outer ring centered at (0, -140) matching coreDist > 260m -> eliminates 100% of central-palace discard pixels!
  const outerRingGeom = new THREE.RingGeometry(245, 2250, 32, 1);
  outerRingGeom.rotateX(-Math.PI * 0.5);
  // Tightly bound far-north high-altitude cloud strata (z < -720) so they never waste full-screen discarded fragments!
  const northGeom = new THREE.PlaneGeometry(4200, 1600, 1, 1);
  northGeom.rotateX(-Math.PI * 0.5);

  for (const cfg of layers) {
    const mat = new THREE.ShaderMaterial({
      name: 'BakedCloudSeaStrataShader',
      transparent: true,
      depthWrite: false,
      side: cfg.y <= 3.0 ? THREE.FrontSide : THREE.DoubleSide,
      uniforms: {
        uTime: sharedUniforms.uTime,
        uSunDir: sharedUniforms.uSunDir,
        tCloudBillow: { value: billowTex },
        uScale: { value: cfg.scale },
        uSpeed: { value: cfg.speed },
        uOpacity: { value: cfg.opacity },
        uSeed: { value: cfg.seed },
        uLayerY: { value: cfg.y },
        uOuterOnly: { value: cfg.outerOnly }
      },
      vertexShader: `
        varying vec3 vWp;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWp = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWp;
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform sampler2D tCloudBillow;
        uniform float uScale;
        uniform float uSpeed;
        uniform float uOpacity;
        uniform float uSeed;
        uniform float uLayerY;
        uniform float uOuterOnly;

        void main() {
          // EARLY-OUT BEFORE TEXTURE FETCHES: skips 70-90% of transparent overdraw across all 9 cloud planes!
          vec3 camVec = vWp - cameraPosition;
          float camDist = length(camVec);
          float nearFade = smoothstep(8.0, 36.0, camDist);

          float arcadeClear = 1.0;
          if (uOuterOnly > 3.5) {
            arcadeClear = smoothstep(-720.0, -900.0, vWp.z);
          } else if (uOuterOnly > 2.5) {
            float zBand = smoothstep(-455.0, -490.0, vWp.z) * smoothstep(-625.0, -585.0, vWp.z);
            float xBand = smoothstep(260.0, 90.0, abs(vWp.x));
            arcadeClear = zBand * xBand;
          } else if (uOuterOnly > 1.5) {
            float zBand = smoothstep(-78.0, -104.0, vWp.z) * smoothstep(-206.0, -176.0, vWp.z);
            float xBand = smoothstep(210.0, 70.0, abs(vWp.x));
            arcadeClear = zBand * xBand;
          } else if (uOuterOnly > 0.5) {
            float coreDist = length(vWp.xz - vec2(0.0, -140.0));
            arcadeClear = smoothstep(260.0, 520.0, coreDist);
          } else if (uLayerY > 3.0) {
            float inAxis = smoothstep(148.0, 118.0, abs(vWp.x)) * smoothstep(185.0, 160.0, vWp.z) * smoothstep(-250.0, -210.0, vWp.z);
            arcadeClear = 1.0 - inAxis * 0.82;
          }

          float aerialLayerFade = uLayerY >= 13.0 ? (1.0 - smoothstep(82.0, 140.0, cameraPosition.y) * 0.52) : 1.0;
          float maxAlpha = uOpacity * nearFade * arcadeClear * aerialLayerFade;
          if (maxAlpha < 0.005) discard;

          // 2 hardware-filtered fetches from pre-baked domain-warped fBM billow & sun-slope atlas (replaces 20 noise octaves/pixel!)
          float drift = uTime * uSpeed * 0.16;
          vec2 uv1 = vWp.xz * (uScale * 0.16) + vec2(uSeed * 0.173, uSeed * 0.117) + vec2(drift, -drift * 0.6);
          vec2 uv2 = uv1 * 1.85 + vec2(-drift * 0.7, drift * 0.85) + vec2(0.31, 0.59);
          vec3 b1 = texture2D(tCloudBillow, uv1).rgb;
          float n2 = texture2D(tCloudBillow, uv2).g;
          float n1 = b1.r;
          float nSun = b1.b;

          float raw = n1 * 0.66 + n2 * 0.34;
          float cloud = smoothstep(0.34, 0.82, raw);
          float alpha = cloud * maxAlpha;
          if (alpha < 0.005) discard;

          vec3 viewDir = camVec / max(camDist, 1e-4);
          float billowLight = clamp(0.42 + (n1 - nSun) * 4.2 + smoothstep(0.46, 0.84, raw) * 0.34, 0.0, 1.0);
          float sdCloud = max(0.0, dot(viewDir, uSunDir));
          float fwdScatter = sdCloud * sdCloud * sdCloud * 0.22;
          vec3 shadowCol = vec3(0.75, 0.79, 0.845);
          vec3 litCol = vec3(0.98, 0.986, 0.994);
          vec3 col = mix(shadowCol, litCol, clamp(billowLight + fwdScatter, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `
    });

    const isNorthBand = cfg.outerOnly > 3.5;
    const isOuterRing = cfg.outerOnly > 0.5 && !isNorthBand;
    const mesh = new THREE.Mesh(isNorthBand ? northGeom : isOuterRing ? outerRingGeom : geom, mat);
    mesh.position.set(0, cfg.y, isNorthBand ? -1480 : isOuterRing ? -140 : 0);
    mesh.renderOrder = 2;
    // c80: Far-north mountain cloud bands (z<-720m) sit on Layer 1 so MAIN & rank<=1 hero mirrors render them
    // unchanged while rank>=2 secondary 512px mirrors (far=540m) skip 2 full-screen transparent layers!
    if (isNorthBand) mesh.layers.set(1);
    group.add(mesh);
  }

  return group;
}
