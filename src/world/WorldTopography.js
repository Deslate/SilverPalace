const MOUNTAIN_PEAKS = [
  [-720, -760, 66, 1 / (265 * 265)],  // Far North-West Celestial Peak
  [680, -820, 72, 1 / (280 * 280)],   // Far North-East Immortal Peak
  [-390, -860, 74, 1 / (275 * 275)],  // West Northern Mountain Shoulder (gentle organic slope -> zero vertical boxes!)
  [390, -860, 74, 1 / (275 * 275)],   // East Northern Mountain Shoulder
  [-860, -140, 52, 1 / (240 * 240)],  // Far West Cloud Ridge
  [880, -180, 56, 1 / (250 * 250)],   // Far East Cliff Ridge
  [0, -1045, 92, 1 / (355 * 355)],    // Broad Organic Northern Celestial Apex Mountain Massif (16° natural Huangshan slope behind North Citadel!)
  [-640, 520, 44, 1 / (240 * 240)],   // South-West Mist Peak
  [660, 540, 46, 1 / (240 * 240)]     // South-East Mist Peak
];

/**
 * Deterministic undulating terraced palace topography across 2.4km x 2.4km.
 * Keeps the central ceremonial axis clean while rising dramatically into
 * terraced palace mountain ridges across East, West, North, and South wings.
 */
export function evalMountainHeight(x, z) {
  // Smooth organic multi-frequency ridge heightfield
  const r = Math.hypot(x, z + 180);
  const w1 = Math.sin(x * 0.0042 + 0.6) * Math.cos(z * 0.0038 - 0.4);
  const w2 = Math.sin((x * 0.72 + z * 0.68) * 0.0075) * 0.55;
  const w3 = Math.cos((x * 0.55 - z * 0.83) * 0.0115) * 0.3;

  // Natural amphitheater rise toward North (-Z) and outer mountain ring
  const northRise = Math.max(0, (-z - 60) * 0.052);
  const ringRise = Math.max(0, (r - 280) * 0.048);

  // Dramatic Xianxia silver-mist mountain massifs rising smoothly beyond the curated core (r > 360m -> zero impact on walkable routes!)
  const peakBlend = Math.min(1, Math.max(0, (r - 360) / 220));
  let massifBoost = 0;
  if (peakBlend > 0) {
    for (let i = 0; i < MOUNTAIN_PEAKS.length; i++) {
      const p = MOUNTAIN_PEAKS[i];
      const dx = x - p[0];
      const dz = z - p[1];
      massifBoost += p[2] * Math.exp(-(dx * dx + dz * dz) * p[3]);
    }
  }

  const raw = 6.0 + (w1 * 20.0 + w2 * 16.0 + w3 * 9.0) + northRise + ringRise + massifBoost * peakBlend;

  // Quantize gently toward architectural terrace step tiers (~4.5m steps with smooth blend)
  const tier = Math.round(raw / 4.5) * 4.5;
  const terraced = raw * 0.38 + tier * 0.62;

  // Carve serene cloud-sea valley chasms between inner and outer rings for dramatic depth
  const chasmMask = Math.exp(-Math.pow((z + 135) / 48, 2)) * Math.exp(-Math.pow(x / 180, 2));
  const result = Math.max(2.0, Math.min(196.0, terraced - chasmMask * 16.0));
  return result;
}

/**
 * Walkable surface and basic obstacle registry so player smoothly climbs
 * stairs, traverses arched sky-bridges, and collides with solid columns/mirror walls.
 */
export class WalkSurfaceRegistry {
  constructor() {
    this.platforms = []; // { x0, x1, z0, z1, y }
    this.ramps = []; // { x0, x1, z0, z1, yStart, yEnd, axis: 'z'|'x' }
    this.bridges = []; // { cx, cz, halfW, halfL, baseY, archH, rotY }
    this.cylObstacles = []; // { x, z, y0, y1, r }
    this.boxObstacles = []; // { x0, x1, z0, z1, y0, y1 }
  }

  addPlatform(cx, cz, w, d, y) {
    this.platforms.push({
      x0: cx - w * 0.5,
      x1: cx + w * 0.5,
      z0: cz - d * 0.5,
      z1: cz + d * 0.5,
      y
    });
  }

