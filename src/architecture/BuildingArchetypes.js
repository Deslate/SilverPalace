import * as THREE from 'three';
import { GeometryCollector } from '../geometry/GeometryCollector.js';
import {
  emitFlutedColumn,
  emitMeshColumn,
  emitDougong,
  emitXieshanRoof,
  emitStraightCorridorRoof,
  emitOctagonalRoof,
  emitBalustradeRun,
  emitPalaceLantern,
  emitSilverLotusSculpture,
  emitArmillarySculpture,
  emitWindChime,
  emitChuihuaPendant,
  emitSilverBrazier,
  emitFloorMedallion,
  emitEaveValance
} from '../geometry/PartsKit.js';

let _farBalustradeMode = 'lean'; // 'lean' (c82 sculpted hero LOD1 + lean midRing) | 'c80' (full posts everywhere) | 'c79' (2-bar)
export function setFarBalustradeMode(mode) {
  _farBalustradeMode = mode === 'c79' || mode === 'c80' ? mode : 'lean';
}

/**
 * c77/c80/c82 LOD-Aware Balustrade Helper:
 * - detailed=true (LOD0 close-up): emits full carved fretwork / slatted balusters & orb finials (0.000 diff!).
 * - detailed=false:
 *   - 'c79': crisp 2-bar handrail + curb (24 tris/run).
 *   - 'c80': 3-bar + boxed posts every 3.2m on ALL LOD1 + 188 midRing buildings (+260K..+300K tris).
 *   - 'lean' (c82 default): preserves sculpted Chinese handrail + curb + spaced vertical posts on all hero LOD1
 *     (36..150m) using open-ended 4-sided prisms (8 tris/post vs 12 tris box, no <0.3px mid-rail), while keeping
 *     120..420m midRing (`opts.farRing`) on crisp 2-bar rails (where 0.18m posts are <0.5px!) -> retains visible
 *     sculpted far-balustrade rhythm at ~75% lower triangle/tiler cost!
 */
