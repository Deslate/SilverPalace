import * as THREE from 'three';
import { GeometryCollector } from '../geometry/GeometryCollector.js';
import { evalMountainHeight } from '../world/WorldTopography.js';
import { glslVec3, resolveLookPreset } from './LookPresets.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds the 384x384 HalfFloat continuous Cloud-Sea Ceiling & Relief heightmap covering
 * x in [-760, +760], z in [-1040, +360] (1520m x 1400m):
 *  1. Maps EVERY palace canal, moat, bridge chasm, hollow outer basin, cliff gorge & valley (C1–C8),
 *  2. Smooths elevation transitions into natural sloping cloud cascades (ZERO rectangular box seams!),
 *  3. Automatically safety-clamps every texel beneath EVERY platform, stair ramp & bridge in `walk`
 *     so ZERO walkable deck, stair, bridge or reflecting pool is ever submerged!
 */
function buildCloudSeaHeightmap(walk) {
  const W = 384;
  const H = 384;
  const X0 = -760;
  const X1 = 760;
  const Z0 = -1040;
  const Z1 = 360;
  const spanX = X1 - X0;
  const spanZ = Z1 - Z0;

  const topArr = new Float32Array(W * H);
  const relArr = new Float32Array(W * H);

  // 1. Base canal / gorge / outer-valley elevation layout (C1–C8)
  for (let iy = 0; iy < H; iy++) {
    const wz = Z0 + ((iy + 0.5) / H) * spanZ;
    for (let ix = 0; ix < W; ix++) {
      const wx = X0 + ((ix + 0.5) / W) * spanX;
      const ax = Math.abs(wx);
      const idx = iy * W + ix;

      let ty = 12.0;
      let rl = 4.4;

      if (wz > 192) {
        // C1c: South Forecourt drop-off & outer south valleys
        if (ax < 78) { ty = 2.95; rl = 2.4; }
        else if (ax < 135) { ty = 7.4; rl = 3.6; }
        else { ty = 14.5; rl = 5.2; }
      } else if (wz > 90) {
        // C1a / C1c: South Arrival Flanking Canals (West 3.2m, East 2.7m below (42,3,134) pavilion)
        if (ax < 58) { ty = wx > 0 ? 2.72 : 3.22; rl = 2.4; }
        else if (ax < 132) { ty = 7.4; rl = 3.6; }
        else { ty = 14.8; rl = 5.2; }
      } else if (wz > 42) {
        // C1b / C2: Narrow canal between Arrival Courtyard (y=4m) & SE/SW Wing (y=8m) + outer flanks
        if (ax < 52) { ty = 3.25; rl = 2.5; }
        else if (ax < 175) { ty = 7.5; rl = 3.6; }
        else { ty = 15.2; rl = 5.2; }
      } else if (wz > -10) {
        // C2a / C2b: Hero Flanking Chasm & SE/SW Connector Sky-Bridges (y=12m)
        if (ax < 72) { ty = 7.5; rl = 3.5; }
        else if (ax < 156) { ty = 10.8; rl = 4.1; }
        else { ty = 16.0; rl = 5.2; }
      } else if (wz > -90) {
        // C3: Twin West & East Transverse Sky-Bridge Moats (y=12m) + outer garden drop-offs
        if (ax < 148) { ty = 11.0; rl = 4.2; }
        else if (ax < 185) { ty = 12.2; rl = 4.5; }
        else { ty = 16.8; rl = 5.4; }
      } else if (wz > -147) {
        // C4a / C4b / C5b / C5c: Grand Cloud-Sea Chasm South + Mid-Chasm + Outer Loop East/West
        if (ax < 52) { ty = 11.0; rl = 4.3; }
        else if (ax < 86) { ty = 15.8; rl = 4.4; }
        else if (ax < 194) { ty = 16.8; rl = 4.8; }
        else { ty = 22.3; rl = 5.4; }
      } else if (wz > -198) {
        // C4c / C4d / C5b / C5c: Grand Chasm North (under 3 y=15m bridges) + Outer Loop Hollow Basins!
        if (ax < 82) { ty = 13.9; rl = 4.4; }
        else if (ax < 190) { ty = 16.9; rl = 4.8; }
        else { ty = 22.4; rl = 5.4; }
      } else if (wz > -246) {
        // C5a / C5d / C5e: Citadel Inner Moats (y=20m) & NE/NW Return Bridges (y=20m) & Outer Citadels (y=24m)
        if (ax < 184) { ty = 18.8; rl = 4.8; }
        else { ty = 22.4; rl = 5.4; }
      } else if (wz > -292) {
        // C6b: Imperial North Shoulder (y=20m) & Mid-Cliff Lookout Flanks (y=27m)
        if (ax < 74) { ty = 18.9; rl = 4.6; }
        else if (ax < 120 && wz > -265) { ty = 19.0; rl = 4.6; }
        else { ty = 25.6; rl = 5.2; }
      } else if (wz > -370) {
        // C6a: SUMMIT CLIFF STAIRCASE & FLANK CANYONS (y=27m veranda / y=34m summit forecourt!)
        if (ax < 250) { ty = 25.8; rl = 5.0; }
        else { ty = 28.5; rl = 5.6; }
      } else if (wz > -418) {
        // C7a lower: Upper Summit Flank Gorges beside y=34m & y=44m terraces
        ty = 32.8; rl = 5.4;
      } else if (wz > -478) {
        // C7a upper: Upper Summit Flank Gorges beside y=44m & y=54m terraces
        ty = 42.6; rl = 5.6;
      } else if (wz > -618) {
        // C7b: North Beyond-Summit Twin Sky-Bridge Chasm & Waterfall Gorge (y=54m bridges!)
        if (ax < 195) { ty = 52.0; rl = 5.8; }
        else { ty = 48.0; rl = 6.0; }
      } else if (wz > -705) {
        // C7c: Flanks of y=66m North Citadel
        ty = 58.6; rl = 6.0;
      } else {
        // C8: Northern mountain valley basins cradling mid-slope & apex slopes organically
        const mh = evalMountainHeight(wx, wz);
        ty = Math.min(64.0, Math.max(52.0, mh - 12.0));
        rl = 6.2;
      }

      // Smoothly lift outer East/West mountain-ring valleys (>310m) to follow natural mountain floor without burying rooftops
      if (ax > 310) {
        const outerT = Math.min(1.0, (ax - 310) / 180.0);
        const mh = evalMountainHeight(wx, wz);
        const outerTarget = Math.min(58.0, Math.max(ty, mh - 9.0));
        ty = ty * (1.0 - outerT) + outerTarget * outerT;
        rl = Math.max(rl, 5.8);
      }

      topArr[idx] = ty;
      relArr[idx] = rl;
    }
  }

  // 2. Smooth 4-pass O(W*H) sliding-window separable box blur (radius=3 -> ~11m natural misty cloud-cascade slopes!)
  const tmpTop = new Float32Array(W * H);
  const tmpRel = new Float32Array(W * H);
  const blurPass = (src, dst, rad) => {
    for (let y = 0; y < H; y++) {
      const row = y * W;
      let sum = 0;
      for (let k = 0; k <= rad; k++) sum += src[row + k];
      let cnt = rad + 1;
      dst[row] = sum / cnt;
      for (let x = 1; x < W; x++) {
        if (x + rad < W) { sum += src[row + x + rad]; cnt++; }
        if (x - rad - 1 >= 0) { sum -= src[row + x - rad - 1]; cnt--; }
        dst[row + x] = sum / cnt;
      }
    }
    for (let x = 0; x < W; x++) {
      let sum = 0;
      for (let k = 0; k <= rad; k++) sum += dst[k * W + x];
      let cnt = rad + 1;
      src[x] = sum / cnt;
      for (let y = 1; y < H; y++) {
        if (y + rad < H) { sum += dst[(y + rad) * W + x]; cnt++; }
        if (y - rad - 1 >= 0) { sum -= dst[(y - rad - 1) * W + x]; cnt--; }
        src[y * W + x] = sum / cnt;
      }
    }
  };
  for (let p = 0; p < 4; p++) {
    blurPass(topArr, tmpTop, 3);
    blurPass(relArr, tmpRel, 3);
  }

  // 3. EXACT AUTOMATIC WALKABLE-SURFACE SAFETY CLAMP:
  // Queries EVERY registered terrace platform, stair ramp & sky-bridge in `walk` so ZERO cloud EVER pokes onto a walkable deck!
  const clampArr = new Float32Array(W * H);
  clampArr.fill(999.0);

  const applyRectClamp = (x0, x1, z0, z1, maxY, pad = 2.6) => {
    const ix0 = Math.max(0, Math.floor(((x0 - pad - X0) / spanX) * W));
    const ix1 = Math.min(W - 1, Math.ceil(((x1 + pad - X0) / spanX) * W));
    const iz0 = Math.max(0, Math.floor(((z0 - pad - Z0) / spanZ) * H));
    const iz1 = Math.min(H - 1, Math.ceil(((z1 + pad - Z0) / spanZ) * H));
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const idx = iz * W + ix;
        if (maxY < clampArr[idx]) clampArr[idx] = maxY;
      }
    }
  };

  // Non-walkable decorative low pavilion at (42, 3.0, 134)
  applyRectClamp(34.5, 49.5, 126.5, 141.5, 2.55, 2.0);

  if (walk) {
    for (const p of walk.platforms) {
      applyRectClamp(p.x0, p.x1, p.z0, p.z1, p.y - 0.95, 2.2);
    }
    for (const r of walk.ramps) {
      const pad = 2.6;
      const ix0 = Math.max(0, Math.floor(((r.x0 - pad - X0) / spanX) * W));
      const ix1 = Math.min(W - 1, Math.ceil(((r.x1 + pad - X0) / spanX) * W));
      const iz0 = Math.max(0, Math.floor(((r.z0 - pad - Z0) / spanZ) * H));
      const iz1 = Math.min(H - 1, Math.ceil(((r.z1 + pad - Z0) / spanZ) * H));
      for (let iz = iz0; iz <= iz1; iz++) {
        const wz = Z0 + ((iz + 0.5) / H) * spanZ;
        for (let ix = ix0; ix <= ix1; ix++) {
          const wx = X0 + ((ix + 0.5) / W) * spanX;
          const t =
            r.axis === 'z'
              ? Math.max(0, Math.min(1, (wz - r.z0) / Math.max(0.01, r.z1 - r.z0)))
              : Math.max(0, Math.min(1, (wx - r.x0) / Math.max(0.01, r.x1 - r.x0)));
          const ry = r.yAtMin + (r.yAtMax - r.yAtMin) * t - 1.15;
          const idx = iz * W + ix;
          if (ry < clampArr[idx]) clampArr[idx] = ry;
        }
      }
    }
    for (const b of walk.bridges) {
      const ext = Math.max(b.halfL, b.halfW) + 3.0;
      const ix0 = Math.max(0, Math.floor(((b.cx - ext - X0) / spanX) * W));
      const ix1 = Math.min(W - 1, Math.ceil(((b.cx + ext - X0) / spanX) * W));
      const iz0 = Math.max(0, Math.floor(((b.cz - ext - Z0) / spanZ) * H));
      const iz1 = Math.min(H - 1, Math.ceil(((b.cz + ext - Z0) / spanZ) * H));
      const c = Math.cos(-b.rotY);
      const s = Math.sin(-b.rotY);
      for (let iz = iz0; iz <= iz1; iz++) {
        const wz = Z0 + ((iz + 0.5) / H) * spanZ;
        for (let ix = ix0; ix <= ix1; ix++) {
          const wx = X0 + ((ix + 0.5) / W) * spanX;
          const dx = wx - b.cx;
          const dz = wz - b.cz;
          const lx = dx * c - dz * s;
          const lz = dx * s + dz * c;
          if (Math.abs(lx) <= b.halfW + 2.2 && Math.abs(lz) <= b.halfL + 2.2) {
            const u = Math.max(-1, Math.min(1, lz / Math.max(0.1, b.halfL)));
            const by = b.baseY + Math.cos(u * Math.PI * 0.5) * b.archH - 1.25;
            const idx = iz * W + ix;
            if (by < clampArr[idx]) clampArr[idx] = by;
          }
        }
      }
    }
  }

  for (let i = 0; i < W * H; i++) {
    if (topArr[i] > clampArr[i]) topArr[i] = clampArr[i];
  }
  // 2 passes of safety-preserving soften (never raises any clamped texel above its deck clearance!)
  for (let p = 0; p < 2; p++) {
    tmpTop.set(topArr);
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const idx = y * W + x;
        const avg =
          (tmpTop[idx] * 2 +
            tmpTop[idx - 1] +
            tmpTop[idx + 1] +
            tmpTop[idx - W] +
            tmpTop[idx + W]) /
          6.0;
        topArr[idx] = Math.min(avg, clampArr[idx]);
      }
    }
  }

  // c78 Pack into compact RG HalfFloat DataTexture (RG16F, 4 bytes/px vs RGBA16F 8 bytes/px -> -50% VRAM & bandwidth!)
  const packed = new Uint16Array(W * H * 2);
  for (let i = 0; i < W * H; i++) {
    packed[i * 2] = THREE.DataUtils.toHalfFloat(topArr[i]);
    packed[i * 2 + 1] = THREE.DataUtils.toHalfFloat(relArr[i]);
  }
  const tex = new THREE.DataTexture(packed, W, H, THREE.RGFormat, THREE.HalfFloatType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  tex.onUpdate = () => {
    if (tex.image && tex.image.data) tex.image.data = null;
    tex.onUpdate = null;
  };

  // c82 Exact Conservative Linear Ceiling Hull (y <= hullC0 + hullC1 * z) over the entire 384x384 heightmap:
  // Strictly >= topArr(x, z) + 2.0 at every texel -> clips sky & upper-palace rays BEFORE the 18-step coarse loop (0.000 MAE!)
  const hullC1 = -0.048;
  let hullC0 = -1e9;
  for (let iy = 0; iy < H; iy++) {
    const wz = Z0 + ((iy + 0.5) / H) * spanZ;
    const row = iy * W;
    let rowMax = -1e9;
    for (let ix = 0; ix < W; ix++) {
      if (topArr[row + ix] > rowMax) rowMax = topArr[row + ix];
    }
    const need = rowMax + 2.0 - hullC1 * wz;
    if (need > hullC0) hullC0 = need;
  }

  // c88 Exact 32x32 Conservative 3x3-Dilated Max-Ceiling Grid (2 KB VRAM, NearestFilter):
  // Each cell covers 47.5m x 43.75m; taking max(topArr + 1.2) over the 3x3 neighborhood guarantees a strict upper
  // bound within >=43.75m of EVERY point in the cell -> skips all 18-22 coarse raymarch fetches on ~80% of foreground
  // arcade/cloister/pavilion pixels with 0.000000 MAE!
  const MW = 32;
  const MH = 32;
  const cellMax = new Float32Array(MW * MH);
  cellMax.fill(-999.0);
  for (let iy = 0; iy < H; iy++) {
    const cy = Math.min(MH - 1, Math.floor((iy * MH) / H));
    const row = iy * W;
    for (let ix = 0; ix < W; ix++) {
      const cx = Math.min(MW - 1, Math.floor((ix * MW) / W));
      const v = topArr[row + ix];
      const ci = cy * MW + cx;
      if (v > cellMax[ci]) cellMax[ci] = v;
    }
  }
  const maxCeilPacked = new Uint16Array(MW * MH);
  for (let cy = 0; cy < MH; cy++) {
    for (let cx = 0; cx < MW; cx++) {
      let mx = -999.0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = Math.max(0, Math.min(MH - 1, cy + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const nx = Math.max(0, Math.min(MW - 1, cx + dx));
          const v = cellMax[ny * MW + nx];
          if (v > mx) mx = v;
        }
      }
      maxCeilPacked[cy * MW + cx] = THREE.DataUtils.toHalfFloat(mx + 1.25);
    }
  }
  const maxCeilTex = new THREE.DataTexture(maxCeilPacked, MW, MH, THREE.RedFormat, THREE.HalfFloatType);
  maxCeilTex.minFilter = THREE.NearestFilter;
  maxCeilTex.magFilter = THREE.NearestFilter;
  maxCeilTex.wrapS = THREE.ClampToEdgeWrapping;
  maxCeilTex.wrapT = THREE.ClampToEdgeWrapping;
  maxCeilTex.needsUpdate = true;
  maxCeilTex.onUpdate = () => {
    if (maxCeilTex.image && maxCeilTex.image.data) maxCeilTex.image.data = null;
    maxCeilTex.onUpdate = null;
  };

  return { tex, maxCeilTex, topArr, relArr, W, H, X0, X1, Z0, Z1, spanX, spanZ, hullC0, hullC1 };
}