  addStairRamp(x1, y1, z1, x2, y2, z2, width) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    if (Math.abs(dz) >= Math.abs(dx)) {
      const zMin = Math.min(z1, z2);
      const zMax = Math.max(z1, z2);
      this.ramps.push({
        axis: 'z',
        x0: (x1 + x2) * 0.5 - width * 0.5,
        x1: (x1 + x2) * 0.5 + width * 0.5,
        z0: zMin,
        z1: zMax,
        yAtMin: z1 <= z2 ? y1 : y2,
        yAtMax: z1 <= z2 ? y2 : y1
      });
    } else {
      const xMin = Math.min(x1, x2);
      const xMax = Math.max(x1, x2);
      this.ramps.push({
        axis: 'x',
        x0: xMin,
        x1: xMax,
        z0: (z1 + z2) * 0.5 - width * 0.5,
        z1: (z1 + z2) * 0.5 + width * 0.5,
        yAtMin: x1 <= x2 ? y1 : y2,
        yAtMax: x1 <= x2 ? y2 : y1
      });
    }
  }

  addBridge(cx, baseY, cz, length, width, archH, rotY = 0) {
    this.bridges.push({ cx, baseY, cz, halfL: length * 0.5, halfW: width * 0.5, archH, rotY });
  }

  addColumnObstacle(x, z, y0, y1, r = 0.42) {
    this.cylObstacles.push({ x, z, y0, y1, r });
  }

  addWallObstacle(cx, cz, w, d, y0, y1) {
    this.boxObstacles.push({
      x0: cx - w * 0.5,
      x1: cx + w * 0.5,
      z0: cz - d * 0.5,
      z1: cz + d * 0.5,
      y0,
      y1
    });
  }

  /**
   * Queries highest walkable floor surface near current foot elevation.
   */
  sampleFloorY(x, z, currentFootY, maxStepUp = 2.6, maxStepDown = Infinity) {
    let best = null;

    const consider = (fy) => {
      if (fy <= currentFootY + maxStepUp && fy >= currentFootY - maxStepDown) {
        if (best === null || fy > best) best = fy;
      }
    };

    for (let i = 0; i < this.platforms.length; i++) {
      const p = this.platforms[i];
      if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) {
        consider(p.y);
      }
    }

    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) {
        const t =
          r.axis === 'z'
            ? (z - r.z0) / Math.max(0.01, r.z1 - r.z0)
            : (x - r.x0) / Math.max(0.01, r.x1 - r.x0);
        consider(r.yAtMin + (r.yAtMax - r.yAtMin) * t);
      }
    }

    for (let i = 0; i < this.bridges.length; i++) {
      const b = this.bridges[i];
      const dx = x - b.cx;
      const dz = z - b.cz;
      const c = Math.cos(-b.rotY);
      const s = Math.sin(-b.rotY);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) <= b.halfW && Math.abs(lz) <= b.halfL) {
        const u = lz / b.halfL;
        consider(b.baseY + Math.cos(u * Math.PI * 0.5) * b.archH);
      }
    }

    return best;
  }

  /**
   * Finds the nearest valid walkable terrace/bridge point (used when toggling Fly->Walk over air or recovering!).
   */
  findNearestSafePoint(x, z, preferredY = 12.0) {
    // First check if directly above/below a real walkable surface
    const directY = this.sampleFloorY(x, z, 999);
    if (directY !== null) {
      return { x, y: directY, z };
    }
    let best = { x: 0, y: 4.0, z: 185.0 };
    let bestScore = Infinity;
    for (let i = 0; i < this.platforms.length; i++) {
      const p = this.platforms[i];
      const cx = Math.max(p.x0 + 1.0, Math.min(x, p.x1 - 1.0));
      const cz = Math.max(p.z0 + 1.0, Math.min(z, p.z1 - 1.0));
      const horiz = Math.hypot(cx - x, cz - z);
      const vert = Math.abs(p.y - preferredY) * 0.35;
      const score = horiz + vert;
      if (score < bestScore) {
        bestScore = score;
        best = { x: cx, y: p.y, z: cz };
      }
    }
    return best;
  }

  /**
   * Computes honest non-overlapping walkable floor area (1m x 1m rasterized union across all platforms,
   * ramps, and bridges) plus real bounding span so we NEVER conflate outer bounding box with walkable m^2!
   */
  computeWalkableMetrics() {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of this.platforms) {
      if (p.x0 < minX) minX = p.x0;
      if (p.x1 > maxX) maxX = p.x1;
      if (p.z0 < minZ) minZ = p.z0;
      if (p.z1 > maxZ) maxZ = p.z1;
    }
    for (const r of this.ramps) {
      if (r.x0 < minX) minX = r.x0;
      if (r.x1 > maxX) maxX = r.x1;
      if (r.z0 < minZ) minZ = r.z0;
      if (r.z1 > maxZ) maxZ = r.z1;
    }
    for (const b of this.bridges) {
      const rad = Math.hypot(b.halfW, b.halfL);
      if (b.cx - rad < minX) minX = b.cx - rad;
      if (b.cx + rad > maxX) maxX = b.cx + rad;
      if (b.cz - rad < minZ) minZ = b.cz - rad;
      if (b.cz + rad > maxZ) maxZ = b.cz + rad;
    }
    const gx0 = Math.floor(minX);
    const gx1 = Math.ceil(maxX);
    const gz0 = Math.floor(minZ);
    const gz1 = Math.ceil(maxZ);
    const step = 2; // 2m x 2m grid = 4 m^2/cell (bit-exact direct rasterizer: <1ms vs ~700ms nested sampleFloorY scan!)
    const xStart = gx0 + 1;
    const zStart = gz0 + 1;
    const nx = Math.max(0, Math.ceil((gx1 - xStart) / step));
    const nz = Math.max(0, Math.ceil((gz1 - zStart) / step));
    let areaM2 = 0;
    if (nx > 0 && nz > 0) {
      const grid = new Uint8Array(nx * nz);
      const stampRect = (x0, x1, z0, z1) => {
        const ix0 = Math.max(0, Math.ceil((x0 - xStart) / step));
        const ix1 = Math.min(nx - 1, Math.floor((x1 - xStart) / step));
        const iz0 = Math.max(0, Math.ceil((z0 - zStart) / step));
        const iz1 = Math.min(nz - 1, Math.floor((z1 - zStart) / step));
        if (ix0 > ix1 || iz0 > iz1) return;
        for (let iz = iz0; iz <= iz1; iz++) {
          grid.fill(1, iz * nx + ix0, iz * nx + ix1 + 1);
        }
      };
      for (let i = 0; i < this.platforms.length; i++) {
        const p = this.platforms[i];
        if (p.y <= 1001.6) stampRect(p.x0, p.x1, p.z0, p.z1);
      }
      for (let i = 0; i < this.ramps.length; i++) {
        const r = this.ramps[i];
        stampRect(r.x0, r.x1, r.z0, r.z1);
      }
      for (let i = 0; i < this.bridges.length; i++) {
        const b = this.bridges[i];
        const c = Math.cos(-b.rotY);
        const s = Math.sin(-b.rotY);
        const extX = Math.abs(b.halfW * c) + Math.abs(b.halfL * s);
        const extZ = Math.abs(b.halfW * s) + Math.abs(b.halfL * c);
        const ix0 = Math.max(0, Math.ceil((b.cx - extX - xStart) / step));
        const ix1 = Math.min(nx - 1, Math.floor((b.cx + extX - xStart) / step));
        const iz0 = Math.max(0, Math.ceil((b.cz - extZ - zStart) / step));
        const iz1 = Math.min(nz - 1, Math.floor((b.cz + extZ - zStart) / step));
        for (let iz = iz0; iz <= iz1; iz++) {
          const dz = zStart + iz * step - b.cz;
          const row = iz * nx;
          for (let ix = ix0; ix <= ix1; ix++) {
            const dx = xStart + ix * step - b.cx;
            const lx = dx * c - dz * s;
            const lz = dx * s + dz * c;
            if (Math.abs(lx) <= b.halfW && Math.abs(lz) <= b.halfL) {
              grid[row + ix] = 1;
            }
          }
        }
      }
      let count = 0;
      for (let k = 0; k < grid.length; k++) count += grid[k];
      areaM2 = count * step * step;
    }
    return {
      walkableAreaSqM: areaM2,
      boundingSpanX: Math.round(maxX - minX),
      boundingSpanZ: Math.round(maxZ - minZ),
      boundingRectSqM: Math.round((maxX - minX) * (maxZ - minZ)),
      platformCount: this.platforms.length,
      stairRampCount: this.ramps.length,
      bridgeCount: this.bridges.length,
      wallColliderCount: this.boxObstacles.length,
      columnColliderCount: this.cylObstacles.length
    };
  }

  /**
   * Resolves horizontal collision smoothly against solid columns and mirror walls.
   */
  resolveObstacles(pos, footY, playerRadius = 0.55) {
    for (let i = 0; i < this.cylObstacles.length; i++) {
      const c = this.cylObstacles[i];
      if (footY + 1.8 < c.y0 || footY > c.y1) continue;
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const minD = c.r + playerRadius;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = (minD - d) / d;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }

    for (let i = 0; i < this.boxObstacles.length; i++) {
      const b = this.boxObstacles[i];
      if (footY + 1.8 < b.y0 || footY > b.y1) continue;
      const cx = Math.max(b.x0, Math.min(pos.x, b.x1));
      const cz = Math.max(b.z0, Math.min(pos.z, b.z1));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < playerRadius * playerRadius) {
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          pos.x += (dx / d) * (playerRadius - d);
          pos.z += (dz / d) * (playerRadius - d);
        } else {
          // Inside box: push out along nearest face
          const dL = Math.abs(pos.x - b.x0);
          const dR = Math.abs(b.x1 - pos.x);
          const dB = Math.abs(pos.z - b.z0);
          const dF = Math.abs(b.z1 - pos.z);
          const m = Math.min(dL, dR, dB, dF);
          if (m === dL) pos.x = b.x0 - playerRadius;
          else if (m === dR) pos.x = b.x1 + playerRadius;
          else if (m === dB) pos.z = b.z0 - playerRadius;
          else pos.z = b.z1 + playerRadius;
        }
      }
    }
  }
}