function emitLodAwareBalustrade(col, x1, y1, z1, x2, y2, z2, height = 1.08, detailed = true, opts = {}) {
  if (detailed) {
    emitBalustradeRun(col, x1, y1, z1, x2, y2, z2, height, opts);
    return;
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const horiz = Math.hypot(dx, dz);
  if (horiz < 0.25) return;
  const len = Math.hypot(horiz, dy);
  const yaw = Math.atan2(dx, dz);
  const pitch = Math.atan2(dy, horiz);
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;
  const mz = (z1 + z2) * 0.5;
  col.addBox('brightSilver', 0.14, 0.12, len, mx, my + height, mz, -pitch, yaw, 0);
  col.addBox('brushedSilver', 0.14, 0.12, len, mx, my + 0.10, mz, -pitch, yaw, 0);
  if (_farBalustradeMode === 'c79') return;
  if (_farBalustradeMode === 'lean') {
    if (opts.farRing) return;
    const bays = Math.max(1, Math.min(5, Math.round(horiz / 4.2)));
    const startI = opts.endPosts === false ? 1 : 0;
    const endI = opts.endPosts === false ? bays - 1 : bays;
    const postH = height + 0.20;
    for (let i = startI; i <= endI; i++) {
      const t = i / bays;
      const px = x1 + dx * t;
      const py = y1 + dy * t;
      const pz = z1 + dz * t;
      // Open-ended 4-sided square prism (8 tris vs 12 tris box -> -33% tris, identical exterior silhouette!)
      col.addCyl('brightSilver', 0.125, 0.125, postH, 4, px, py + postH * 0.5, pz, 0, yaw + Math.PI * 0.25, 0, true);
    }
    return;
  }
  // 'c80' reference mode
  col.addBox('brushedSilver', 0.10, 0.08, len, mx, my + height * 0.54, mz, -pitch, yaw, 0);
  const bays = Math.max(1, Math.min(8, Math.round(horiz / 3.2)));
  const startI = opts.endPosts === false ? 1 : 0;
  const endI = opts.endPosts === false ? bays - 1 : bays;
  const postH = height + 0.22;
  for (let i = startI; i <= endI; i++) {
    const t = i / bays;
    const px = x1 + dx * t;
    const py = y1 + dy * t;
    const pz = z1 + dz * t;
    col.addBox('brightSilver', 0.18, postH, 0.18, px, py + postH * 0.5, pz, 0, yaw, 0);
  }
}

/**
 * Helper: emits a monumental stepped Chinese Imperial Xumizuo terrace plinth (须弥座层叠台基)
 * with bright silver cornice moldings and architectural pilaster ribs (never a blank grey cube!).
 */
export function emitTerracePlinth(col, cx, baseY, cz, width, depth, height = 2.0, { detailed = true, deckLift = 0.0, excludeSouthX = [], maxNicheTiers = 2 } = {}) {
  // Upper overhanging bright-silver coping & walkable silver-slate paving slab (deckLift avoids 0mm z-fighting on terrace tops!)
  const top = baseY + height + deckLift;
  const bodyH = Math.max(0.4, height - 0.4);

  // Outer / mid-ring tall mountain foundations (bodyH >= 18 & !detailed):
  // c77 Lean 3-box Chinese mountain-bastion silhouette (36 tris vs 60 tris across 4,356 distant/horizon compounds -> -150K tris!)
  if (!detailed && bodyH >= 18.0) {
    col.addBox('outerPlinthSlate', width + 0.65, 5.7, depth + 0.65, cx, top - 2.85, cz, 0, 0, 0, 0.18);
    col.addBox('brushedSilver', width + 1.8, 0.36, depth + 1.8, cx, top - 5.85, cz, 0, 0, 0, 0.26);
    const remH = Math.max(4.0, bodyH - 5.8);
    col.addBox('outerPlinthSlate', width + 5.2, remH, depth + 5.2, cx, baseY + remH * 0.5, cz, 0, 0, 0, 0.12);
    return;
  }

  // c111 Zero-Coplanar Elevated Sky-Walkway / Thin Deck & Low Plinth Geometry:
  // Previously, when bodyH <= 3.6 (including 0.55m elevated 2nd-story sky-walkways!), plinthSlate and
  // outerPlinthSlate both had their bottom face at exact y = baseY (0.000mm coplanar!), causing jagged
  // dark z-fighting strips across the entire bridge underside. Separate all vertical layers strictly!
  if (height <= 1.2) {
    const slabH = Math.min(0.22, height * 0.42);
    const soffitH = Math.max(0.12, height - slabH);
    col.addBox(detailed ? 'terraceStone' : 'outerPlinthSlate', width, slabH, depth, cx, top - slabH * 0.5, cz, 0, 0, 0, 0.28);
    // Projecting bright-silver edge fascia cleanly tucked between top and underside (zero coplanar top/bottom!)
    col.addBox(detailed ? 'brightSilver' : 'brushedSilver', width + 0.68, Math.min(0.16, height * 0.30), depth + 0.68, cx, top - slabH - 0.04, cz, 0, 0, 0, 0.35);
    col.addBox(detailed ? 'plinthSlate' : 'outerPlinthSlate', width + 0.28, soffitH, depth + 0.28, cx, baseY + soffitH * 0.5, cz, 0, 0, 0, 0.22);
    return;
  }

  col.addBox(detailed ? 'terraceStone' : 'outerPlinthSlate', width, 0.24, depth, cx, top - 0.12, cz, 0, 0, 0, 0.28);
  col.addBox(detailed ? 'brightSilver' : 'brushedSilver', width + 0.85, 0.18, depth + 0.85, cx, top - 0.3, cz, 0, 0, 0, 0.35);

  if (bodyH <= 3.6) {
    const stepH = Math.min(0.32, bodyH * 0.45);
    const upperH = Math.max(0.08, bodyH - stepH);
    col.addBox(detailed ? 'plinthSlate' : 'outerPlinthSlate', width + 0.35, upperH, depth + 0.35, cx, baseY + stepH + upperH * 0.5, cz, 0, 0, 0, 0.22);
    col.addBox(detailed ? 'plinthSlate' : 'outerPlinthSlate', width + 0.95, stepH, depth + 0.95, cx, baseY + stepH * 0.5, cz, 0, 0, 0, 0.25);
    return;
  }

  // Tall terrace: sculpt into gracefully flaring imperial cliff-terrace tiers (收分须弥崖台)
  const tiers = Math.min(4, Math.max(2, Math.round(bodyH / 4.2)));
  const tierH = bodyH / tiers;
  for (let t = 0; t < tiers; t++) {
    const ty0 = baseY + bodyH - (t + 1) * tierH;
    // Sleek architectural batter so outer palace terraces read as refined Chinese plinths (never bulky concrete blocks!)
    const widen = detailed ? t * 1.15 : t * 1.45;
    const tw = width + 0.35 + widen;
    const td = depth + 0.35 + widen;

    // c113: Restore genuine carved silver-slate ashlar stonework (plinthSlate PBR) on ALL tiers of
    // near/mid-range hero bastions (detailed=true), while keeping distant mountain compounds (detailed=false)
    // on lightweight farPlinth / mountainRockMat with zero extra geometry or draw calls!
    const wallMatKey = detailed
      ? t === 0
        ? 'terraceStone'
        : 'plinthSlate'
      : t === 0
        ? 'plinthSlate'
        : 'mountainRockMat';
    const beltMatKey = detailed ? 'brightSilver' : 'brushedSilver';
    col.addBox(wallMatKey, tw, tierH - 0.16, td, cx, ty0 + tierH * 0.5, cz, 0, 0, 0, detailed ? 0.2 : 0.12);
    // Crisp projecting horizontal silver cornice band between tiers
    col.addBox(beltMatKey, tw + 0.65, 0.22, td + 0.65, cx, ty0 + 0.11, cz, 0, 0, 0, 0.3);

    // Architectural vertical pilaster ribs + recessed Xumizuo blind-arcade shadow niches + Chishou spouts along upper tiers
    if (detailed && t < maxNicheTiers && width >= 9.0) {
      const spanX = Math.max(2, Math.min(8, Math.floor(tw / 6.5)));
      const bayW = (tw - 0.8) / spanX;
      for (let i = 0; i <= spanX; i++) {
        const px = cx + (i / spanX - 0.5) * (tw - 0.8);
        col.addBox('brightSilver', 0.34, tierH - 0.2, 0.28, px, ty0 + tierH * 0.5, cz + td * 0.5 + 0.08);
        col.addBox('brightSilver', 0.34, tierH - 0.2, 0.28, px, ty0 + tierH * 0.5, cz - td * 0.5 - 0.08);
        // Sculpted projecting silver Chishou dragon-head drainage spouts (螭首) — skip central axial stair zone (|px-cx|<5.2)!
        if (t === 0 && i > 0 && i < spanX && Math.abs(px - cx) > 5.2) {
          col.addBox('brightSilver', 0.16, 0.16, 0.72, px, ty0 + tierH - 0.34, cz + td * 0.5 + 0.36);
          col.addBox('brightSilver', 0.16, 0.16, 0.72, px, ty0 + tierH - 0.34, cz - td * 0.5 - 0.36);
        }
        // Authentic luminous Chinese Xumizuo carved openwork cartouche (须弥座束腰透雕开光)
        if (i < spanX && bayW >= 4.2 && tierH >= 2.8) {
          const mx = px + bayW * 0.5;
          const panelW = Math.min(4.8, bayW - 1.0);
          const panelH = Math.min(2.15, tierH * 0.34);
          const ny = ty0 + tierH * 0.52;
          for (const sz of [-1, 1]) {
            if (sz === 1 && excludeSouthX.length > 0 && excludeSouthX.some((ex) => Math.abs(mx - ex) < 3.6)) continue;
            const nz = cz + sz * (td * 0.5 + 0.05);
            // Deep dark-pewter shadow niche backplate + inset laser-cut silver fretwork relief + stepped coping frame + diamond medallion boss!
            col.addBox('darkPewter', panelW, panelH, 0.06, mx, ny, nz);
            col.addPlane('fretworkMat', panelW * 0.92, panelH * 0.86, mx, ny, nz + sz * 0.065, 0, sz > 0 ? 0 : Math.PI, 0);
            col.addBox('brightSilver', panelW + 0.38, 0.14, 0.22, mx, ny + panelH * 0.5 + 0.07, nz + sz * 0.05);
            col.addBox('brightSilver', panelW + 0.38, 0.14, 0.22, mx, ny - panelH * 0.5 - 0.07, nz + sz * 0.05);
            col.addBox('brightSilver', 0.14, panelH + 0.14, 0.22, mx - panelW * 0.5, ny, nz + sz * 0.05);
            col.addBox('brightSilver', 0.14, panelH + 0.14, 0.22, mx + panelW * 0.5, ny, nz + sz * 0.05);
            col.addCyl('brightSilver', 0.26, 0.30, 0.10, 4, mx, ny, nz + sz * 0.07, Math.PI * 0.5, 0, 0, true);
          }
        }
      }
      const spanZ = Math.max(2, Math.min(8, Math.floor(td / 6.5)));
      const bayD = (td - 0.8) / spanZ;
      for (let i = 0; i <= spanZ; i++) {
        const pz = cz + (i / spanZ - 0.5) * (td - 0.8);
        col.addBox('brightSilver', 0.28, tierH - 0.2, 0.34, cx + tw * 0.5 + 0.08, ty0 + tierH * 0.5, pz);
        col.addBox('brightSilver', 0.28, tierH - 0.2, 0.34, cx - tw * 0.5 - 0.08, ty0 + tierH * 0.5, pz);
        if (t === 0 && i > 0 && i < spanZ) {
          col.addBox('brightSilver', 0.72, 0.16, 0.16, cx + tw * 0.5 + 0.36, ty0 + tierH - 0.34, pz);
          col.addBox('brightSilver', 0.72, 0.16, 0.16, cx - tw * 0.5 - 0.36, ty0 + tierH - 0.34, pz);
        }
        if (i < spanZ && bayD >= 4.2 && tierH >= 2.8) {
          const mz = pz + bayD * 0.5;
          const panelD = Math.min(4.8, bayD - 1.0);
          const panelH = Math.min(2.15, tierH * 0.34);
          const ny = ty0 + tierH * 0.52;
          for (const sx of [-1, 1]) {
            const nx = cx + sx * (tw * 0.5 + 0.05);
            col.addBox('darkPewter', 0.06, panelH, panelD, nx, ny, mz);
            col.addPlane('fretworkMat', panelD * 0.92, panelH * 0.86, nx + sx * 0.065, ny, mz, 0, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0);
            col.addBox('brightSilver', 0.22, 0.14, panelD + 0.38, nx + sx * 0.05, ny + panelH * 0.5 + 0.07, mz);
            col.addBox('brightSilver', 0.22, 0.14, panelD + 0.38, nx + sx * 0.05, ny - panelH * 0.5 - 0.07, mz);
            col.addBox('brightSilver', 0.22, panelH + 0.14, 0.14, nx + sx * 0.05, ny, mz - panelD * 0.5);
            col.addBox('brightSilver', 0.22, panelH + 0.14, 0.14, nx + sx * 0.05, ny, mz + panelD * 0.5);
            col.addCyl('brightSilver', 0.26, 0.30, 0.10, 4, nx + sx * 0.07, ny, mz, 0, 0, Math.PI * 0.5, true);
          }
        }
      }
      // Subtle recessed dark-pewter shadow frieze groove directly beneath top coping (authentic Xumizuo waist!)
      if (t === 0) {
        col.addBox('darkPewter', tw + 0.18, 0.26, td + 0.18, cx, ty0 + tierH - 0.48, cz);
      }
    }
  }
}

/**
 * 1. Iconic Hero Xieshan Pavilion (faithful to ref8.png / ref3.jpg).
 * Deck top is at local y = 0; plinth extends downward to y = -plinthH.
 */
export function buildHeroXieshanPavilion({
  width = 8.4,
  depth = 8.4,
  colH = 4.6,
  plinthH = 1.8,
  sculpture = 'none', // 'none' | 'lotus' | 'armillary'
  detailed = true
} = {}) {
  const col = new GeometryCollector();

  // Terrace plinth (deck at y=+0.055m architectural threshold step -> ZERO z-fighting with terrace below!)
  emitTerracePlinth(col, 0, -plinthH, 0, width + 3.0, depth + 3.0, plinthH, { detailed, deckLift: detailed ? 0.055 : 0.0 });
  if (detailed) {
    emitXieshanRoof(col, 0, -1.28, 0, width + 3.2, depth + 3.2, {
      eaveOverhang: 1.45,
      ridgeHeight: 1.05,
      cornerLift: 0.26,
      tileSpacing: 0.48,
      detailed: false,
      spire: false,
      chiwen: false,
      chimes: false
    });
  }

  // 4 stately solid fluted load-bearing columns (classical ref8/ref3 ratio!) + corner layered Dougong
  const hx = width * 0.5;
  const hz = depth * 0.5;
  const corners = [
    [-hx, -hz, Math.PI * 0.25],
    [hx, -hz, Math.PI * 0.75],
    [hx, hz, -Math.PI * 0.75],
    [-hx, hz, -Math.PI * 0.25]
  ];

  for (const [cx, cz, diagAngle] of corners) {
    emitFlutedColumn(col, cx, 0, cz, colH, 0.35, { detailed });
    emitDougong(col, cx, colH, cz, diagAngle - Math.PI * 0.25, 1.08, { corner: true, detailed });
  }

  // Tie beams (额枋) + crisp proportioned scroll frieze + delicate slender valance curtain (keeps interior grand & airy!)
  const beamY = colH - 0.22;
  col.addBox('brushedSilver', width, 0.36, 0.26, 0, beamY, hz);
  col.addBox('brushedSilver', width, 0.36, 0.26, 0, beamY, -hz);
  col.addBox('brushedSilver', 0.26, 0.36, depth, hx, beamY, 0);
  col.addBox('brushedSilver', 0.26, 0.36, depth, -hx, beamY, 0);

  if (detailed) {
    col.addPlane('beamFriezeMat', width - 0.8, 0.56, 0, beamY - 0.46, hz, 0, 0, 0);
    col.addPlane('beamFriezeMat', width - 0.8, 0.56, 0, beamY - 0.46, -hz, 0, Math.PI, 0);
    col.addPlane('beamFriezeMat', depth - 0.8, 0.56, hx, beamY - 0.46, 0, 0, Math.PI * 0.5, 0);
    col.addPlane('beamFriezeMat', depth - 0.8, 0.56, -hx, beamY - 0.46, 0, 0, -Math.PI * 0.5, 0);

    emitEaveValance(col, 0, beamY - 0.74, hz, width - 1.2, 0.28, 0);
    emitEaveValance(col, 0, beamY - 0.74, -hz, width - 1.2, 0.28, Math.PI);
    emitEaveValance(col, hx, beamY - 0.74, 0, depth - 1.2, 0.28, Math.PI * 0.5);
    emitEaveValance(col, -hx, beamY - 0.74, 0, depth - 1.2, 0.28, -Math.PI * 0.5);

    // Delicate Chuihua wire-mesh lotus pendants hanging beneath outer eave corners (ref21/ref22!)
    emitChuihuaPendant(col, -hx + 0.9, beamY - 0.16, hz + 0.32, 1.2, 0.84);
    emitChuihuaPendant(col, hx - 0.9, beamY - 0.16, hz + 0.32, 1.2, 0.84);
    emitChuihuaPendant(col, -hx + 0.9, beamY - 0.16, -hz - 0.32, 1.2, 0.84);
    emitChuihuaPendant(col, hx - 0.9, beamY - 0.16, -hz - 0.32, 1.2, 0.84);
  }

  // Mid-span Dougong brackets on each side
  if (detailed) {
    emitDougong(col, 0, colH, hz, 0, 0.88, { detailed: true });
    emitDougong(col, 0, colH, -hz, Math.PI, 0.88, { detailed: true });
    emitDougong(col, hx, colH, 0, Math.PI * 0.5, 0.88, { detailed: true });
    emitDougong(col, -hx, colH, 0, -Math.PI * 0.5, 0.88, { detailed: true });
  }

  // Wrap-around vertical slatted silver balustrades with axial entry openings (exact ref8.png!)
  const rx = hx + 1.35;
  const rz = hz + 1.35;
  const gap = 2.1;
  // Front & back rail segments leaving wide central staircase opening
  for (const sz of [-1, 1]) {
    emitLodAwareBalustrade(col, -rx, 0, sz * rz, -gap, 0, sz * rz, 1.08, detailed, { style: 'slatted', simplePosts: !detailed, farRing: plinthH >= 18.0 });
    emitLodAwareBalustrade(col, gap, 0, sz * rz, rx, 0, sz * rz, 1.08, detailed, { style: 'slatted', simplePosts: !detailed, farRing: plinthH >= 18.0 });
  }
  for (const sx of [-1, 1]) {
    emitLodAwareBalustrade(col, sx * rx, 0, -rz, sx * rx, 0, -gap, 1.08, detailed, { style: 'slatted', simplePosts: !detailed, farRing: plinthH >= 18.0 });
    emitLodAwareBalustrade(col, sx * rx, 0, gap, sx * rx, 0, rz, 1.08, detailed, { style: 'slatted', simplePosts: !detailed, farRing: plinthH >= 18.0 });
  }

  // Iconic Straight-Ridge Xieshan Wire-Mesh Roof with classical ref8/ref3 steep sweeping pitch & wide soaring eaves!
  emitXieshanRoof(col, 0, colH + 0.72, 0, width + 0.8, depth + 0.8, {
    eaveOverhang: 2.38,
    ridgeHeight: 4.65,
    cornerLift: 0.98,
    tileSpacing: 0.44,
    detailed,
    spire: true,
    chimes: detailed
  });

  // Optional central metallic sculpture (user requirement: 较大的四方亭中央可以有金属雕塑)
  if (sculpture === 'lotus') {
    emitSilverLotusSculpture(col, 0, 0, 0, 1.25);
  } else if (sculpture === 'armillary') {
    emitArmillarySculpture(col, 0, 0, 0, 1.05);
  }

  return col.compile();
}

/**
 * 2. Grand Double-Eave Xieshan Imperial Hall (重檐歇山大殿, 5-bay or 7-bay).
 * Deck top is at y = 0; monumental double-tiered terrace extends below.
 */
export function buildGrandImperialHall({ bays = 5, plinthH = 3.4, detailed = true } = {}) {
  const col = new GeometryCollector();
  const bayW = 5.4;
  const width = bays * bayW;
  const depth = 15.6;
  const hx = width * 0.5;
  const hz = depth * 0.5;
  const lowerColH = 6.8;
  const upperColH = 4.6;

  // Monumental terrace plinth extending downward plinthH meters (+0.055m threshold step when detailed -> ZERO z-fighting!)
  emitTerracePlinth(col, 0, -plinthH, 0, width + 6.4, depth + 6.4, plinthH, { detailed, deckLift: detailed ? 0.055 : 0.0 });

  // Outer colonnade: solid fluted columns all around
  for (let i = 0; i <= bays; i++) {
    const cx = -hx + i * bayW;
    for (const sz of [-1, 1]) {
      emitFlutedColumn(col, cx, 0, sz * hz, lowerColH, 0.38, { detailed });
      emitDougong(col, cx, lowerColH, sz * hz, sz > 0 ? 0 : Math.PI, 1.15, {
        corner: i === 0 || i === bays,
        detailed
      });
    }
  }
  // End-wall intermediate solid columns
  for (const sx of [-1, 1]) {
    for (const cz of [-hz * 0.36, hz * 0.36]) {
      emitFlutedColumn(col, sx * hx, 0, cz, lowerColH, 0.38, { detailed });
      emitDougong(col, sx * hx, lowerColH, cz, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 1.1, { detailed });
    }
  }

  // Primary structural architrave beams & authentic laser-cut floral architrave frieze + central openwork plaque
  col.addBox('brushedSilver', width + 0.6, 0.54, 0.38, 0, lowerColH - 0.35, hz);
  col.addBox('brushedSilver', width + 0.6, 0.54, 0.38, 0, lowerColH - 0.35, -hz);
  col.addBox('brushedSilver', 0.38, 0.54, depth + 0.6, hx, lowerColH - 0.35, 0);
  col.addBox('brushedSilver', 0.38, 0.54, depth + 0.6, -hx, lowerColH - 0.35, 0);

  if (detailed) {
    // Openwork scroll friezes across bays + central serene geometric filigree plaque (ref21/ref22)
    for (let i = 0; i < bays; i++) {
      const bx = -hx + (i + 0.5) * bayW;
      col.addPlane('beamFriezeMat', bayW - 0.7, 0.88, bx, lowerColH - 1.06, hz, 0, 0, 0);
      col.addPlane('beamFriezeMat', bayW - 0.7, 0.88, bx, lowerColH - 1.06, -hz, 0, Math.PI, 0);
    }
    col.addPlane('plaqueFrameMat', 4.6, 1.75, 0, lowerColH - 0.45, hz + 0.34, 0, 0, 0);
    emitChuihuaPendant(col, -2.4, lowerColH - 0.25, hz + 0.35, 1.75, 1.05);
    emitChuihuaPendant(col, 2.4, lowerColH - 0.25, hz + 0.35, 1.75, 1.05);
  }

  // Lower skirt eave roof (重檐下檐) wrapping cleanly below upper gallery deck (upperY = lowerColH + 2.85 -> zero roof-through-glass intersection!)
  emitXieshanRoof(col, 0, lowerColH + 0.85, 0, width + 1.2, depth + 1.2, {
    eaveOverhang: 2.35,
    ridgeHeight: 1.98,
    cornerLift: 0.92,
    tileSpacing: 0.52,
    detailed,
    spire: false,
    chimes: detailed
  });

  // Upper Clerestory Gallery (二层镂空银丝明廊): uses wire-mesh upper columns (ref2/ref13!)
  const upperY = lowerColH + 2.85;
  const upperW = width * 0.72;
  const upperD = depth * 0.66;
  const uhx = upperW * 0.5;
  const uhz = upperD * 0.5;
  const upperBays = Math.max(3, bays - 2);
  const ubw = upperW / upperBays;

  // Upper gallery floor ring + fretwork wrap balcony (y~9.5m non-walkable -> clean fretwork panels & simple lotus finials!)
  col.addBox('plinthSlate', upperW + 2.4, 0.35, upperD + 2.4, 0, upperY - 0.18, 0, 0, 0, 0, 0.25);
  emitLodAwareBalustrade(col, -uhx - 1.1, upperY, uhz + 1.1, uhx + 1.1, upperY, uhz + 1.1, 1.05, detailed, { simplePosts: true, farRing: plinthH >= 18.0 });
  emitLodAwareBalustrade(col, -uhx - 1.1, upperY, -uhz - 1.1, uhx + 1.1, upperY, -uhz - 1.1, 1.05, detailed, { simplePosts: true, farRing: plinthH >= 18.0 });
  emitLodAwareBalustrade(col, uhx + 1.1, upperY, -uhz - 1.1, uhx + 1.1, upperY, uhz + 1.1, 1.05, detailed, { simplePosts: true, farRing: plinthH >= 18.0 });
  emitLodAwareBalustrade(col, -uhx - 1.1, upperY, -uhz - 1.1, -uhx - 1.1, upperY, uhz + 1.1, 1.05, detailed, { simplePosts: true, farRing: plinthH >= 18.0 });

  for (let i = 0; i <= upperBays; i++) {
    const ux = -uhx + i * ubw;
    for (const sz of [-1, 1]) {
      emitMeshColumn(col, ux, upperY, sz * uhz, upperColH, 0.3, detailed);
      emitDougong(col, ux, upperY + upperColH, sz * uhz, sz > 0 ? 0 : Math.PI, 1.05, {
        corner: i === 0 || i === upperBays,
        detailed: false
      });
    }
  }

  // Upper architrave & soaring crown Xieshan Roof
  const crownY = upperY + upperColH + 0.78;
  col.addBox('brushedSilver', upperW + 0.4, 0.42, 0.32, 0, upperY + upperColH - 0.24, uhz);
  col.addBox('brushedSilver', upperW + 0.4, 0.42, 0.32, 0, upperY + upperColH - 0.24, -uhz);
  col.addBox('brushedSilver', 0.32, 0.42, upperD + 0.4, uhx, upperY + upperColH - 0.24, 0);
  col.addBox('brushedSilver', 0.32, 0.42, upperD + 0.4, -uhx, upperY + upperColH - 0.24, 0);

  emitXieshanRoof(col, 0, crownY, 0, upperW + 0.8, upperD + 0.8, {
    eaveOverhang: 2.45,
    ridgeHeight: 5.4,
    cornerLift: 1.18,
    tileSpacing: 0.5,
    detailed,
    spire: true,
    chimes: detailed
  });

  // Ground terrace perimeter balustrades (leaving wide front & back grand entry bays)
  const brx = hx + 2.9;
  const brz = hz + 2.9;
  const entryHalf = 4.6;
  for (const sz of [-1, 1]) {
    emitLodAwareBalustrade(col, -brx, 0, sz * brz, -entryHalf, 0, sz * brz, 1.12, detailed, { simplePosts: !detailed, farRing: plinthH >= 18.0 });
    emitLodAwareBalustrade(col, entryHalf, 0, sz * brz, brx, 0, sz * brz, 1.12, detailed, { simplePosts: !detailed, farRing: plinthH >= 18.0 });
  }
  emitLodAwareBalustrade(col, brx, 0, -brz, brx, 0, brz, 1.12, detailed, { simplePosts: !detailed, farRing: plinthH >= 18.0 });
  emitLodAwareBalustrade(col, -brx, 0, -brz, -brx, 0, brz, 1.12, detailed, { simplePosts: !detailed, farRing: plinthH >= 18.0 });

  // Monumental central chrome Lotus sculpture + Interior Octagonal Coffered Wire-Mesh Ceiling (大殿藻井内景!)
  if (detailed) {
    emitSilverLotusSculpture(col, 0, 0, 0, 1.75);
    // Walkable interior coffered ceiling rings & hanging imperial lanterns above the central bay!
    for (let r = 0; r < 3; r++) {
      const rr = 5.4 - r * 1.45;
      const ry = lowerColH - 0.15 + r * 0.65;
      col.addCyl('wireEaveSoffit', rr, rr * 1.05, 0.48, 8, 0, ry, 0, 0, Math.PI / 8, 0, true, 0.7);
      col.addCyl('brightSilver', rr, rr, 0.07, 8, 0, ry - 0.22, 0, 0, Math.PI / 8, 0, true);
    }
    emitPalaceLantern(col, -bayW, lowerColH - 1.55, hz * 0.55, 0.92);
    emitPalaceLantern(col, bayW, lowerColH - 1.55, hz * 0.55, 0.92);
    emitPalaceLantern(col, 0, lowerColH - 1.45, hz * 0.55, 1.08);
    // Grounded vertical dark-pewter suspension rods anchoring every interior lantern cleanly into the overhead roof truss!
    col.addCyl('darkPewter', 0.022, 0.022, 1.85, 6, -bayW, lowerColH - 0.20, hz * 0.55);
    col.addCyl('darkPewter', 0.022, 0.022, 1.85, 6, bayW, lowerColH - 0.20, hz * 0.55);
    col.addCyl('darkPewter', 0.025, 0.025, 1.75, 6, 0, lowerColH - 0.12, hz * 0.55);
  }

  return col.compile();
}

/**
 * 3. Octagonal Dragon Caisson Pavilion (八角藻井龙亭, faithful to ref16.jpg!).
 */
export function buildDragonCaissonPavilion({ radius = 7.6, colH = 6.8, plinthH = 2.0, detailed = true } = {}) {
  const col = new GeometryCollector();
  const sides = 8;

  // Octagonal stepped terrace plinth (deck lifted +0.06m threshold step -> ZERO z-fighting with courtyard paving!)
  col.addCyl('plinthSlate', radius + 2.6, radius + 3.0, 0.4, 8, 0, -1.8, 0, 0, Math.PI / 8, 0);
  col.addCyl('darkPewter', radius + 2.1, radius + 2.3, 1.2, 8, 0, -1.0, 0, 0, Math.PI / 8, 0);
  col.addCyl('brightSilver', radius + 2.3, radius + 2.3, 0.18, 8, 0, -0.26, 0, 0, Math.PI / 8, 0);
  col.addCyl('terraceStone', radius + 1.9, radius + 1.9, 0.24, 8, 0, -0.06, 0, 0, Math.PI / 8, 0);
  if (plinthH > 2.4) {
    const deepH = plinthH - 2.0;
    col.addCyl('terraceStone', radius + 2.9, radius + 5.2, deepH, 8, 0, -2.0 - deepH * 0.5, 0, 0, Math.PI / 8, 0);
    col.addCyl('brightSilver', radius + 3.4, radius + 3.4, 0.28, 8, 0, -2.0 - deepH * 0.35, 0, 0, Math.PI / 8, 0);
  }

  // 8 Solid Fluted Columns + Layered Dougong + Octagonal Ring Beams
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / 8;
    const cx = Math.cos(a) * radius;
    const cz = Math.sin(a) * radius;
    emitFlutedColumn(col, cx, 0, cz, colH, 0.34, { detailed });
    emitDougong(col, cx, colH, cz, -a, 1.1, { corner: true, detailed });

    const aNext = ((i + 1) / sides) * Math.PI * 2 + Math.PI / 8;
    const nx = Math.cos(aNext) * radius;
    const nz = Math.sin(aNext) * radius;
    const sideLen = Math.hypot(nx - cx, nz - cz);
    const yaw = Math.atan2(nx - cx, nz - cz);
    col.addBox('brushedSilver', 0.32, 0.44, sideLen, (cx + nx) * 0.5, colH - 0.26, (cz + nz) * 0.5, 0, yaw, 0);
    // Decorative filigree portal arch beneath each octagonal bay (ref16/ref18)
    col.addPlane(
      'portalArchMat',
      sideLen - 0.65,
      1.35,
      (cx + nx) * 0.5,
      colH - 1.12,
      (cz + nz) * 0.5,
      0,
      yaw + Math.PI * 0.5,
      0
    );

    // Balustrade on 4 diagonal faces, leaving 4 cardinal axes open for entry!
    if (i % 2 === 1) {
      const rr = radius + 1.45;
      emitLodAwareBalustrade(col, Math.cos(a) * rr, 0, Math.sin(a) * rr, Math.cos(aNext) * rr, 0, Math.sin(aNext) * rr, 1.08, detailed, { simplePosts: !detailed, farRing: plinthH >= 18.0 });
    }
  }

  // Soaring Octagonal Wire-Mesh Roof + Radial Caisson Ceiling + Chrome Coiled Dragon (ref16.jpg!)
  emitOctagonalRoof(col, 0, colH + 0.82, 0, radius + 2.85, {
    height: 5.8,
    cornerLift: 1.08,
    dragonCaisson: detailed,
    detailed
  });

  // Subtle floor medallion beneath dragon
  col.addCyl('brightSilver', 2.4, 2.55, 0.08, 16, 0, 0.04, 0);
  col.addCyl('darkPewter', 2.1, 2.1, 0.1, 16, 0, 0.045, 0);

  return col.compile();
}