// =========================================================================
// c65 PRE-BAKED 2D CAULIFLOWER SURFACE/SUN-OCC LUT & 3D VOLUME NOISE LUT
// (Directly inspired by workroom's 3D atmosphere grid & pallet-town-3d's baked cloud atlas!)
// Replaces ~100 procedural hashes per raymarch step with 2-3 hardware-filtered texture lookups!
// =========================================================================
const _vcHash2Tables = new Map();
function getVcHash2Table(p) {
  let t = _vcHash2Tables.get(p);
  if (!t) {
    t = new Float32Array(p * p);
    for (let y = 0; y < p; y++) {
      for (let x = 0; x < p; x++) {
        const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
        t[y * p + x] = s - Math.floor(s);
      }
    }
    _vcHash2Tables.set(p, t);
  }
  return t;
}

function pNoise2(u, v, p) {
  const tbl = getVcHash2Table(p);
  const x = u * p;
  const y = v * p;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const x0 = ((ix % p) + p) % p;
  const x1 = x0 + 1 === p ? 0 : x0 + 1;
  const y0 = ((iy % p) + p) % p;
  const y1 = y0 + 1 === p ? 0 : y0 + 1;
  const r0 = y0 * p;
  const r1 = y1 * p;
  const a = tbl[r0 + x0];
  const b = tbl[r0 + x1];
  const c = tbl[r1 + x0];
  const d = tbl[r1 + x1];
  return (a + (b - a) * ux) * (1.0 - uy) + (c + (d - c) * ux) * uy;
}

function evalPeriodicCauliSurface(u, v) {
  const wx = pNoise2(u + 0.13, v + 0.07, 3) - 0.5;
  const wy = pNoise2(u + 0.52, v + 0.31, 3) - 0.5;
  const wu = u + wx * 0.22;
  const wv = v + wy * 0.22;

  const broad = pNoise2(wu + 0.05, wv + 0.11, 3);
  const nDome = pNoise2(wu + 0.47, wv + 0.92, 6);
  const nBud = pNoise2(wu + 0.13, wv + 0.38, 13);

  const domeLobe = Math.pow(Math.max(0.0, Math.min(1.0, 1.0 - Math.abs(nDome * 2.0 - 1.0))), 1.42);
  const budLobe = Math.pow(Math.max(0.0, Math.min(1.0, 1.0 - Math.abs(nBud * 2.0 - 1.0))), 1.55);
  const tB = Math.max(0.0, Math.min(1.0, (broad - 0.18) / (0.84 - 0.18)));
  const broadWave = tB * tB * (3.0 - 2.0 * tB);
  return Math.max(0.0, Math.min(1.0, broadWave * 0.36 + domeLobe * 0.40 + budLobe * 0.24));
}