/**
 * 4. Multi-Story Tiered Silver Pagoda / Celestial Tower (三重/五重银丝阁楼, ref2.jpg).
 */
export function buildMultiStoryPagoda({ floors = 4, baseRadius = 6.2, plinthH = 2.4, detailed = true } = {}) {
  const col = new GeometryCollector();
  emitTerracePlinth(col, 0, -plinthH, 0, baseRadius * 2.3, baseRadius * 2.3, plinthH, { detailed, deckLift: detailed ? 0.055 : 0.0 });

  let curY = 0;
  for (let f = 0; f < floors; f++) {
    const shrink = Math.pow(0.84, f);
    const rad = baseRadius * shrink;
    const fh = (f === 0 ? 5.6 : 4.4) * Math.pow(0.95, f);
    const sides = 8;

    // Open spoked perimeter balcony ring + translucent wire-mesh ceiling inlay on upper tiers (eliminates flat dark lid overhead!)
    if (f > 0) {
      const br = rad + 1.25;
      for (let i = 0; i < sides; i++) {
        const a0 = (i / sides) * Math.PI * 2 + Math.PI / 8;
        const a1 = ((i + 1) / sides) * Math.PI * 2 + Math.PI / 8;
        const p0x = Math.cos(a0) * br;
        const p0z = Math.sin(a0) * br;
        const p1x = Math.cos(a1) * br;
        const p1z = Math.sin(a1) * br;
        const sideL = Math.hypot(p1x - p0x, p1z - p0z);
        const yaw = Math.atan2(p1x - p0x, p1z - p0z);
        // Perimeter balcony rim beam + spoke beam into pagoda center
        col.addBox('brightSilver', 0.42, 0.26, sideL + 0.18, (p0x + p1x) * 0.5, curY - 0.14, (p0z + p1z) * 0.5, 0, yaw, 0);
        if (detailed) {
          col.addBox('brushedSilver', 0.22, 0.22, br, Math.cos(a0) * br * 0.5, curY - 0.16, Math.sin(a0) * br * 0.5, 0, Math.atan2(p0x, p0z), 0);
        }
        emitLodAwareBalustrade(col, p0x, curY, p0z, p1x, curY, p1z, 0.96, detailed, { style: 'slatted', maxBay: 2.2, endPosts: false, simplePosts: true, farRing: plinthH >= 18.0 });
      }
      // Translucent wire-mesh upper deck ceiling so ground visitors look straight up into ethereal silver lattice!
      if (detailed) {
        col.addCyl('wireEaveSoffit', br - 0.12, br - 0.12, 0.06, 8, 0, curY - 0.04, 0, 0, Math.PI / 8, 0, false, 0.65);
      }
    }

    // Ground floor: solid fluted columns; upper stories: hollow wire-mesh columns (ref2.jpg!)
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / 8;
      const cx = Math.cos(a) * rad;
      const cz = Math.sin(a) * rad;
      if (f === 0) {
        emitFlutedColumn(col, cx, curY, cz, fh, 0.31, { detailed });
      } else {
        emitMeshColumn(col, cx, curY, cz, fh, 0.25 * shrink, detailed && f < 2);
      }
      if (detailed || f === floors - 1) {
        emitDougong(col, cx, curY + fh, cz, -a, 0.9 * shrink, { corner: true, detailed: f === 0 });
      }
    }

    // Ground floor: OPEN walkable shrine dais + central silver lotus sculpture (removes closed wire-mesh cage blocking ne_loop!)
    // Upper stories: hollow translucent wire-mesh core cylinder giving ethereal multi-layer depth (ref2.jpg!)
    if (f === 0) {
      if (detailed) {
        // Lift medallion & lotus flush above the +0.055m pagoda plinth deck (fixes submerged spoke rings in ne_loop.png!)
        emitFloorMedallion(col, 0, 0.058, 0, rad * 0.48);
        emitSilverLotusSculpture(col, 0, 0.055, 0, 1.12);
        emitPalaceLantern(col, 0, fh - 1.35, 0, 0.86);
      }
    } else {
      col.addCyl('wireStructure', rad * 0.54, rad * 0.54, fh * 0.94, 8, 0, curY + fh * 0.47, 0, 0, Math.PI / 8, 0, true, 0.55);
    }

    const isTop = f === floors - 1;
    emitOctagonalRoof(col, 0, curY + fh + 0.52 * shrink, 0, rad + 2.25 * shrink, {
      height: isTop ? 4.8 * shrink : 2.35 * shrink,
      cornerLift: 0.78 * shrink,
      dragonCaisson: false,
      detailed: detailed && (f === 0 || isTop)
    });

    curY += fh + 1.95 * shrink;
  }

  return col.compile();
}

/**
 * 5. Imperial Cross-Ridge Corner Watchtower (十字歇山角楼).
 */
export function buildCornerWatchtower({ plinthH = 2.6, detailed = true } = {}) {
  const col = new GeometryCollector();
  const baseW = 12.6;
  emitTerracePlinth(col, 0, -plinthH, 0, baseW + 3.2, baseW + 3.2, plinthH, { detailed, deckLift: detailed ? 0.055 : 0.0 });

  // Lower story solid colonnade
  const h = baseW * 0.5;
  const pts = [
    [-h, -h],
    [0, -h],
    [h, -h],
    [h, 0],
    [h, h],
    [0, h],
    [-h, h],
    [-h, 0]
  ];
  for (const [x, z] of pts) {
    emitFlutedColumn(col, x, 0, z, 5.4, 0.32, { detailed });
    emitDougong(col, x, 5.4, z, 0, 0.95, { corner: Math.abs(x) === h && Math.abs(z) === h, detailed });
  }

  // Lower skirt roof
  emitXieshanRoof(col, 0, 6.1, 0, baseW + 0.8, baseW + 0.8, {
    eaveOverhang: 1.95,
    ridgeHeight: 2.5,
    cornerLift: 0.78,
    detailed: false,
    spire: false,
    chimes: false
  });

  // Upper cross-plan story (wire-mesh columns!)
  const uY = 8.1;
  const uH = 4.4;
  col.addBox('plinthSlate', 9.6, 0.32, 9.6, 0, uY - 0.16, 0);
  const uOff = 4.0;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      emitMeshColumn(col, sx * uOff, uY, sz * uOff, uH, 0.26, detailed);
      emitDougong(col, sx * uOff, uY + uH, sz * uOff, 0, 0.9, { corner: true, detailed });
    }
  }

  // Iconic perpendicular intersecting Cross-Ridge Xieshan roofs (十字歇山!)
  const topY = uY + uH + 0.65;
  emitXieshanRoof(col, 0, topY, 0, 10.4, 6.8, {
    eaveOverhang: 1.85,
    ridgeHeight: 3.6,
    cornerLift: 0.85,
    detailed,
    spire: true,
    chimes: detailed,
    rotY: 0
  });
  emitXieshanRoof(col, 0, topY + 0.03, 0, 10.4, 6.8, {
    eaveOverhang: 1.85,
    ridgeHeight: 3.6,
    cornerLift: 0.85,
    detailed,
    spire: false,
    chimes: detailed,
    rotY: Math.PI * 0.5
  });

  return col.compile();
}

/**
 * 6. Iconic Open Silver Arcade Corridor Bay (延伸银丝长廊, faithful to ref1.jpg, ref4.jpg, ref18.jpg, ref20.jpg!).
 * Oriented along the Z axis; length = bayLen (8.0m), clear span width = 9.2m.
 */
export function buildSilverArcadeBay({ bayLen = 8.0, width = 9.2, colH = 6.2, detailed = true, openSides = false } = {}) {
  const col = new GeometryCollector();
  const hx = width * 0.5;
  const hz = bayLen * 0.5;

  // Walkable silver-slate avenue floor slab lifted +0.045m curb above Zone 0 terrace (ZERO coplanar z-fighting!)
  col.addBox('terraceStone', width + 2.8, 0.34, bayLen - 0.02, 0, -0.125, 0, 0, 0, 0, 0.25);
  if (!openSides) {
    col.addBox('brightSilver', 0.22, 0.08, bayLen - 0.02, hx + 1.35, 0.085, 0);
    col.addBox('brightSilver', 0.22, 0.08, bayLen - 0.02, -hx - 1.35, 0.085, 0);
  }

  // Open-Sky Celestial Grand Avenue Colonnade (concept_user_20261219.png!):
  // Flanking open silver-filigree side galleries with hanging lanterns leave the central sky 100% OPEN so direct
  // diagonal sunbeams & receding monumental Paifang gates reflect dramatically down the 130m wet marble avenue!
  for (const sx of [-1, 1]) {
    emitFlutedColumn(col, sx * hx, 0, 0, colH, 0.34, { detailed });
    emitDougong(col, sx * hx, colH, 0, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 1.0, { detailed });
    // Continuous longitudinal arcade lintel beam & delicate hanging gallery lantern under side eave
    col.addBox('brushedSilver', 0.34, 0.44, bayLen, sx * hx, colH - 0.28, 0);
    if (detailed) {
      emitPalaceLantern(col, sx * (hx + 0.95), colH - 1.35, 0, 0.78);
    }
    // Side open colonnade wing roofs (straight silver wire-mesh eaves, ref1.jpg & ref4.jpg!)
    emitStraightCorridorRoof(col, sx * (hx + 1.35), colH + 0.52, 0, bayLen, 3.6, {
      ridgeH: 1.35,
      rotY: 0,
      detailed
    });
    // Low fretwork outer arcade rail (omitted on openSides crosswalk bays so player walks straight into side courtyards!)
    if (!openSides) {
      emitBalustradeRun(col, sx * (hx + 1.2), 0, -hz, sx * (hx + 1.2), 0, hz, 0.98, { maxBay: 2.0, endPosts: false, simplePosts: !detailed });
    }
  }

  return col.compile();
}

/**
 * 7. Monumental 3-Bay Tiangong Ceremonial Paifang Gate (天宫银丝大牌楼, concept_user_20261219.png + ref1.jpg!).
 * Features slender paired openwork filigree tower columns, soaring winged upturned double-eave crown,
 * airy wire-mesh clerestory, crisp central openwork silver lotus medallion & hanging wind-chime bells!
 */
export function buildCeremonialPaifangGate({ detailed = true, lotusCrown = false } = {}) {
  const col = new GeometryCollector();
  const colPositions = [-11.8, -5.4, 5.4, 11.8];
  const heights = [7.4, 10.2, 10.2, 7.4];

  for (let i = 0; i < colPositions.length; i++) {
    const cx = colPositions[i];
    const ch = heights[i];
    const isCenter = i === 1 || i === 2;
    emitFlutedColumn(col, cx, 0, 0, ch, isCenter ? 0.40 : 0.33, { detailed });
    // Iconic concept_user_20261219.png slender paired openwork lattice helper-columns flanking each main pier!
    if (detailed) {
      const sideSign = cx < 0 ? -1 : 1;
      emitMeshColumn(col, cx + sideSign * (isCenter ? 0.88 : 0.74), 0.70, 0, ch - 0.70, isCenter ? 0.21 : 0.17, true);
      col.addBox('brightSilver', 0.96, 0.10, 0.22, cx + sideSign * 0.44, ch * 0.46, 0);
      col.addBox('brightSilver', 0.96, 0.10, 0.22, cx + sideSign * 0.44, ch * 0.74, 0);
    }
    emitDougong(col, cx, ch, 0, 0, isCenter ? 1.28 : 1.10, { corner: true, detailed });
    // Sculpted Chinese Paifang Baogushi (抱鼓石) stepped Xumizuo drum-stone pedestal
    col.addBox('plinthSlate', 1.44, 0.24, 2.36, cx, 0.12, 0);
    col.addBox('darkPewter', 1.22, 0.16, 2.10, cx, 0.30, 0);
    col.addBox('brushedSilver', 1.30, 0.24, 2.16, cx, 0.48, 0);
    col.addBox('brightSilver', 1.38, 0.10, 2.26, cx, 0.64, 0);
    if (detailed) {
      for (const sz of [-1, 1]) {
        col.addCyl('brushedSilver', 0.44, 0.44, 0.44, 16, cx, 0.98, sz * 0.66, 0, 0, Math.PI * 0.5);
        col.addCyl('brightSilver', 0.28, 0.28, 0.52, 14, cx, 0.98, sz * 0.66, 0, 0, Math.PI * 0.5);
      }
    }
  }

  // Central grand archway portal: airy double horizontal beams + openwork wire-mesh clerestory + scrolling arch spandrel!
  col.addBox('brushedSilver', 10.8, 0.42, 0.42, 0, 8.25, 0);
  col.addBox('brightSilver', 10.8, 0.24, 0.34, 0, 9.75, 0);
  col.addPlane('wireStructure', 10.4, 1.45, 0, 9.02, 0, 0, 0, 0, 0.70, 0.70);
  col.addPlane('portalArchMat', 10.2, 2.55, 0, 6.95, 0, 0, 0, 0);

  // Iconic concept_user_20261219.png Central Open-Air Silver Lotus-Diamond Medallion suspended below main lintel against sky!
  // Kept in both LOD0 and LOD1 (just 2 planes = 4 tris!) so receding gates along the avenue never drop their focal medallion!
  col.addPlane('paifangMedallionMat', 3.25, 3.25, 0, 7.18, 0.24, 0, 0, 0);
  col.addPlane('paifangMedallionMat', 3.25, 3.25, 0, 7.18, -0.24, 0, Math.PI, 0);
  if (detailed) {
    emitChuihuaPendant(col, -3.35, 8.05, 0.26, 1.85, 1.0);
    emitChuihuaPendant(col, 3.35, 8.05, 0.26, 1.85, 1.0);
    // Crisp silhouetted hanging wind-chime bells dangling cleanly below the central arch spandrel (concept_user_20261219.png & ref14.jpg signature!)
    for (const bx of [-3.85, -1.85, 1.85, 3.85]) {
      col.addCyl('darkPewter', 0.018, 0.018, 1.55, 5, bx, 6.92, 0.26);
      emitWindChime(col, bx, 6.14, 0.26, 1.62);
    }
  }

  // Side archway portals with openwork filigree + hanging bells + wide soaring winged Xieshan side eaves!
  for (const sx of [-1, 1]) {
    const mx = sx * 8.6;
    col.addBox('brushedSilver', 6.4, 0.38, 0.36, mx, 6.75, 0);
    col.addPlane('portalArchMat', 5.8, 1.85, mx, 5.75, 0, 0, 0, 0);
    if (detailed) {
      for (const ox of [-1.25, 1.25]) {
        col.addCyl('brightSilver', 0.012, 0.012, 1.15, 5, mx + ox, 5.72, 0.22);
        emitWindChime(col, mx + ox, 5.15, 0.22, 1.12);
      }
    }
    emitXieshanRoof(col, mx, 8.10, 0, 6.6, 2.7, {
      eaveOverhang: 1.65,
      ridgeHeight: 1.75,
      cornerLift: 1.08,
      detailed,
      spire: false,
      chimes: detailed
    });
  }

  // Sleek, soaring phoenix-winged lower eave skirt + ultra-airy openwork wire-lattice clerestory + graceful winged crown (concept_user_20261219.png!)
  emitXieshanRoof(col, 0, 10.65, 0, 13.4, 2.9, {
    eaveOverhang: 2.15,
    ridgeHeight: 1.55,
    cornerLift: 1.38,
    detailed,
    spire: false,
    chiwen: false,
    chimes: detailed
  });
  // Ultra-airy openwork silver-lattice clerestory letting luminous backlit sky shine straight through the upper gate!
  col.addPlane('wireStructure', 8.4, 1.15, 0, 12.18, 0.65, 0, 0, 0, 0.80, 0.80);
  col.addPlane('wireStructure', 8.4, 1.15, 0, 12.18, -0.65, 0, Math.PI, 0, 0.80, 0.80);
  for (const cx of [-3.9, -1.3, 1.3, 3.9]) {
    emitMeshColumn(col, cx, 11.55, 0.65, 1.28, 0.14, false);
    emitMeshColumn(col, cx, 11.55, -0.65, 1.28, 0.14, false);
  }
  emitXieshanRoof(col, 0, 12.85, 0, 8.6, 2.35, {
    eaveOverhang: 1.92,
    ridgeHeight: 2.15,
    cornerLift: 1.46,
    detailed,
    spire: !lotusCrown,
    chimes: detailed
  });

  // Sculpted 3D silver filigree cloud-scroll ridge crests (云纹银丝飞翘) echoing concept_user_20261219.png's poetic swirling metalwork!
  if (detailed && !lotusCrown) {
    const scrollOuter = new THREE.TorusGeometry(0.68, 0.045, 7, 18, Math.PI * 1.45);
    const scrollInner = new THREE.TorusGeometry(0.38, 0.036, 6, 14, Math.PI * 1.55);
    for (const sx of [-1, 1]) {
      col.addTRS('brightSilver', scrollOuter, sx * 2.55, 15.15, 0, 0, 0, sx > 0 ? -0.35 : Math.PI + 0.35);
      col.addTRS('brightSilver', scrollInner, sx * 2.72, 15.22, 0, 0, 0, sx > 0 ? 0.55 : Math.PI - 0.55);
      col.addTRS('brightSilver', scrollInner, sx * 5.85, 12.45, 0, 0, 0, sx > 0 ? -0.25 : Math.PI + 0.25);
    }
    scrollOuter.dispose();
    scrollInner.dispose();
  }

  // Iconic sculpted multi-petal chrome-silver blooming lotus gatehouse crest (faithful to ref22.jpg!)
  if (lotusCrown) {
    emitSilverLotusSculpture(col, 0, 15.4, 0, 1.55);
    emitSilverLotusSculpture(col, -2.5, 15.0, 0.25, 0.85);
    emitSilverLotusSculpture(col, 2.5, 15.0, 0.25, 0.85);
  }

  if (detailed) {
    emitPalaceLantern(col, -2.7, 5.65, 0, 0.92);
    emitPalaceLantern(col, 2.7, 5.65, 0, 0.92);
  }

  return col.compile();
}

/**
 * 8. Arched Covered Sky-Bridge / Rainbow Corridor (飞虹廊桥).
 * Spans along Z from -length/2 to +length/2, arching up by archHeight in the center!
 */
export function buildCoveredSkyBridge({ length = 32.0, width = 5.6, archHeight = 3.2, colH = 4.6, detailed = true } = {}) {
  const col = new GeometryCollector();
  const segs = 8;
  const segLen = length / segs;
  const hx = width * 0.5;

  const archY = (z) => {
    const u = z / (length * 0.5); // -1..1
    return Math.cos(u * Math.PI * 0.5) * archHeight;
  };

  for (let i = 0; i < segs; i++) {
    const z0 = -length * 0.5 + i * segLen;
    const z1 = z0 + segLen;
    const zm = (z0 + z1) * 0.5;
    const y0 = archY(z0);
    const y1 = archY(z1);
    const ym = (y0 + y1) * 0.5;
    const dy = y1 - y0;
    const pitch = Math.atan2(dy, segLen);
    const slabLen = Math.hypot(segLen, dy);

    // Stepped/sloped silver-stone bridge deck + structural arched steel box-girder beneath
    col.addBox('terraceStone', width, 0.34, slabLen + 0.08, 0, ym - 0.17, zm, -pitch, 0, 0, 0.3);
    col.addBox('darkPewter', width - 0.5, 0.62, slabLen + 0.12, 0, ym - 0.62, zm, -pitch, 0, 0);
    col.addBox('brightSilver', 0.18, 0.24, slabLen + 0.1, hx + 0.04, ym - 0.12, zm, -pitch, 0, 0);
    col.addBox('brightSilver', 0.18, 0.24, slabLen + 0.1, -hx - 0.04, ym - 0.12, zm, -pitch, 0, 0);

    // Fretwork railings along both sides of bridge
    emitLodAwareBalustrade(col, hx - 0.08, y0, z0, hx - 0.08, y1, z1, 1.06, detailed, { maxBay: 2.0, simplePosts: !detailed });
    emitLodAwareBalustrade(col, -hx + 0.08, y0, z0, -hx + 0.08, y1, z1, 1.06, detailed, { maxBay: 2.0, simplePosts: !detailed });

    // Columns at segment joints + covered undulating straight-segment roof canopy
    if (i > 0 && i < segs) {
      for (const sx of [-1, 1]) {
        emitFlutedColumn(col, sx * (hx - 0.2), y0, z0, colH, 0.24, { detailed: detailed && i % 2 === 0 });
      }
      col.addBox('brushedSilver', width, 0.28, 0.22, 0, y0 + colH - 0.16, z0);
      if (detailed && i % 2 === 0) {
        emitPalaceLantern(col, 0, y0 + colH - 1.32, z0, 0.78);
      }
    }

    // Covered silver-wire corridor roof following bridge arch crest
    emitStraightCorridorRoof(col, 0, ym + colH + 0.12, zm, slabLen + 0.28, width + 2.2, {
      ridgeH: 1.55,
      rotY: 0,
      detailed: detailed && (i === 3 || i === 4)
    });
  }

  // Central crown Xieshan pavilion peak right at bridge summit!
  emitXieshanRoof(col, 0, archHeight + colH + 0.32, 0, width + 1.8, 7.6, {
    eaveOverhang: 1.55,
    ridgeHeight: 2.75,
    cornerLift: 0.65,
    detailed,
    spire: true,
    chimes: detailed
  });

  // Sculpted architectural double-pier bridge spandrels with cross-braced silver truss beams & diagonal arch struts!
  const pierSeg = detailed ? 12 : 6;
  for (const pz of [-length * 0.34, length * 0.34]) {
    const py = archY(pz);
    for (const sx of [-1, 1]) {
      const px = sx * (hx - 0.48);
      col.addCyl('brushedSilver', 0.44, 0.58, 18.0, pierSeg, px, py - 9.4, pz, 0, 0, 0, !detailed);
      if (detailed) {
        col.addCyl('brightSilver', 0.56, 0.56, 0.24, pierSeg, px, py - 1.1, pz);
        col.addCyl('brightSilver', 0.58, 0.58, 0.22, pierSeg, px, py - 5.4, pz);
        col.addCyl('brightSilver', 0.62, 0.62, 0.22, pierSeg, px, py - 10.2, pz);
      }
      // Exact endpoint-to-endpoint diagonal arch knee-brace welded flush from pier collar (P1) up into bridge arch girder (P2)!
      const zPier = pz;
      const yPier = py - 3.2;
      const zArch = pz > 0 ? pz - 3.4 : pz + 3.4;
      const yArch = archY(zArch) - 0.45;
      const loZ = zPier < zArch ? { y: yPier, z: zPier } : { y: yArch, z: zArch };
      const hiZ = zPier < zArch ? { y: yArch, z: zArch } : { y: yPier, z: zPier };
      const dzB = hiZ.z - loZ.z;
      const dyB = hiZ.y - loZ.y;
      const bLen = Math.hypot(dyB, dzB);
      const bPitch = Math.atan2(-dyB, dzB);
      col.addBox('darkPewter', 0.24, 0.26, bLen, px, (loZ.y + hiZ.y) * 0.5, (loZ.z + hiZ.z) * 0.5, bPitch, 0, 0);
      col.addBox('brightSilver', 0.28, 0.08, bLen, px, (loZ.y + hiZ.y) * 0.5 + 0.14, (loZ.z + hiZ.z) * 0.5, bPitch, 0, 0);
    }
    // Horizontal cross-tie beams & X-bracing tying paired bridge piers together
    col.addBox('brushedSilver', width - 0.8, 0.34, 0.36, 0, py - 3.6, pz);
    col.addBox('brushedSilver', width - 0.8, 0.34, 0.36, 0, py - 8.4, pz);
    col.addBox('darkPewter', width - 0.6, 0.18, 0.22, 0, py - 6.0, pz, 0, 0, 0.62);
    col.addBox('darkPewter', width - 0.6, 0.18, 0.22, 0, py - 6.0, pz, 0, 0, -0.62);
  }

  return col.compile();
}