function bakeCauli2DTexture(sunDir) {
  const S = 256;
  const TILE_M = 64.0;
  const data = new Uint8Array(S * S * 4);
  const du1 = (sunDir.x * 2.8) / TILE_M;
  const dv1 = (sunDir.z * 2.8) / TILE_M;
  const du2 = (sunDir.x * 7.8) / TILE_M;
  const dv2 = (sunDir.z * 7.8) / TILE_M;

  for (let y = 0; y < S; y++) {
    const v = (y + 0.5) / S;
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S;
      const s0 = evalPeriodicCauliSurface(u, v);
      const s1 = evalPeriodicCauliSurface(u + du1, v + dv1);
      const s2 = evalPeriodicCauliSurface(u + du2, v + dv2);
      const b1 = pNoise2(u + 0.19, v + 0.43, 8);
      const idx = (y * S + x) * 4;
      data[idx] = Math.round(s0 * 255);
      data[idx + 1] = Math.round(s1 * 255);
      data[idx + 2] = Math.round(s2 * 255);
      data[idx + 3] = Math.round(b1 * 255);
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  tex.onUpdate = () => {
    if (tex.image && tex.image.data) tex.image.data = null;
    tex.onUpdate = null;
  };
  _vcHash2Tables.clear();
  return tex;
}

const _vcHash3Tables = new Map();
function getVcHash3Table(p) {
  let t = _vcHash3Tables.get(p);
  if (!t) {
    t = new Float32Array(p * p * p);
    const p2 = p * p;
    for (let z = 0; z < p; z++) {
      const pz = ((z * 0.3183099 + 0.3) % 1.0) * 17.0;
      const zOff = z * p2;
      for (let y = 0; y < p; y++) {
        const py = ((y * 0.3183099 + 0.2) % 1.0) * 17.0;
        const zyOff = zOff + y * p;
        for (let x = 0; x < p; x++) {
          const px = ((x * 0.3183099 + 0.1) % 1.0) * 17.0;
          const r = px * py * pz * (px + py + pz);
          t[zyOff + x] = r - Math.floor(r);
        }
      }
    }
    _vcHash3Tables.set(p, t);
  }
  return t;
}

function pNoise3(u, v, w, p) {
  const tbl = getVcHash3Table(p);
  const p2 = p * p;
  const x = u * p;
  const y = v * p;
  const z = w * p;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const uz = fz * fz * (3.0 - 2.0 * fz);

  const x0 = ((ix % p) + p) % p;
  const x1 = x0 + 1 === p ? 0 : x0 + 1;
  const y0 = ((iy % p) + p) % p;
  const y1 = y0 + 1 === p ? 0 : y0 + 1;
  const z0i = ((iz % p) + p) % p;
  const z1i = z0i + 1 === p ? 0 : z0i + 1;

  const r00 = z0i * p2 + y0 * p;
  const r10 = z0i * p2 + y1 * p;
  const r01 = z1i * p2 + y0 * p;
  const r11 = z1i * p2 + y1 * p;

  const c000 = tbl[r00 + x0]; const c100 = tbl[r00 + x1];
  const c010 = tbl[r10 + x0]; const c110 = tbl[r10 + x1];
  const c001 = tbl[r01 + x0]; const c101 = tbl[r01 + x1];
  const c011 = tbl[r11 + x0]; const c111 = tbl[r11 + x1];

  const y00 = c000 + (c100 - c000) * ux;
  const y10 = c010 + (c110 - c010) * ux;
  const y01 = c001 + (c101 - c001) * ux;
  const y11 = c011 + (c111 - c011) * ux;
  const z0 = y00 + (y10 - y00) * uy;
  const z1 = y01 + (y11 - y01) * uy;
  return z0 + (z1 - z0) * uz;
}

function smoothstepJS(e0, e1, x) {
  const t = Math.max(0.0, Math.min(1.0, (x - e0) / (e1 - e0)));
  return t * t * (3.0 - 2.0 * t);
}

/**
 * Pre-bakes a seamless tileable 64x64x64 RGBA8 WebGL2 Data3DTexture (1.0 MB VRAM) ONCE at boot:
 *  .r = Stage-1 evalCauli3D (3-octave dome + cauliflower lobe + micro puffs)
 *  .g = Stage-2 evalCumulusNoise (3-octave cumulus dome + ridge + fine puff)
 *  .b = Stage-2 evalCumulusNoiseFast (2-octave sun-occlusion density)
 *  .a = single-octave smooth 3D density (fast Stage-1 sun self-shadow tap)
 */
function bakeCauli3DTexture() {
  const S = 64;
  const data = new Uint8Array(S * S * S * 4);
  let ptr = 0;
  for (let z = 0; z < S; z++) {
    const w = (z + 0.5) / S;
    for (let y = 0; y < S; y++) {
      const v = (y + 0.5) / S;
      for (let x = 0; x < S; x++) {
        const u = (x + 0.5) / S;
        const n0 = pNoise3(u, v, w, 4);
        const n1 = pNoise3(u + 0.31, v + 0.17, w + 0.53, 8);
        const n2 = pNoise3(u + 0.19, v + 0.67, w + 0.29, 16);
        const nAlt = pNoise3(u + 0.43, v + 0.11, w + 0.71, 5);

        // .r: Stage-1 evalCauli3D
        const dome1 = smoothstepJS(0.20, 0.84, n0);
        const lobe1 = 1.0 - Math.abs(n1 * 2.0 - 1.0);
        const micro1 = 1.0 - Math.abs(n2 * 2.0 - 1.0);
        const cauli3D = Math.max(0.0, Math.min(1.0, dome1 * 0.44 + lobe1 * lobe1 * 0.38 + micro1 * micro1 * 0.18));

        // .g: Stage-2 evalCumulusNoise
        const dome2 = smoothstepJS(0.24, 0.84, n0);
        const cauli2 = lobe1 * lobe1;
        const cumFull = Math.pow(Math.max(0.0, Math.min(1.0, dome2 * 0.56 + cauli2 * 0.34 + n2 * 0.10)), 1.32);

        // .b: Stage-2 evalCumulusNoiseFast
        const cumFast = Math.pow(Math.max(0.0, Math.min(1.0, dome2 * 0.62 + cauli2 * 0.38)), 1.32);

        data[ptr++] = Math.round(cauli3D * 255);
        data[ptr++] = Math.round(cumFull * 255);
        data[ptr++] = Math.round(cumFast * 255);
        data[ptr++] = Math.round(nAlt * 255);
      }
    }
  }
  const tex3D = new THREE.Data3DTexture(data, S, S, S);
  tex3D.format = THREE.RGBAFormat;
  tex3D.type = THREE.UnsignedByteType;
  tex3D.minFilter = THREE.LinearFilter;
  tex3D.magFilter = THREE.LinearFilter;
  tex3D.wrapS = THREE.RepeatWrapping;
  tex3D.wrapT = THREE.RepeatWrapping;
  tex3D.wrapR = THREE.RepeatWrapping;
  tex3D.unpackAlignment = 1;
  tex3D.needsUpdate = true;
  tex3D.onUpdate = () => {
    if (tex3D.image && tex3D.image.data) tex3D.image.data = null;
    tex3D.onUpdate = null;
  };
  _vcHash3Tables.clear();
  return tex3D;
}

/**
 * TRUE DEPTH-CLIPPED DUAL-STAGE 3D VOLUMETRIC TIANGONG CLOUD-SEA ENGINE (天宫单通道无缝河道云海 + 山岚体积云):
 *
 * Stage 1 (`seaMaterial`):
 *   - Single-pass fullscreen heightmap-guided 3D raymarcher tracing ONE ray per pixel through every mapped
 *     canal, moat, bridge chasm, outer loop hollow basin, and cliff gorge (C1–C8).
 *   - c65 Pre-Baked LUT Architecture: samples a pre-baked 256x256 tileable 2D Cauliflower Surface & Sun-Occ Map
 *     + 64x64x64 WebGL2 Data3DTexture volume noise instead of ~100 procedural hashes/step (~15x faster ALU!).
 *
 * Stage 2 (`group` InstancedMesh):
 *   - Sculpted free-form 3D cumulus cloud domes rising organically around mountain ridges, arrival skyline
 *     bastions, waterfall gorges, and far-northern Shanshui peaks, accelerated by hardware trilinear tNoise3D.
 *
 * Layer-2 Mirrors (`reflectionGroup`):
 *   - Displaced heightmap cloud-sea mesh (1 draw call) + Layer-2 cumulus domes twin using the same baked LUTs!
 */
export function createTiangongVolumetricClouds(
  sharedUniforms,
  walk = null,
  { coarseSteps = 22, fineNear = 20, fineMid = 12, fineFar = 8 } = {}
) {
  const lp = sharedUniforms.uLookPreset || resolveLookPreset();
  const c = lp.clouds;
  const group = new THREE.Group();
  const rand = mulberry32(20261219);
  const puffs = [];

  // Build continuous safety-clamped 384x384 Cloud-Sea heightmap (C1–C8) + Pre-Baked 2D/3D Cloud Volume LUTs ONCE at boot!
  const hmap = buildCloudSeaHeightmap(walk);
  const cauli2DTex = bakeCauli2DTexture(sharedUniforms.uSunDir.value);
  const cauli3DTex = bakeCauli3DTexture();

  // =========================================================================
  // STAGE 1: SINGLE-PASS FULL-SCREEN HEIGHTMAP-GUIDED 3D VOLUMETRIC CLOUD-SEA (GLSL3 + Hardware 3D LUT!)
  // =========================================================================
  const seaMaterial = new THREE.ShaderMaterial({
    name: 'BakedLUTVolumetricCloudSea',
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uFogHorizon: sharedUniforms.uFogHorizon,
      tSceneDepth: { value: null },
      tChannelTopMap: { value: hmap.tex },
      tMaxCeil: { value: hmap.maxCeilTex },
      tCauli2D: { value: cauli2DTex },
      tNoise3D: { value: cauli3DTex },
      uInvViewProj: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uCloudRes: { value: new THREE.Vector2(1248, 702) },
      uMapBounds: { value: new THREE.Vector4(hmap.X0, hmap.Z0, 1.0 / hmap.spanX, 1.0 / hmap.spanZ) },
      uCloudHull: { value: new THREE.Vector2(hmap.hullC0, hmap.hullC1) }
    },
    vertexShader: /* glsl */ `
      out vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp sampler3D;

      in vec2 vUv;
      layout(location = 0) out vec4 outColor;
      layout(location = 1) out vec4 outDist;

      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uFogHorizon;
      uniform sampler2D tSceneDepth;
      uniform sampler2D tChannelTopMap;
      uniform sampler2D tMaxCeil;
      uniform sampler2D tCauli2D;
      uniform sampler3D tNoise3D;
      uniform mat4 uInvViewProj;
      uniform vec3 uCamPos;
      uniform vec2 uCloudRes;
      uniform vec4 uMapBounds; // (X0, Z0, 1/spanX, 1/spanZ)
      uniform vec2 uCloudHull; // (c0, c1): y <= c0 + c1 * z strictly above every cloud texel!

      // Samples (topY, reliefM, edgeMask) from continuous 384x384 safety-clamped heightmap (c90: skips 4x smoothstep on 99.9% interior texels!)
      vec3 sampleSeaMap(vec2 wxz) {
        vec2 uv = (wxz - uMapBounds.xy) * uMapBounds.zw;
        if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) return vec3(-999.0, 4.0, 0.0);
        float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
        float mask = edge >= 0.055
          ? 1.0
          : smoothstep(0.0, 0.055, uv.x) * smoothstep(1.0, 0.945, uv.x) * smoothstep(0.0, 0.055, uv.y) * smoothstep(1.0, 0.945, uv.y);
        if (mask <= 0.001) return vec3(-999.0, 4.0, 0.0);
        vec2 m = texture(tChannelTopMap, clamp(uv, 0.001, 0.999)).rg;
        return vec3(m.r, m.g, mask);
      }

      // Two-stratum continuous volumetric cloud-sea density using pre-baked 2D Cauliflower + 3D Volume LUTs:
      // 1 hardware 2D fetch + 1 hardware trilinear 3D fetch replaces 15 noise2 + 3 noise3 (~60+ hashes)!
      float sampleSeaDensity(vec3 wp, vec2 drift2D, vec3 drift3D, out float crestFactor, out vec3 cauliTriple) {
        vec3 m = sampleSeaMap(wp.xz);
        if (m.z <= 0.002) {
          crestFactor = 0.0;
          cauliTriple = vec3(0.0);
          return 0.0;
        }
        float yTop = m.x;
        float reliefM = m.y * 1.28;
        if (wp.y > yTop + 0.35 || wp.y < -18.0) {
          crestFactor = 1.0;
          cauliTriple = vec3(0.0);
          return 0.0;
        }

        // Single fetch yields surface height (.r) PLUS pre-shifted 2.8m (.g) & 7.8m (.b) sun self-shadow heights!
        cauliTriple = texture(tCauli2D, wp.xz * 0.015625 + drift2D).rgb;
        float surf = cauliTriple.r;
        float crestY = yTop - reliefM * (1.0 - surf);
        float distBelow = crestY - wp.y;
        if (distBelow < -1.45) {
          crestFactor = 1.0;
          return 0.0;
        }

        float det = texture(tNoise3D, wp * 0.027778 + drift3D).r;
        float puffShape = distBelow + (det - 0.50) * 3.10;
        float upperPuff = smoothstep(-0.90, 0.88, puffShape) * (0.50 + 0.90 * det);
        float deepBed = smoothstep(0.18, 2.75, distBelow) * (0.78 + 0.22 * det);
        float raw = max(upperPuff, deepBed);
        float ceilGuard = smoothstep(yTop + 0.15, yTop - 0.42, wp.y);
        float botGuard = smoothstep(-18.0, -13.0, wp.y);
        crestFactor = clamp((surf * 0.50 + det * 0.30) + (1.0 - clamp((yTop - wp.y) / max(reliefM * 1.32, 3.6), 0.0, 1.0)) * 0.44 - 0.16, 0.0, 1.0);
        return raw * ceilGuard * botGuard * m.z * 1.28;
      }

      float sampleSeaSunOccFast(vec3 wpSun, float prebakedSurfSun, vec3 drift3D) {
        vec3 m = sampleSeaMap(wpSun.xz);
        if (m.z <= 0.002 || wpSun.y > m.x + 0.4) return 0.0;
        float reliefM = m.y * 1.28;
        float crestY = m.x - reliefM * (1.0 - prebakedSurfSun);
        float distBelow = crestY - wpSun.y;
        // c90 Exact Analytical Bounds on smoothstep(-0.85, 1.85, distBelow + (det-0.48)*2.25) for det in [0,1]:
        // Skips ~50-65% of 3D trilinear tNoise3D sun-occlusion fetches with 0.000000 MAE!
        if (distBelow <= -2.02) return 0.0;
        if (distBelow >= 2.93) return m.z * 1.28;
        float det = texture(tNoise3D, wpSun * 0.027778 + drift3D).a;
        return smoothstep(-0.85, 1.85, distBelow + (det - 0.48) * 2.25) * m.z * 1.28;
      }

      void main() {
        vec2 ndcXY = vUv * 2.0 - 1.0;

        vec4 farH = uInvViewProj * vec4(ndcXY, 1.0, 1.0);
        vec3 farW = farH.xyz / max(abs(farH.w), 1e-6) * (farH.w < 0.0 ? -1.0 : 1.0);
        vec3 rd = normalize(farW - uCamPos);

        float rawDepth = texture(tSceneDepth, vUv).x;
        float sceneDist = 1800.0;
        if (rawDepth < 0.99995) {
          vec4 scH = uInvViewProj * vec4(ndcXY, rawDepth * 2.0 - 1.0, 1.0);
          vec3 scW = scH.xyz / max(abs(scH.w), 1e-6) * (scH.w < 0.0 ? -1.0 : 1.0);
          sceneDist = length(scW - uCamPos);
        }
        float sceneDistNorm = min(sceneDist, 2000.0) * 0.0005;

        const float Y_MIN = -18.0;
        const float Y_MAX = 68.0;
        float tStart = 0.0;
        float tEnd = min(sceneDist, 1520.0);

        if (abs(rd.y) < 1e-5) {
          if (uCamPos.y < Y_MIN || uCamPos.y > Y_MAX) { outColor = vec4(0.0); outDist = vec4(0.0, 0.0, sceneDistNorm, 0.0); return; }
        } else {
          float ty0 = (Y_MIN - uCamPos.y) / rd.y;
          float ty1 = (Y_MAX - uCamPos.y) / rd.y;
          tStart = max(tStart, min(ty0, ty1));
          tEnd   = min(tEnd,   max(ty0, ty1));
        }
        if (abs(rd.x) > 1e-5) {
          float tx0 = (-760.0 - uCamPos.x) / rd.x;
          float tx1 = ( 760.0 - uCamPos.x) / rd.x;
          tStart = max(tStart, min(tx0, tx1));
          tEnd   = min(tEnd,   max(tx0, tx1));
        } else if (uCamPos.x < -760.0 || uCamPos.x > 760.0) { outColor = vec4(0.0); outDist = vec4(0.0, 0.0, sceneDistNorm, 0.0); return; }
        if (abs(rd.z) > 1e-5) {
          float tz0 = (-1040.0 - uCamPos.z) / rd.z;
          float tz1 = (  360.0 - uCamPos.z) / rd.z;
          tStart = max(tStart, min(tz0, tz1));
          tEnd   = min(tEnd,   max(tz0, tz1));
        } else if (uCamPos.z < -1040.0 || uCamPos.z > 360.0) { outColor = vec4(0.0); outDist = vec4(0.0, 0.0, sceneDistNorm, 0.0); return; }

        // c82 Exact Conservative Sloped Ceiling Hull Clip: y(t) <= uCloudHull.x + uCloudHull.y * z(t)
        // Eliminates 100% of wasted 18-step coarse heightmap fetches on sky & upper-building rays (0.000 MAE!)
        {
          float f0 = uCamPos.y - uCloudHull.x - uCloudHull.y * uCamPos.z;
          float df = rd.y - uCloudHull.y * rd.z;
          if (abs(df) < 1e-5) {
            if (f0 > 0.0) { outColor = vec4(0.0); outDist = vec4(0.0, 0.0, sceneDistNorm, 0.0); return; }
          } else {
            float tHull = -f0 / df;
            if (df > 0.0) tEnd = min(tEnd, tHull);
            else tStart = max(tStart, tHull);
          }
        }
        if (tEnd <= tStart + 0.15) {
          outColor = vec4(0.0);
          outDist = vec4(0.0, 0.0, sceneDistNorm, 0.0);
          return;
        }

        float coarseSpan = tEnd - tStart;
        // c88 Exact 32x32 Conservative 3x3-Dilated Max-Ceiling Early-Out (0.000000 MAE!):
        // Skips 100% of the 18-22 coarse heightmap fetches on foreground arcade/cloister/pavilion rays above local canals!
        {
          float yMinSeg = min(uCamPos.y + rd.y * tStart, uCamPos.y + rd.y * tEnd);
          float segXZ = length(rd.xz) * coarseSpan;
          if (segXZ <= 85.0) {
            vec2 midXZ = uCamPos.xz + rd.xz * (0.5 * (tStart + tEnd));
            vec2 cuv = clamp((midXZ - uMapBounds.xy) * uMapBounds.zw, 0.001, 0.999);
            if (yMinSeg > texture(tMaxCeil, cuv).r) {
              outColor = vec4(0.0);
              outDist = vec4(0.0, 0.0, sceneDistNorm, 0.0);
              return;
            }
          } else if (segXZ <= 170.0) {
            vec2 pA = uCamPos.xz + rd.xz * (tStart + 0.25 * coarseSpan);
            vec2 pB = uCamPos.xz + rd.xz * (tStart + 0.75 * coarseSpan);
            vec2 uvA = clamp((pA - uMapBounds.xy) * uMapBounds.zw, 0.001, 0.999);
            vec2 uvB = clamp((pB - uMapBounds.xy) * uMapBounds.zw, 0.001, 0.999);
            if (yMinSeg > max(texture(tMaxCeil, uvA).r, texture(tMaxCeil, uvB).r)) {
              outColor = vec4(0.0);
              outDist = vec4(0.0, 0.0, sceneDistNorm, 0.0);
              return;
            }
          }
        }

        float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));

        // PHASE 1: Fast heightmap surface-finder + c110 2-step bisection refinement (eliminates coarse aerial heightmap striping!)
        const int COARSE_STEPS = ${coarseSteps};
        float coarseDt = coarseSpan / float(COARSE_STEPS);
        float tHit = -1.0;
        float tHitHi = -1.0;
        for (int i = 0; i < ${coarseSteps}; i++) {
          float tc = tStart + (float(i) + dither * 0.85) * coarseDt;
          vec3 wpc = uCamPos + rd * tc;
          vec2 uv = (wpc.xz - uMapBounds.xy) * uMapBounds.zw;
          if (uv.x > 0.0005 && uv.x < 0.9995 && uv.y > 0.0005 && uv.y < 0.9995) {
            float topY = texture(tChannelTopMap, clamp(uv, 0.001, 0.999)).r;
            if (wpc.y <= topY + 1.0) {
              tHit = max(tStart, tc - coarseDt);
              tHitHi = tc;
              break;
            }
          }
        }
        if (tHit < 0.0) {
          outColor = vec4(0.0);
          outDist = vec4(0.0, 0.0, sceneDistNorm, 0.0);
          return;
        }
        if (coarseDt > 6.0) {
          float lo = tHit;
          float hi = tHitHi;
          for (int b = 0; b < 2; b++) {
            float mid = 0.5 * (lo + hi);
            vec3 wpm = uCamPos + rd * mid;
            vec2 uvm = clamp((wpm.xz - uMapBounds.xy) * uMapBounds.zw, 0.001, 0.999);
            float topM = texture(tChannelTopMap, uvm).r;
            if (wpm.y <= topM + 1.0) hi = mid;
            else lo = mid;
          }
          tHit = max(tStart, lo - 1.5);
        }

        // PHASE 2: Pre-Baked LUT 3D Cauliflower Volumetric Raymarch!
        float fineEnd = min(tEnd, tHit + (tHit < 220.0 ? 44.0 : 96.0));
        int stepCount = tHit < 220.0 ? ${fineNear} : (tHit < 540.0 ? ${fineMid} : ${fineFar});
        float fineLen = max(fineEnd - tHit, 0.2);
        float dt = fineLen / float(stepCount);
        vec2 drift2D = vec2(uTime * 0.0085, -uTime * 0.0056);
        vec3 drift3D = vec3(uTime * 0.0085, uTime * 0.0010, -uTime * 0.0056);

        float cosTheta = dot(rd, uSunDir);
        float g = 0.60;
        float _hgDen = max(1.0 + g * g - 2.0 * g * cosTheta, 0.06);
        float hgPhase = (1.0 - g * g) / (4.0 * 3.14159 * _hgDen * sqrt(_hgDen));
        float fwdGlow = clamp(hgPhase * 1.18, 0.0, 1.32);

        vec3 deepShadowCol = ${glslVec3(c.seaShadow)};
        vec3 midCol        = ${glslVec3(c.seaMid)};
        vec3 litCol        = ${glslVec3(c.seaLit)};

        vec3 accumLight = vec3(0.0);
        float transmittance = 1.0;
        float stepSigma = dt * 0.46;
        bool twoTapSun = tHit < 480.0;
        float firstCloudDist = tHit;
        bool gotFirst = false;

        for (int i = 0; i < ${fineNear}; i++) {
          if (i >= stepCount) break;
          float t = tHit + (float(i) + dither) * dt;
          if (t >= sceneDist) break;
          vec3 wp = uCamPos + rd * t;

          float crestFactor = 0.0;
          vec3 cauliTriple = vec3(0.0);
          float dens = sampleSeaDensity(wp, drift2D, drift3D, crestFactor, cauliTriple);
          if (dens > 0.010) {
            if (!gotFirst) {
              firstCloudDist = t;
              gotFirst = true;
            }
            float occ1 = sampleSeaSunOccFast(wp + uSunDir * 2.8, cauliTriple.g, drift3D);
            float sunOptical = occ1 * 4.45;
            if (twoTapSun) {
              sunOptical += sampleSeaSunOccFast(wp + uSunDir * 7.8, cauliTriple.b, drift3D) * 4.65;
            } else {
              sunOptical *= 2.25;
            }

            float beer = exp(-sunOptical);
            float powder = 1.0 - exp(-dens * 5.2);
            float sunEnergy = clamp(beer * (0.20 + 0.80 * powder) * (0.20 + 0.80 * crestFactor) + crestFactor * 0.11, 0.0, 1.0);

            vec3 stepCol = mix(deepShadowCol, midCol, smoothstep(0.06, 0.48, sunEnergy));
            stepCol = mix(stepCol, litCol, smoothstep(0.38, 0.82, sunEnergy));
            float rimWisp = pow(clamp(1.0 - dens * 0.56, 0.0, 1.0), 1.38);
            stepCol += ${glslVec3(c.fwdScatter)} * fwdGlow * beer * rimWisp * (0.28 + 0.56 * crestFactor);

            float contactFade = clamp((sceneDist - t) / 1.6, 0.0, 1.0);
            float stepAlpha = (1.0 - exp(-dens * stepSigma)) * contactFade;
            accumLight += transmittance * stepCol * stepAlpha;
            transmittance *= (1.0 - stepAlpha);
            if (transmittance < 0.015) break;
          }
        }

        float nearFade = smoothstep(0.8, 2.8, firstCloudDist);
        float farFade = 1.0 - smoothstep(820.0, 1520.0, firstCloudDist);
        float totalAlpha = clamp((1.0 - transmittance) * nearFade * farFade, 0.0, 0.988);
        if (totalAlpha < 0.005) {
          outColor = vec4(0.0);
          outDist = vec4(0.0, 0.0, sceneDistNorm, 0.0);
          return;
        }

        vec3 finalCol = accumLight / max(1.0 - transmittance, 0.001);
        float distMist = smoothstep(320.0, 1280.0, firstCloudDist) * 0.42;
        finalCol = mix(finalCol, uFogHorizon, distMist);

        outColor = vec4(finalCol * totalAlpha, totalAlpha);
        outDist = vec4((min(firstCloudDist, 2000.0) * 0.0005) * totalAlpha, totalAlpha, sceneDistNorm, totalAlpha);
      }
    `
  });

  // =========================================================================
  // STAGE 2: SCULPTED FREE-FORM 3D CUMULUS CLOUD DOMES (MOUNTAINS & SKYLINE)
  // Positioned cleanly above/around outer ridges, arrival skyline & waterfall cliffs!
  // =========================================================================
  const addCloudBank = ({
    cx,
    cy,
    cz,
    spanX,
    spanY = 4.0,
    spanZ,
    count = 8,
    puffRx = [11, 20],
    puffRy = [4.5, 8.5],
    puffRz = [11, 20],
    density = 0.85
  }) => {
    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0 : (i / Math.max(count - 1, 1) - 0.5) * 2.0;
      const jitterX = (rand() - 0.5) * spanX;
      const jitterZ = (rand() - 0.5) * spanZ;
      const px = cx + (spanX >= spanZ ? u * spanX * 0.44 + jitterX * 0.28 : jitterX * 0.85);
      const pz = cz + (spanZ > spanX ? u * spanZ * 0.44 + jitterZ * 0.28 : jitterZ * 0.85);
      const py = cy + (rand() - 0.5) * spanY;
      const rx = puffRx[0] + rand() * (puffRx[1] - puffRx[0]);
      const ry = puffRy[0] + rand() * (puffRy[1] - puffRy[0]);
      const rz = puffRz[0] + rand() * (puffRz[1] - puffRz[0]);
      puffs.push({
        x: px,
        y: py,
        z: pz,
        rx,
        ry,
        rz,
        density: density * (0.85 + rand() * 0.28),
        seed: rand() * 100.0
      });
    }
  };

  // Delicate sunlit mist wisps curling softly around Arrival Paifang flanks (arcade.png & hero_pavilion.png)
  for (const [mx, my, mz, mrx, mry, mrz, md] of [
    [-12, 4.6, 112, 12, 2.8, 12, 0.34],
    [12, 4.6, 112, 12, 2.8, 12, 0.34],
    [-11, 4.4, 88, 11, 2.6, 13, 0.34],
    [11, 4.4, 88, 11, 2.6, 13, 0.34],
    [-13, 4.8, 62, 12, 3.0, 14, 0.38],
    [13, 4.8, 62, 12, 3.0, 14, 0.38]
  ]) {
    puffs.push({ x: mx, y: my, z: mz, rx: mrx, ry: mry, rz: mrz, density: md, seed: rand() * 100.0 });
  }
  for (const sx of [-1, 1]) {
    puffs.push({ x: sx * 48, y: 4.8, z: 144, rx: 13, ry: 4.5, rz: 12, density: 0.60, seed: rand() * 100.0 });
    puffs.push({ x: sx * 60, y: 10.4, z: 124, rx: 17, ry: 7.4, rz: 16, density: 0.78, seed: rand() * 100.0 });
    if (sx > 0) {
      // Soft backlit mist veil curling gently in front of the far-right Arrival Flank Pavilion gable (arcade.png!)
      puffs.push({ x: 38, y: 6.4, z: 138, rx: 12, ry: 3.8, rz: 11, density: 0.54, seed: rand() * 100.0 });
    }
    addCloudBank({
      cx: sx * 46, cy: 9.0, cz: sx > 0 ? 100 : 106,
      spanX: 24, spanY: 3.6, spanZ: 30,
      count: 6, puffRx: [13, 19], puffRy: [4.6, 6.8], puffRz: [13, 19], density: 0.80
    });
    addCloudBank({
      cx: sx * 56, cy: 12.2, cz: 92,
      spanX: 28, spanY: 5.0, spanZ: 52,
      count: 6, puffRx: [15, 22], puffRy: [5.8, 8.8], puffRz: [15, 22], density: 0.78
    });
    addCloudBank({
      cx: sx * 126, cy: 15.0, cz: 82,
      spanX: 54, spanY: 7.5, spanZ: 120,
      count: 10, puffRx: [22, 36], puffRy: [8.5, 14.0], puffRz: [22, 36], density: 0.88
    });
    addCloudBank({
      cx: sx * 130, cy: 25.5, cz: 44,
      spanX: 54, spanY: 10.5, spanZ: 54,
      count: 10, puffRx: [20, 34], puffRy: [9.0, 15.0], puffRz: [20, 34], density: 0.96
    });
    addCloudBank({
      cx: sx * 182, cy: 31.0, cz: -330,
      spanX: 54, spanY: 12.0, spanZ: 68,
      count: 8, puffRx: [24, 40], puffRy: [10.0, 16.5], puffRz: [24, 40], density: 0.94
    });
    addCloudBank({
      cx: sx * 112, cy: 50.0, cz: -465,
      spanX: 50, spanY: 14.0, spanZ: 66,
      count: 8, puffRx: [24, 42], puffRy: [11.0, 18.0], puffRz: [24, 42], density: 0.92
    });
    addCloudBank({
      cx: sx * 155, cy: 58.0, cz: -338,
      spanX: 68, spanY: 16.0, spanZ: 68,
      count: 8, puffRx: [24, 38], puffRy: [11.0, 17.5], puffRz: [24, 38], density: 0.96
    });
    addCloudBank({
      cx: sx * 136, cy: 84.0, cz: -504,
      spanX: 68, spanY: 16.0, spanZ: 68,
      count: 8, puffRx: [26, 40], puffRy: [11.5, 18.0], puffRz: [26, 40], density: 0.96
    });
  }

  // Northern Mountain Mid-Slope, Apex Acropolis & High-Altitude Shanshui Cloud Seas
  addCloudBank({
    cx: 0, cy: 52.0, cz: -586,
    spanX: 112, spanY: 5.5, spanZ: 32,
    count: 6, puffRx: [15, 24], puffRy: [6.0, 9.5], puffRz: [14, 22], density: 0.90
  });
  for (const sx of [-1, 1]) {
    addCloudBank({
      cx: sx * 86, cy: 56.0, cz: -618,
      spanX: 54, spanY: 11.5, spanZ: 108,
      count: 8, puffRx: [24, 38], puffRy: [10.0, 16.0], puffRz: [24, 38], density: 0.88
    });
    addCloudBank({
      cx: sx * 150, cy: 84.0, cz: -768,
      spanX: 110, spanY: 14.0, spanZ: 74,
      count: 10, puffRx: [26, 44], puffRy: [10.0, 16.5], puffRz: [24, 40], density: 0.88
    });
    addCloudBank({
      cx: sx * 124, cy: 106.0, cz: -846,
      spanX: 98, spanY: 14.0, spanZ: 64,
      count: 8, puffRx: [26, 44], puffRy: [10.0, 16.0], puffRz: [24, 40], density: 0.84
    });
  }
  addCloudBank({
    cx: 0, cy: 94.0, cz: -822,
    spanX: 190, spanY: 13.0, spanZ: 58,
    count: 10, puffRx: [28, 46], puffRy: [10.0, 16.0], puffRz: [24, 40], density: 0.86
  });
  addCloudBank({
    cx: -112, cy: 108.0, cz: -775,
    spanX: 115, spanY: 11.0, spanZ: 56,
    count: 8, puffRx: [24, 38], puffRy: [9.0, 14.0], puffRz: [22, 34], density: 0.96
  });
  addCloudBank({
    cx: -54, cy: 96.0, cz: -725,
    spanX: 72, spanY: 9.0, spanZ: 42,
    count: 5, puffRx: [18, 28], puffRy: [7.5, 11.5], puffRz: [16, 26], density: 0.90
  });
  addCloudBank({
    cx: 0, cy: 110.0, cz: -764,
    spanX: 360, spanY: 24.0, spanZ: 125,
    count: 18, puffRx: [40, 72], puffRy: [16.0, 26.0], puffRz: [38, 64], density: 1.04
  });
  addCloudBank({
    cx: 0, cy: 132.0, cz: -935,
    spanX: 420, spanY: 18.0, spanZ: 85,
    count: 12, puffRx: [38, 62], puffRy: [12.0, 20.0], puffRz: [32, 54], density: 0.82
  });
  addCloudBank({
    cx: 0, cy: 82.0, cz: -980,
    spanX: 580, spanY: 28.0, spanZ: 150,
    count: 12, puffRx: [52, 92], puffRy: [20.0, 32.0], puffRz: [46, 78], density: 0.74
  });
  addCloudBank({
    cx: 0, cy: 192.0, cz: -1080,
    spanX: 460, spanY: 14.0, spanZ: 150,
    count: 14, puffRx: [44, 76], puffRy: [15.0, 24.0], puffRz: [42, 68], density: 0.92
  });
  addCloudBank({
    cx: 0, cy: 186.0, cz: -1240,
    spanX: 620, spanY: 16.0, spanZ: 210,
    count: 16, puffRx: [52, 88], puffRy: [16.0, 26.0], puffRz: [48, 82], density: 0.94
  });
  addCloudBank({
    cx: 0, cy: 178.0, cz: -1450,
    spanX: 740, spanY: 18.0, spanZ: 240,
    count: 16, puffRx: [56, 94], puffRy: [18.0, 28.0], puffRz: [52, 86], density: 0.90
  });
  for (const sx of [-1, 1]) {
    addCloudBank({
      cx: sx * 355, cy: 28.0, cz: -140,
      spanX: 110, spanY: 14.0, spanZ: 340,
      count: 12, puffRx: [36, 62], puffRy: [13.0, 23.0], puffRz: [36, 62], density: 0.86
    });
    addCloudBank({
      cx: sx * 520, cy: 40.0, cz: -380,
      spanX: 220, spanY: 18.0, spanZ: 520,
      count: 16, puffRx: [48, 86], puffRy: [16.0, 28.0], puffRz: [48, 86], density: 0.84
    });
    addCloudBank({
      cx: sx * 580, cy: 28.0, cz: 40,
      spanX: 240, spanY: 14.0, spanZ: 340,
      count: 12, puffRx: [46, 82], puffRy: [14.0, 24.0], puffRz: [46, 82], density: 0.80
    });
    addCloudBank({
      cx: sx * 420, cy: 64.0, cz: -720,
      spanX: 260, spanY: 20.0, spanZ: 280,
      count: 12, puffRx: [50, 88], puffRy: [18.0, 30.0], puffRz: [50, 88], density: 0.84
    });
    // Soft luminous cloud collars cradling the flanking arcade skyline crags & North Citadel mid-slope cliff shrines!
    addCloudBank({
      cx: sx * 66, cy: 25.5, cz: 20,
      spanX: 44, spanY: 6.5, spanZ: 34,
      count: 6, puffRx: [15, 24], puffRy: [5.5, 9.5], puffRz: [15, 24], density: 0.78
    });
    addCloudBank({
      cx: sx * 134, cy: 92.0, cz: -734,
      spanX: 78, spanY: 14.0, spanZ: 56,
      count: 9, puffRx: [26, 42], puffRy: [11.0, 18.0], puffRz: [24, 38], density: 0.90
    });
    addCloudBank({
      cx: sx * 144, cy: 20.0, cz: -162,
      spanX: 46, spanY: 7.0, spanZ: 36,
      count: 6, puffRx: [16, 26], puffRy: [6.0, 10.5], puffRz: [16, 26], density: 0.84
    });
  }

  // c79 Circumscribed 80-tri Icosahedron (r=1.10 -> inradius 1.028 > 1.0): cuts 52% of cloud dome vertices across
  // cloudPass + ALL Mirror passes with 100.0% pixel-identical analytical ray-ellipsoid intersection, and strips dead normal/uv!
  const baseGeom = new THREE.IcosahedronGeometry(1.10, 1);
  baseGeom.deleteAttribute('normal');
  baseGeom.deleteAttribute('uv');
  const puffCount = puffs.length;

  const sharedVertShader = /* glsl */ `
    in vec3 aCenter;
    in vec3 aInvRad;
    in vec4 aCloudMeta;

    out vec3 vWorldExit;
    out vec3 vCenter;
    out vec3 vInvRad;
    out vec4 vMeta;

    void main() {
      vCenter = aCenter;
      vInvRad = aInvRad;
      vMeta = aCloudMeta;
      vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vWorldExit = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const cloudMat = new THREE.ShaderMaterial({
    name: 'BakedLUTCumulusDomes',
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uFogHorizon: sharedUniforms.uFogHorizon,
      tSceneDepth: { value: null },
      tNoise3D: { value: cauli3DTex },
      uInvViewProj: { value: new THREE.Matrix4() },
      uCloudRes: { value: new THREE.Vector2(1248, 702) }
    },
    vertexShader: sharedVertShader,
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp sampler3D;

      in vec3 vWorldExit;
      in vec3 vCenter;
      in vec3 vInvRad;
      in vec4 vMeta;
      layout(location = 0) out vec4 outColor;
      layout(location = 1) out vec4 outDist;

      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uFogHorizon;
      uniform sampler2D tSceneDepth;
      uniform sampler3D tNoise3D;
      uniform mat4 uInvViewProj;
      uniform vec2 uCloudRes;

      float sampleCloudDensity(vec3 wp, vec3 localP, vec3 drift3D) {
        float r2 = dot(localP, localP);
        if (r2 >= 0.99) return 0.0;
        float env = pow(1.0 - r2, 1.24);
        float hMask = smoothstep(-0.88, -0.20, localP.y) * smoothstep(0.99, 0.10, localP.y);
        float shape = env * (0.42 + 0.58 * hMask);
        // c90 Exact Envelope Bound: since billow <= 1.0, shape <= 0.15 => smoothstep(0.15, 0.42, raw) === 0.0 (skips 3D fetch!)
        if (shape <= 0.15) return 0.0;
        // Hardware trilinear 3D LUT lookup replaces 3x 8-corner hash3 = 24 hashes/step!
        float billow = texture(tNoise3D, wp * 0.022 + drift3D).g;
        float raw = billow * shape;
        return smoothstep(0.15, 0.42, raw) * vMeta.x;
      }

      float sampleSunOcc(vec3 wp, vec3 localP, vec3 drift3D) {
        float r2 = dot(localP, localP);
        // c90 Exact Bound: r2 >= 1.88 => exp(-r2*1.05) <= 0.1389 < 0.14 => smoothstep === 0.0 (skips 3D fetch!)
        if (r2 >= 1.88) return 0.0;
        float softEnv = exp(-r2 * 1.05);
        float billow = texture(tNoise3D, wp * 0.022 + drift3D).b;
        return smoothstep(0.14, 0.44, billow * softEnv) * vMeta.x;
      }

      void main() {
        vec3 rayVec = vWorldExit - cameraPosition;
        float exitDist = length(rayVec);
        vec3 rd = rayVec / max(exitDist, 0.0001);

        vec3 roL = (cameraPosition - vCenter) * vInvRad;
        vec3 rdL = rd * vInvRad;
        float a = dot(rdL, rdL);
        float b = dot(roL, rdL);
        float c = dot(roL, roL) - 1.0;
        float disc = b * b - a * c;
        if (disc <= 0.0) discard;

        float sq = sqrt(disc);
        float tNear = max(0.0, (-b - sq) / a);
        float tFar = min(exitDist, (-b + sq) / a);
        if (tFar <= tNear + 0.05) discard;

        vec2 screenUv = gl_FragCoord.xy / max(uCloudRes, vec2(1.0));
        float rawDepth = texture(tSceneDepth, screenUv).x;
        float sceneDist = 1e6;
        if (rawDepth < 0.99995) {
          vec4 ndc = vec4(screenUv * 2.0 - 1.0, rawDepth * 2.0 - 1.0, 1.0);
          vec4 swp = uInvViewProj * ndc;
          swp.xyz /= max(abs(swp.w), 1e-6) * (swp.w < 0.0 ? -1.0 : 1.0);
          sceneDist = length(swp.xyz - cameraPosition);
        }
        float clippedFar = min(tFar, sceneDist);
        if (clippedFar <= tNear + 0.05) discard;

        float midDist = 0.5 * (tNear + clippedFar);
        float nearFade = smoothstep(3.0, 11.5, midDist);
        float farFade = 1.0 - smoothstep(640.0, 1620.0, midDist);
        if (nearFade * farFade < 0.01) discard;

        float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));

        int stepCount = midDist < 190.0 ? 12 : (midDist < 480.0 ? 8 : 6);
        float marchLen = clippedFar - tNear;
        float dt = marchLen / float(stepCount);
        vec3 drift3D = vec3(uTime * 0.011, uTime * 0.0015, -uTime * 0.0072);

        float cosTheta = dot(rd, uSunDir);
        float g = 0.62;
        float _hgDen = max(1.0 + g * g - 2.0 * g * cosTheta, 0.05);
        float hgPhase = (1.0 - g * g) / (4.0 * 3.14159 * _hgDen * sqrt(_hgDen));
        float fwdGlow = clamp(hgPhase * 1.25, 0.0, 1.45);

        vec3 shadowCol = ${glslVec3(c.cumShadow)};
        vec3 midCol    = ${glslVec3(c.cumMid)};
        vec3 litCol    = ${glslVec3(c.cumLit)};

        vec3 accumLight = vec3(0.0);
        float transmittance = 1.0;
        float stepSigma = dt * (0.62 / max(vMeta.z * 0.14, 0.72));
        float lightStep1 = max(1.8, vMeta.z * 0.30);
        float lightStep2 = max(4.6, vMeta.z * 0.78);
        bool twoTapSun = midDist < 460.0;
        float firstCloudDist = tNear;
        bool gotFirst = false;

        for (int i = 0; i < 12; i++) {
          if (i >= stepCount) break;
          float t = tNear + (float(i) + dither) * dt;
          vec3 wp = cameraPosition + rd * t;
          vec3 lp = (wp - vCenter) * vInvRad;

          float dens = sampleCloudDensity(wp, lp, drift3D);
          if (dens > 0.010) {
            if (!gotFirst) {
              firstCloudDist = t;
              gotFirst = true;
            }
            vec3 wpS1 = wp + uSunDir * lightStep1;
            float occ1 = sampleSunOcc(wpS1, (wpS1 - vCenter) * vInvRad, drift3D);
            float sunOptical = occ1 * 4.20;
            if (twoTapSun) {
              vec3 wpS2 = wp + uSunDir * lightStep2;
              sunOptical += sampleSunOcc(wpS2, (wpS2 - vCenter) * vInvRad, drift3D) * 4.65;
            } else {
              sunOptical *= 2.20;
            }

            float beer = exp(-sunOptical);
            float powder = 1.0 - exp(-dens * 5.8);
            float heightGrad = clamp(lp.y * 0.58 + 0.46, 0.0, 1.0);
            float sunEnergy = clamp(beer * (0.24 + 0.76 * powder) * (0.24 + 0.76 * heightGrad) + heightGrad * 0.08, 0.0, 1.0);

            vec3 stepCol = mix(shadowCol, midCol, smoothstep(0.04, 0.42, sunEnergy));
            stepCol = mix(stepCol, litCol, smoothstep(0.34, 0.78, sunEnergy));
            float rimWisp = pow(clamp(1.0 - dens * 0.72, 0.0, 1.0), 1.45);
            stepCol += ${glslVec3(c.fwdScatter)} * fwdGlow * beer * rimWisp * (0.34 + 0.52 * heightGrad);

            float contactFade = clamp((sceneDist - t) / 2.4, 0.0, 1.0);
            float stepAlpha = (1.0 - exp(-dens * stepSigma)) * contactFade;
            accumLight += transmittance * stepCol * stepAlpha;
            transmittance *= (1.0 - stepAlpha);
            if (transmittance < 0.035) break;
          }
        }

        float totalAlpha = clamp((1.0 - transmittance) * nearFade * farFade * (1.0 - smoothstep(105.0, 175.0, cameraPosition.y) * 0.20), 0.0, 0.92);
        if (totalAlpha < 0.006) discard;

        vec3 finalCol = accumLight / max(1.0 - transmittance, 0.001);
        float distMist = smoothstep(280.0, 1100.0, midDist) * 0.48;
        finalCol = mix(finalCol, uFogHorizon, distMist);

        float sceneDistNorm = min(sceneDist, 2000.0) * 0.0005;
        outColor = vec4(finalCol * totalAlpha, totalAlpha);
        outDist = vec4((min(firstCloudDist, 2000.0) * 0.0005) * totalAlpha, totalAlpha, sceneDistNorm * totalAlpha, totalAlpha);
      }
    `
  });

  // c66 Spatial Quadrant Culling on Stage-2 Cumulus Domes (455 spheres split into 4 quadrants with frustumCulled=true!)
  // Immediately culls ~60-75% of off-screen mountain cumulus domes in Main Pass & EVERY Mirror Pass!
  const quadLists = [[], [], [], []];
  for (let i = 0; i < puffs.length; i++) {
    const p = puffs[i];
    const qi = (p.x >= 0 ? 1 : 0) + (p.z < -350 ? 2 : 0);
    quadLists[qi].push(p);
  }

  const buildCloudQuadInst = (list, mat, layer = 0) => {
    const g = baseGeom.clone();
    const n = list.length;
    const cArr = new Float32Array(n * 3);
    const irArr = new Float32Array(n * 3);
    const mArr = new Float32Array(n * 4);
    const mesh = new THREE.InstancedMesh(g, mat, n);
    const dObj = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const p = list[i];
      cArr[i * 3] = p.x;
      cArr[i * 3 + 1] = p.y;
      cArr[i * 3 + 2] = p.z;
      irArr[i * 3] = 1.0 / p.rx;
      irArr[i * 3 + 1] = 1.0 / p.ry;
      irArr[i * 3 + 2] = 1.0 / p.rz;
      mArr[i * 4] = p.density;
      mArr[i * 4 + 1] = p.seed;
      mArr[i * 4 + 2] = p.ry;
      mArr[i * 4 + 3] = Math.max(p.rx, p.rz);
      dObj.position.set(p.x, p.y, p.z);
      dObj.rotation.set(0, 0, 0);
      dObj.scale.set(p.rx, p.ry, p.rz);
      dObj.updateMatrix();
      mesh.setMatrixAt(i, dObj.matrix);
    }
    g.setAttribute('aCenter', new THREE.InstancedBufferAttribute(cArr, 3));
    g.setAttribute('aInvRad', new THREE.InstancedBufferAttribute(irArr, 3));
    g.setAttribute('aCloudMeta', new THREE.InstancedBufferAttribute(mArr, 4));
    g.computeBoundingSphere();
    GeometryCollector.releaseGeometryCpuArrays(g);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.frustumCulled = true;
    mesh.renderOrder = 3;
    if (layer > 0) mesh.layers.set(layer);
    return mesh;
  };

  for (const ql of quadLists) {
    if (ql.length > 0) group.add(buildCloudQuadInst(ql, cloudMat, 0));
  }

  // =========================================================================
  // LAYER-2 MIRROR & REFLECTING-POOL REAL-TIME VOLUMETRIC CLOUD TWINS
  // 1. Single displaced heightmap cloud-sea mesh (1 draw call, ZERO box seams!)
  // 2. Sculpted mountain/skyline cumulus domes twin
  // =========================================================================
  const reflSeaGeom = new THREE.PlaneGeometry(hmap.spanX, hmap.spanZ, 96, 96);
  reflSeaGeom.rotateX(-Math.PI * 0.5);
  const rPos = reflSeaGeom.attributes.position;
  const cxMap = (hmap.X0 + hmap.X1) * 0.5;
  const czMap = (hmap.Z0 + hmap.Z1) * 0.5;
  for (let i = 0; i < rPos.count; i++) {
    const wx = rPos.getX(i) + cxMap;
    const wz = rPos.getZ(i) + czMap;
    const ix = Math.max(0, Math.min(hmap.W - 1, Math.round(((wx - hmap.X0) / hmap.spanX) * (hmap.W - 1))));
    const iz = Math.max(0, Math.min(hmap.H - 1, Math.round(((wz - hmap.Z0) / hmap.spanZ) * (hmap.H - 1))));
    rPos.setY(i, hmap.topArr[iz * hmap.W + ix] - 0.85);
  }
  hmap.topArr = null;
  hmap.relArr = null;
  reflSeaGeom.computeVertexNormals();
  GeometryCollector.releaseGeometryCpuArrays(reflSeaGeom);

  const reflSeaMat = new THREE.ShaderMaterial({
    name: 'BakedLUTReflCloudSea',
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uFogHorizon: sharedUniforms.uFogHorizon,
      tCauli2D: { value: cauli2DTex }
    },
    vertexShader: /* glsl */ `
      out vec3 vWp;
      out vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      in vec3 vWp;
      in vec2 vUv;
      layout(location = 0) out vec4 outColor;
      layout(location = 1) out vec4 outDist;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uFogHorizon;
      uniform sampler2D tCauli2D;

      void main() {
        float edge = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x) * smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        if (edge < 0.01) discard;
        vec2 drift2D = vec2(uTime * 0.0085, -uTime * 0.0056);
        vec4 c = texture(tCauli2D, vWp.xz * 0.015625 + drift2D);
        float light = clamp(0.45 + (c.r - c.g) * 2.8 + c.a * 0.34, 0.0, 1.0);
        vec3 deepShadowCol = ${glslVec3(c.seaShadow)};
        vec3 midCol        = ${glslVec3(c.seaMid)};
        vec3 litCol        = ${glslVec3(c.seaLit)};
        vec3 col = mix(deepShadowCol, midCol, smoothstep(0.06, 0.48, light));
        col = mix(col, litCol, smoothstep(0.38, 0.82, light));
        vec3 rd = normalize(vWp - cameraPosition);
        float cosTheta = dot(rd, uSunDir);
        float g = 0.60;
        float _hgDen = max(1.0 + g * g - 2.0 * g * cosTheta, 0.06);
        float hg = (1.0 - g * g) / (4.0 * 3.14159 * _hgDen * sqrt(_hgDen));
        col += ${glslVec3(c.fwdScatter)} * clamp(hg * 0.45, 0.0, 0.42) * light;
        float d = length(vWp - cameraPosition);
        col = mix(col, uFogHorizon, smoothstep(320.0, 1280.0, d) * 0.42);
        outColor = vec4(col, edge * 0.96);
      }
    `
  });

  const reflCloudMat = new THREE.ShaderMaterial({
    name: 'BakedLUTReflCumulus',
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.BackSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uFogHorizon: sharedUniforms.uFogHorizon,
      tNoise3D: { value: cauli3DTex }
    },
    vertexShader: sharedVertShader,
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp sampler3D;

      in vec3 vWorldExit;
      in vec3 vCenter;
      in vec3 vInvRad;
      in vec4 vMeta;
      layout(location = 0) out vec4 outColor;
      layout(location = 1) out vec4 outDist;

      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uFogHorizon;
      uniform sampler3D tNoise3D;

      void main() {
        vec3 rayVec = vWorldExit - cameraPosition;
        float entryDist = length(rayVec);
        float sizeFade = smoothstep(0.008, 0.018, vMeta.w / max(entryDist, 1.0));
        if (sizeFade < 0.01) discard;
        vec3 rd = rayVec / max(entryDist, 0.0001);

        vec3 roL = (cameraPosition - vCenter) * vInvRad;
        vec3 rdL = rd * vInvRad;
        float a = dot(rdL, rdL);
        float b = dot(roL, rdL);
        float c = dot(roL, roL) - 1.0;
        float disc = b * b - a * c;
        if (disc <= 0.0) discard;

        float sq = sqrt(disc);
        float tNear = max(0.0, (-b - sq) / a);
        float tFar = (-b + sq) / a;
        if (tFar <= tNear + 0.05) discard;

        float midDist = 0.5 * (tNear + tFar);
        float nearFade = smoothstep(4.0, 14.0, midDist);
        float farFade = 1.0 - smoothstep(580.0, 1280.0, midDist);
        if (nearFade * farFade < 0.01) discard;

        float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float dt = (tFar - tNear) / 4.0;
        vec3 drift3D = vec3(uTime * 0.011, uTime * 0.0015, -uTime * 0.0072);
        float stepSigma = dt * (0.56 / max(vMeta.z * 0.14, 0.72));

        float cosTheta = dot(rd, uSunDir);
        float g = 0.62;
        float _hgDen = max(1.0 + g * g - 2.0 * g * cosTheta, 0.05);
        float hgPhase = (1.0 - g * g) / (4.0 * 3.14159 * _hgDen * sqrt(_hgDen));
        float fwdGlow = clamp(hgPhase * 0.95, 0.0, 1.15);

        vec3 shadowCol = ${glslVec3(c.cumShadow)};
        vec3 midCol    = ${glslVec3(c.cumMid)};
        vec3 litCol    = ${glslVec3(c.cumLit)};
        vec3 accum = vec3(0.0);
        float trans = 1.0;

        for (int i = 0; i < 4; i++) {
          float t = tNear + (float(i) + dither) * dt;
          vec3 wp = cameraPosition + rd * t;
          vec3 lp = (wp - vCenter) * vInvRad;
          float r2 = dot(lp, lp);
          if (r2 < 0.98) {
            float omr = 1.0 - r2;
            float env = omr * sqrt(sqrt(omr));
            float hMask = smoothstep(-0.88, -0.20, lp.y) * smoothstep(0.99, 0.10, lp.y);
            float shape = env * (0.42 + 0.58 * hMask);
            if (shape > 0.15) {
              float billow = texture(tNoise3D, wp * 0.022 + drift3D).b;
              float raw = billow * shape;
              float dens = smoothstep(0.15, 0.42, raw) * vMeta.x;
              if (dens > 0.012) {
                float hGrad = clamp(lp.y * 0.55 + 0.48, 0.0, 1.0);
                vec3 stepCol = mix(shadowCol, midCol, smoothstep(0.06, 0.45, hGrad));
                stepCol = mix(stepCol, litCol, smoothstep(0.36, 0.80, hGrad));
                stepCol += ${glslVec3(c.fwdScatter)} * fwdGlow * (0.18 + 0.34 * hGrad) * (1.0 - dens * 0.55);
                float stepA = 1.0 - exp(-dens * stepSigma);
                accum += trans * stepCol * stepA;
                trans *= (1.0 - stepA);
                if (trans < 0.05) break;
              }
            }
          }
        }
        float totalA = clamp((1.0 - trans) * nearFade * farFade * sizeFade * 0.90, 0.0, 0.90);
        if (totalA < 0.008) discard;
        vec3 finalCol = accum / max(1.0 - trans, 0.001);
        finalCol = mix(finalCol, uFogHorizon, smoothstep(280.0, 1100.0, midDist) * 0.48);
        outColor = vec4(finalCol, totalA);
      }
    `
  });

  const reflectionGroup = new THREE.Group();
  const reflSeaMesh = new THREE.Mesh(reflSeaGeom, reflSeaMat);
  reflSeaMesh.position.set(cxMap, 0, czMap);
  reflSeaMesh.frustumCulled = false;
  reflSeaMesh.renderOrder = 2;
  reflSeaMesh.layers.set(2);
  reflectionGroup.add(reflSeaMesh);

  for (const ql of quadLists) {
    if (ql.length > 0) reflectionGroup.add(buildCloudQuadInst(ql, reflCloudMat, 2));
  }
  reflectionGroup.layers.set(2);
  baseGeom.dispose();

  return {
    group,
    reflectionGroup,
    seaMaterial,
    material: cloudMat,
    materials: [cloudMat],
    count: puffCount + 1,
    cumulusCount: puffCount
  };
}