/**
 * 9. Covered Mirror Cloister Wing (镜壁回廊, faithful to ref13.jpg & ref22.jpg).
 * Open colonnade on +Z side, beveled mirror-wall architectural bay on -Z side.
 * Length = bayLen (10m), depth = 4.6m.
 */
export function buildMirrorCloisterBay({ bayLen = 10.0, depth = 4.6, colH = 5.0, detailed = true } = {}) {
  const col = new GeometryCollector();
  const hz = depth * 0.5;
  const hx = bayLen * 0.5;

  // Elevated cloister walkway deck (+0.055m threshold curb -> ZERO z-fighting with courtyard paving!)
  col.addBox('terraceStone', bayLen - 0.02, 0.4, depth + 0.8, 0, -0.145, 0, 0, 0, 0, 0.3);
  col.addBox('plinthSlate', bayLen - 0.02, 1.4, depth + 1.2, 0, -1.06, 0, 0, 0, 0, 0.25);

  // Front open solid fluted columns (placed cleanly at bay start & midpoint so tiled bays never double-stack!)
  for (const cx of [-hx, 0]) {
    emitFlutedColumn(col, cx, 0, hz, colH, 0.26, { detailed });
    emitDougong(col, cx, colH, hz, 0, 0.85, { detailed });
    // Rear structural mirror-wall mullions (beveled dark pewter / titanium frame)
    col.addBox('mirrorFrame', 0.26, colH + 0.4, 0.26, cx, colH * 0.5, -hz);
  }

  // Mirror bay horizontal top transom + wire-mesh clerestory lattice above mirror (ref13.jpg!)
  col.addBox('mirrorFrame', bayLen, 0.26, 0.3, 0, colH - 0.92, -hz);
  col.addBox('mirrorFrame', bayLen, 0.26, 0.3, 0, 0.13, -hz);
  col.addPlane('wireStructure', bayLen - 0.4, 0.86, 0, colH - 0.45, -hz, 0, 0, 0, 0.6, 0.6);

  // Longitudinal lintel with crisp beveled bright-silver trim & filigree frieze + straight silver-wire corridor roof
  col.addBox('brushedSilver', bayLen, 0.34, 0.26, 0, colH - 0.24, hz);
  col.addBox('brightSilver', bayLen, 0.055, 0.31, 0, colH - 0.06, hz);
  col.addBox('darkPewter', bayLen, 0.045, 0.29, 0, colH - 0.42, hz);
  if (detailed) {
    col.addPlane('beamFriezeMat', bayLen - 0.6, 0.44, 0, colH - 0.66, hz, 0, 0, 0);
  }
  emitStraightCorridorRoof(col, 0, colH + 0.45, 0, bayLen, depth + 2.4, {
    ridgeH: 1.65,
    rotY: Math.PI * 0.5,
    detailed
  });

  if (detailed) {
    emitWindChime(col, -hx * 0.5, colH + 0.32, hz + 1.15, 0.9);
    emitWindChime(col, hx * 0.5, colH + 0.32, hz + 1.15, 0.9);
  }

  return col.compile();
}

/**
 * 10. Walkable Covered Garden Gallery Bay (游廊连廊) — open on both sides with fretwork rails,
 * fluted columns, laser-cut beam friezes, and straight wire-mesh corridor roof!
 */
export function buildCoveredWalkwayBay({ bayLen = 9.0, width = 4.6, colH = 4.6, detailed = true } = {}) {
  const col = new GeometryCollector();
  const hx = width * 0.5;
  const hz = bayLen * 0.5;

  col.addBox('terraceStone', width + 0.6, 0.34, bayLen - 0.02, 0, -0.115, 0, 0, 0, 0, 0.3);
  col.addBox('plinthSlate', width + 0.8, 0.72, bayLen - 0.02, 0, -0.66, 0, 0, 0, 0, 0.25);

  for (const sx of [-1, 1]) {
    emitFlutedColumn(col, sx * (hx - 0.16), 0, -hz, colH, 0.22, { detailed });
    emitDougong(col, sx * (hx - 0.16), colH, -hz, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0.78, { detailed });
    col.addBox('brushedSilver', 0.24, 0.32, bayLen, sx * (hx - 0.16), colH - 0.2, 0);
    if (detailed) {
      col.addPlane('beamFriezeMat', bayLen - 0.5, 0.58, sx * (hx - 0.16), colH - 0.68, 0, 0, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0);
    }
    emitLodAwareBalustrade(col, sx * (hx - 0.08), 0, -hz, sx * (hx - 0.08), 0, hz, 0.96, detailed, { maxBay: 2.25, endPosts: false, simplePosts: !detailed });
  }
  col.addBox('brushedSilver', width, 0.26, 0.22, 0, colH - 0.16, -hz);
  if (detailed) {
    emitPalaceLantern(col, 0, colH - 1.25, 0, 0.74);
  }
  emitStraightCorridorRoof(col, 0, colH + 0.42, 0, bayLen - 0.04, width + 2.0, { ridgeH: 1.45, rotY: 0, detailed });
  return col.compile();
}

/**
 * 11. Distant / Mid-Field Diverse Multi-Building Palace Clusters (7 DISTINCT ARCHITECTURAL VARIANTS!)
 * Breaks repetition completely and interlocks across mountain ridges (高低起伏、鳞次栉比、宫阙万间).
 */
export function buildOuterPalaceCompound(variant = 0) {
  const col = new GeometryCollector();
  // Distant 300-1,820m open-ended 3-sided column helper (6 tris vs 10-32 tris -> identical skyline silhouette at >200m!)
  const addFarCol = (mat, rTop, rBot, h, x, y, z) => col.addCyl(mat, rTop, rBot, h, 3, x, y, z, 0, 0, 0, true);

  if (variant === 0) {
    // Variant 0: Grand Courtyard Imperial Compound (Double-Eave Hall + Twin Side Pavilions + Cloisters)
    emitTerracePlinth(col, 0, -56.0, 0, 44, 36, 56.0, { detailed: false });
    emitTerracePlinth(col, 0, 0, -4, 24, 14, 2.2, { detailed: false });

    for (const sx of [-9, -3, 3, 9]) {
      for (const sz of [-10, 2]) {
        addFarCol('brushedSilver', 0.36, 0.4, 6.2, sx, 2.2 + 3.1, sz);
      }
    }
    emitXieshanRoof(col, 0, 8.6, -4, 21, 13, { eaveOverhang: 2.2, ridgeHeight: 3.2, cornerLift: 0.85, detailed: false, spire: false, chimes: false });
    emitXieshanRoof(col, 0, 12.8, -4, 15, 9, { eaveOverhang: 2.1, ridgeHeight: 4.4, cornerLift: 1.05, detailed: false, spire: true, chimes: false });

    for (const sx of [-15.5, 15.5]) {
      for (const cx of [-3, 3]) {
        for (const cz of [4, 11]) addFarCol('brushedSilver', 0.28, 0.3, 4.8, sx + cx, 2.4, cz);
      }
      emitXieshanRoof(col, sx, 5.0, 7.5, 7.5, 8.2, { eaveOverhang: 1.5, ridgeHeight: 2.8, cornerLift: 0.65, detailed: false, spire: true, chimes: false });
      emitStraightCorridorRoof(col, sx, 4.8, -2.5, 12.0, 4.2, { ridgeH: 1.3, rotY: 0, detailed: false });
    }
  } else if (variant === 1) {
    // Variant 1: Celestial Pagoda Citadel (Open 8-Column 4-Story Spire Pagoda + 4 Satellite Corner Kiosks — ZERO solid tin cans!)
    emitTerracePlinth(col, 0, -56.0, 0, 36, 36, 56.0, { detailed: false });
    let y = 0;
    for (let f = 0; f < 4; f++) {
      const r = 6.8 * Math.pow(0.83, f);
      const fh = 4.8 * Math.pow(0.94, f);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        addFarCol(f === 0 ? 'brushedSilver' : 'brightSilver', 0.28, 0.30, fh, Math.cos(a) * r * 0.86, y + fh * 0.5, Math.sin(a) * r * 0.86);
      }
      if (f > 0) {
        col.addCyl('brightSilver', r + 0.9, r + 0.9, 0.24, 6, 0, y, 0, 0, Math.PI / 6, 0, true);
      }
      col.addCyl('wireStructure', r * 0.48, r * 0.50, fh * 0.92, 6, 0, y + fh * 0.46, 0, 0, Math.PI / 6, 0, true, 0.55);
      emitOctagonalRoof(col, 0, y + fh, 0, r + 2.3, { height: f === 3 ? 4.8 : 2.3, cornerLift: 0.78, dragonCaisson: false, detailed: false });
      y += fh + 1.8;
    }
    for (const [ox, oz] of [[-12, 11], [12, 11], [-12, -11], [12, -11]]) {
      addFarCol('brushedSilver', 0.26, 0.28, 4.2, ox - 2.2, 2.1, oz - 2.2);
      addFarCol('brushedSilver', 0.26, 0.28, 4.2, ox + 2.2, 2.1, oz - 2.2);
      addFarCol('brushedSilver', 0.26, 0.28, 4.2, ox + 2.2, 2.1, oz + 2.2);
      addFarCol('brushedSilver', 0.26, 0.28, 4.2, ox - 2.2, 2.1, oz + 2.2);
      emitXieshanRoof(col, ox, 4.3, oz, 5.4, 5.4, { eaveOverhang: 1.35, ridgeHeight: 2.4, cornerLift: 0.58, detailed: false, spire: true, chimes: false });
    }
  } else if (variant === 2) {
    // Variant 2: Cascading 3-Tier Cliff-Terrace Palace Ridge
    const steps = [
      { z: 16, y: 0, w: 18, d: 10, h: 4.8 },
      { z: 0, y: 5.8, w: 22, d: 12, h: 5.6 },
      { z: -18, y: 12.2, w: 28, d: 14, h: 6.8 }
    ];
    for (const st of steps) {
      emitTerracePlinth(col, 0, st.y - 56, st.z, st.w + 6, st.d + 5, 56, { detailed: false });
      for (const sx of [-st.w * 0.44, 0, st.w * 0.44]) {
        for (const sz of [-st.d * 0.42, st.d * 0.42]) addFarCol('brushedSilver', 0.3, 0.34, st.h, sx, st.y + st.h * 0.5, st.z + sz);
      }
      emitXieshanRoof(col, 0, st.y + st.h + 0.2, st.z, st.w, st.d, { eaveOverhang: 1.9, ridgeHeight: 3.4, cornerLift: 0.82, detailed: false, spire: true, chimes: false });
    }
  } else if (variant === 3) {
    // Variant 3: Twin-Tower Song/Tang Que Gatehouse & Elevated Covered Sky-Corridor (双阙门楼与连廊)
    emitTerracePlinth(col, -16, -56, 0, 14, 16, 56, { detailed: false });
    emitTerracePlinth(col, 16, -56, 0, 14, 16, 56, { detailed: false });
    for (const sx of [-16, 16]) {
      for (const cx of [-4, 4]) {
        for (const cz of [-4, 4]) addFarCol('brushedSilver', 0.32, 0.34, 6.0, sx + cx, 3.0, cz);
      }
      emitXieshanRoof(col, sx, 6.1, 0, 10.5, 10.5, { eaveOverhang: 1.7, ridgeHeight: 2.3, cornerLift: 0.72, detailed: false, spire: false, chimes: false });
      col.addCyl('wireStructure', 3.8, 3.8, 4.2, 8, sx, 10.2, 0, 0, 0, 0, true, 0.55);
      emitXieshanRoof(col, sx, 12.2, 0, 8.6, 8.6, { eaveOverhang: 1.7, ridgeHeight: 3.1, cornerLift: 0.85, detailed: false, spire: true, chimes: false });
    }
    col.addBox('plinthSlate', 24, 1.2, 5.2, 0, 4.4, 0);
    emitStraightCorridorRoof(col, 0, 9.2, 0, 24, 6.2, { ridgeH: 1.8, rotY: Math.PI * 0.5, detailed: false });
    emitXieshanRoof(col, 0, 10.4, 0, 9.0, 6.8, { eaveOverhang: 1.4, ridgeHeight: 2.6, cornerLift: 0.65, detailed: false, spire: true, chimes: false });
  } else if (variant === 4) {
    // Variant 4: Soaring 6-Story Open-Colonnade Celestial Silver Spire (六重凌云细塔 — open filigree columns & wrap balconies!)
    emitTerracePlinth(col, 0, -56, 0, 22, 22, 56, { detailed: false });
    let y = 0;
    for (let f = 0; f < 6; f++) {
      const r = 5.6 * Math.pow(0.86, f);
      const fh = 4.5 * Math.pow(0.95, f);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        addFarCol(f === 0 ? 'brushedSilver' : 'brightSilver', 0.25, 0.27, fh, Math.cos(a) * r * 0.88, y + fh * 0.5, Math.sin(a) * r * 0.88);
      }
      if (f > 0) {
        col.addCyl('brightSilver', r + 0.8, r + 0.8, 0.22, 6, 0, y, 0, 0, Math.PI / 6, 0, true);
      }
      col.addCyl('wireStructure', r * 0.44, r * 0.46, fh * 0.9, 6, 0, y + fh * 0.45, 0, 0, Math.PI / 6, 0, true, 0.55);
      emitOctagonalRoof(col, 0, y + fh, 0, r + 2.1, { height: f === 5 ? 4.6 : 1.9, cornerLift: 0.74, dragonCaisson: false, detailed: false });
      y += fh + 1.45;
    }
  } else if (variant === 5) {
    // Variant 5: Cross-Roof Imperial Four-Courtyard Quadrangle (十字重檐四合宫)
    emitTerracePlinth(col, 0, -56, 0, 46, 46, 56, { detailed: false });
    for (const sx of [-6, 6]) {
      for (const sz of [-6, 6]) addFarCol('brushedSilver', 0.36, 0.38, 7.2, sx, 3.6, sz);
    }
    emitXieshanRoof(col, 0, 7.4, 0, 18, 12, { eaveOverhang: 2.0, ridgeHeight: 4.2, cornerLift: 0.9, detailed: false, spire: true, chimes: false, rotY: 0 });
    emitXieshanRoof(col, 0, 7.58, 0, 18, 12, { eaveOverhang: 2.0, ridgeHeight: 4.2, cornerLift: 0.9, detailed: false, spire: false, chimes: false, rotY: Math.PI * 0.5 });
    emitStraightCorridorRoof(col, 0, 5.2, 18, 36, 4.4, { ridgeH: 1.4, rotY: Math.PI * 0.5, detailed: false });
    emitStraightCorridorRoof(col, 0, 5.2, -18, 36, 4.4, { ridgeH: 1.4, rotY: Math.PI * 0.5, detailed: false });
    emitStraightCorridorRoof(col, 18, 5.2, 0, 36, 4.4, { ridgeH: 1.4, rotY: 0, detailed: false });
    emitStraightCorridorRoof(col, -18, 5.2, 0, 36, 4.4, { ridgeH: 1.4, rotY: 0, detailed: false });
  } else if (variant === 6) {
    // Variant 6: Long Winding Covered Mountain Corridor & Stepped Ridge Wall (登山曲廊连城)
    const segs = [
      { x: -24, y: 0, z: 12, ry: 0.28 },
      { x: 0, y: 3.5, z: 0, ry: -0.22 },
      { x: 24, y: 7.2, z: -10, ry: 0.25 }
    ];
    for (const s of segs) {
      emitTerracePlinth(col, s.x, s.y - 56, s.z, 26, 7.5, 56, { detailed: false });
      emitStraightCorridorRoof(col, s.x, s.y + 4.8, s.z, 26, 5.2, { ridgeH: 1.5, rotY: Math.PI * 0.5 + s.ry, detailed: false });
      emitXieshanRoof(col, s.x + 11, s.y + 5.6, s.z, 7.4, 7.4, { eaveOverhang: 1.4, ridgeHeight: 2.6, cornerLift: 0.65, detailed: false, spire: true, chimes: false });
    }
  } else if (variant === 7) {
    // Variant 7: Grand Winged Imperial Palace Complex (翼展三殿 — Central Hall + Angled 30° Flanking Wing Galleries!)
    emitTerracePlinth(col, 0, -56, 0, 32, 22, 56, { detailed: false });
    emitXieshanRoof(col, 0, 7.2, 0, 22, 13, { eaveOverhang: 2.0, ridgeHeight: 3.8, cornerLift: 0.9, detailed: false, spire: true, chimes: false });
    for (const sx of [-1, 1]) {
      const wx = sx * 22;
      const wz = 12;
      emitTerracePlinth(col, wx, -56, wz, 16, 16, 56, { detailed: false });
      for (const cx of [-4.5, 4.5]) {
        for (const cz of [-4.5, 4.5]) addFarCol('brushedSilver', 0.28, 0.3, 5.2, wx + cx, 2.6, wz + cz);
      }
      emitXieshanRoof(col, wx, 5.4, wz, 11.5, 11.5, { eaveOverhang: 1.7, ridgeHeight: 3.1, cornerLift: 0.72, detailed: false, spire: true, chimes: false, rotY: sx * 0.45 });
      emitStraightCorridorRoof(col, sx * 12, 4.9, 6, 14, 4.4, { ridgeH: 1.35, rotY: sx * 0.9, detailed: false });
    }
  } else if (variant === 8) {
    // Variant 8: Elevated Multi-Span Arched Viaduct Covered Sky-Corridor (高架拱撑复道云桥)
    for (let i = -1; i <= 1; i++) {
      const px = i * 24;
      const py = i * 2.2;
      col.addCyl('brushedSilver', 1.15, 2.15, 56, 6, px, py - 28, 0, 0, 0, 0, true);
      col.addBox('brightSilver', 3.4, 0.45, 6.2, px, py - 0.65, 0);
      for (const sx of [-1, 1]) {
        col.addBox('brushedSilver', 9.0, 0.52, 0.48, px + sx * 4.5, py - 2.6, 2.2, 0, 0, sx * 0.48);
        col.addBox('brushedSilver', 9.0, 0.52, 0.48, px + sx * 4.5, py - 2.6, -2.2, 0, 0, sx * 0.48);
      }
      col.addBox('plinthSlate', 24.5, 1.1, 5.6, px, py, 0);
      col.addBox('brightSilver', 24.5, 0.85, 0.16, px, py + 0.9, 2.65);
      col.addBox('brightSilver', 24.5, 0.85, 0.16, px, py + 0.9, -2.65);
      emitStraightCorridorRoof(col, px, py + 4.8, 0, 24.5, 6.4, { ridgeH: 1.65, rotY: Math.PI * 0.5, detailed: false });
    }
    emitOctagonalRoof(col, 0, 7.2, 0, 6.2, { height: 3.6, cornerLift: 0.72, dragonCaisson: false, detailed: false });
  } else if (variant === 9) {
    // Variant 9: Grand Three-Tier Octagonal Celestial Watch-Citadel (八角三重凌云阁)
    emitTerracePlinth(col, 0, -56, 0, 30, 30, 56, { detailed: false });
    let y = 0;
    for (let f = 0; f < 3; f++) {
      const r = 9.2 * Math.pow(0.81, f);
      const fh = 5.4 * Math.pow(0.92, f);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        addFarCol(f === 0 ? 'brushedSilver' : 'brightSilver', 0.32, 0.34, fh, Math.cos(a) * r * 0.88, y + fh * 0.5, Math.sin(a) * r * 0.88);
      }
      col.addCyl('wireStructure', r * 0.52, r * 0.54, fh * 0.92, 6, 0, y + fh * 0.46, 0, 0, Math.PI / 6, 0, true, 0.55);
      emitOctagonalRoof(col, 0, y + fh, 0, r + 2.6, { height: f === 2 ? 5.2 : 2.5, cornerLift: 0.85, dragonCaisson: false, detailed: false });
      y += fh + 2.1;
    }
  } else if (variant === 10) {
    // Variant 10: Stepped Hillside 4-Pavilion Cascade Cluster (山坡错落亭台群)
    const nodes = [
      { x: -16, y: -2.0, z: 12, r: 5.2, xieshan: true },
      { x: 14, y: 1.5, z: 10, r: 5.8, xieshan: false },
      { x: -10, y: 5.5, z: -12, r: 6.4, xieshan: false },
      { x: 16, y: 9.5, z: -14, r: 6.8, xieshan: true }
    ];
    for (const n of nodes) {
      emitTerracePlinth(col, n.x, n.y - 56, n.z, n.r * 2.5, n.r * 2.5, 56, { detailed: false });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addFarCol('brushedSilver', 0.24, 0.26, 5.2, n.x + Math.cos(a) * n.r * 0.78, n.y + 2.6, n.z + Math.sin(a) * n.r * 0.78);
      }
      col.addBox('brightSilver', n.r * 1.4, 0.24, n.r * 1.4, n.x, n.y + 5.0, n.z);
      if (n.xieshan) {
        emitXieshanRoof(col, n.x, n.y + 5.2, n.z, n.r * 1.9, n.r * 1.6, { eaveOverhang: 1.65, ridgeHeight: 3.2, cornerLift: 0.74, detailed: false, spire: true, chimes: false });
      } else {
        emitOctagonalRoof(col, n.x, n.y + 5.2, n.z, n.r + 1.8, { height: 3.4, cornerLift: 0.72, dragonCaisson: false, detailed: false });
      }
    }
    emitStraightCorridorRoof(col, 0, 5.8, 0, 26, 3.8, { ridgeH: 1.25, rotY: 0.72, detailed: false });
  } else if (variant === 11) {
    // Variant 11: Imperial Grand Gate & Double-Story Cloister Terraces (重楼山门与回廊叠院)
    emitTerracePlinth(col, 0, -56, 0, 52, 26, 56, { detailed: false });
    for (const sx of [-10, -3.5, 3.5, 10]) {
      for (const sz of [-4.5, 4.5]) addFarCol('brushedSilver', 0.34, 0.36, 8.0, sx, 4.0, sz);
    }
    emitXieshanRoof(col, 0, 8.2, 0, 26, 11, { eaveOverhang: 2.0, ridgeHeight: 3.4, cornerLift: 0.85, detailed: false, spire: false, chimes: false });
    emitXieshanRoof(col, 0, 12.6, 0, 18, 8.2, { eaveOverhang: 1.9, ridgeHeight: 4.2, cornerLift: 0.95, detailed: false, spire: true, chimes: false });
    for (const sx of [-19, 19]) {
      for (const cx of [-3.5, 3.5]) {
        for (const cz of [-5, 5]) addFarCol('brushedSilver', 0.26, 0.28, 6.0, sx + cx, 3.0, cz);
      }
      emitXieshanRoof(col, sx, 6.2, 0, 10, 14, { eaveOverhang: 1.6, ridgeHeight: 2.9, cornerLift: 0.68, detailed: false, spire: true, chimes: false });
    }
  } else if (variant === 12) {
    // Variant 12: Triple-Eave Circular Celestial Silver Rotunda (银丝祈年圆殿)
    col.addCyl('terraceStone', 19.5, 27.5, 56.0, 12, 0, -28.0, 0);
    col.addCyl('brightSilver', 20.0, 20.0, 0.28, 12, 0, 0.1, 0, 0, 0, 0, true);
    col.addCyl('terraceStone', 15.8, 16.4, 2.2, 12, 0, 1.1, 0);
    col.addCyl('brightSilver', 16.2, 16.2, 0.24, 12, 0, 2.3, 0, 0, 0, 0, true);
    col.addCyl('terraceStone', 12.6, 13.0, 2.0, 12, 0, 3.2, 0);
    let y = 4.2;
    for (let f = 0; f < 3; f++) {
      const r = 10.6 * Math.pow(0.76, f);
      const fh = f === 0 ? 5.6 : 4.2;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        addFarCol(f === 0 ? 'brushedSilver' : 'brightSilver', 0.28, 0.30, fh, Math.cos(a) * r, y + fh * 0.5, Math.sin(a) * r);
      }
      col.addCyl('wireStructure', r * 0.72, r * 0.74, fh * 0.9, 10, 0, y + fh * 0.45, 0, 0, 0, 0, true, 0.55);
      emitOctagonalRoof(col, 0, y + fh, 0, r + 3.0, { height: f === 2 ? 6.2 : 2.6, cornerLift: 0.62, dragonCaisson: false, detailed: false });
      y += fh + 1.9;
    }
  } else if (variant === 13) {
    // Variant 13: Mountain Gorge Twin-Cliff Bridge-Gate Complex (云涧飞桥重楼)
    for (const sx of [-22, 22]) {
      emitTerracePlinth(col, sx, -56, 0, 18, 22, 56, { detailed: false });
      for (const cx of [-5.5, 5.5]) {
        for (const cz of [-6.5, 6.5]) addFarCol('brushedSilver', 0.32, 0.34, 6.4, sx + cx, 3.2, cz);
      }
      emitXieshanRoof(col, sx, 6.6, 0, 14, 16, { eaveOverhang: 1.8, ridgeHeight: 3.4, cornerLift: 0.8, detailed: false, spire: true, chimes: false });
    }
    for (let i = -1; i <= 1; i++) {
      const bx = i * 9.5;
      const by = (i === 0 ? 2.4 : 0.8);
      col.addBox('plinthSlate', 10.2, 1.1, 5.4, bx, by, 0);
      emitStraightCorridorRoof(col, bx, by + 4.8, 0, 10.4, 6.2, { ridgeH: 1.6, rotY: Math.PI * 0.5, detailed: false });
    }
    emitXieshanRoof(col, 0, 8.2, 0, 8.2, 7.2, { eaveOverhang: 1.4, ridgeHeight: 2.8, cornerLift: 0.68, detailed: false, spire: true, chimes: false });
  } else if (variant === 14) {
    // Variant 14: Crescent Hillside Winding Cloister & Twin Corner Watchtowers (半月盘山角楼群)
    emitTerracePlinth(col, 0, -56, -6, 34, 18, 56, { detailed: false });
    emitTerracePlinth(col, -20, -56, 10, 16, 16, 54, { detailed: false });
    emitTerracePlinth(col, 20, -56, 10, 16, 16, 54, { detailed: false });
    for (const sx of [-7, 0, 7]) {
      for (const sz of [-11, -1]) addFarCol('brushedSilver', 0.3, 0.32, 6.4, sx, 3.2, sz);
    }
    emitXieshanRoof(col, 0, 6.6, -6, 20, 12, { eaveOverhang: 1.9, ridgeHeight: 3.6, cornerLift: 0.85, detailed: false, spire: true, chimes: false });
    emitXieshanRoof(col, 0, 6.78, -6, 14, 16, { eaveOverhang: 1.7, ridgeHeight: 3.2, cornerLift: 0.78, detailed: false, spire: false, chimes: false });
    for (const sx of [-1, 1]) {
      for (const cx of [-4, 4]) {
        for (const cz of [6, 14]) addFarCol('brushedSilver', 0.28, 0.3, 5.2, sx * 20 + cx, 0.6, cz);
      }
      emitXieshanRoof(col, sx * 20, 3.4, 10, 10.5, 10.5, { eaveOverhang: 1.5, ridgeHeight: 2.8, cornerLift: 0.7, detailed: false, spire: true, chimes: false });
      emitStraightCorridorRoof(col, sx * 12, 4.2, 3, 15, 4.2, { ridgeH: 1.35, rotY: sx * 0.75, detailed: false });
    }
  } else if (variant === 15) {
    // Variant 15: Soaring Twin-Bridge Cloud-Arch Gatehouse (飞虹双桥云门)
    emitTerracePlinth(col, 0, -56, 0, 22, 22, 56, { detailed: false });
    for (let f = 0; f < 2; f++) {
      const r = 7.4 * Math.pow(0.78, f);
      const fh = f === 0 ? 5.6 : 4.4;
      const y0 = f === 0 ? 0 : 7.4;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        addFarCol(f === 0 ? 'brushedSilver' : 'brightSilver', 0.26, 0.28, fh, Math.cos(a) * r, y0 + fh * 0.5, Math.sin(a) * r);
      }
      emitOctagonalRoof(col, 0, y0 + fh, 0, r + 2.5, { height: f === 1 ? 4.8 : 2.3, cornerLift: 0.78, dragonCaisson: false, detailed: false });
    }
    for (const sx of [-1, 1]) {
      col.addCyl('brushedSilver', 1.0, 1.85, 56, 6, sx * 26, -28, 0, 0, 0, 0, true);
      col.addBox('brushedSilver', 8.0, 0.48, 0.45, sx * 22, -1.8, 2.0, 0, 0, -sx * 0.48);
      col.addBox('brushedSilver', 8.0, 0.48, 0.45, sx * 22, -1.8, -2.0, 0, 0, -sx * 0.48);
      col.addBox('plinthSlate', 22, 1.1, 5.2, sx * 18, 0.8, 0);
      col.addBox('brightSilver', 22, 0.8, 0.15, sx * 18, 1.65, 2.45);
      col.addBox('brightSilver', 22, 0.8, 0.15, sx * 18, 1.65, -2.45);
      emitStraightCorridorRoof(col, sx * 18, 5.4, 0, 22, 6.0, { ridgeH: 1.55, rotY: Math.PI * 0.5, detailed: false });
    }
  } else if (variant === 16) {
    // Variant 16: Stepped Five-Tier Cascading Hillside Hall (五叠飞檐山殿)
    const cascade = [
      { z: 22, y: -3.5, w: 14, d: 8.5, h: 4.4 },
      { z: 11, y: 0.8, w: 18, d: 9.5, h: 4.8 },
      { z: 0, y: 5.2, w: 22, d: 10.5, h: 5.4 },
      { z: -11, y: 9.8, w: 24, d: 11.5, h: 5.8 },
      { z: -22, y: 14.6, w: 28, d: 13.0, h: 6.4 }
    ];
    for (const st of cascade) {
      emitTerracePlinth(col, 0, st.y - 56, st.z, st.w + 5, st.d + 4, 56, { detailed: false });
      for (const sx of [-st.w * 0.42, 0, st.w * 0.42]) {
        for (const sz of [-st.d * 0.4, st.d * 0.4]) addFarCol('brushedSilver', 0.26, 0.28, st.h, sx, st.y + st.h * 0.5, st.z + sz);
      }
      emitXieshanRoof(col, 0, st.y + st.h + 0.15, st.z, st.w, st.d, { eaveOverhang: 1.85, ridgeHeight: 3.1, cornerLift: 0.78, detailed: false, spire: true, chimes: false });
    }
  } else {
    // Variant 17: Grand Circular Mirror-Pool Cloister & Spire Sanctuary (玉池环廊圆苑)
    col.addCyl('terraceStone', 23.5, 30.5, 56.0, 12, 0, -28.0, 0);
    col.addCyl('brightSilver', 24.0, 24.0, 0.3, 12, 0, 0.12, 0, 0, 0, 0, true);
    col.addCyl('mirrorChrome', 16.2, 16.2, 0.12, 16, 0, 0.16, 0);
    col.addCyl('brightSilver', 8.6, 8.8, 0.28, 12, 0, 0.24, 0, 0, 0, 0, true);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const gx = Math.cos(a) * 19.0;
      const gz = Math.sin(a) * 19.0;
      addFarCol('brushedSilver', 0.24, 0.26, 4.6, Math.cos(a) * 17.4, 2.3, Math.sin(a) * 17.4);
      addFarCol('brushedSilver', 0.24, 0.26, 4.6, Math.cos(a) * 20.6, 2.3, Math.sin(a) * 20.6);
      emitStraightCorridorRoof(col, gx, 4.6, gz, 14.5, 4.0, { ridgeH: 1.3, rotY: -a, detailed: false });
      if (i % 2 === 0) {
        emitXieshanRoof(col, Math.cos(a) * 19.0, 5.8, Math.sin(a) * 19.0, 7.6, 7.6, { eaveOverhang: 1.4, ridgeHeight: 2.6, cornerLift: 0.65, detailed: false, spire: true, chimes: false });
      }
    }
    let y = 0;
    for (let f = 0; f < 3; f++) {
      const r = 6.2 * Math.pow(0.8, f);
      const fh = 4.8 * Math.pow(0.92, f);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        addFarCol(f === 0 ? 'brushedSilver' : 'brightSilver', 0.22, 0.24, fh, Math.cos(a) * r, y + fh * 0.5, Math.sin(a) * r);
      }
      emitOctagonalRoof(col, 0, y + fh, 0, r + 2.2, { height: f === 2 ? 4.8 : 2.1, cornerLift: 0.72, dragonCaisson: false, detailed: false });
      y += fh + 1.7;
    }
  }

  return col.compile();
}

/**
 * 12. Continuous Elevated Mountain Viaduct & Ridge Wall Segment (盘山高架云廊与城墙)
 * Instanced along sweeping concentric rings & radial avenues across the outer city so
 * distant palace compounds weave together into a single continuous imperial metropolis!
 */
export function buildMountainViaductSegment({ length = 42.0, width = 5.4 } = {}) {
  const col = new GeometryCollector();
  col.addBox('terraceStone', width, 56.0, length, 0, -28.0, 0, 0, 0, 0, 0.16);
  col.addBox('brightSilver', width + 0.7, 0.28, length + 0.2, 0, -0.14, 0);
  for (let z = -length * 0.42; z <= length * 0.42; z += 8.4) {
    for (const sx of [-1, 1]) {
      col.addCyl('brushedSilver', 0.24, 0.26, 4.4, 5, sx * (width * 0.44), 2.2, z, 0, 0, 0, true);
      col.addBox('brightSilver', 0.3, 52.0, 0.42, sx * (width * 0.5 + 0.08), -26.2, z);
    }
  }
  emitStraightCorridorRoof(col, 0, 4.5, 0, length + 0.4, width + 1.8, { ridgeH: 1.45, rotY: 0, detailed: false });
  emitXieshanRoof(col, 0, 5.8, 0, width + 1.6, 7.2, {
    eaveOverhang: 1.35,
    ridgeHeight: 2.35,
    cornerLift: 0.58,
    detailed: false,
    spire: true,
    chimes: false
  });
  return col.compile();
}

/**
 * 13. Double-Story Winged Silver Cliff Pavilion (重檐飞翼阁 — faithful to ref2.jpg & palace_sohu.jpg!).
 * Solid fluted ground colonnade + lower flared waist eave + slatted 2nd-story wrap balcony +
 * tall hollow wire-mesh upper columns + soaring upturned twin-tier Xieshan roof!
 */
export function buildDoubleStoryWingedPavilion({
  width = 8.8,
  depth = 8.8,
  lowerColH = 4.9,
  upperColH = 4.7,
  plinthH = 1.6,
  sculpture = 'none',
  detailed = true
} = {}) {
  const col = new GeometryCollector();
  emitTerracePlinth(col, 0, -plinthH, 0, width + 2.8, depth + 2.8, plinthH, { detailed, deckLift: detailed ? 0.055 : 0.0 });

  const hx = width * 0.5;
  const hz = depth * 0.5;
  const corners = [
    [-hx, -hz, Math.PI * 0.25],
    [hx, -hz, Math.PI * 0.75],
    [hx, hz, -Math.PI * 0.75],
    [-hx, hz, -Math.PI * 0.25]
  ];

  // Ground story: solid fluted load-bearing columns + Dougong + floral beam friezes
  for (const [cx, cz, diagAngle] of corners) {
    emitFlutedColumn(col, cx, 0, cz, lowerColH, 0.30, { detailed });
    emitDougong(col, cx, lowerColH, cz, diagAngle - Math.PI * 0.25, 1.0, { corner: true, detailed });
  }
  const b1Y = lowerColH - 0.22;
  col.addBox('brushedSilver', width, 0.36, 0.26, 0, b1Y, hz);
  col.addBox('brushedSilver', width, 0.36, 0.26, 0, b1Y, -hz);
  col.addBox('brushedSilver', 0.26, 0.36, depth, hx, b1Y, 0);
  col.addBox('brushedSilver', 0.26, 0.36, depth, -hx, b1Y, 0);
  if (detailed) {
    col.addPlane('beamFriezeMat', width - 0.7, 0.68, 0, b1Y - 0.54, hz, 0, 0, 0);
    col.addPlane('beamFriezeMat', width - 0.7, 0.68, 0, b1Y - 0.54, -hz, 0, Math.PI, 0);
    col.addPlane('beamFriezeMat', depth - 0.7, 0.68, hx, b1Y - 0.54, 0, 0, Math.PI * 0.5, 0);
    col.addPlane('beamFriezeMat', depth - 0.7, 0.68, -hx, b1Y - 0.54, 0, 0, -Math.PI * 0.5, 0);
  }

  // Ground balustrade leaving 4 wide cardinal entries
  const rx = hx + 1.25;
  const rz = hz + 1.25;
  const gap = 2.0;
  for (const sz of [-1, 1]) {
    emitLodAwareBalustrade(col, -rx, 0, sz * rz, -gap, 0, sz * rz, 1.05, detailed, { style: 'slatted', simplePosts: !detailed });
    emitLodAwareBalustrade(col, gap, 0, sz * rz, rx, 0, sz * rz, 1.05, detailed, { style: 'slatted', simplePosts: !detailed });
  }
  for (const sx of [-1, 1]) {
    emitLodAwareBalustrade(col, sx * rx, 0, -rz, sx * rx, 0, -gap, 1.05, detailed, { style: 'slatted', simplePosts: !detailed });
    emitLodAwareBalustrade(col, sx * rx, 0, gap, sx * rx, 0, rz, 1.05, detailed, { style: 'slatted', simplePosts: !detailed });
  }

  // Lower sweeping waist eave (重檐下檐)
  emitXieshanRoof(col, 0, lowerColH + 0.68, 0, width + 0.9, depth + 0.9, {
    eaveOverhang: 2.05,
    ridgeHeight: 2.35,
    cornerLift: 0.76,
    tileSpacing: 0.48,
    detailed,
    spire: false,
    chimes: detailed
  });

  // Second story (二层飞翼阁): recessed deck + slatted balcony rails + tall hollow wire-mesh columns (ref2.jpg!)
  const y2 = lowerColH + 2.38;
  const uw = width * 0.74;
  const ud = depth * 0.74;
  const uhx = uw * 0.5;
  const uhz = ud * 0.5;
  col.addBox('terraceStone', uw + 2.4, 0.28, ud + 2.4, 0, y2 - 0.14, 0, 0, 0, 0, 0.28);
  col.addBox('brightSilver', uw + 2.7, 0.16, ud + 2.7, 0, y2 - 0.32, 0);
  const br2x = uhx + 1.1;
  const br2z = uhz + 1.1;
  emitBalustradeRun(col, -br2x, y2, br2z, br2x, y2, br2z, 1.04, { style: 'slatted', simplePosts: !detailed });
  emitBalustradeRun(col, -br2x, y2, -br2z, br2x, y2, -br2z, 1.04, { style: 'slatted', simplePosts: !detailed });
  emitBalustradeRun(col, br2x, y2, -br2z, br2x, y2, br2z, 1.04, { style: 'slatted', simplePosts: !detailed });
  emitBalustradeRun(col, -br2x, y2, -br2z, -br2x, y2, br2z, 1.04, { style: 'slatted', simplePosts: !detailed });

  for (const [cx, cz, diagAngle] of [
    [-uhx, -uhz, Math.PI * 0.25],
    [uhx, -uhz, Math.PI * 0.75],
    [uhx, uhz, -Math.PI * 0.75],
    [-uhx, uhz, -Math.PI * 0.25]
  ]) {
    emitMeshColumn(col, cx, y2, cz, upperColH, 0.26, detailed);
    emitDougong(col, cx, y2 + upperColH, cz, diagAngle - Math.PI * 0.25, 0.96, { corner: true, detailed });
  }
  const b2Y = y2 + upperColH - 0.2;
  col.addBox('brushedSilver', uw, 0.34, 0.24, 0, b2Y, uhz);
  col.addBox('brushedSilver', uw, 0.34, 0.24, 0, b2Y, -uhz);
  col.addBox('brushedSilver', 0.24, 0.34, ud, uhx, b2Y, 0);
  col.addBox('brushedSilver', 0.24, 0.34, ud, -uhx, b2Y, 0);
  if (detailed) {
    col.addPlane('beamFriezeMat', uw - 0.6, 0.62, 0, b2Y - 0.5, uhz, 0, 0, 0);
    col.addPlane('beamFriezeMat', uw - 0.6, 0.62, 0, b2Y - 0.5, -uhz, 0, Math.PI, 0);
    col.addPlane('beamFriezeMat', ud - 0.6, 0.62, uhx, b2Y - 0.5, 0, 0, Math.PI * 0.5, 0);
    col.addPlane('beamFriezeMat', ud - 0.6, 0.62, -uhx, b2Y - 0.5, 0, 0, -Math.PI * 0.5, 0);
    emitEaveValance(col, 0, b2Y - 0.80, uhz, uw - 0.9, 0.36, 0);
    emitEaveValance(col, 0, b2Y - 0.80, -uhz, uw - 0.9, 0.36, Math.PI);
    emitEaveValance(col, uhx, b2Y - 0.80, 0, ud - 0.9, 0.36, Math.PI * 0.5);
    emitEaveValance(col, -uhx, b2Y - 0.80, 0, ud - 0.9, 0.36, -Math.PI * 0.5);
    emitChuihuaPendant(col, -uhx + 0.7, b2Y - 0.14, uhz + 0.28, 1.15, 0.78);
    emitChuihuaPendant(col, uhx - 0.7, b2Y - 0.14, uhz + 0.28, 1.15, 0.78);
    emitPalaceLantern(col, 0, lowerColH - 1.45, 0, 0.88);
    emitPalaceLantern(col, 0, y2 + upperColH - 1.4, 0, 0.86);
  }

  // Soaring Crown Xieshan Roof + prominent silhouette corner & eave champagne-brass wind-chime bells (concept_user_20261219.png!)
  emitXieshanRoof(col, 0, y2 + upperColH + 0.68, 0, uw + 0.8, ud + 0.8, {
    eaveOverhang: 2.15,
    ridgeHeight: 4.1,
    cornerLift: 0.96,
    tileSpacing: 0.45,
    detailed,
    spire: true,
    chimes: detailed
  });
  if (detailed) {
    // Graceful silhouetted hanging wind-chime bells on slender rods beneath sweeping lower & upper eaves!
    const lowEaveX = (width + 0.9) * 0.5 + 1.85;
    const lowEaveZ = (depth + 0.9) * 0.5 + 1.85;
    const hiEaveX = (uw + 0.8) * 0.5 + 1.95;
    const hiEaveZ = (ud + 0.8) * 0.5 + 1.95;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        // Lower eave corner bell (0.95m slender rod -> crisp sky silhouette)
        const ly = lowerColH + 0.92;
        col.addCyl('brightSilver', 0.012, 0.012, 0.95, 5, sx * lowEaveX, ly - 0.475, sz * lowEaveZ);
        emitWindChime(col, sx * lowEaveX, ly - 0.95, sz * lowEaveZ, 1.38);
        // Upper eave corner bell (1.15m slender rod)
        const uy = y2 + upperColH + 1.05;
        col.addCyl('brightSilver', 0.012, 0.012, 1.15, 5, sx * hiEaveX, uy - 0.575, sz * hiEaveZ);
        emitWindChime(col, sx * hiEaveX, uy - 1.15, sz * hiEaveZ, 1.32);
      }
      // Mid-side lower eave hanging bell (matches the 2-3 rhythmic dangling bells along left & right eaves in concept_user_20261219.png!)
      col.addCyl('brightSilver', 0.011, 0.011, 0.78, 5, sx * lowEaveX, lowerColH + 0.65 - 0.39, 0);
      emitWindChime(col, sx * lowEaveX, lowerColH + 0.65 - 0.78, 0, 1.24);
    }
  }

  if (sculpture === 'lotus') {
    emitSilverLotusSculpture(col, 0, 0, 0, 1.18);
  } else if (sculpture === 'armillary') {
    emitArmillarySculpture(col, 0, 0, 0, 1.0);
  }

  return col.compile();
}

/**
 * 14. Walkable Double-Eave Circular Silver Rotunda (可步入重檐银丝祈年圆殿).
 * Breaks square/octagonal pavilion repetition with a grand 12-column circular silhouette,
 * open 4-way axial entry portals, hollow wire-mesh upper clerestory drum & lotus dais!
 */
export function buildWalkableSilverRotunda({ radius = 8.0, lowerColH = 5.8, upperColH = 4.4, detailed = true } = {}) {
  const col = new GeometryCollector();
  const sides = 12;

  // 2-tier circular stepped imperial plinth (+0.055m threshold step -> ZERO z-fighting!)
  const pSeg = detailed ? 24 : 12;
  col.addCyl('plinthSlate', radius + 2.8, radius + 3.2, 0.42, pSeg, 0, -1.75, 0);
  col.addCyl('darkPewter', radius + 2.3, radius + 2.5, 1.15, pSeg, 0, -0.98, 0);
  col.addCyl('brightSilver', radius + 2.5, radius + 2.5, 0.18, pSeg, 0, -0.26, 0);
  col.addCyl('terraceStone', radius + 2.1, radius + 2.1, 0.24, pSeg, 0, -0.065, 0);

  // 12 solid fluted load-bearing perimeter columns + Dougong + circular architrave + 4 open axial entries
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / 12;
    const aNext = ((i + 1) / sides) * Math.PI * 2 + Math.PI / 12;
    const cx = Math.cos(a) * radius;
    const cz = Math.sin(a) * radius;
    const nx = Math.cos(aNext) * radius;
    const nz = Math.sin(aNext) * radius;

    emitFlutedColumn(col, cx, 0, cz, lowerColH, 0.28, { detailed });
    emitDougong(col, cx, lowerColH, cz, -a, 0.96, { corner: false, detailed });

    const sideLen = Math.hypot(nx - cx, nz - cz);
    const yaw = Math.atan2(nx - cx, nz - cz);
    col.addBox('brushedSilver', 0.28, 0.4, sideLen, (cx + nx) * 0.5, lowerColH - 0.24, (cz + nz) * 0.5, 0, yaw, 0);
    if (detailed) {
      col.addPlane(
        'portalArchMat',
        sideLen - 0.5,
        1.1,
        (cx + nx) * 0.5,
        lowerColH - 0.96,
        (cz + nz) * 0.5,
        0,
        yaw + Math.PI * 0.5,
        0
      );
    }

    // Leave 4 cardinal bays open (i = 2, 5, 8, 11) so visitors walk right through the rotunda!
    if (i % 3 !== 2) {
      const rr = radius + 1.55;
      emitLodAwareBalustrade(col, Math.cos(a) * rr, 0, Math.sin(a) * rr, Math.cos(aNext) * rr, 0, Math.sin(aNext) * rr, 1.05, detailed, {
        style: 'slatted',
        maxBay: 2.2,
        simplePosts: !detailed
      });
    }
  }

  // Lower circular skirt eave roof (12-bay visual halo via octagonal wide eave + circular wire ring!)
  emitOctagonalRoof(col, 0, lowerColH + 0.78, 0, radius + 2.85, {
    height: 2.65,
    cornerLift: 0.72,
    dragonCaisson: false,
    detailed
  });

  // Upper Clerestory Circular Drum (二层镂空银丝圆阁): open spoked ring deck + translucent wire ceiling + 12 hollow mesh columns!
  const y2 = lowerColH + 2.65;
  const r2 = radius * 0.66;
  const br = r2 + 1.35;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / 12;
    const aNext = ((i + 1) / sides) * Math.PI * 2 + Math.PI / 12;
    emitMeshColumn(col, Math.cos(a) * r2, y2, Math.sin(a) * r2, upperColH, 0.23, detailed);
    emitDougong(col, Math.cos(a) * r2, y2 + upperColH, Math.sin(a) * r2, -a, 0.85, { detailed: false });
    const p0x = Math.cos(a) * br;
    const p0z = Math.sin(a) * br;
    const p1x = Math.cos(aNext) * br;
    const p1z = Math.sin(aNext) * br;
    const sideL = Math.hypot(p1x - p0x, p1z - p0z);
    const yaw = Math.atan2(p1x - p0x, p1z - p0z);
    // Open circular balcony rim beam + radial ceiling spokes (eliminates flat grey ceiling slab in nw_rotunda!)
    col.addBox('brightSilver', 0.55, 0.24, sideL + 0.16, (p0x + p1x) * 0.5, y2 - 0.14, (p0z + p1z) * 0.5, 0, yaw, 0);
    if (detailed) {
      col.addBox('brushedSilver', 0.20, 0.20, br, Math.cos(a) * br * 0.5, y2 - 0.16, Math.sin(a) * br * 0.5, 0, Math.atan2(p0x, p0z), 0);
    }
    emitLodAwareBalustrade(col, p0x, y2, p0z, p1x, y2, p1z, 0.96, detailed, {
      style: 'slatted',
      maxBay: 2.0,
      endPosts: false,
      simplePosts: true
    });
  }
  // Translucent openwork inner circular soffit ring so visitors see straight up into the upper silver dome!
  if (detailed) {
    col.addCyl('wireEaveSoffit', br - 0.1, br - 0.1, 0.06, 16, 0, y2 - 0.04, 0, 0, 0, 0, false, 0.65);
  }
  // Translucent inner circular wire-mesh lantern drum (gives ethereal backlit depth!)
  col.addCyl('wireStructure', r2 * 0.76, r2 * 0.78, upperColH * 0.88, 12, 0, y2 + upperColH * 0.44, 0, 0, 0, 0, true, 0.65);

  // Soaring Crown Silver-Wire Roof & Spire
  emitOctagonalRoof(col, 0, y2 + upperColH + 0.72, 0, r2 + 2.65, {
    height: 5.9,
    cornerLift: 0.98,
    dragonCaisson: false,
    detailed
  });

  // Interior Medallion (lifted flush above +0.055m rotunda floor!), Sculpted Silver Lotus & Grounded Hanging Imperial Lanterns!
  if (detailed) {
    emitFloorMedallion(col, 0, 0.058, 0, 3.8);
    emitSilverLotusSculpture(col, 0, 0.055, 0, 1.45);
    const lanternY = lowerColH - 1.5;
    const rodTopY = y2 - 0.16;
    const rodLen = Math.max(0.4, rodTopY - (lanternY + 0.46));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const lx = Math.cos(a) * (radius * 0.56);
      const lz = Math.sin(a) * (radius * 0.56);
      emitPalaceLantern(col, lx, lanternY, lz, 0.82);
      col.addCyl('brightSilver', 0.024, 0.024, rodLen, 6, lx, lanternY + 0.46 + rodLen * 0.5, lz);
    }
  }

  return col.compile();
}

/**
 * 15. Lakeside Gable Gallery Break-Pavilion / Resting Alcove (临水歇山廊亭 — inspired by palace_sohu.jpg!).
 * Punctuates long corridors and open plaza flanks with curved seating ledges (美人靠),
 * hanging palace lantern, slatted rails, and upturned Xieshan silver-wire roof!
 */
export function buildLakesideGableAlcove({ width = 6.4, depth = 6.4, colH = 4.6, detailed = true } = {}) {
  const col = new GeometryCollector();
  const hx = width * 0.5;
  const hz = depth * 0.5;

  col.addBox('terraceStone', width + 1.4, 0.28, depth + 1.4, 0, -0.085, 0, 0, 0, 0, 0.28);
  col.addBox('brightSilver', width + 1.7, 0.16, depth + 1.7, 0, -0.26, 0);
  col.addBox('plinthSlate', width + 1.5, 0.7, depth + 1.5, 0, -0.68, 0);

  for (const [cx, cz, diagAngle] of [
    [-hx, -hz, Math.PI * 0.25],
    [hx, -hz, Math.PI * 0.75],
    [hx, hz, -Math.PI * 0.75],
    [-hx, hz, -Math.PI * 0.25]
  ]) {
    emitFlutedColumn(col, cx, 0, cz, colH, 0.24, { detailed });
    emitDougong(col, cx, colH, cz, diagAngle - Math.PI * 0.25, 0.84, { corner: true, detailed });
  }

  const by = colH - 0.2;
  col.addBox('brushedSilver', width, 0.3, 0.22, 0, by, hz);
  col.addBox('brushedSilver', width, 0.3, 0.22, 0, by, -hz);
  col.addBox('brushedSilver', 0.22, 0.3, depth, hx, by, 0);
  col.addBox('brushedSilver', 0.22, 0.3, depth, -hx, by, 0);

  if (detailed) {
    col.addPlane('beamFriezeMat', width - 0.6, 0.58, 0, by - 0.46, hz, 0, 0, 0);
    col.addPlane('beamFriezeMat', width - 0.6, 0.58, 0, by - 0.46, -hz, 0, Math.PI, 0);
    col.addPlane('beamFriezeMat', depth - 0.6, 0.58, hx, by - 0.46, 0, 0, Math.PI * 0.5, 0);
    col.addPlane('beamFriezeMat', depth - 0.6, 0.58, -hx, by - 0.46, 0, 0, -Math.PI * 0.5, 0);
    emitPalaceLantern(col, 0, colH - 1.35, 0, 0.82);
  }

  // Built-in traditional Meirenkao resting benches (美人靠) on East & West sides while keeping N/S walkable!
  for (const sx of [-1, 1]) {
    emitLodAwareBalustrade(col, sx * (hx + 0.28), 0, -hz + 0.35, sx * (hx + 0.28), 0, hz - 0.35, 0.98, detailed, { style: 'slatted', simplePosts: !detailed });
    // Sculpted silver seating bench cantilevered inward
    col.addBox('brightSilver', 0.54, 0.08, depth - 1.2, sx * (hx - 0.05), 0.48, 0);
    col.addBox('brushedSilver', 0.36, 0.46, 0.14, sx * (hx - 0.05), 0.23, -hz * 0.55);
    col.addBox('brushedSilver', 0.36, 0.46, 0.14, sx * (hx - 0.05), 0.23, hz * 0.55);
  }

  emitXieshanRoof(col, 0, colH + 0.62, 0, width + 0.7, depth + 0.7, {
    eaveOverhang: 1.75,
    ridgeHeight: 3.1,
    cornerLift: 0.74,
    tileSpacing: 0.46,
    detailed,
    spire: true,
    chimes: detailed
  });

  return col.compile();
}
