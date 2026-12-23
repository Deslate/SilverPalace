import * as THREE from 'three';

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();

/**
 * Solid satin-anodized fluted load-bearing column with molded base & lotus-petal capital
 * (faithful to ref8.png, ref14.jpg, ref15.jpg).
 */
export function emitFlutedColumn(col, x, y, z, height = 5.2, radius = 0.28, { detailed = true } = {}) {
  // c71 Lean LOD1/MidRing Column (>36m / 120-420m): 3 clean 5-sided cylinders (30 tris vs 102 tris, -71%!)
  // Preserves exact stepped drum base, tapered silver shaft & flared lotus capital silhouette!
  if (!detailed) {
    col.addCyl('plinthSlate', radius * 1.44, radius * 1.60, 0.36, 5, x, y + 0.18, z, 0, 0, 0, true);
    const shaftH = Math.max(0.8, height - 0.72);
    col.addCyl('brushedSilver', radius * 0.96, radius * 1.02, shaftH, 5, x, y + 0.36 + shaftH * 0.5, z, 0, 0, 0, true);
    col.addCyl('brightSilver', radius * 1.64, radius * 1.04, 0.36, 5, x, y + height - 0.18, z, 0, 0, 0, true);
    return;
  }

  const seg = 10;
  // Grounded 3-tier Chinese Architectural Drum Plinth (方形素覆盆鼓镜柱础 — adds heavy masonry weight & GTAO grounding!)
  col.addBox('plinthSlate', radius * 3.35, 0.09, radius * 3.35, x, y + 0.045, z);
  col.addBox('darkPewter', radius * 3.10, 0.035, radius * 3.10, x, y + 0.105, z);
  col.addCyl('plinthSlate', radius * 1.44, radius * 1.58, 0.16, seg, x, y + 0.20, z, 0, 0, 0, true);
  col.addCyl('darkPewter', radius * 1.42, radius * 1.42, 0.025, seg, x, y + 0.29, z, 0, 0, 0, true);
  col.addCyl('brightSilver', radius * 1.18, radius * 1.36, 0.14, seg, x, y + 0.37, z, 0, 0, 0, true);

  // Main solid satin brushed silver shaft (openEnded: top/bottom caps are 100% buried inside plinth & collar -> ZERO visual diff!)
  const shaftH = Math.max(0.8, height - 1.15);
  col.addCyl('brushedSilver', radius * 0.96, radius * 1.02, shaftH, seg, x, y + 0.43 + shaftH * 0.5, z, 0, 0, 0, true);

  const neckY = y + height - 0.72;
  // Bolted structural metal flange collar below fluted neck (exact ref15.jpg detail!)
  col.addCyl('brushedSilver', radius * 1.24, radius * 1.24, 0.22, seg, x, neckY - 0.34, z, 0, 0, 0, true);
  col.addCyl('darkPewter', radius * 1.27, radius * 1.27, 0.04, seg, x, neckY - 0.22, z, 0, 0, 0, true);
  col.addCyl('darkPewter', radius * 1.27, radius * 1.27, 0.04, seg, x, neckY - 0.45, z, 0, 0, 0, true);
  // Upper collar band + SOLID core cylinder + vertical fluted ribs (faithful to ref14 / ref15)
  col.addCyl('brightSilver', radius * 1.18, radius * 1.18, 0.12, seg, x, neckY, z, 0, 0, 0, true);
  col.addCyl('darkPewter', radius * 0.96, radius * 0.96, 0.48, seg, x, neckY + 0.28, z, 0, 0, 0, true);
  const fluteCount = 8;
  for (let i = 0; i < fluteCount; i++) {
    const a = (i / fluteCount) * Math.PI * 2;
    col.addCyl(
      'brushedSilver',
      radius * 0.11,
      radius * 0.11,
      0.46,
      4,
      x + Math.cos(a) * radius * 0.98,
      neckY + 0.28,
      z + Math.sin(a) * radius * 0.98,
      0,
      -a,
      0,
      true
    );
  }

  // Smooth turned satin-aluminum lotus capital bowl + delicate ref14.jpg sculpted lotus-petal relief ribs & bright collar trim!
  col.addCyl('brushedSilver', radius * 1.42, radius * 1.10, 0.14, seg, x, y + height - 0.24, z, 0, 0, 0, true);
  col.addCyl('brightSilver', radius * 1.64, radius * 1.42, 0.14, seg, x, y + height - 0.11, z, 0, 0, 0, true);
  col.addCyl('brightSilver', radius * 1.14, radius * 1.14, 0.032, seg, x, y + height - 0.30, z, 0, 0, 0, true);
  col.addCyl('brightSilver', radius * 1.44, radius * 1.44, 0.026, seg, x, y + height - 0.17, z, 0, 0, 0, true);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pr = radius * 1.46;
    col.addCyl(
      'brightSilver',
      0.013,
      0.010,
      0.24,
      3,
      x + Math.cos(a) * pr,
      y + height - 0.17,
      z + Math.sin(a) * pr,
      Math.sin(a) * 0.58,
      0,
      -Math.cos(a) * 0.58,
      true
    );
  }
  col.addCyl('brushedSilver', radius * 1.67, radius * 1.64, 0.05, seg, x, y + height - 0.025, z, 0, 0, 0, true);
  col.addCyl('darkPewter', radius * 1.68, radius * 1.68, 0.035, seg, x, y + height - 0.002, z, 0, 0, 0, true);
}

/**
 * Upper-story column transitioning from solid fluted pedestal to hollow wire-mesh cylinder
 * (faithful to ref2.jpg, ref12.jpg, ref13.jpg).
 */
export function emitMeshColumn(col, x, y, z, height = 4.4, radius = 0.25, detailed = true) {
  const solidH = Math.min(1.35, height * 0.34);
  if (!detailed) {
    col.addCyl('brushedSilver', radius * 1.06, radius * 1.12, solidH + 0.22, 5, x, y + (solidH + 0.22) * 0.5, z, 0, 0, 0, true);
    const meshY0 = y + 0.22 + solidH;
    const meshH = Math.max(0.6, height - (0.26 + solidH));
    col.addCyl('wireStructure', radius * 0.98, radius * 0.98, meshH, 5, x, meshY0 + meshH * 0.5, z, 0, 0, 0, true, 0.55);
    return;
  }
  const seg = 10;
  col.addCyl('plinthSlate', radius * 1.38, radius * 1.48, 0.18, seg, x, y + 0.09, z, 0, 0, 0, true);
  col.addCyl('brushedSilver', radius * 1.04, radius * 1.06, solidH, seg, x, y + 0.18 + solidH * 0.5, z, 0, 0, 0, true);
  col.addCyl('brightSilver', radius * 1.24, radius * 1.24, 0.1, seg, x, y + 0.18 + solidH, z, 0, 0, 0, true);

  // Hollow cylindrical wire-mesh upper shaft
  const meshY0 = y + 0.22 + solidH;
  const meshH = Math.max(0.6, height - (0.26 + solidH));
  col.addCyl('wireStructure', radius * 0.98, radius * 0.98, meshH, seg, x, meshY0 + meshH * 0.5, z, 0, 0, 0, true, 0.55);

  // Crisp bright silver structural hoop rings & 4 vertical slender ribs
  const rings = Math.max(2, Math.round(meshH / 1.05));
  for (let i = 0; i <= rings; i++) {
    const ry = meshY0 + (i / rings) * meshH;
    col.addCyl('brightSilver', radius * 1.04, radius * 1.04, 0.04, seg, x, ry, z, 0, 0, 0, true);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    col.addCyl(
      'brightSilver',
      0.024,
      0.024,
      meshH,
      4,
      x + Math.cos(a) * radius * 0.98,
      meshY0 + meshH * 0.5,
      z + Math.sin(a) * radius * 0.98,
      0,
      0,
      0,
      true
    );
  }
}

/**
 * Multi-tier Chinese Dougong bracket set with SMOOTH 3-SEGMENT U-SWEPT UPTURNED GONG ARMS,
 * bright laser-cut double-rim outlines + translucent wire-mesh web infill + optional miniature
 * cutout wind-bell pendants between corner brackets (faithful to ref14.jpg & ref15.jpg!).
 */
export function emitDougong(col, x, y, z, rotY = 0, scale = 1.0, { corner = false, detailed = true } = {}) {
  // c71 Lean LOD1/MidRing Dougong (>36m / 120-420m): crisp 3-box stepped silhouette (36 tris vs 72-96 tris, -55%!)
  if (!detailed) {
    col.addBox('darkPewter', 0.48 * scale, 0.20 * scale, 0.48 * scale, x, y + 0.10 * scale, z, 0, rotY, 0);
    const tierY = y + 0.36 * scale;
    const span = 1.38 * scale;
    col.addBox('brightSilver', span, 0.30 * scale, 0.14 * scale, x, tierY, z, 0, rotY, 0);
    col.addBox('brightSilver', 0.14 * scale, 0.30 * scale, span, x, tierY, z, 0, rotY, 0);
    return;
  }

  const dirs = corner ? [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5, Math.PI * 0.25] : [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];

  // Central bearing cap (坐斗) with beveled top rim
  col.addBox('darkPewter', 0.46 * scale, 0.18 * scale, 0.46 * scale, x, y + 0.09 * scale, z, 0, rotY, 0);
  col.addBox('brightSilver', 0.50 * scale, 0.04 * scale, 0.50 * scale, x, y + 0.19 * scale, z, 0, rotY, 0);

  // c67 First-Principles Sculpted Dougong Geometry:
  // Preserves the exact 3-tier U-swept silhouette, translucent wire-mesh web infill, dark-pewter cap blocks & corner bells,
  // while replacing 8 separate tiny 3cm boxes/arm (~96 tris/arm -> ~1,150 tris/bracket) with 3 clean structural elements
  // (~38 tris/arm -> ~420 tris/bracket, saving >2.2M hidden under-eave micro-triangles across the palace!).
  const tiers = 3;
  for (let t = 0; t < tiers; t++) {
    const tierY = y + (0.22 + t * 0.23) * scale;
    const armLen = (0.48 + t * 0.26) * scale;
    const armH = 0.17 * scale;
    const armT = 0.095 * scale;

    // Orthogonal X & Z continuous stepped main gong beams (2 shared cross-bars replace 4 separate inner half-bars -> 2x fewer tris!)
    const fullSpan = armLen * 1.44;
    col.addBox('brightSilver', fullSpan, 0.042 * scale, armT, x, tierY - armH * 0.42, z, 0, rotY, 0);
    col.addBox('brightSilver', armT, 0.042 * scale, fullSpan, x, tierY - armH * 0.42, z, 0, rotY, 0);
    col.addPlane('wireStructure', fullSpan * 0.96, armH * 0.84, x, tierY, z, 0, rotY, 0, 0.95, 0.95);
    col.addPlane('wireStructure', fullSpan * 0.96, armH * 0.84, x, tierY, z, 0, rotY + Math.PI * 0.5, 0, 0.95, 0.95);

    for (const d of dirs) {
      const a = rotY + d;
      const isDiag = Math.abs(d - Math.PI * 0.25) < 0.01;
      const reach = isDiag ? armLen * 1.24 : armLen;
      const ca = Math.cos(a);
      const sa = Math.sin(a);

      if (isDiag) {
        const seg1L = reach * 0.62;
        const c1x = x + ca * (seg1L * 0.5);
        const c1z = z + sa * (seg1L * 0.5);
        col.addPlane('wireStructure', seg1L, armH * 0.84, c1x, tierY, c1z, 0, -a, 0, 0.95, 0.95);
        col.addBox('brightSilver', seg1L + 0.02 * scale, 0.040 * scale, armT, c1x, tierY - armH * 0.42, c1z, 0, -a, 0);
      }

      // Upturned scroll tip rising cleanly into the outer bearing block (散斗)
      const tipL = reach * 0.46;
      const rTip = reach * 0.78;
      const cTx = x + ca * rTip;
      const cTz = z + sa * rTip;
      const cTy = tierY + 0.11 * scale;
      col.addPlane('wireStructure', tipL, armH * 0.78, cTx, cTy, cTz, 0, -a, 0.52, 0.95, 0.95);
      col.addBox('brightSilver', tipL + 0.03 * scale, 0.040 * scale, armT, cTx, cTy - armH * 0.34, cTz, 0, -a, 0.52);

      // Upturned end cap block (散斗) with bright rim
      const ex = x + ca * reach;
      const ez = z + sa * reach;
      const ey = tierY + 0.22 * scale;
      col.addBox('darkPewter', 0.15 * scale, 0.11 * scale, 0.15 * scale, ex, ey, ez, 0, -a, 0);

      // Delicate warm champagne-brass temple wind-bell + filigree cloud-scroll pendant suspended under outer corner bracket (ref14.jpg!)
      if (detailed && corner && t === tiers - 1 && isDiag) {
        emitWindChime(col, ex, ey - 0.02 * scale, ez, scale * 1.08);
      }
    }
  }
}

/**
 * Delicate vertical silver wire-mesh eave valance curtain (挂落网屏 — faithful to ref21.jpg!).
 * Hangs cleanly beneath tie beams with slim satin bottom molding & corner drop brackets.
 */
export function emitEaveValance(col, cx, topY, cz, width = 6.0, height = 0.56, rotY = 0) {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toW = (lx, ly, lz) => [cx + lx * cosR + lz * sinR, ly, cz - lx * sinR + lz * cosR];

  // Translucent openwork wire-mesh valance veil
  col.addPlane('wireStructure', width, height, ...toW(0, topY - height * 0.5, 0), 0, rotY, 0, 1.35, 1.35);
  // Crisp slender bottom trim rail & twin inner decorative drop beads
  col.addBox('brightSilver', width + 0.08, 0.045, 0.055, ...toW(0, topY - height, 0), 0, rotY, 0);
  col.addBox('brightSilver', width + 0.06, 0.035, 0.045, ...toW(0, topY - height * 0.32, 0), 0, rotY, 0);
  for (const sx of [-1, 1]) {
    col.addBox('brightSilver', 0.05, height + 0.18, 0.055, ...toW(sx * (width * 0.5 - 0.18), topY - height * 0.5 - 0.06, 0), 0, rotY, 0);
  }
}

/**
 * Hanging Chuihua wire-mesh Lotus Pendant Column (垂莲柱, faithful to ref21.jpg & ref22.jpg!).
 */
export function emitChuihuaPendant(col, x, topY, z, length = 1.65, scale = 1.0) {
  const w = 0.24 * scale;
  // Square hollow wire-mesh shaft hanging downward
  col.addBox('wireStructure', w, length * 0.72, w, x, topY - length * 0.36, z, 0, 0, 0, 0.85);
  // Crisp bright corner vertical ribs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      col.addBox('brightSilver', 0.025 * scale, length * 0.74, 0.025 * scale, x + sx * w * 0.48, topY - length * 0.36, z + sz * w * 0.48);
    }
  }
  // Collar ring + spherical openwork wire lotus bud at bottom tip (ref21.jpg!)
  const budY = topY - length * 0.82;
  col.addCyl('brightSilver', 0.20 * scale, 0.16 * scale, 0.10 * scale, 10, x, topY - length * 0.70, z);
  const sphere = new THREE.SphereGeometry(0.24 * scale, 12, 8);
  col.addTRS('wireStructure', sphere, x, budY, z);
  sphere.dispose();
  col.addCyl('brightSilver', 0.24 * scale, 0.24 * scale, 0.03 * scale, 12, x, budY, z);
  col.addCyl('brightSilver', 0.02 * scale, 0.09 * scale, 0.16 * scale, 8, x, budY - 0.26 * scale, z);
}

/**
 * Sculpted Silver Filigree Imperial Incense Censer / Tripod Brazier (银丝宝鼎) with carved lotus ribs & openwork crown!
 */
export function emitSilverBrazier(col, cx, y, cz, scale = 1.0) {
  // Smooth-shaded 14-segment Xumizuo lotus-calyx pedestal base with dark-pewter shadow waist grooves!
  const pSeg = 14;
  col.addCyl('plinthSlate', 1.12 * scale, 1.30 * scale, 0.22 * scale, pSeg, cx, y + 0.11 * scale, cz, 0, 0, 0, true);
  col.addCyl('darkPewter', 1.06 * scale, 1.12 * scale, 0.045 * scale, pSeg, cx, y + 0.24 * scale, cz, 0, 0, 0, true);
  col.addCyl('brushedSilver', 0.96 * scale, 1.04 * scale, 0.13 * scale, pSeg, cx, y + 0.32 * scale, cz, 0, 0, 0, true);
  col.addCyl('brightSilver', 1.05 * scale, 1.01 * scale, 0.09 * scale, pSeg, cx, y + 0.42 * scale, cz, 0, 0, 0, true);
  col.addCyl('darkPewter', 0.89 * scale, 0.96 * scale, 0.045 * scale, pSeg, cx, y + 0.48 * scale, cz, 0, 0, 0, true);
  col.addCyl('brushedSilver', 0.82 * scale, 0.88 * scale, 0.10 * scale, pSeg, cx, y + 0.54 * scale, cz);

  // 3 sculpted flared tripod beast-claw legs with foot pads, tapered shafts & carved knee collars
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const lx = cx + Math.cos(a) * 0.48 * scale;
    const lz = cz + Math.sin(a) * 0.48 * scale;
    col.addCyl('brightSilver', 0.14 * scale, 0.18 * scale, 0.12 * scale, 8, lx, y + 0.62 * scale, lz, 0, 0, 0, true);
    col.addCyl('brushedSilver', 0.105 * scale, 0.135 * scale, 0.74 * scale, 8, lx, y + 1.02 * scale, lz, 0, 0, 0, true);
    col.addCyl('brightSilver', 0.155 * scale, 0.145 * scale, 0.10 * scale, 8, lx, y + 1.16 * scale, lz, 0, 0, 0, true);
  }

  // Contoured 14-segment Imperial Ding cauldron belly: satin forged-silver bowl + lotus relief ribs + flared bright-silver rim!
  const bSeg = 14;
  col.addCyl('brushedSilver', 0.72 * scale, 0.44 * scale, 0.28 * scale, bSeg, cx, y + 1.34 * scale, cz, 0, 0, 0, true);
  col.addCyl('brushedSilver', 0.78 * scale, 0.72 * scale, 0.40 * scale, bSeg, cx, y + 1.64 * scale, cz, 0, 0, 0, true);
  col.addCyl('brightSilver', 0.80 * scale, 0.80 * scale, 0.055 * scale, bSeg, cx, y + 1.62 * scale, cz, 0, 0, 0, true);
  for (let r = 0; r < 8; r++) {
    const ra = (r / 8) * Math.PI * 2;
    col.addBox('brightSilver', 0.045 * scale, 0.42 * scale, 0.065 * scale, cx + Math.cos(ra) * 0.75 * scale, y + 1.62 * scale, cz + Math.sin(ra) * 0.75 * scale, 0, -ra, 0.14);
  }
  col.addCyl('brightSilver', 0.85 * scale, 0.80 * scale, 0.09 * scale, bSeg, cx, y + 1.87 * scale, cz);
  col.addCyl('brushedSilver', 0.74 * scale, 0.74 * scale, 0.06 * scale, bSeg, cx, y + 1.94 * scale, cz, 0, 0, 0, true);
  const emberGeom = new THREE.OctahedronGeometry(0.16 * scale, 0);
  col.addTRS('lanternCore', emberGeom, cx, y + 2.16 * scale, cz, 0, 0, 0);
  emberGeom.dispose();

  // Refined 12-segment openwork wire-mesh censer crown + 6 solid forged-silver structural cage ribs + lotus-bud finial spire
  col.addCyl('wireStructure', 0.62 * scale, 0.70 * scale, 0.56 * scale, 12, cx, y + 2.22 * scale, cz, 0, 0, 0, true, 0.85);
  col.addCyl('brightSilver', 0.65 * scale, 0.65 * scale, 0.06 * scale, 12, cx, y + 2.50 * scale, cz, 0, 0, 0, true);
  col.addCyl('wireStructure', 0.18 * scale, 0.56 * scale, 0.40 * scale, 12, cx, y + 2.70 * scale, cz, 0, 0, 0, true, 0.8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    col.addCyl('brushedSilver', 0.026 * scale, 0.026 * scale, 0.58 * scale, 4, cx + ca * 0.66 * scale, y + 2.22 * scale, cz + sa * 0.66 * scale, 0, -a, 0.12, true);
    const rMid = 0.385 * scale;
    col.addCyl('brushedSilver', 0.022 * scale, 0.022 * scale, 0.56 * scale, 4, cx + ca * rMid, y + 2.70 * scale, cz + sa * rMid, 0, -a, 0.76, true);
  }
  col.addCyl('brightSilver', 0.20 * scale, 0.20 * scale, 0.05 * scale, 10, cx, y + 2.90 * scale, cz);
  col.addCyl('brightSilver', 0.03 * scale, 0.16 * scale, 0.30 * scale, 10, cx, y + 3.06 * scale, cz, 0, 0, 0, true);

  // Sculpted arched Torus loop dragon-ear handles flanking cauldron crown
  const earGeom = new THREE.TorusGeometry(0.24 * scale, 0.048 * scale, 6, 12, Math.PI * 1.15);
  for (const sx of [-1, 1]) {
    col.addTRS('brightSilver', earGeom, cx + sx * 0.74 * scale, y + 2.02 * scale, cz, 0, sx > 0 ? 0 : Math.PI, -Math.PI * 0.58);
  }
  earGeom.dispose();
}

/**
 * c93 Ultra-Lean LOD1 Silhouette Proxy for Silver Brazier (~68 tris vs ~560 tris -> eliminates courtyard brazier pop-in!)
 */
export function emitSilverBrazierLod1(col, cx, y, cz, scale = 1.0) {
  col.addCyl('outerPlinthSlate', 1.06 * scale, 1.24 * scale, 0.42 * scale, 6, cx, y + 0.21 * scale, cz, 0, 0, 0, true);
  col.addCyl('lod1Silver', 0.46 * scale, 0.56 * scale, 0.72 * scale, 6, cx, y + 0.78 * scale, cz, 0, 0, 0, true);
  col.addCyl('lod1Silver', 0.80 * scale, 0.56 * scale, 0.72 * scale, 6, cx, y + 1.52 * scale, cz, 0, 0, 0, true);
  col.addCyl('lod1Silver', 0.22 * scale, 0.68 * scale, 0.92 * scale, 6, cx, y + 2.38 * scale, cz, 0, 0, 0, true);
}

/**
 * Sculpted Chinese Silver-Filigree Courtyard Lantern Pillar (银丝宫灯华表柱)
 * with multi-tier carved lotus capital + hexagonal upturned miniature eave cap!
 */
export function emitLanternPillar(col, cx, y, cz, height = 3.8, scale = 1.0) {
  const lSeg = 12;
  col.addCyl('plinthSlate', 0.44 * scale, 0.56 * scale, 0.24 * scale, lSeg, cx, y + 0.12 * scale, cz, 0, 0, 0, true);
  col.addCyl('darkPewter', 0.37 * scale, 0.40 * scale, 0.10 * scale, lSeg, cx, y + 0.29 * scale, cz, 0, 0, 0, true);
  col.addCyl('brightSilver', 0.35 * scale, 0.41 * scale, 0.12 * scale, lSeg, cx, y + 0.40 * scale, cz, 0, 0, 0, true);
  const shaftH = height - 1.48 * scale;
  col.addCyl('brushedSilver', 0.125 * scale, 0.155 * scale, shaftH, lSeg, cx, y + 0.46 * scale + shaftH * 0.5, cz, 0, 0, 0, true);
  const topY = y + 0.46 * scale + shaftH;
  col.addCyl('brushedSilver', 0.17 * scale, 0.14 * scale, 0.06 * scale, lSeg, cx, topY + 0.03 * scale, cz, 0, 0, 0, true);
  col.addCyl('brightSilver', 0.21 * scale, 0.17 * scale, 0.07 * scale, lSeg, cx, topY + 0.095 * scale, cz, 0, 0, 0, true);
  col.addCyl('brushedSilver', 0.33 * scale, 0.20 * scale, 0.14 * scale, lSeg, cx, topY + 0.195 * scale, cz, 0, 0, 0, true);
  col.addCyl('brightSilver', 0.36 * scale, 0.35 * scale, 0.055 * scale, lSeg, cx, topY + 0.29 * scale, cz);
  for (let p = 0; p < 6; p++) {
    const pa = (p / 6) * Math.PI * 2;
    col.addBox('brightSilver', 0.025 * scale, 0.16 * scale, 0.04 * scale, cx + Math.cos(pa) * 0.26 * scale, topY + 0.20 * scale, cz + Math.sin(pa) * 0.26 * scale, 0, -pa, -0.52);
  }
  emitPalaceLantern(col, cx, topY + 0.70 * scale, cz, 0.72 * scale);
}

/**
 * c93 Ultra-Lean LOD1 Silhouette Proxy for Lantern Pillar (~44 tris vs ~360 tris -> eliminates floating glowing orbs & pillar pop-in!)
 */
export function emitLanternPillarLod1(col, cx, y, cz, height = 3.8, scale = 1.0) {
  col.addCyl('outerPlinthSlate', 0.40 * scale, 0.52 * scale, 0.36 * scale, 6, cx, y + 0.18 * scale, cz, 0, 0, 0, true);
  const shaftH = height - 1.32 * scale;
  col.addCyl('lod1Silver', 0.13 * scale, 0.16 * scale, shaftH, 6, cx, y + 0.36 * scale + shaftH * 0.5, cz, 0, 0, 0, true);
  const topY = y + 0.36 * scale + shaftH;
  col.addCyl('lod1Silver', 0.34 * scale, 0.18 * scale, 0.24 * scale, 6, cx, topY + 0.12 * scale, cz, 0, 0, 0, true);
  col.addCyl('lod1Silver', 0.12 * scale, 0.36 * scale, 0.32 * scale, 6, cx, topY + 0.88 * scale, cz, 0, 0, 0, true);
}

/**
 * Arched Carved Silver-Stone Courtyard Footbridge (玉带银石拱桥) spanning shallow mirror-water reflecting pools!
 */
export function emitArchedFootbridge(col, cx, baseY, cz, length = 12.0, width = 3.4, archH = 1.25, rotY = 0, { railCol = null, lod1RailCol = null } = {}) {
  const rCol = railCol || col;
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, ly, lz) => [cx + lx * cosR + lz * sinR, ly, cz - lx * sinR + lz * cosR];

  const segs = 14;
  const segLen = length / segs;
  const hx = width * 0.5;
  const archY = (z) => Math.cos((z / (length * 0.5)) * Math.PI * 0.5) * archH;

  // Solid stone abutment pedestals grounding both bridge ends into pool rim (zero triangular shadow gap!)
  for (const sEnd of [-1, 1]) {
    col.addBox('plinthSlate', width + 0.36, 0.42, 0.9, ...toWorld(0, baseY - 0.16, sEnd * (length * 0.5 - 0.12)), 0, rotY, 0);
    col.addBox('brightSilver', width + 0.44, 0.10, 0.96, ...toWorld(0, baseY + 0.04, sEnd * (length * 0.5 - 0.12)), 0, rotY, 0);
  }

  for (let i = 0; i < segs; i++) {
    const z0 = -length * 0.5 + i * segLen;
    const z1 = z0 + segLen;
    const zm = (z0 + z1) * 0.5;
    const y0 = baseY + archY(z0);
    const y1 = baseY + archY(z1);
    const ym = (y0 + y1) * 0.5;
    const dy = y1 - y0;
    const pitch = Math.atan2(dy, segLen);
    const slabLen = Math.hypot(segLen, dy);

    col.addBox('terraceStone', width, 0.26, slabLen + 0.08, ...toWorld(0, ym - 0.13, zm), -pitch, rotY, 0, 0.35);
    // Dark honed-pewter underside arch vault & recessed shadow molding for crisp contrast over reflecting pools
    col.addBox('darkPewter', width - 0.16, 0.24, slabLen + 0.06, ...toWorld(0, ym - 0.34, zm), -pitch, rotY, 0);
    // Multi-profile sculpted stone-and-silver side arch fascia (recessed slate spandrel + dark pewter shadow lip + slim bright silver coping)
    for (const sx of [-1, 1]) {
      col.addBox('plinthSlate', 0.18, 0.26, slabLen + 0.08, ...toWorld(sx * hx, ym - 0.18, zm), -pitch, rotY, 0);
      col.addBox('darkPewter', 0.20, 0.09, slabLen + 0.08, ...toWorld(sx * hx, ym - 0.34, zm), -pitch, rotY, 0);
      col.addBox('brightSilver', 0.22, 0.075, slabLen + 0.08, ...toWorld(sx * hx, ym - 0.015, zm), -pitch, rotY, 0);
    }

    // Fretwork side balustrade runs with lotus-bud posts following bridge arch!
    // c67 fix: avoid duplicate overlapping posts at every segment seam (only place intermediate posts every 2nd segment + both ends!)
    const placePost = i === 0 || i === segs - 1 || i % 2 === 0;
    const [ax0, ay0, az0] = toWorld(hx - 0.05, y0, z0);
    const [ax1, ay1, az1] = toWorld(hx - 0.05, y1, z1);
    emitBalustradeRun(rCol, ax0, ay0, az0, ax1, ay1, az1, 0.94, { maxBay: 2.2, endPosts: false, style: 'fretwork' });
    const [bx0, by0, bz0] = toWorld(-hx + 0.05, y0, z0);
    const [bx1, by1, bz1] = toWorld(-hx + 0.05, y1, z1);
    emitBalustradeRun(rCol, bx0, by0, bz0, bx1, by1, bz1, 0.94, { maxBay: 2.2, endPosts: false, style: 'fretwork' });
    if (lod1RailCol && i % 2 === 0) {
      const z2 = Math.min(length * 0.5, z0 + segLen * 2);
      const y2 = baseY + archY(z2);
      const ym2 = (y0 + y2) * 0.5;
      const zm2 = (z0 + z2) * 0.5;
      const p2 = Math.atan2(y2 - y0, z2 - z0);
      const l2 = Math.hypot(z2 - z0, y2 - y0);
      for (const sx of [-1, 1]) {
        lod1RailCol.addBox('brightSilver', 0.14, 0.11, l2 + 0.04, ...toWorld(sx * (hx - 0.05), ym2 + 0.94, zm2), -p2, rotY, 0);
      }
    }
    if (placePost) {
      for (const [px, py, pz] of [[ax0, ay0, az0], [bx0, by0, bz0]]) {
        rCol.addBox('brushedSilver', 0.16, 1.08, 0.16, px, py + 0.54, pz, 0, rotY, 0);
        rCol.addBox('brightSilver', 0.22, 0.065, 0.22, px, py + 1.10, pz, 0, rotY, 0);
        rCol.addCyl('brightSilver', 0.02, 0.085, 0.24, 6, px, py + 1.24, pz, 0, 0, 0, true);
      }
    }
    if (i === segs - 1) {
      for (const [px, py, pz] of [[ax1, ay1, az1], [bx1, by1, bz1]]) {
        rCol.addBox('brushedSilver', 0.16, 1.08, 0.16, px, py + 0.54, pz, 0, rotY, 0);
        rCol.addBox('brightSilver', 0.22, 0.065, 0.22, px, py + 1.10, pz, 0, rotY, 0);
        rCol.addCyl('brightSilver', 0.02, 0.085, 0.24, 6, px, py + 1.24, pz, 0, 0, 0, true);
      }
    }
  }
}

/**
 * Ornamental Chinese Filigree Spirit Screen Wall Frame (银丝影壁/照壁) with straight wire-mesh canopy!
 */
export function emitScreenWallFrame(col, cx, y, cz, width = 9.2, height = 4.2, rotY = 0) {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, ly, lz) => [cx + lx * cosR + lz * sinR, ly, cz - lx * sinR + lz * cosR];

  // Carved Xumizuo base pedestal
  col.addBox('plinthSlate', width + 1.0, 0.45, 1.4, ...toWorld(0, y + 0.225, 0), 0, rotY, 0);
  col.addBox('brightSilver', width + 0.7, 0.16, 1.15, ...toWorld(0, y + 0.52, 0), 0, rotY, 0);
  // Flanking fluted end pilasters
  for (const sx of [-1, 1]) {
    emitFlutedColumn(col, ...toWorld(sx * width * 0.5, y + 0.55, 0), height - 0.55, 0.26, { detailed: true });
    emitDougong(col, ...toWorld(sx * width * 0.5, y + height, 0), rotY, 0.82, { detailed: true });
  }
  // Openwork frieze transom under crowning straight-ridge screen canopy
  col.addPlane('beamFriezeMat', width - 0.5, 0.72, ...toWorld(0, y + height - 0.42, 0), 0, rotY, 0);
  emitXieshanRoof(col, cx, y + height + 0.52, cz, width + 0.6, 1.8, {
    eaveOverhang: 0.95,
    ridgeHeight: 1.75,
    cornerLift: 0.36,
    detailed: true,
    spire: true,
    chimes: true,
    rotY
  });
}

/**
 * Grand Imperial Staircase with Carved Silver-Stone Danbi Cloud-Dragon Center Ramp (丹陛御路大台阶)!
 */
export function emitImperialGrandStair(col, x1, y1, z1, x2, y2, z2, totalWidth = 10.4, { railCol = null, lod1RailCol = null } = {}) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const horiz = Math.hypot(dx, dz);
  if (horiz < 1.0) return;
  const yaw = Math.atan2(dx, dz);
  const pitch = Math.atan2(dy, horiz);
  const totalLen = Math.hypot(horiz, dy);
  const nx = Math.cos(yaw);
  const nz = -Math.sin(yaw);

  const rampW = Math.min(3.2, totalWidth * 0.34);
  const sideW = (totalWidth - rampW) * 0.5;
  const offset = rampW * 0.5 + sideW * 0.5;

  // Left & Right walkable stair flights
  emitStairFlight(col, x1 - nx * offset, y1, z1 - nz * offset, x2 - nx * offset, y2, z2 - nz * offset, sideW, { rails: true, railCol, lod1RailCol });
  emitStairFlight(col, x1 + nx * offset, y1, z1 + nz * offset, x2 + nx * offset, y2, z2 + nz * offset, sideW, { rails: true, railCol, lod1RailCol });

  // Central Carved Silver-Stone Danbi Imperial Relief Slab (丹陛御路)
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;
  const mz = (z1 + z2) * 0.5;
  col.addBox('plinthSlate', rampW - 0.12, 0.44, totalLen + 0.1, mx, my - 0.18, mz, -pitch, yaw, 0);
  // Top carved relief panel facing up along the stair slope
  col.addPlane('imperialRampMat', rampW - 0.28, totalLen - 0.1, mx, my + 0.08, mz, -Math.PI * 0.5 - pitch, yaw, 0);
}

/**
 * Delicate hanging bronze/champagne-silver wind chime (风铃, ref8/ref11/ref14/ref17/ref19).
 * When tiered=true, hangs a graceful double-bell corner chain matching ref8.png corner eaves!
 */
export function emitWindChime(col, x, y, z, scale = 1.0, { tiered = false } = {}) {
  // Turned champagne-brass temple bell + sculpted ref14.jpg cloud-scroll hanging pendant (c67: clean 6-seg open bell cuts 80% micro-tris!)
  col.addCyl('brightSilver', 0.008 * scale, 0.008 * scale, 0.24 * scale, 3, x, y - 0.12 * scale, z, 0, 0, 0, true);
  col.addCyl('brassChime', 0.028 * scale, 0.078 * scale, 0.14 * scale, 6, x, y - 0.27 * scale, z, 0, 0, 0, true);
  col.addBox('brightSilver', 0.082 * scale, 0.16 * scale, 0.012 * scale, x, y - 0.46 * scale, z);
  if (tiered) {
    col.addCyl('brightSilver', 0.007 * scale, 0.007 * scale, 0.24 * scale, 3, x, y - 0.68 * scale, z, 0, 0, 0, true);
    col.addCyl('brassChime', 0.024 * scale, 0.064 * scale, 0.115 * scale, 6, x, y - 0.82 * scale, z, 0, 0, 0, true);
    col.addBox('brightSilver', 0.072 * scale, 0.15 * scale, 0.012 * scale, x, y - 0.98 * scale, z);
  }
}

/**
 * Hexagonal Chinese openwork palace lantern with 6 upturned horn eaves (ref18.jpg, ref20.jpg).
 */
export function emitPalaceLantern(col, x, y, z, scale = 1.0) {
  // Suspension rod
  col.addCyl('brightSilver', 0.018 * scale, 0.018 * scale, 0.55 * scale, 6, x, y + 0.55 * scale, z);

  const bodyH = 0.72 * scale;
  const rad = 0.34 * scale;
  const bodyY = y;

  // 6 openwork laser-cut side panels
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = x + Math.cos(a) * rad * 0.866;
    const pz = z + Math.sin(a) * rad * 0.866;
    col.addPlane('lanternPanelMat', rad * 1.02, bodyH, px, bodyY, pz, 0, -a + Math.PI * 0.5, 0);

    // Upturned dragon-horn corner eaves (ref20.jpg!)
    const ca = a + Math.PI / 6;
    const hx = x + Math.cos(ca) * (rad * 1.24);
    const hz = z + Math.sin(ca) * (rad * 1.24);
    col.addBox(
      'brightSilver',
      0.34 * scale,
      0.036 * scale,
      0.032 * scale,
      hx,
      bodyY + bodyH * 0.5 + 0.08 * scale,
      hz,
      0,
      -ca,
      0.38
    );
  }

  // Hexagonal top & bottom metallic crowns
  col.addCyl('brightSilver', rad * 0.55, rad * 1.06, 0.14 * scale, 6, x, bodyY + bodyH * 0.5 + 0.06 * scale, z);
  col.addCyl('darkPewter', rad * 0.96, rad * 0.72, 0.14 * scale, 6, x, bodyY - bodyH * 0.5 - 0.07 * scale, z);

  // Subtle serene luminous pearlescent inner cylinder
  col.addCyl('lanternCore', rad * 0.36, rad * 0.36, bodyH * 0.62, 10, x, bodyY, z);
}

/**
 * Chinese architectural balustrade run supporting TWO authentic ref-matched styles:
 * - 'fretwork': wanzi openwork lattice panels (ref13 lower gallery, ref18)
 * - 'slatted': crisp vertical slender silver balusters with upper/lower sub-rails (ref8 & ref13 foreground!)
 */
export function emitBalustradeRun(
  col,
  x1,
  y1,
  z1,
  x2,
  y2,
  z2,
  height = 1.08,
  { maxBay = 2.15, endPosts = true, style = 'fretwork', grandOrb = false, simplePosts = false } = {}
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const horizLen = Math.hypot(dx, dz);
  if (horizLen < 0.25) return;

  const totalLen = Math.hypot(horizLen, dy);
  const yaw = Math.atan2(dx, dz);
  const pitch = Math.atan2(dy, horizLen);
  const bays = Math.max(1, Math.round(horizLen / (simplePosts ? Math.max(maxBay, 3.6) : maxBay)));

  // Continuous sloped top handrail & bottom curb rail (beveled double-stepped gleaming sterling cap on grandOrb avenues!)
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;
  const mz = (z1 + z2) * 0.5;
  col.addBox('brightSilver', grandOrb ? 0.145 : 0.11, grandOrb ? 0.085 : 0.08, totalLen, mx, my + height, mz, -pitch, yaw, 0);
  if (grandOrb) {
    col.addBox('brightSilver', 0.105, 0.036, totalLen, mx, my + height + 0.056, mz, -pitch, yaw, 0);
    col.addBox('brightSilver', 0.165, 0.055, totalLen, mx, my + 0.045, mz, -pitch, yaw, 0);
  }
  col.addBox(grandOrb ? 'brightSilver' : 'brushedSilver', 0.13, 0.10, totalLen, mx, my + 0.09, mz, -pitch, yaw, 0);

  if (style === 'slatted' && !simplePosts) {
    // Authentic ref8.png / ref13.jpg upper sub-rail + crisp vertical slender silver balusters!
    col.addBox('brushedSilver', 0.07, 0.055, totalLen, mx, my + height - 0.16, mz, -pitch, yaw, 0);
    const barH = Math.max(0.32, height - 0.27);
    const barsPerBay = Math.max(3, Math.round((horizLen / bays) / 0.26));
    for (let i = 0; i < bays; i++) {
      const t0 = i / bays;
      const t1 = (i + 1) / bays;
      for (let b = 1; b < barsPerBay; b++) {
        const u = t0 + ((t1 - t0) * b) / barsPerBay;
        const bx = x1 + dx * u;
        const by = y1 + dy * u + 0.13 + barH * 0.5;
        const bz = z1 + dz * u;
        col.addCyl('brushedSilver', 0.026, 0.026, barH, 4, bx, by, bz, 0, yaw + Math.PI * 0.25, 0, true);
      }
    }
  } else {
    // Fretwork infill panels per bay (also used cleanly on 120-900m simplePosts balustrades instead of 0.1px bars!)
    for (let i = 0; i < bays; i++) {
      const t0 = i / bays;
      const t1 = (i + 1) / bays;
      const tm = (t0 + t1) * 0.5;
      const bayLen = totalLen / bays - 0.12;
      const px = x1 + dx * tm;
      const py = y1 + dy * tm + height * 0.54;
      const pz = z1 + dz * tm;
      col.addPlane('fretworkMat', bayLen, height * 0.78, px, py, pz, 0, yaw + Math.PI * 0.5, pitch);
    }
  }

  // Vertical square newel posts crowned with Sculpted Pierced Openwork Silver Filigree Orb Finials (镂空银丝宝珠望柱!)
  const startIdx = endPosts ? 0 : 1;
  const endIdx = endPosts ? bays : bays - 1;
  const postW = grandOrb ? 0.22 : 0.16;
  const orbR = grandOrb ? 0.165 : 0.115;
  const ringR = grandOrb ? 0.175 : 0.122;
  const useOrb = style !== 'slatted' && !simplePosts;
  const orbSphereGeom = useOrb
    ? (grandOrb ? new THREE.SphereGeometry(orbR, 10, 7) : new THREE.OctahedronGeometry(orbR, 0))
    : null;
  const orbRingGeom = useOrb
    ? new THREE.TorusGeometry(ringR, grandOrb ? 0.019 : 0.016, grandOrb ? 5 : 3, grandOrb ? 12 : 6)
    : null;
  for (let i = startIdx; i <= endIdx; i++) {
    const t = i / bays;
    const px = x1 + dx * t;
    const py = y1 + dy * t;
    const pz = z1 + dz * t;
    if (simplePosts) {
      // Lean 1-box newel post + 4-sided lotus finial cap for >36m LOD1 & 120-900m mid/far buildings (-45% post tris!)
      col.addBox('brushedSilver', postW, height + 0.18, postW, px, py + (height + 0.18) * 0.5, pz, 0, yaw, 0);
      col.addCyl('brightSilver', 0.02, 0.095, 0.22, 4, px, py + height + 0.28, pz, 0, 0, 0, true);
      continue;
    }
    col.addBox(grandOrb ? 'brightSilver' : 'brushedSilver', postW, height + 0.14, postW, px, py + (height + 0.14) * 0.5, pz, 0, yaw, 0);
    col.addBox('brightSilver', postW + 0.06, 0.065, postW + 0.06, px, py + height + 0.16, pz, 0, yaw, 0);
    if (grandOrb) {
      // Sculpted sterling-silver plinth base & upper necking collar rings catching foreground specular rim light!
      col.addBox('brightSilver', postW + 0.08, 0.12, postW + 0.08, px, py + 0.06, pz, 0, yaw, 0);
      col.addBox('darkPewter', postW + 0.03, 0.032, postW + 0.03, px, py + height + 0.105, pz, 0, yaw, 0);
      col.addBox('brightSilver', postW + 0.05, 0.038, postW + 0.05, px, py + height * 0.52, pz, 0, yaw, 0);
    }
    if (style === 'slatted') {
      // Crisp lotus-bud cap on slatted stair rails
      col.addCyl('brightSilver', 0.02, 0.075, 0.16, 6, px, py + height + 0.27, pz, 0, 0, 0, true);
      col.addCyl('brightSilver', 0.072, 0.045, 0.07, 6, px, py + height + 0.19, pz, 0, 0, 0, true);
    } else {
      // Iconic concept_user_20261219.png pierced silver filigree orb finial (grand multi-ring crown on main avenue!)
      col.addCyl('brightSilver', grandOrb ? 0.115 : 0.088, grandOrb ? 0.075 : 0.058, 0.08, 6, px, py + height + 0.22, pz, 0, 0, 0, true);
      const orbY = py + height + (grandOrb ? 0.405 : 0.345);
      col.addTRS('wireStructure', orbSphereGeom, px, orbY, pz, 0, yaw, 0);
      col.addTRS('brightSilver', orbRingGeom, px, orbY, pz, Math.PI * 0.5, yaw, 0);
      col.addTRS('brightSilver', orbRingGeom, px, orbY, pz, 0, yaw + Math.PI * 0.25, 0);
      if (grandOrb) {
        col.addTRS('brightSilver', orbRingGeom, px, orbY, pz, 0, yaw - Math.PI * 0.25, 0);
      }
      col.addCyl('brightSilver', 0.016, grandOrb ? 0.052 : 0.042, grandOrb ? 0.09 : 0.07, 5, px, orbY + orbR + 0.032, pz, 0, 0, 0, true);
    }
  }
  if (orbSphereGeom) orbSphereGeom.dispose();
  if (orbRingGeom) orbRingGeom.dispose();
}

/**
 * Walkable grand architectural stairway with silver-slate treads, stringers, and fretwork balustrades.
 */
export function emitStairFlight(col, x1, y1, z1, x2, y2, z2, width = 3.6, { rails = true, railCol = null, lod1RailCol = null } = {}) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const horiz = Math.hypot(dx, dz);
  if (horiz < 0.5) return;
  const yaw = Math.atan2(dx, dz);
  const nx = Math.cos(yaw);
  const nz = -Math.sin(yaw);

  const steps = Math.max(4, Math.round(Math.abs(dy) / 0.24));
  const stepRun = horiz / steps;
  const stepRise = dy / steps;

  // Solid sloped under-carriage spine
  const totalLen = Math.hypot(horiz, dy);
  const pitch = Math.atan2(dy, horiz);
  col.addBox(
    'plinthSlate',
    width - 0.16,
    0.42,
    totalLen,
    (x1 + x2) * 0.5,
    (y1 + y2) * 0.5 - 0.22,
    (z1 + z2) * 0.5,
    -pitch,
    yaw,
    0
  );

  // Individual silver-slate treads + bright silver nosing
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const sx = x1 + dx * t;
    const sy = y1 + stepRise * (i + 1) - Math.abs(stepRise) * 0.5;
    const sz = z1 + dz * t;
    col.addBox('terraceStone', width - 0.22, Math.abs(stepRise) + 0.05, stepRun + 0.06, sx, sy, sz, 0, yaw, 0, 0.35);
    // Crisp bright metallic edge nosing on each step
    col.addBox(
      'brightSilver',
      width - 0.24,
      0.035,
      0.045,
      sx - (dx / horiz) * (stepRun * 0.48),
      y1 + stepRise * (i + 1) - 0.015,
      sz - (dz / horiz) * (stepRun * 0.48),
      0,
      yaw,
      0
    );
  }

  // Side stringer curbs
  for (const s of [-1, 1]) {
    const ox = nx * (width * 0.5) * s;
    const oz = nz * (width * 0.5) * s;
    col.addBox(
      'brushedSilver',
      0.22,
      0.46,
      totalLen + 0.2,
      (x1 + x2) * 0.5 + ox,
      (y1 + y2) * 0.5 + 0.02,
      (z1 + z2) * 0.5 + oz,
      -pitch,
      yaw,
      0
    );
    if (rails) {
      // Crisp vertical slatted balusters along staircases (faithful to ref8.png & ref13.jpg!)
      emitBalustradeRun(railCol || col, x1 + ox, y1 + 0.14, z1 + oz, x2 + ox, y2 + 0.14, z2 + oz, 1.02, { maxBay: 2.0, style: 'slatted' });
      if (lod1RailCol) {
        lod1RailCol.addBox('lod1Silver', 0.13, 0.10, totalLen, (x1 + x2) * 0.5 + ox, (y1 + y2) * 0.5 + 1.16, (z1 + z2) * 0.5 + oz, -pitch, yaw, 0);
      }
    }
  }
}

/**
 * Helper: builds a trapezoidal/rectangular quad strip BufferGeometry for a Chinese silver wire-mesh roof slope.
 * topWidth <= bottomWidth tapers cleanly along the 4 diagonal hip ridges so front & side slopes meet edge-to-edge
 * with ZERO overlapping dark triangles!
 */
function buildRoofSlopeMesh(bottomWidth, topWidth, slopeDepth, ridgeY, eaveY, cornerLift, segX = 18, segZ = 8) {
  const geom = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const vz = iz / segZ; // 0 at ridge/upper hip, 1 at outer eave
    const sag = Math.sin(vz * Math.PI) * -0.13 * (ridgeY - eaveY);
    const baseY = THREE.MathUtils.lerp(ridgeY, eaveY, vz) + sag;
    const z = vz * slopeDepth;
    const rowWidth = THREE.MathUtils.lerp(topWidth, bottomWidth, vz);

    for (let ix = 0; ix <= segX; ix++) {
      const ux = ix / segX; // 0..1 across row width
      const edgeDist = Math.abs(ux - 0.5) * 2.0; // 0 at center, 1 at corners
      // Local corner upturn ONLY near outer 28% of eave (合乎照片的直线脊和局部翘角!)
      const cornerFactor = Math.pow(Math.max(0, (edgeDist - 0.66) / 0.34), 2.1) * Math.pow(vz, 1.85);
      const lift = cornerFactor * cornerLift;
      const flareZ = cornerFactor * cornerLift * 0.42;

      const x = (ux - 0.5) * rowWidth;
      positions.push(x, baseY + lift, z + flareZ);
      uvs.push(x * 0.34, vz * slopeDepth * 0.34);
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Authentic Chinese Xieshan (歇山顶) silver wire-mesh roof with:
 * - Straight primary ridge + visible triangular gable ends (山花) + diamond XuanYu medallion (悬鱼)
 * - Hollow wire-mesh tubular tiles (筒瓦) + laser-cut Wadang (瓦当) & Dishui (滴水)
 * - Multi-layered wire-mesh eave soffit (檐底多层网格) + wind chimes
 * - Local upturned corner eaves (局部翘角) + hollow Chiwen dragon finials + central lotus spire (宝顶)
 * Faithful to ref8.png / ref3.jpg, ref10.jpg, ref11.jpg, ref17.jpg, ref19.jpg.
 */
export function emitXieshanRoof(
  col,
  cx,
  baseY,
  cz,
  width,
  depth,
  {
    eaveOverhang = 1.65,
    ridgeHeight = 3.25,
    cornerLift = 0.72,
    tileSpacing = 0.46,
    detailed = true,
    spire = true,
    chiwen = true,
    chimes = true,
    rotY = 0
  } = {}
) {
  const local = col;
  const totalW = width + eaveOverhang * 2;
  const totalD = depth + eaveOverhang * 2;
  const gableW = width * 0.64; // Straight main ridge length (歇山正脊)
  const lowerEaveY = baseY;
  // Mathematically matched to exact catenary front-slope elevation at vz = 0.52 (0.48 - 0.13*sin(0.52*PI) = 0.350) -> ZERO protruding gable bar!
  const upperBreakY = baseY + ridgeHeight * 0.35;
  const topY = baseY + ridgeHeight;

  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, ly, lz) => [
    cx + lx * cosR + lz * sinR,
    ly,
    cz - lx * sinR + lz * cosR
  ];

  // Helper to emit a box/plane/cyl in local roof space rotated by rotY
  const addLocalMat = (matKey, geom, lx, ly, lz, rx = 0, ry = 0, rz = 0) => {
    const [wx, wy, wz] = toWorld(lx, ly, lz);
    local.addTRS(matKey, geom, wx, wy, wz, rx, rotY + ry, rz);
  };

  // 1. Front & Back primary sweeping trapezoidal slopes (+Z and -Z) tapering cleanly to straight main ridge gableW!
  const frontSlopeD = totalD * 0.5;
  const slopeGeom = buildRoofSlopeMesh(totalW, gableW, frontSlopeD, topY - baseY, 0, cornerLift, detailed ? 16 : 4, detailed ? 6 : 2);
  addLocalMat('wireRoofTile', slopeGeom, 0, baseY, 0, 0, 0, 0);
  addLocalMat('wireRoofTile', slopeGeom, 0, baseY, 0, 0, Math.PI, 0);
  if (detailed) {
    // Second offset fine soffit layer underneath for authentic ref10.jpg multi-layer wire depth (skipped on opaque far-LOD roofs -> 2x faster!)
    addLocalMat('wireEaveSoffit', slopeGeom, 0, baseY - 0.28, 0, 0, 0, 0);
    addLocalMat('wireEaveSoffit', slopeGeom, 0, baseY - 0.28, 0, 0, Math.PI, 0);
  }
  slopeGeom.dispose();

  // 2. Left & Right lower hip skirts (歇山两翼坡面, cleanly tapered from totalD at eave -> gableHalfD*2 at gable base!)
  const sideRun = (totalW - gableW) * 0.5;
  const gableBaseD = totalD * 0.52;
  const sideSlopeGeom = buildRoofSlopeMesh(totalD, gableBaseD, sideRun, upperBreakY - baseY, 0, cornerLift * 0.85, detailed ? 10 : 2, detailed ? 3 : 1);
  addLocalMat('wireRoofTile', sideSlopeGeom, gableW * 0.5, baseY, 0, 0, Math.PI * 0.5, 0);
  addLocalMat('wireRoofTile', sideSlopeGeom, -gableW * 0.5, baseY, 0, 0, -Math.PI * 0.5, 0);
  if (detailed) {
    addLocalMat('wireEaveSoffit', sideSlopeGeom, gableW * 0.5, baseY - 0.27, 0, 0, Math.PI * 0.5, 0);
    addLocalMat('wireEaveSoffit', sideSlopeGeom, -gableW * 0.5, baseY - 0.27, 0, 0, -Math.PI * 0.5, 0);
  }
  sideSlopeGeom.dispose();

  // 3. Multi-layer horizontal wire-mesh underside ceiling grid + beveled satin-silver eave purlins + staggered square rafter plaques (ref10/ref14/ref19!)
  if (detailed) {
    const [wx0, wy0, wz0] = toWorld(0, baseY - 0.06, 0);
    local.addPlane('wireEaveSoffit', totalW * 0.94, totalD * 0.94, wx0, wy0, wz0, -Math.PI * 0.5, rotY, 0, 0.42, 0.42);
    local.addBox('brushedSilver', width, 0.16, 0.16, ...toWorld(0, baseY - 0.11, depth * 0.5), 0, rotY, 0);
    local.addBox('brushedSilver', width, 0.16, 0.16, ...toWorld(0, baseY - 0.11, -depth * 0.5), 0, rotY, 0);
    local.addBox('brushedSilver', 0.16, 0.16, depth, ...toWorld(width * 0.5, baseY - 0.11, 0), 0, rotY, 0);
    local.addBox('brushedSilver', 0.16, 0.16, depth, ...toWorld(-width * 0.5, baseY - 0.11, 0), 0, rotY, 0);
    local.addBox('brightSilver', width + 0.06, 0.04, 0.20, ...toWorld(0, baseY - 0.20, depth * 0.5), 0, rotY, 0);
    local.addBox('brightSilver', width + 0.06, 0.04, 0.20, ...toWorld(0, baseY - 0.20, -depth * 0.5), 0, rotY, 0);
    local.addBox('brightSilver', 0.20, 0.04, depth + 0.06, ...toWorld(width * 0.5, baseY - 0.20, 0), 0, rotY, 0);
    local.addBox('brightSilver', 0.20, 0.04, depth + 0.06, ...toWorld(-width * 0.5, baseY - 0.20, 0), 0, rotY, 0);
  }
  if (detailed) {
    // Double-tier staggered openwork square rafter-end frieze tucked right under front & back eaves (exact ref19.jpg!)
    const rfW = totalW * 0.88;
    const rfZ = totalD * 0.5 - 0.28;
    local.addPlane('rafterFriezeMat', rfW, 0.54, ...toWorld(0, baseY - 0.34, rfZ), 0, rotY, 0, 0.28, 1.0);
    local.addPlane('rafterFriezeMat', rfW, 0.54, ...toWorld(0, baseY - 0.34, -rfZ), 0, rotY + Math.PI, 0, 0.28, 1.0);
    // Rhythmic row of delicate hanging antique-brass soffit wind bells under the backlit eave mesh (exact ref15.jpg detail!)
    if (chimes) {
      const bellSteps = Math.max(2, Math.min(6, Math.floor(totalW / 3.2)));
      for (let b = 0; b <= bellSteps; b++) {
        const bx = (b / bellSteps - 0.5) * (totalW * 0.72);
        emitWindChime(local, ...toWorld(bx, baseY - 0.12, totalD * 0.5 - 0.62), 0.72);
        emitWindChime(local, ...toWorld(bx, baseY - 0.12, -(totalD * 0.5 - 0.62)), 0.72);
      }
    }
  }

  // 4. Straight main ridge (正脊) with wire-mesh fretwork crest + Chiwen dragon finials + central Baoding spire
  const ridgeH = 0.62;
  if (detailed) {
    local.addBox('brightSilver', gableW + 0.24, 0.14, 0.16, ...toWorld(0, topY + 0.04, 0), 0, rotY, 0);
    local.addPlane('wireStructure', gableW, ridgeH, ...toWorld(0, topY + ridgeH * 0.5, 0), 0, rotY, 0, 0.55, 0.55);
    local.addBox('brightSilver', gableW + 0.28, 0.09, 0.12, ...toWorld(0, topY + ridgeH, 0), 0, rotY, 0);
  } else {
    // Distant outer-mountain roof ridge (>200-1820m): single crisp bright ridge beam (cuts 75% far brightSilver micro-boxes!)
    local.addBox('brightSilver', gableW + 0.30, 0.42, 0.22, ...toWorld(0, topY + 0.24, 0), 0, rotY, 0);
  }

  // Hollow wire-art Chiwen dragon finials at both ends of straight ridge (bold iconic ref8.png / ref11.jpg silhouette!)
  if (chiwen && detailed) {
    const chiwenSize = Math.min(1.88, Math.max(0.95, ridgeHeight * 0.44));
    local.addPlane(
      'chiwenMat',
      chiwenSize,
      chiwenSize * 1.15,
      ...toWorld(gableW * 0.5 + 0.14, topY + ridgeH + chiwenSize * 0.44, 0),
      0,
      rotY,
      0
    );
    local.addPlane(
      'chiwenMat',
      chiwenSize,
      chiwenSize * 1.15,
      ...toWorld(-gableW * 0.5 - 0.14, topY + ridgeH + chiwenSize * 0.44, 0),
      0,
      rotY + Math.PI,
      0
    );
  }

  // Towering Multi-Tier Hollow Wire-Mesh Lotus Gourd Baoding Finial (宝顶 + 火焰云翼, faithful to ref3.jpg & ref8.png!)
  if (spire) {
    const sy = topY + ridgeH;
    if (detailed) {
      const spSegs = 8;
      local.addCyl('wireStructure', 0.34, 0.46, 0.36, spSegs, ...toWorld(0, sy + 0.18, 0), 0, rotY, 0, true, 0.75);
      local.addCyl('brightSilver', 0.40, 0.40, 0.05, spSegs, ...toWorld(0, sy + 0.36, 0), 0, rotY, 0, true);
      local.addCyl('wireStructure', 0.24, 0.34, 0.42, spSegs, ...toWorld(0, sy + 0.58, 0), 0, rotY, 0, true, 0.75);
      local.addCyl('wireStructure', 0.34, 0.22, 0.42, spSegs, ...toWorld(0, sy + 0.98, 0), 0, rotY, 0, true, 0.75);
      local.addCyl('brightSilver', 0.28, 0.28, 0.045, spSegs, ...toWorld(0, sy + 1.20, 0), 0, rotY, 0, true);
      local.addCyl('wireStructure', 0.22, 0.16, 0.46, spSegs, ...toWorld(0, sy + 1.44, 0), 0, rotY, 0, true, 0.75);
      local.addCyl('brightSilver', 0.03, 0.22, 0.44, spSegs, ...toWorld(0, sy + 1.88, 0), 0, rotY, 0, true);
      local.addPlane('chiwenMat', 0.62, 0.72, ...toWorld(0.46, sy + 0.42, 0), 0, rotY, 0);
      local.addPlane('chiwenMat', 0.62, 0.72, ...toWorld(-0.46, sy + 0.42, 0), 0, rotY + Math.PI, 0);
    } else {
      // Distant outer-mountain spire (>200-1820m): crisp 4-sided 2.0m silver spire in 8 triangles!
      local.addCyl('brightSilver', 0.04, 0.38, 1.95, 4, ...toWorld(0, topY + 1.32, 0), 0, rotY, 0, true);
    }
  }

  // 5. Visible Triangular Gables (山花) + Straight Bargeboards (博风板) + XuanYu Diamond Medallion (悬鱼, ref8.png!)
  if (detailed) {
    const gableHalfD = totalD * 0.26;
    const gableH = topY - upperBreakY;
    const bargeLen = Math.hypot(gableHalfD, gableH);
    const bargePitch = Math.atan2(gableH, gableHalfD);

    for (const sx of [-1, 1]) {
      const gx = sx * gableW * 0.5;
      const triShape = new THREE.Shape();
      triShape.moveTo(-gableHalfD, 0);
      triShape.lineTo(gableHalfD, 0);
      triShape.lineTo(0, gableH);
      triShape.closePath();
      const triGeom = new THREE.ShapeGeometry(triShape);
      const tuv = triGeom.attributes.uv;
      for (let i = 0; i < tuv.count; i++) {
        tuv.setXY(i, tuv.getX(i) * 0.38, tuv.getY(i) * 0.38);
      }
      addLocalMat('wireStructure', triGeom, gx, upperBreakY, 0, 0, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0);
      triGeom.dispose();

      local.addBox('brightSilver', 0.14, 0.14, gableHalfD * 2.04, ...toWorld(gx, upperBreakY, 0), 0, rotY, 0);

      for (const sz of [-1, 1]) {
        local.addBox(
          'brightSilver',
          0.18,
          0.16,
          bargeLen + 0.16,
          ...toWorld(gx, upperBreakY + gableH * 0.5, sz * gableHalfD * 0.5),
          sz * bargePitch,
          rotY,
          0
        );
        const cX = sx * totalW * 0.5;
        const cZ = sz * (totalD * 0.5 + cornerLift * 0.42);
        const cY = baseY + cornerLift + 0.08;
        const rX = gx;
        const rZ = sz * gableHalfD;
        const rY = upperBreakY + 0.08;
        const dX = cX - rX;
        const dY = cY - rY;
        const dZ = cZ - rZ;
        const hLen = Math.hypot(dX, dY, dZ);
        const hYaw = Math.atan2(dX, dZ);
        const hPitch = Math.atan2(dY, Math.hypot(dX, dZ));
        local.addBox(
          'brightSilver',
          0.14,
          0.22,
          hLen,
          ...toWorld((rX + cX) * 0.5, (rY + cY) * 0.5, (rZ + cZ) * 0.5),
          -hPitch,
          rotY + hYaw,
          0
        );
        const finH = 0.24;
        local.addBox(
          'wireStructure',
          0.045,
          finH,
          hLen * 0.86,
          ...toWorld((rX + cX) * 0.5, (rY + cY) * 0.5 + finH * 0.52, (rZ + cZ) * 0.5),
          -hPitch,
          rotY + hYaw,
          0,
          0.55
        );
        local.addBox(
          'brightSilver',
          0.08,
          0.06,
          hLen * 0.88,
          ...toWorld((rX + cX) * 0.5, (rY + cY) * 0.5 + finH + 0.03, (rZ + cZ) * 0.5),
          -hPitch,
          rotY + hYaw,
          0
        );
        const bLen = Math.min(2.15, hLen * 0.62);
        const bt = 0.68;
        const bx = THREE.MathUtils.lerp(rX, cX, bt);
        const by = THREE.MathUtils.lerp(rY, cY, bt) + 0.34;
        const bz = THREE.MathUtils.lerp(rZ, cZ, bt);
        local.addPlane(
          'ridgeBeastsMat',
          bLen,
          bLen * 0.32,
          ...toWorld(bx, by, bz),
          0,
          rotY + hYaw + Math.PI * 0.5,
          -hPitch * 0.55
        );
        if (chimes) {
          emitWindChime(local, ...toWorld(cX - sx * 0.45, cY - 0.18, cZ - sz * 0.45), 1.0, { tiered: true });
        }
      }

      const xySize = Math.min(gableH * 0.78, gableHalfD * 0.82);
      local.addPlane(
        'xuanyuMat',
        xySize,
        xySize,
        ...toWorld(gx + sx * 0.09, upperBreakY + gableH * 0.56, 0),
        0,
        rotY + (sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5),
        0
      );
    }
  } else {
    // Lightweight 2-triangle DoubleSide gable infill for LOD1/midground roofs so gable ends never look hollow!
    const gableHalfD = totalD * 0.26;
    const gableH = topY - upperBreakY;
    const triShape = new THREE.Shape();
    triShape.moveTo(-gableHalfD, 0);
    triShape.lineTo(gableHalfD, 0);
    triShape.lineTo(0, gableH);
    triShape.closePath();
    const triGeom = new THREE.ShapeGeometry(triShape);
    const tuv = triGeom.attributes.uv;
    for (let i = 0; i < tuv.count; i++) {
      tuv.setXY(i, tuv.getX(i) * 0.38, tuv.getY(i) * 0.38);
    }
    for (const sx of [-1, 1]) {
      addLocalMat('wireRoofTile', triGeom, sx * gableW * 0.5, upperBreakY, 0, 0, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0);
    }
    triGeom.dispose();
  }

  // 6. Slender Hollow Wire-Mesh Tubular Tiles (纤细银丝筒瓦) + Laser-Cut Wadang & Dishui!
  // Curated hero roofs (detailed=true) keep 100% 3D tubular tiles + Wadang + Dishui;
  // Far-distance outer roofs (detailed=false, 200m-1,800m) use analytical anti-aliased procedural tile ribs in farRoof shader
  // -> eliminates ~21M sub-pixel 0.1px cylinders/quads & 36 redundant wadangMat draw calls/frame with ZERO visual loss!
  if (detailed) {
    const tileR = Math.min(0.105, tileSpacing * 0.24);
    const slopeLen = Math.hypot(frontSlopeD, ridgeHeight);
    const slopePitch = Math.atan2(ridgeHeight, frontSlopeD);
    const numFrontTiles = Math.max(6, Math.floor((totalW - 0.5) / tileSpacing));
    const hipHalfSpan = Math.max(0.1, (totalW - gableW) * 0.5);

    for (const sz of [-1, 1]) {
      for (let i = 0; i <= numFrontTiles; i++) {
        const u = i / numFrontTiles;
        const lx = (u - 0.5) * (totalW - 0.45);
        const edgeDist = Math.abs(u - 0.5) * 2.0;
        const cornerF = Math.pow(Math.max(0, (edgeDist - 0.66) / 0.34), 2.1);
        const eaveLift = cornerF * cornerLift;
        const flareZ = cornerF * cornerLift * 0.42;

        // Exact hip-ridge clipping parameter vzStart (0 inside gableW, smoothly rising toward 1 near outer corner!)
        const vzStart = Math.min(0.88, Math.max(0, (Math.abs(lx) - gableW * 0.5) / hipHalfSpan));
        const frac = 1.0 - vzStart;
        const tileLen = slopeLen * frac;
        const vzMid = (vzStart + 1.0) * 0.5;

        // Hollow wire-mesh tubular tile starting cleanly at ridge or hip line and terminating at eave!
        const midZ = sz * (frontSlopeD * vzMid + flareZ * vzMid);
        const midY = baseY + ridgeHeight * (1.0 - vzMid) + eaveLift * vzMid + tileR * 0.32;
        if (tileLen > 0.35) {
          local.addCyl(
            'wireRoofTile',
            tileR,
            tileR,
            tileLen,
            6,
            ...toWorld(lx, midY, midZ),
            sz * (Math.PI * 0.5 + slopePitch),
            rotY,
            0,
            true,
            0.55
          );
        }

        // Laser-cut circular Wadang (瓦当) cap at the eave end of EVERY tubular tile
        const endZ = sz * (frontSlopeD + flareZ + 0.04);
        const endY = baseY + eaveLift + tileR * 0.55;
        local.addPlane(
          'wadangMat',
          tileR * 2.35,
          tileR * 2.35,
          ...toWorld(lx, endY, endZ),
          0,
          rotY + (sz > 0 ? 0 : Math.PI),
          0
        );

        // Laser-cut pointed Dishui (滴水) drip ornament between adjacent tubular tiles!
        if (i < numFrontTiles) {
          const nextLx = ((i + 1) / numFrontTiles - 0.5) * (totalW - 0.45);
          const mx = (lx + nextLx) * 0.5;
          local.addPlane(
            'dishuiMat',
            tileSpacing * 0.72,
            tileR * 1.95,
            ...toWorld(mx, endY - tileR * 1.25, endZ - sz * 0.02),
            0,
            rotY + (sz > 0 ? 0 : Math.PI),
            0
          );
        }
      }
    }

    // Side hip Wadang & Dishui along Left & Right eaves (curated/hero roofs only!)
    const numSideTiles = Math.max(4, Math.floor((totalD - 0.6) / (tileSpacing * 1.1)));
    for (const sx of [-1, 1]) {
      for (let i = 0; i <= numSideTiles; i++) {
        const u = i / numSideTiles;
        const lz = (u - 0.5) * (totalD - 0.6);
        const edgeDist = Math.abs(u - 0.5) * 2.0;
        const cornerF = Math.pow(Math.max(0, (edgeDist - 0.68) / 0.32), 2.15);
        const eaveLift = cornerF * cornerLift * 0.85;
        const endX = sx * (totalW * 0.5 + 0.04);
        const endY = baseY + eaveLift + tileR * 0.5;
        local.addPlane(
          'wadangMat',
          tileR * 2.25,
          tileR * 2.25,
          ...toWorld(endX, endY, lz),
          0,
          rotY + (sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5),
          0
        );
        if (i < numSideTiles) {
          const nextLz = ((i + 1) / numSideTiles - 0.5) * (totalD - 0.6);
          local.addPlane(
            'dishuiMat',
            tileSpacing * 0.7,
            tileR * 1.85,
            ...toWorld(endX - sx * 0.02, endY - tileR * 1.2, (lz + nextLz) * 0.5),
            0,
            rotY + (sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5),
            0
          );
        }
      }
    }
  }
}

/**
 * Clean straight-eave double-slope wire-mesh corridor roof (ref1.jpg, ref18.jpg)
 * ("较短的一些装饰性结构使用直线屋檐").
 */
export function emitStraightCorridorRoof(col, cx, baseY, cz, length, width, { ridgeH = 1.65, rotY = 0, detailed = true } = {}) {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, ly, lz) => [cx + lx * cosR + lz * sinR, ly, cz - lx * sinR + lz * cosR];

  const halfW = width * 0.5;
  const slopeLen = Math.hypot(halfW, ridgeH);
  const pitch = Math.atan2(ridgeH, halfW);

  // Two clean straight wire-mesh slopes (+ multi-layer soffit on hero/detailed corridors; skipped on opaque far-LOD roofs!)
  const sg = buildRoofSlopeMesh(length, length, halfW, ridgeH, 0, 0, detailed ? 10 : 2, detailed ? 3 : 1);
  const [wx0, wy0, wz0] = toWorld(0, baseY, 0);
  col.addTRS('wireRoofTile', sg, wx0, wy0, wz0, 0, rotY + Math.PI * 0.5, 0);
  col.addTRS('wireRoofTile', sg, wx0, wy0, wz0, 0, rotY - Math.PI * 0.5, 0);
  if (detailed) {
    col.addTRS('wireEaveSoffit', sg, wx0, wy0 - 0.25, wz0, 0, rotY + Math.PI * 0.5, 0);
    col.addTRS('wireEaveSoffit', sg, wx0, wy0 - 0.25, wz0, 0, rotY - Math.PI * 0.5, 0);
  }
  sg.dispose();

  // Straight ridge beam & wire crest
  if (detailed) {
    col.addBox('brightSilver', 0.14, 0.14, length, ...toWorld(0, baseY + ridgeH, 0), 0, rotY, 0);
    col.addPlane('wireStructure', length, 0.42, ...toWorld(0, baseY + ridgeH + 0.22, 0), 0, rotY + Math.PI * 0.5, 0, 0.5, 0.5);
    col.addBox('brightSilver', 0.1, 0.08, length, ...toWorld(0, baseY + ridgeH + 0.42, 0), 0, rotY, 0);
  } else {
    col.addBox('brightSilver', 0.18, 0.36, length, ...toWorld(0, baseY + ridgeH + 0.16, 0), 0, rotY, 0);
  }

  // Tubular tiles + Wadang along both corridor eaves (curated/hero corridors ONLY; 300-1800m far corridors use analytical farRoof tile ribs -> cuts ~11M sub-pixel tris!)
  if (detailed) {
    const spacing = 0.52;
    const count = Math.max(4, Math.floor(length / spacing));
    for (const sx of [-1, 1]) {
      for (let i = 0; i <= count; i++) {
        const lz = (i / count - 0.5) * (length - 0.3);
        col.addCyl(
          'wireRoofTile',
          0.11,
          0.11,
          slopeLen,
          6,
          ...toWorld(sx * halfW * 0.5, baseY + ridgeH * 0.5 + 0.06, lz),
          0,
          rotY,
          -sx * (Math.PI * 0.5 + pitch),
          true,
          0.55
        );
        col.addPlane(
          'wadangMat',
          0.26,
          0.26,
          ...toWorld(sx * (halfW + 0.03), baseY + 0.06, lz),
          0,
          rotY + (sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5),
          0
        );
        if (i < count) {
          const nextLz = ((i + 1) / count - 0.5) * (length - 0.3);
          col.addPlane(
            'dishuiMat',
            spacing * 0.68,
            0.22,
            ...toWorld(sx * (halfW + 0.01), baseY - 0.1, (lz + nextLz) * 0.5),
            0,
            rotY + (sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5),
            0
          );
        }
      }
    }
  }
}

/**
 * Octagonal upturned silver-wire pavilion roof + optional radial wire-mesh Caisson Dome (藻井)
 * + sculpted gleaming chrome Coiled Dragon centerpiece (faithful to ref16.jpg!).
 */
export function emitOctagonalRoof(
  col,
  cx,
  baseY,
  cz,
  radius,
  { height = 4.6, cornerLift = 0.85, dragonCaisson = false, detailed = true } = {}
) {
  const sides = 8;
  const sideW = 2 * radius * Math.sin(Math.PI / sides);
  const apothem = radius * Math.cos(Math.PI / sides);

  // 8 triangular roof facets with upturned tips
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const am = (a0 + a1) * 0.5;

    // Build tapered curved facet from apex to octagonal eave
    const segR = detailed ? 5 : 2;
    const segW = detailed ? 4 : 1;
    const g = new THREE.BufferGeometry();
    const pos = [];
    const uv = [];
    const idx = [];

    for (let ir = 0; ir <= segR; ir++) {
      // For Dragon Caisson dome (ref16.jpg), open a luminous central sky oculus so bright overcast sky silhouettes the chrome dragon!
      const vrMin = dragonCaisson ? 0.34 : 0.0;
      const vr = vrMin + (ir / segR) * (1.0 - vrMin); // vrMin -> 1 eave
      const sag = Math.sin(vr * Math.PI) * -0.15 * height;
      const y = baseY + THREE.MathUtils.lerp(height, 0, vr) + sag;
      const rEdge = THREE.MathUtils.lerp(0.18, radius, vr);

      for (let iw = 0; iw <= segW; iw++) {
        const uw = iw / segW;
        const a = THREE.MathUtils.lerp(a0, a1, uw);
        const cornerD = Math.abs(uw - 0.5) * 2.0;
        const lift = Math.pow(cornerD, 2.2) * Math.pow(vr, 1.9) * cornerLift;
        const r = rEdge + lift * 0.35;
        pos.push(cx + Math.cos(a) * r, y + lift, cz + Math.sin(a) * r);
        uv.push(uw * sideW * vr * 0.42, vr * radius * 0.42);
      }
    }
    for (let ir = 0; ir < segR; ir++) {
      for (let iw = 0; iw < segW; iw++) {
        const a = ir * (segW + 1) + iw;
        const b = a + 1;
        const c = a + (segW + 1);
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    col.add('wireRoofTile', g);
    g.dispose();

    // Crisp bright hip rib running along each of the 8 corners (curated/hero roofs only; sub-pixel 13cm boxes skipped at >200-1820m!)
    const tipX = cx + Math.cos(a0) * (radius + cornerLift * 0.35);
    const tipZ = cz + Math.sin(a0) * (radius + cornerLift * 0.35);
    const tipY = baseY + cornerLift;
    if (detailed) {
      const topFrac = dragonCaisson ? 0.34 : 0.0;
      const topRad = THREE.MathUtils.lerp(0.18, radius, topFrac);
      const topSag = Math.sin(topFrac * Math.PI) * -0.15 * height;
      const topX = cx + Math.cos(a0) * topRad;
      const topZ = cz + Math.sin(a0) * topRad;
      const topRibY = baseY + THREE.MathUtils.lerp(height, 0, topFrac) + topSag;
      const dx = tipX - topX;
      const dy = tipY - topRibY;
      const dz = tipZ - topZ;
      const ribLen = Math.hypot(dx, dy, dz);
      const yaw = Math.atan2(dx, dz);
      const pitch = Math.atan2(dy, Math.hypot(dx, dz));
      col.addBox(
        'brightSilver',
        0.13,
        0.22,
        ribLen,
        (topX + tipX) * 0.5,
        (topRibY + tipY) * 0.5,
        (topZ + tipZ) * 0.5,
        -pitch,
        yaw,
        0
      );
    }

    // Wadang medallions & wind chime along each octagonal eave edge (curated/hero roofs only; sub-pixel at >200m!)
    if (detailed) {
      const edgeTiles = Math.max(4, Math.round(sideW / 0.56));
      for (let t = 0; t <= edgeTiles; t++) {
        const u = t / edgeTiles;
        const a = THREE.MathUtils.lerp(a0, a1, u);
        const lift = Math.pow(Math.abs(u - 0.5) * 2.0, 2.2) * cornerLift;
        const r = radius + lift * 0.35;
        col.addPlane('wadangMat', 0.28, 0.28, cx + Math.cos(a) * r, baseY + lift + 0.05, cz + Math.sin(a) * r, 0, -am + Math.PI * 0.5, 0);
      }
      emitWindChime(col, tipX * 0.96 + cx * 0.04, tipY - 0.14, tipZ * 0.96 + cz * 0.04, 1.05, { tiered: true });
    }
  }

  // Towering central octagonal lotus Baoding spire (or raised sculpted oculus skylight curb when dragonCaisson=true!)
  if (!dragonCaisson) {
    const sy = baseY + height;
    if (detailed) {
      col.addCyl('brightSilver', 0.42, 0.62, 0.42, 8, cx, sy + 0.16, cz, 0, 0, 0, true);
      col.addCyl('wireStructure', 0.28, 0.38, 1.1, 8, cx, sy + 0.9, cz, 0, 0, 0, true, 0.7);
      col.addCyl('brightSilver', 0.04, 0.3, 0.85, 8, cx, sy + 1.85, cz, 0, 0, 0, true);
    } else {
      col.addCyl('brightSilver', 0.04, 0.48, 2.1, 4, cx, sy + 1.0, cz, 0, 0, 0, true);
    }
  } else {
    // Crisp architectural octagonal skylight cornice collar crowning the open oculus rim (looks finished from above & below!)
    const rimFrac = 0.34;
    const rimR = THREE.MathUtils.lerp(0.18, radius, rimFrac);
    const rimY = baseY + THREE.MathUtils.lerp(height, 0, rimFrac) + Math.sin(rimFrac * Math.PI) * -0.15 * height;
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2;
      const a1 = ((i + 1) / 8) * Math.PI * 2;
      const mx = cx + (Math.cos(a0) + Math.cos(a1)) * 0.5 * rimR;
      const mz = cz + (Math.sin(a0) + Math.sin(a1)) * 0.5 * rimR;
      const sl = 2 * rimR * Math.sin(Math.PI / 8) + 0.12;
      col.addBox('brightSilver', 0.22, 0.32, sl, mx, rimY + 0.16, mz, 0, -(a0 + a1) * 0.5, 0);
      col.addBox('darkPewter', 0.28, 0.08, sl + 0.06, mx, rimY + 0.35, mz, 0, -(a0 + a1) * 0.5, 0);
    }
  }

  // Iconic Open-Sky Radial Wire-Mesh Caisson Dome (藻井) + Hexagonal Skylight Web + Sculpted Chrome Dragon (ref16.jpg!)
  if (dragonCaisson) {
    const ringRadii = [apothem * 0.84, apothem * 0.56];
    const ringHeights = [baseY + 0.35, baseY + 1.38];

    for (let r = 0; r < ringRadii.length; r++) {
      const rr = ringRadii[r];
      const ry = ringHeights[r];
      // Hollow wire-mesh octagonal/circular caisson drum
      col.addCyl('wireEaveSoffit', rr, rr * 1.06, 0.68, 16, cx, ry, cz, 0, 0, 0, true, 0.65);
      // Crisp dark pewter octagonal framing ring
      const segs = 8;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const mx = cx + (Math.cos(a0) + Math.cos(a1)) * 0.5 * rr;
        const mz = cz + (Math.sin(a0) + Math.sin(a1)) * 0.5 * rr;
        const sl = 2 * rr * Math.sin(Math.PI / segs);
        col.addBox('darkPewter', 0.18, 0.20, sl, mx, ry - 0.26, mz, 0, -(a0 + a1) * 0.5, 0);
      }
    }

    // Iconic central hexagonal open-sky skylight frame & 6 radial skylight struts + ref16.jpg woven central wire-mesh hexagon & circular halo ring!
    const hexR = apothem * 0.19;
    const skyY = baseY + 2.55;
    // Fine translucent woven silver wire-mesh filling the central hexagonal skylight (exact ref16.jpg centerpiece!)
    const hexMesh = new THREE.CircleGeometry(hexR * 0.98, 6);
    hexMesh.rotateX(-Math.PI * 0.5);
    col.addTRS('wireStructure', hexMesh, cx, skyY + 0.02, cz, 0, Math.PI / 6, 0);
    hexMesh.dispose();
    // Layered circular wire-mesh inner halo drum framing the coiled dragon (exact ref16.jpg architectural signature!)
    const haloR = apothem * 0.50;
    const haloY = baseY + 1.55;
    col.addCyl('wireStructure', haloR, haloR * 1.04, 0.72, 24, cx, haloY, cz, 0, 0, 0, true, 0.75);
    col.addCyl('darkPewter', haloR, haloR, 0.10, 24, cx, haloY - 0.34, cz, 0, 0, 0, true);
    col.addCyl('darkPewter', haloR * 1.04, haloR * 1.04, 0.10, 24, cx, haloY + 0.34, cz, 0, 0, 0, true);
    // 8 radial openwork truss brackets tying octagonal outer ribs cleanly to the circular wire halo ring
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rMid = (haloR + apothem * 0.84) * 0.5;
      const bLen = apothem * 0.84 - haloR;
      col.addBox('wireStructure', bLen, 0.42, 0.08, cx + Math.cos(a) * rMid, baseY + 1.15, cz + Math.sin(a) * rMid, 0, -a, 0, 0.7);
      col.addBox('darkPewter', bLen + 0.06, 0.08, 0.11, cx + Math.cos(a) * rMid, baseY + 0.92, cz + Math.sin(a) * rMid, 0, -a, 0);
    }

    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * Math.PI * 2;
      const a1 = ((i + 1) / 6) * Math.PI * 2;
      const mx = cx + (Math.cos(a0) + Math.cos(a1)) * 0.5 * hexR;
      const mz = cz + (Math.sin(a0) + Math.sin(a1)) * 0.5 * hexR;
      const sl = 2 * hexR * Math.sin(Math.PI / 6);
      col.addBox('darkPewter', 0.12, 0.14, sl + 0.08, mx, skyY, mz, 0, -(a0 + a1) * 0.5, 0);
      // Radial strut from central hexagon out to inner caisson halo ring
      const rOuter = apothem * 0.56;
      const sLen = Math.hypot(rOuter - hexR, skyY - (baseY + 1.38));
      const sPitch = Math.atan2(skyY - (baseY + 1.38), rOuter - hexR);
      col.addBox(
        'darkPewter',
        sLen,
        0.13,
        0.13,
        cx + Math.cos(a0) * (hexR + rOuter) * 0.5,
        (skyY + baseY + 1.38) * 0.5,
        cz + Math.sin(a0) * (hexR + rOuter) * 0.5,
        0,
        -a0,
        -sPitch
      );
    }

    // Sculptural Gleaming Chrome Coiled Silver Dragon suspended in the bright oculus (ref16.jpg!)
    emitChromeDragonSculpture(col, cx, baseY + 0.92, cz, radius * 0.36);
  }
}

/**
 * Sculptural coiled polished-chrome Chinese Dragon suspended inside the Dragon Caisson Dome (ref16.jpg).
 * Uses a continuous smooth tapered TubeGeometry body + swept dorsal crest blades + sculpted head & antlers.
 */
export function emitChromeDragonSculpture(col, cx, cy, cz, radius = 2.6) {
  const pts = [];
  const turns = 1.68;
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * Math.PI * 2 * turns;
    const r = THREE.MathUtils.lerp(radius * 0.92, radius * 0.14, Math.pow(t, 0.85));
    const y = cy + Math.sin(t * Math.PI * 3.2) * 0.36 - t * 0.72;
    pts.push(new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);

  // Smooth continuous tapered spline tube (zero discontinuous pipe joints!)
  const tubSegs = 96;
  const radSegs = 14;
  const tubeGeom = new THREE.TubeGeometry(curve, tubSegs, 0.32, radSegs, false);
  const posAttr = tubeGeom.attributes.position;
  for (let i = 0; i <= tubSegs; i++) {
    const t = i / tubSegs;
    const center = curve.getPointAt(t);
    // Taper smoothly from slender tail tip -> thick sinuous torso -> sculpted neck
    const taper = THREE.MathUtils.lerp(0.24, 1.0, Math.pow(Math.sin(Math.min(1, t * 1.08) * Math.PI * 0.78), 0.7));
    for (let j = 0; j <= radSegs; j++) {
      const idx = i * (radSegs + 1) + j;
      const vx = posAttr.getX(idx) - center.x;
      const vy = posAttr.getY(idx) - center.y;
      const vz = posAttr.getZ(idx) - center.z;
      posAttr.setXYZ(idx, center.x + vx * taper, center.y + vy * taper, center.z + vz * taper);
    }
  }
  tubeGeom.computeVertexNormals();
  col.add('mirrorChrome', tubeGeom);
  tubeGeom.dispose();

  // Flowing overlapping sculptural chrome dragon armor scale bands + flame dorsal fin-crests (ref16.jpg!)
  for (let i = 2; i < 60; i++) {
    const t = i / 62;
    const p = curve.getPointAt(t);
    const tang = curve.getTangentAt(t).normalize();
    const taper = THREE.MathUtils.lerp(0.26, 1.02, Math.pow(Math.sin(Math.min(1, t * 1.08) * Math.PI * 0.78), 0.7));
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tang);

    // Layered overlapping sculpted V-chevron armored chrome dragon scale plates along BOTH flanks (ref16.jpg!)
    if (i % 2 === 0) {
      const collar = new THREE.TorusGeometry(0.32 * taper, 0.036 * taper, 6, 12);
      collar.rotateX(Math.PI * 0.5);
      const cm = new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1));
      col.add('darkPewter', collar, cm);
      collar.dispose();
      // Flank scale armor blades jutting sharply outward & rearward so looking up reads as articulated chrome plates (NOT smooth pipe!)
      const outDirS = new THREE.Vector3(p.x - cx, 0, p.z - cz).normalize();
      const scalePlate = buildCuppedLotusPetalGeometry(0.34 * taper + 0.08, 0.16 * taper + 0.04, 0.07 * taper, 0.024, 2, 4);
      for (const flk of [-1, 1]) {
        const sDir = tang.clone().multiplyScalar(-0.72).add(outDirS.clone().multiplyScalar(flk * 0.58)).add(new THREE.Vector3(0, -0.35, 0)).normalize();
        const qS = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), sDir);
        const mS = new THREE.Matrix4().compose(
          new THREE.Vector3(p.x + outDirS.x * flk * 0.24 * taper, p.y - 0.14 * taper, p.z + outDirS.z * flk * 0.24 * taper),
          qS,
          new THREE.Vector3(1, 1, 1)
        );
        col.add(flk > 0 ? 'mirrorChrome' : 'brightSilver', scalePlate, mS);
      }
      scalePlate.dispose();
    }

    // Sweeping curved sculptural chrome dorsal flame-fin blades along entire spine (ref16.jpg — flowing forged blades, zero stiff cones!)
    if (i % 2 === 0 && i > 4) {
      const finLen = (0.58 + (t > 0.62 ? (t - 0.62) * 1.55 : 0)) * (radius / 2.6) * (0.52 + 0.48 * taper);
      const finW = (0.19 * taper + 0.05) * (radius / 2.6);
      const fin = buildCuppedLotusPetalGeometry(finLen, finW, finLen * 0.24, 0.032, 3, 5);
      const outDir = new THREE.Vector3(p.x - cx, 0, p.z - cz).normalize();
      const finDir = tang.clone().multiplyScalar(-0.52).add(outDir.multiplyScalar(0.74)).add(new THREE.Vector3(0, -0.32, 0)).normalize();
      const qFin = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), finDir);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(p.x + outDir.x * 0.14 * taper, p.y - 0.04, p.z + outDir.z * 0.14 * taper),
        qFin,
        new THREE.Vector3(1, 1, 1)
      );
      col.add(i % 4 === 0 ? 'mirrorChrome' : 'brightSilver', fin, m);
      fin.dispose();
    }
  }

  // Flared 5-blade Sculpted Chrome Flame-Tail Fan (火焰龙尾) at tail start (t = 0)
  const tailPt = pts[0];
  const tailTang = curve.getTangentAt(0.01).normalize();
  const tailYaw = Math.atan2(-tailTang.x, -tailTang.z);
  for (let b = -2; b <= 2; b++) {
    const bLen = (0.72 - Math.abs(b) * 0.11) * (radius / 2.6);
    const fan = new THREE.ConeGeometry(0.11, bLen, 4);
    fan.scale(1.0, 1.0, 0.25);
    col.addTRS(
      b % 2 === 0 ? 'mirrorChrome' : 'brightSilver',
      fan,
      tailPt.x - tailTang.x * bLen * 0.45,
      tailPt.y - 0.05,
      tailPt.z - tailTang.z * bLen * 0.45,
      Math.PI * 0.46,
      tailYaw + b * 0.28,
      0
    );
    fan.dispose();
  }

  // Sculpted Dragon Head (tapered cranium, upper snout, articulated lower jaw, eyes, curved branching antlers & whiskers!)
  const head = pts[pts.length - 1];
  const hTang = curve.getTangentAt(0.99).normalize();
  const hYaw = Math.atan2(hTang.x, hTang.z);
  const fX = Math.sin(hYaw);
  const fZ = Math.cos(hYaw);
  const rX = fZ;
  const rZ = -fX;

  const cranium = new THREE.SphereGeometry(0.42, 20, 16);
  cranium.scale(0.88, 0.74, 1.36);
  col.addTRS('mirrorChrome', cranium, head.x, head.y - 0.14, head.z, 0.26, hYaw, 0);
  cranium.dispose();

  // Sculpted fierce cyber-silver Chinese dragon snout, flared brow/cheekbone blades & sleek tapered lower jaw (ref16.jpg!)
  const snout = new THREE.SphereGeometry(0.30, 18, 14);
  snout.scale(0.84, 0.62, 1.72);
  col.addTRS('mirrorChrome', snout, head.x + fX * 0.44, head.y - 0.20, head.z + fZ * 0.44, 0.16, hYaw, 0);
  snout.dispose();
  const noseBoss = new THREE.SphereGeometry(0.19, 14, 12);
  noseBoss.scale(1.24, 0.68, 0.90);
  col.addTRS('brightSilver', noseBoss, head.x + fX * 0.80, head.y - 0.23, head.z + fZ * 0.80, 0.12, hYaw, 0);
  noseBoss.dispose();
  // Sleeker sculpted tapered lower jaw + swept cheekbone fins so looking straight up reads fiercely sculptural (zero oval blob!)
  const jaw = new THREE.ConeGeometry(0.24, 0.78, 8);
  jaw.scale(0.92, 1.0, 0.52);
  col.addTRS('brightSilver', jaw, head.x + fX * 0.42, head.y - 0.40, head.z + fZ * 0.42, Math.PI * 0.5 + 0.36, hYaw, 0);
  jaw.dispose();
  const cheekBlade = buildCuppedLotusPetalGeometry(0.68, 0.24, 0.14, 0.04, 3, 5);
  for (const side of [-1, 1]) {
    const cDir = new THREE.Vector3(rX * side * 0.82 - fX * 0.52, -0.18, rZ * side * 0.82 - fZ * 0.52).normalize();
    const qC = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), cDir);
    const mC = new THREE.Matrix4().compose(
      new THREE.Vector3(head.x + fX * 0.12 + rX * side * 0.22, head.y - 0.28, head.z + fZ * 0.12 + rZ * side * 0.22),
      qC,
      new THREE.Vector3(1, 1, 1)
    );
    col.add('mirrorChrome', cheekBlade, mC);
  }
  cheekBlade.dispose();

  // Iconic ref16.jpg dual-tier 20-blade sculptural radial chrome-silver dragon crown-mane starburst fanning fiercely around neck & skull!
  const maneBlade = buildCuppedLotusPetalGeometry(1.06, 0.19, 0.22, 0.028, 3, 5);
  for (let m = 0; m < 20; m++) {
    const ma = (m / 20) * Math.PI * 2;
    const isOuter = m % 2 === 0;
    const sweepBack = (isOuter ? -0.44 : -0.26) - 0.20 * Math.abs(Math.sin(ma));
    const mDir = new THREE.Vector3(
      rX * Math.cos(ma) * (isOuter ? 0.92 : 0.78) + fX * sweepBack,
      (isOuter ? -0.18 : -0.06) + Math.sin(ma) * 0.36,
      rZ * Math.cos(ma) * (isOuter ? 0.92 : 0.78) + fZ * sweepBack
    ).normalize();
    const qM = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), mDir);
    const mScale = (isOuter ? 0.88 : 0.62) + 0.34 * Math.abs(Math.cos(ma));
    const mMat = new THREE.Matrix4().compose(
      new THREE.Vector3(
        head.x - fX * (isOuter ? 0.22 : 0.08) + rX * Math.cos(ma) * 0.22,
        head.y - 0.14 + Math.sin(ma) * 0.11,
        head.z - fZ * (isOuter ? 0.22 : 0.08) + rZ * Math.cos(ma) * 0.22
      ),
      qM,
      new THREE.Vector3(mScale, mScale, mScale)
    );
    col.add(isOuter ? 'mirrorChrome' : 'brightSilver', maneBlade, mMat);
  }
  maneBlade.dispose();

  // Twin curved BRANCHING deer-antler horns + long flowing whiskers + clawed forelimbs (exact ref16.jpg!)
  for (const side of [-1, 1]) {
    const antlerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(head.x + rX * side * 0.24, head.y - 0.04, head.z + rZ * side * 0.24),
      new THREE.Vector3(head.x + rX * side * 0.68 - fX * 0.38, head.y + 0.26, head.z + rZ * side * 0.68 - fZ * 0.38),
      new THREE.Vector3(head.x + rX * side * 1.18 - fX * 1.02, head.y + 0.16, head.z + rZ * side * 1.18 - fZ * 1.02),
      new THREE.Vector3(head.x + rX * side * 1.62 - fX * 1.56, head.y - 0.06, head.z + rZ * side * 1.62 - fZ * 1.56)
    ]);
    const antlerGeom = new THREE.TubeGeometry(antlerCurve, 20, 0.046, 7, false);
    col.add('mirrorChrome', antlerGeom);
    antlerGeom.dispose();

    // Secondary deer-antler tines sprouting upward/outward from main antler shaft!
    const tine1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(head.x + rX * side * 0.68 - fX * 0.38, head.y + 0.24, head.z + rZ * side * 0.68 - fZ * 0.38),
      new THREE.Vector3(head.x + rX * side * 0.96 - fX * 0.56, head.y + 0.44, head.z + rZ * side * 0.96 - fZ * 0.56),
      new THREE.Vector3(head.x + rX * side * 1.18 - fX * 0.84, head.y + 0.48, head.z + rZ * side * 1.18 - fZ * 0.84)
    ]);
    const tine1G = new THREE.TubeGeometry(tine1, 10, 0.028, 6, false);
    col.add('brightSilver', tine1G);
    tine1G.dispose();

    const tine2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(head.x + rX * side * 1.16 - fX * 1.0, head.y + 0.15, head.z + rZ * side * 1.16 - fZ * 1.0),
      new THREE.Vector3(head.x + rX * side * 1.48 - fX * 1.08, head.y + 0.32, head.z + rZ * side * 1.48 - fZ * 1.08)
    ]);
    const tine2G = new THREE.TubeGeometry(tine2, 8, 0.024, 6, false);
    col.add('brightSilver', tine2G);
    tine2G.dispose();

    const whiskerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(head.x + fX * 0.62 + rX * side * 0.18, head.y - 0.24, head.z + fZ * 0.62 + rZ * side * 0.18),
      new THREE.Vector3(head.x + fX * 0.98 + rX * side * 0.78, head.y - 0.42, head.z + fZ * 0.98 + rZ * side * 0.78),
      new THREE.Vector3(head.x + fX * 0.62 + rX * side * 1.48, head.y - 0.16, head.z + fZ * 0.62 + rZ * side * 1.48)
    ]);
    const whiskerGeom = new THREE.TubeGeometry(whiskerCurve, 16, 0.026, 6, false);
    col.add('brightSilver', whiskerGeom);
    whiskerGeom.dispose();

    // Sculpted Dragon Forelimb + Palm Joint + 3 Attached Curved Chrome Claws!
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(head.x - fX * 0.55 + rX * side * 0.28, head.y - 0.12, head.z - fZ * 0.55 + rZ * side * 0.28),
      new THREE.Vector3(head.x - fX * 0.35 + rX * side * 0.92, head.y - 0.34, head.z - fZ * 0.35 + rZ * side * 0.92),
      new THREE.Vector3(head.x + fX * 0.14 + rX * side * 1.18, head.y - 0.44, head.z + fZ * 0.14 + rZ * side * 1.18)
    ]);
    const armGeom = new THREE.TubeGeometry(armCurve, 14, 0.082, 8, false);
    col.add('mirrorChrome', armGeom);
    armGeom.dispose();
    const pawPos = armCurve.getPoint(1);
    const palm = new THREE.OctahedronGeometry(0.115, 2);
    col.addTRS('mirrorChrome', palm, pawPos.x, pawPos.y, pawPos.z);
    palm.dispose();
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.ConeGeometry(0.038, 0.30, 5);
      col.addTRS(
        'brightSilver',
        claw,
        pawPos.x + (fX * 0.10 + rX * side * 0.08 + rX * c * 0.06),
        pawPos.y - 0.06,
        pawPos.z + (fZ * 0.10 + rZ * side * 0.08 + rZ * c * 0.06),
        0.92,
        hYaw + c * 0.45 + side * 0.4,
        0
      );
      claw.dispose();
    }

    // Sculpted Brow Ridge + Glowing serene pearl eyes
    const eye = new THREE.OctahedronGeometry(0.085, 1);
    col.addTRS('lanternCore', eye, head.x + fX * 0.24 + rX * side * 0.26, head.y - 0.16, head.z + fZ * 0.24 + rZ * side * 0.26);
    eye.dispose();
  }

  // Luminous Dragon Pearl (火珠/龙珠) suspended gracefully in front of the parted jaws + chrome orbital ring!
  const pearlX = head.x + fX * 1.05;
  const pearlY = head.y - 0.42;
  const pearlZ = head.z + fZ * 1.05;
  const pearl = new THREE.OctahedronGeometry(0.22, 2);
  col.addTRS('lanternCore', pearl, pearlX, pearlY, pearlZ);
  pearl.dispose();
  const pearlHalo = new THREE.TorusGeometry(0.34, 0.025, 6, 18);
  col.addTRS('brightSilver', pearlHalo, pearlX, pearlY, pearlZ, Math.PI * 0.35, hYaw, 0.4);
  pearlHalo.dispose();

  // Sculpted Swept Double-Shelled Chrome Dragon Mane Plumes radiating cleanly backward along -hTang (zero spiky Euler cones!)
  const maneCurveGeom = buildCuppedLotusPetalGeometry(0.86, 0.30, 0.16, 0.06, 4, 6);
  for (let k = 0; k < 14; k++) {
    const ka = (k / 14) * Math.PI * 2;
    const radialOut = new THREE.Vector3(rX * Math.cos(ka) - fX * 0.58, Math.sin(ka) * 0.42 - 0.12, rZ * Math.cos(ka) - fZ * 0.58).normalize();
    const qMane = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), radialOut);
    const scaleM = 0.82 + (k % 3) * 0.18;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(head.x - fX * 0.16 + radialOut.x * 0.24, head.y - 0.10 + radialOut.y * 0.24, head.z - fZ * 0.16 + radialOut.z * 0.24),
      qMane,
      new THREE.Vector3(scaleM, scaleM, scaleM)
    );
    col.add(k % 2 === 0 ? 'mirrorChrome' : 'brightSilver', maneCurveGeom, m);
  }
  maneCurveGeom.dispose();
  // Sculpted nasal bridge crest smoothing cranium into snout
  const crest = new THREE.CylinderGeometry(0.08, 0.14, 0.52, 8);
  col.addTRS('brightSilver', crest, head.x + fX * 0.22, head.y - 0.06, head.z + fZ * 0.22, Math.PI * 0.5 + 0.14, hYaw, 0);
  crest.dispose();
}

/**
 * Helper: builds a gracefully cupped, upturned sculpted Chinese lotus petal extending radially along +Z.
 * Uses separate outer & inner shells with crisp micro-thickness so computeVertexNormals() is 100% velvety smooth!
 */
function buildCuppedLotusPetalGeometry(length, maxWidth, rise, cupDepth, segU = 6, segV = 8) {
  const geom = new THREE.BufferGeometry();
  const pos = [];
  const uv = [];
  const idx = [];
  const cols = segU + 1;
  const rows = segV + 1;
  const halfThick = Math.max(0.012, maxWidth * 0.032);

  // Two distinct vertex shells: shell 0 = inner concave face (+Y normal), shell 1 = outer convex face (-Y normal)
  for (let shell = 0; shell < 2; shell++) {
    const offY = shell === 0 ? halfThick : -halfThick;
    const baseOffset = shell * cols * rows;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = base, 1 = poised lotus tip
      const widthProfile = Math.sin(Math.pow(v, 0.72) * Math.PI) * (1.0 - 0.12 * v);
      const halfW = maxWidth * 0.5 * widthProfile;
      const zBase = length * (v * 0.88 + Math.sin(v * Math.PI) * 0.12);
      const yBase = rise * Math.pow(v, 1.38) + Math.sin(v * Math.PI) * rise * 0.14;
      const taperThick = offY * Math.sin(v * Math.PI);

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const s = (u - 0.5) * 2.0;
        const x = s * halfW;
        const cup = (s * s) * cupDepth * Math.sin(v * Math.PI);
        const edgePinch = 1.0 - s * s * 0.75;
        pos.push(x, yBase + cup + taperThick * edgePinch, zBase - cup * 0.32);
        uv.push(u, v);
      }
    }
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = baseOffset + iv * cols + iu;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        if (shell === 0) {
          idx.push(a, c, b, b, c, d);
        } else {
          idx.push(a, b, c, b, d, c);
        }
      }
    }
  }

  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Sculptural serene satin-silver & openwork-filigree blooming Chinese Lotus (faithful to ref22.jpg).
 * Rebuilt with symmetrical double-curved cupped petals (zero jagged twisted cones!).
 */
export function emitSilverLotusSculpture(col, cx, cy, cz, scale = 1.0) {
  // Smooth-shaded 16-segment multi-tiered Xumizuo lotus pedestal base
  const pSeg = 16;
  col.addCyl('plinthSlate', 1.08 * scale, 1.26 * scale, 0.24 * scale, pSeg, cx, cy + 0.12 * scale, cz, 0, 0, 0, true);
  col.addCyl('darkPewter', 0.96 * scale, 1.02 * scale, 0.12 * scale, pSeg, cx, cy + 0.29 * scale, cz, 0, 0, 0, true);
  col.addCyl('brushedSilver', 0.86 * scale, 1.00 * scale, 0.20 * scale, pSeg, cx, cy + 0.43 * scale, cz, 0, 0, 0, true);
  col.addCyl('brightSilver', 0.74 * scale, 0.84 * scale, 0.12 * scale, pSeg, cx, cy + 0.58 * scale, cz);

  // 3 symmetrical blooming concentric tiers of gracefully cupped luminous pearl-silver & wire-mesh lotus petals (ref22.jpg!)
  const tiers = [
    { count: 12, rad: 0.42, len: 1.08, w: 0.56, rise: 0.58, cup: 0.14, y: 0.58, phase: 0, mat: 'satinLotusSilver' },
    { count: 10, rad: 0.30, len: 0.92, w: 0.48, rise: 0.84, cup: 0.13, y: 0.66, phase: Math.PI / 10, mat: 'satinLotusSilver' },
    { count: 8, rad: 0.18, len: 0.72, w: 0.38, rise: 0.96, cup: 0.11, y: 0.74, phase: Math.PI / 8, mat: 'brightSilver' }
  ];
  for (let t = 0; t < tiers.length; t++) {
    const tr = tiers[t];
    const petalGeom = buildCuppedLotusPetalGeometry(
      tr.len * scale,
      tr.w * scale,
      tr.rise * scale,
      tr.cup * scale,
      4,
      5
    );
    for (let i = 0; i < tr.count; i++) {
      const a = (i / tr.count) * Math.PI * 2 + tr.phase;
      const px = cx + Math.sin(a) * tr.rad * scale;
      const pz = cz + Math.cos(a) * tr.rad * scale;
      col.addTRS(tr.mat, petalGeom, px, cy + tr.y * scale, pz, 0, a, 0);
    }
    petalGeom.dispose();
  }

  // Delicate translucent silver-wire petal filigree halo alternating between middle & outer petals
  const wirePetalGeom = buildCuppedLotusPetalGeometry(1.16 * scale, 0.44 * scale, 0.78 * scale, 0.12 * scale, 3, 4);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 16;
    col.addTRS(
      'wireStructure',
      wirePetalGeom,
      cx + Math.sin(a) * 0.36 * scale,
      cy + 0.62 * scale,
      cz + Math.cos(a) * 0.36 * scale,
      0,
      a,
      0
    );
  }
  wirePetalGeom.dispose();

  // Central sculpted lotus seedpod chalice cradling a serene luminous pearl-silver orb + slim chrome orbital halo!
  col.addCyl('brushedSilver', 0.36 * scale, 0.22 * scale, 0.34 * scale, 10, cx, cy + 0.88 * scale, cz, 0, 0, 0, true);
  col.addCyl('brightSilver', 0.38 * scale, 0.38 * scale, 0.05 * scale, 10, cx, cy + 1.05 * scale, cz);
  const orb = new THREE.SphereGeometry(0.28 * scale, 12, 8);
  col.addTRS('lanternCore', orb, cx, cy + 1.36 * scale, cz);
  orb.dispose();
  const halo = new THREE.TorusGeometry(0.46 * scale, 0.022 * scale, 6, 16);
  col.addTRS('brightSilver', halo, cx, cy + 1.36 * scale, cz, Math.PI * 0.38, 0.4, 0.2);
  halo.dispose();
}

/**
 * Abstract celestial armillary / meditation chrome ring sculpture for central courtyard pavilions.
 */
export function emitArmillarySculpture(col, cx, cy, cz, scale = 1.0) {
  col.addCyl('plinthSlate', 1.15 * scale, 1.35 * scale, 0.42 * scale, 12, cx, cy + 0.21 * scale, cz);
  col.addCyl('brightSilver', 0.48 * scale, 0.72 * scale, 0.85 * scale, 12, cx, cy + 0.84 * scale, cz);
  const centerY = cy + 2.35 * scale;
  const rings = [
    [1.25, 0.055, 0.35, 0.2, 0],
    [0.98, 0.045, -0.55, 0.8, 0.4],
    [0.72, 0.038, 0.9, -0.4, 0.7]
  ];
  for (const [r, tube, rx, ry, rz] of rings) {
    const g = new THREE.TorusGeometry(r * scale, tube * scale, 10, 32);
    col.addTRS('mirrorChrome', g, cx, centerY, cz, rx, ry, rz);
    g.dispose();
  }
  const core = new THREE.OctahedronGeometry(0.24 * scale, 2);
  col.addTRS('lanternCore', core, cx, centerY, cz);
  core.dispose();
}

/**
 * Sculptural Monochrome Silver-Wire Courtyard Pine / Cloud-Tree (银丝迎客古松雕塑)
 * Satin brushed-silver curved bonsai trunk + layered translucent wire-mesh foliage canopies
 * inside an octagonal silver-slate planter — adds serene organic "一步一景" poetry in pure silver palette!
 */
export function emitSilverPineSculpture(col, cx, cy, cz, scale = 1.0, rotY = 0) {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, ly, lz) => [cx + lx * cosR + lz * sinR, cy + ly, cz - lx * sinR + lz * cosR];

  // Molded octagonal silver planter box
  col.addCyl('plinthSlate', 1.15 * scale, 1.32 * scale, 0.52 * scale, 8, cx, cy + 0.26 * scale, cz);
  col.addCyl('brightSilver', 1.26 * scale, 1.26 * scale, 0.08 * scale, 8, cx, cy + 0.54 * scale, cz);
  col.addCyl('darkPewter', 1.04 * scale, 1.04 * scale, 0.08 * scale, 8, cx, cy + 0.51 * scale, cz);

  // Sinuous sculpted satin-silver trunk (TubeGeometry along organic S-curve)
  const trunkPts = [
    new THREE.Vector3(...toWorld(0, 0.5 * scale, 0)),
    new THREE.Vector3(...toWorld(0.28 * scale, 1.55 * scale, 0.14 * scale)),
    new THREE.Vector3(...toWorld(-0.22 * scale, 2.75 * scale, -0.1 * scale)),
    new THREE.Vector3(...toWorld(0.18 * scale, 3.85 * scale, 0.08 * scale))
  ];
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  const trunkGeom = new THREE.TubeGeometry(trunkCurve, 14, 0.15 * scale, 8, false);
  col.add('brushedSilver', trunkGeom);
  trunkGeom.dispose();

  // 3 graceful reaching branches + translucent silver-wire cloud foliage pads
  const pads = [
    { x: -1.15, y: 2.35, z: 0.45, rx: 1.25, ry: 0.34, rz: 0.95 },
    { x: 1.08, y: 3.1, z: -0.38, rx: 1.35, ry: 0.36, rz: 1.02 },
    { x: 0.16, y: 4.15, z: 0.12, rx: 1.48, ry: 0.42, rz: 1.18 }
  ];
  for (const p of pads) {
    const startP = trunkCurve.getPoint(p.y > 3.6 ? 0.95 : p.y > 2.8 ? 0.68 : 0.42);
    const endP = new THREE.Vector3(...toWorld(p.x * scale, p.y * scale, p.z * scale));
    const bCurve = new THREE.CatmullRomCurve3([startP, startP.clone().lerp(endP, 0.5).add(new THREE.Vector3(0, 0.15 * scale, 0)), endP]);
    const bGeom = new THREE.TubeGeometry(bCurve, 8, 0.065 * scale, 6, false);
    col.add('brushedSilver', bGeom);
    bGeom.dispose();

    // Multi-layer wire-mesh cloud canopy pad + delicate bright wire rim
    const padGeom = new THREE.SphereGeometry(1.0, 12, 8);
    padGeom.scale(p.rx * scale, p.ry * scale, p.rz * scale);
    col.addTRS('wireEaveSoffit', padGeom, endP.x, endP.y + 0.1 * scale, endP.z, 0, rotY, 0);
    padGeom.dispose();

    const innerPad = new THREE.SphereGeometry(0.76, 10, 6);
    innerPad.scale(p.rx * scale, p.ry * scale * 0.85, p.rz * scale);
    col.addTRS('wireStructure', innerPad, endP.x, endP.y + 0.16 * scale, endP.z, 0, rotY, 0);
    innerPad.dispose();
  }
}

/**
 * c93 Ultra-Lean LOD1 Silhouette Proxy for Sculpted Silver Pine (~84 tris vs ~950 tris -> zero pine pop-in!)
 */
export function emitSilverPineSculptureLod1(col, cx, cy, cz, scale = 1.0, rotY = 0) {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, ly, lz) => [cx + lx * cosR + lz * sinR, cy + ly, cz - lx * sinR + lz * cosR];
  col.addCyl('outerPlinthSlate', 1.15 * scale, 1.32 * scale, 0.52 * scale, 6, cx, cy + 0.26 * scale, cz, 0, 0, 0, true);
  col.addCyl('lod1Silver', 0.12 * scale, 0.17 * scale, 3.4 * scale, 5, cx, cy + 2.2 * scale, cz, 0, 0, 0, true);
  const padGeom = new THREE.OctahedronGeometry(1.0, 0);
  for (const p of [
    { x: -1.15, y: 2.45, z: 0.45, rx: 1.25, ry: 0.36, rz: 0.95 },
    { x: 1.08, y: 3.20, z: -0.38, rx: 1.35, ry: 0.38, rz: 1.02 },
    { x: 0.16, y: 4.25, z: 0.12, rx: 1.48, ry: 0.44, rz: 1.18 }
  ]) {
    const g = padGeom.clone();
    g.scale(p.rx * scale, p.ry * scale, p.rz * scale);
    col.addTRS('wireRoofTile', g, ...toWorld(p.x * scale, p.y * scale, p.z * scale), 0, rotY, 0);
    g.dispose();
  }
  padGeom.dispose();
}

/**
 * Delicate Frosted-Silver Plum-Blossom Boughs (银霜玉梅 — faithful to concept_user_20261219.png framing!)
 * Sinuous dark-pewter & brushed-silver plum-blossom limbs dotted with pure pearl-white 5-petal blossom clusters
 * (strictly monochrome pearl-silver palette, ZERO pink/green tint!).
 */
export function emitSilverBlossomTree(col, cx, cy, cz, scale = 1.0, rotY = 0, { withPlanter = true } = {}) {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, ly, lz) => [cx + lx * cosR + lz * sinR, cy + ly, cz - lx * sinR + lz * cosR];

  if (withPlanter) {
    col.addCyl('plinthSlate', 0.92 * scale, 1.08 * scale, 0.44 * scale, 8, cx, cy + 0.22 * scale, cz);
    col.addCyl('brightSilver', 1.02 * scale, 1.02 * scale, 0.07 * scale, 8, cx, cy + 0.46 * scale, cz);
  }

  // Graceful slender calligraphic brushed-silver plum-tree trunk & fine organically forked twigs
  const trunkPts = [
    new THREE.Vector3(...toWorld(0, (withPlanter ? 0.42 : 0.0) * scale, 0)),
    new THREE.Vector3(...toWorld(0.22 * scale, 1.15 * scale, 0.14 * scale)),
    new THREE.Vector3(...toWorld(0.68 * scale, 1.85 * scale, -0.16 * scale)),
    new THREE.Vector3(...toWorld(1.25 * scale, 2.48 * scale, 0.12 * scale)),
    new THREE.Vector3(...toWorld(1.85 * scale, 2.88 * scale, -0.08 * scale))
  ];
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  const trunkGeom = new THREE.TubeGeometry(trunkCurve, 12, 0.036 * scale, 6, false);
  col.add('brightSilver', trunkGeom);
  trunkGeom.dispose();

  // Secondary arching slender branches hugging low-to-mid balustrade height (delicate framing, zero floating edge blobs!)
  const branchDefs = [
    { t0: 0.34, mid: [0.78, 1.48, 0.56], end: [1.46, 1.72, 0.88], r: 0.024 },
    { t0: 0.48, mid: [0.55, 2.10, -0.62], end: [1.22, 2.45, -0.96], r: 0.022 },
    { t0: 0.64, mid: [1.42, 2.55, 0.54], end: [2.18, 2.82, 0.72], r: 0.020 },
    { t0: 0.78, mid: [1.38, 2.95, -0.36], end: [1.96, 3.32, -0.62], r: 0.018 },
    { t0: 0.90, mid: [2.05, 3.05, -0.14], end: [2.62, 3.24, 0.18], r: 0.016 }
  ];

  // Crisp delicate 5-petal frosted-silver blossoms tilted organically toward viewer & sun (faceted 8-tri diamond petals -> 4x lighter!)
  const blossomCoreGeom = new THREE.OctahedronGeometry(0.024 * scale, 0);
  const petalGeom = new THREE.OctahedronGeometry(0.042 * scale, 0);
  petalGeom.scale(0.82, 0.26, 1.22);

  const emitBlossomCluster = (bx, by, bz, seed) => {
    // Organic 3D flower face tilt so 5-petal star rosettes read crisply from eye-level viewpoints!
    const tiltX = 0.65 + 0.55 * Math.sin(seed * 1.7);
    const tiltZ = 0.42 * Math.cos(seed * 1.3);
    const flowerQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, seed * 0.7, tiltZ));
    const vTmp = new THREE.Vector3();
    col.addTRS('brassChime', blossomCoreGeom, bx, by, bz, tiltX, seed, tiltZ);
    for (let k = 0; k < 5; k++) {
      const a = seed + (k / 5) * Math.PI * 2;
      vTmp.set(Math.cos(a) * 0.052 * scale, 0.010 * scale, Math.sin(a) * 0.052 * scale).applyQuaternion(flowerQ);
      const pEuler = new THREE.Euler().setFromQuaternion(
        flowerQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, -a + Math.PI * 0.5, 0)))
      );
      col.addTRS('silverBlossomMat', petalGeom, bx + vTmp.x, by + vTmp.y, bz + vTmp.z, pEuler.x, pEuler.y, pEuler.z);
    }
  };

  for (let b = 0; b < branchDefs.length; b++) {
    const bd = branchDefs[b];
    const p0 = trunkCurve.getPoint(bd.t0);
    const p1 = new THREE.Vector3(...toWorld(bd.mid[0] * scale, bd.mid[1] * scale, bd.mid[2] * scale));
    const p2 = new THREE.Vector3(...toWorld(bd.end[0] * scale, bd.end[1] * scale, bd.end[2] * scale));
    const bCurve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    const bGeom = new THREE.TubeGeometry(bCurve, 8, bd.r * 0.76 * scale, 5, false);
    col.add('darkPewter', bGeom);
    bGeom.dispose();

    // Cluster delicate 5-petal luminous pearl-white blossoms gracefully along calligraphic dark-silver twigs!
    for (let j = 0; j < 13; j++) {
      const u = 0.20 + (j / 12) * 0.80;
      const bp = bCurve.getPoint(u);
      const jitterA = b * 2.3 + j * 1.95;
      const ox = Math.cos(jitterA) * 0.105 * scale;
      const oy = (0.015 + Math.abs(Math.sin(jitterA * 1.3)) * 0.10) * scale;
      const oz = Math.sin(jitterA) * 0.105 * scale;
      emitBlossomCluster(bp.x + ox, bp.y + oy, bp.z + oz, jitterA);
    }
  }

  blossomCoreGeom.dispose();
  petalGeom.dispose();
}

/**
 * c93 Ultra-Lean LOD1 Silhouette Proxy for Silver Blossom Tree (~96 tris vs ~2,200 tris -> 23x lighter, zero Danbi/courtyard tree pop-in!)
 */
export function emitSilverBlossomTreeLod1(col, cx, cy, cz, scale = 1.0, rotY = 0, { withPlanter = true } = {}) {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, ly, lz) => [cx + lx * cosR + lz * sinR, cy + ly, cz - lx * sinR + lz * cosR];
  if (withPlanter) {
    col.addCyl('outerPlinthSlate', 0.92 * scale, 1.08 * scale, 0.44 * scale, 6, cx, cy + 0.22 * scale, cz, 0, 0, 0, true);
  }
  col.addBox('lod1Silver', 0.08 * scale, 0.08 * scale, 2.3 * scale, ...toWorld(0.95 * scale, 1.65 * scale, 0.0), -0.62, rotY + Math.PI * 0.5, 0);
  const puffGeom = new THREE.OctahedronGeometry(1.0, 0);
  for (const p of [
    { x: 1.15, y: 1.62, z: 0.68, rx: 0.42, ry: 0.16, rz: 0.36 },
    { x: 0.96, y: 2.30, z: -0.78, rx: 0.44, ry: 0.16, rz: 0.38 },
    { x: 1.82, y: 2.72, z: 0.60, rx: 0.48, ry: 0.17, rz: 0.40 },
    { x: 1.72, y: 3.16, z: -0.48, rx: 0.44, ry: 0.16, rz: 0.38 },
    { x: 2.34, y: 3.16, z: 0.06, rx: 0.42, ry: 0.16, rz: 0.36 }
  ]) {
    const g = puffGeom.clone();
    g.scale(p.rx * scale, p.ry * scale, p.rz * scale);
    col.addTRS('silverBlossomMat', g, ...toWorld(p.x * scale, p.y * scale, p.z * scale), 0, rotY, 0);
    g.dispose();
  }
  puffGeom.dispose();
}

/**
 * Pure Horizontal/Arching Calligraphic Overhanging Plum Blossom Bough (凌空银梅横枝)
 * ZERO vertical trunk — sweeps cleanly out of the upper-left eave shadow with dark-pewter calligraphic twigs
 * and luminous 5-petal pearl-white plum blossom rosettes matching concept_user_20261219.png top-left!
 */
export function emitOverhangingBlossomBough(col, rootX, rootY, rootZ, midX, midY, midZ, tipX, tipY, tipZ, scale = 1.0) {
  // Organic 4-point calligraphic S-arch dipping slightly then curling gracefully upward at the blossom tip!
  const pA = new THREE.Vector3(rootX, rootY, rootZ);
  const pB = new THREE.Vector3(midX, midY - 0.12 * scale, midZ);
  const pC = new THREE.Vector3(midX * 0.45 + tipX * 0.55, midY * 0.42 + tipY * 0.58 - 0.16 * scale, midZ * 0.5 + tipZ * 0.5);
  const pD = new THREE.Vector3(tipX, tipY + 0.14 * scale, tipZ);
  const mainCurve = new THREE.CatmullRomCurve3([pA, pB, pC, pD]);
  // Tapered 2-segment branch: crisp dark-pewter calligraphic stem tapering to gossamer shoot
  const baseCurve = new THREE.CatmullRomCurve3([pA, mainCurve.getPoint(0.28), mainCurve.getPoint(0.54)]);
  const tipCurve = new THREE.CatmullRomCurve3([mainCurve.getPoint(0.50), mainCurve.getPoint(0.76), pD]);
  const baseGeom = new THREE.TubeGeometry(baseCurve, 8, 0.022 * scale, 6, false);
  const tipGeom = new THREE.TubeGeometry(tipCurve, 8, 0.013 * scale, 5, false);
  col.add('darkPewter', baseGeom);
  col.add('darkPewter', tipGeom);
  baseGeom.dispose();
  tipGeom.dispose();

  const blossomCoreGeom = new THREE.OctahedronGeometry(0.024 * scale, 0);
  const petalGeom = new THREE.OctahedronGeometry(0.044 * scale, 0);
  petalGeom.scale(0.84, 0.25, 1.24);

  const emitRosette = (bx, by, bz, seed) => {
    // Tilt overhanging rosettes downward & southward (+Z) so the camera below sees crisp 5-petal star blossoms!
    const tiltX = 0.85 + 0.42 * Math.sin(seed * 1.9);
    const tiltZ = 0.38 * Math.cos(seed * 1.4);
    const flowerQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, seed * 0.6, tiltZ));
    const vTmp = new THREE.Vector3();
    col.addTRS('brassChime', blossomCoreGeom, bx, by, bz, tiltX, seed, tiltZ);
    for (let k = 0; k < 5; k++) {
      const a = seed + (k / 5) * Math.PI * 2;
      vTmp.set(Math.cos(a) * 0.056 * scale, 0.010 * scale, Math.sin(a) * 0.056 * scale).applyQuaternion(flowerQ);
      const pEuler = new THREE.Euler().setFromQuaternion(
        flowerQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.24, -a + Math.PI * 0.5, 0)))
      );
      col.addTRS('silverBlossomMat', petalGeom, bx + vTmp.x, by + vTmp.y, bz + vTmp.z, pEuler.x, pEuler.y, pEuler.z);
    }
  };

  // Emit spaced delicate blossoms along the arching bough so dark-silver calligraphic branches show clearly between flowers!
  for (let j = 0; j < 11; j++) {
    const u = 0.22 + (j / 10) * 0.78;
    const bp = mainCurve.getPoint(u);
    const ang = j * 2.15;
    const spread = u > 0.90 ? 0.025 : 0.072;
    emitRosette(
      bp.x + Math.cos(ang) * spread * scale,
      bp.y + (Math.sin(ang * 1.4) * spread - 0.01) * scale,
      bp.z + Math.sin(ang) * spread * scale,
      ang
    );
  }

  // Three gracefully forked secondary calligraphic twigs dipping slightly then turning upward at their tips
  const twigs = [
    { t0: 0.30, dx: 0.92, dy: -0.46, dz: 0.16, r: 0.012 },
    { t0: 0.54, dx: 0.82, dy: -0.34, dz: -0.20, r: 0.011 },
    { t0: 0.72, dx: 0.58, dy: 0.26, dz: 0.12, r: 0.010 }
  ];
  for (let t = 0; t < twigs.length; t++) {
    const tw = twigs[t];
    const p0 = mainCurve.getPoint(tw.t0);
    const p1 = new THREE.Vector3(p0.x + tw.dx * 0.55 * scale, p0.y + tw.dy * 0.65 * scale, p0.z + tw.dz * 0.5 * scale);
    const p2 = new THREE.Vector3(p0.x + tw.dx * scale, p0.y + (tw.dy + 0.14) * scale, p0.z + tw.dz * scale);
    const tCurve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    const tGeom = new THREE.TubeGeometry(tCurve, 8, tw.r * scale, 5, false);
    col.add('darkPewter', tGeom);
    tGeom.dispose();

    for (let j = 0; j < 8; j++) {
      const u = 0.18 + (j / 7) * 0.82;
      const bp = tCurve.getPoint(u);
      const ang = t * 2.7 + j * 1.85;
      const sp = u > 0.88 ? 0.025 : 0.078;
      emitRosette(
        bp.x + Math.cos(ang) * sp * scale,
        bp.y + (Math.sin(ang * 1.2) * sp) * scale,
        bp.z + Math.sin(ang) * sp * scale,
        ang
      );
    }
  }

  blossomCoreGeom.dispose();
  petalGeom.dispose();
}

/**
 * Carved Concentric Silver-Inlaid Imperial Courtyard Floor Medallion (庭院地雕银莲圆坛)
 * Breaks up large stone plaza expanses with refined radial inlaid silver-and-slate rings!
 */
export function emitFloorMedallion(col, cx, y, cz, radius = 4.6) {
  // Sleek 8mm flush-inlaid carved concentric rings (100% z-fight-free with camera.near=0.62, no chunky 14cm step!)
  col.addCyl('brightSilver', radius, radius + 0.05, 0.016, 24, cx, y + 0.025, cz);
  col.addCyl('plinthSlate', radius * 0.88, radius * 0.88, 0.016, 24, cx, y + 0.033, cz);
  col.addCyl('brightSilver', radius * 0.64, radius * 0.66, 0.016, 16, cx, y + 0.041, cz);
  col.addCyl('terraceStone', radius * 0.56, radius * 0.56, 0.016, 16, cx, y + 0.049, cz);
  col.addCyl('brightSilver', radius * 0.22, radius * 0.24, 0.016, 12, cx, y + 0.057, cz);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    col.addBox(
      'brightSilver',
      0.07,
      0.014,
      radius * 0.72,
      cx + Math.cos(a) * radius * 0.52,
      y + 0.054,
      cz + Math.sin(a) * radius * 0.52,
      0,
      -a + Math.PI * 0.5,
      0
    );
  }
}

/**
 * Ethereal Sweeping 3D Openwork Silver-Filigree Cloud-Scroll Ribbon (天宫流云银丝飘带 — concept_user_20261219.png!)
 * Genuine 3D tapered translucent wire-mesh ribbon flanked by gleaming burnished sterling-silver edge chords
 * and coiled calligraphic ruyi-cloud scroll ends!
 */
export function emitCelestialCloudRibbon(col, points, maxWidth = 1.65, { segs = 36, curls = true } = {}) {
  const vecs = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(vecs);
  const topPts = [];
  const botPts = [];
  const positions = [];
  const uvs = [];
  const indices = [];
  const upRef = new THREE.Vector3(0, 1, 0);

  let accumLen = 0;
  let prevP = curve.getPointAt(0);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    if (i > 0) accumLen += p.distanceTo(prevP);
    prevP = p;
    const tang = curve.getTangentAt(t).normalize();
    // Graceful calligraphic twist & taper along the ribbon length
    const binorm = new THREE.Vector3().crossVectors(tang, upRef);
    if (binorm.lengthSq() < 0.01) binorm.set(1, 0, 0);
    binorm.normalize();
    const normal = new THREE.Vector3().crossVectors(binorm, tang).normalize();
    const twist = Math.sin(t * Math.PI * 2.2) * 0.42;
    const ribDir = normal.clone().multiplyScalar(Math.cos(twist)).add(binorm.clone().multiplyScalar(Math.sin(twist))).normalize();
    const halfW = maxWidth * 0.5 * Math.pow(Math.sin(t * Math.PI), 0.58) * (0.25 + 0.75 * Math.sin(t * Math.PI));
    const pTop = p.clone().addScaledVector(ribDir, halfW);
    const pBot = p.clone().addScaledVector(ribDir, -halfW);
    topPts.push(pTop);
    botPts.push(pBot);
    positions.push(pTop.x, pTop.y, pTop.z, pBot.x, pBot.y, pBot.z);
    uvs.push(accumLen * 0.48, 0.0, accumLen * 0.48, maxWidth * 0.48);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const ribGeom = new THREE.BufferGeometry();
  ribGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ribGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  ribGeom.setIndex(indices);
  ribGeom.computeVertexNormals();
  col.add('wireStructure', ribGeom);
  ribGeom.dispose();

  // Twin gleaming burnished sterling-silver edge chords + delicate central filigree spine!
  for (const edgePts of [topPts, botPts]) {
    const eCurve = new THREE.CatmullRomCurve3(edgePts);
    const eTube = new THREE.TubeGeometry(eCurve, segs, 0.044, 6, false);
    col.add('brightSilver', eTube);
    eTube.dispose();
  }
  const spineTube = new THREE.TubeGeometry(curve, segs, 0.026, 5, false);
  col.add('brushedSilver', spineTube);
  spineTube.dispose();

  // Delicate calligraphic spiral ruyi-cloud scroll curls at ribbon tips
  if (curls) {
    const outerCurl = new THREE.TorusGeometry(maxWidth * 0.46, 0.042, 6, 18, Math.PI * 1.55);
    const innerCurl = new THREE.TorusGeometry(maxWidth * 0.24, 0.032, 6, 14, Math.PI * 1.65);
    const pStart = vecs[0];
    const pEnd = vecs[vecs.length - 1];
    col.addTRS('brightSilver', outerCurl, pStart.x, pStart.y, pStart.z, 0.12, 0.18, 0.45);
    col.addTRS('brightSilver', innerCurl, pStart.x + 0.18, pStart.y - 0.12, pStart.z, 0.12, 0.18, 1.35);
    col.addTRS('brightSilver', outerCurl, pEnd.x, pEnd.y, pEnd.z, -0.10, -0.22, Math.PI + 0.35);
    col.addTRS('brightSilver', innerCurl, pEnd.x - 0.18, pEnd.y + 0.12, pEnd.z, -0.10, -0.22, Math.PI - 0.55);
    outerCurl.dispose();
    innerCurl.dispose();
  }
}

/**
 * Walkable Pierced Silver-Filigree Chinese Moon-Gate Portal (镂空银丝月洞门亭)
 * Open ceremonial garden archway with fluted columns, scrollwork spandrels, crown medallion,
 * hanging hexagonal palace lantern, and miniature upturned silver-wire Xieshan canopy —
 * delivers authentic "移步换景 / 框景" courtyard depth while staying 100% open & walkable!
 */
export function emitFiligreeMoonGate(col, cx, y, cz, width = 5.6, height = 5.0, rotY = 0) {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, ly, lz) => [cx + lx * cosR + lz * sinR, y + ly, cz - lx * sinR + lz * cosR];

  const halfW = width * 0.5;
  const colR = 0.20;
  // Twin load-bearing fluted silver columns framing the open walkable portal
  emitFlutedColumn(col, ...toWorld(-halfW, 0, 0), height - 0.25, colR, { detailed: true });
  emitFlutedColumn(col, ...toWorld(halfW, 0, 0), height - 0.25, colR, { detailed: true });

  // Outer wing buttress posts + delicate fretwork garden screen side-wings
  const wingW = 1.25;
  for (const sx of [-1, 1]) {
    const outerX = sx * (halfW + wingW);
    emitFlutedColumn(col, ...toWorld(outerX, 0, 0), height - 0.95, 0.15, { detailed: false });
    col.addBox('plinthSlate', wingW + 0.25, 0.26, 0.42, ...toWorld(sx * (halfW + wingW * 0.5), 0.13, 0), 0, rotY, 0);
    col.addBox('brightSilver', wingW + 0.12, 0.12, 0.26, ...toWorld(sx * (halfW + wingW * 0.5), height - 1.05, 0), 0, rotY, 0);
    col.addPlane('fretworkMat', wingW - 0.18, height - 1.45, ...toWorld(sx * (halfW + wingW * 0.5), (height - 1.05) * 0.5 + 0.14, 0), 0, rotY, 0);
  }

  // Main upper lintel beam, decorative frieze & open scrollwork arch spandrel (high clearance >= height - 1.45m!)
  col.addBox('brushedSilver', width + 0.8, 0.28, 0.38, ...toWorld(0, height - 0.16, 0), 0, rotY, 0);
  col.addBox('brightSilver', width + 0.95, 0.08, 0.44, ...toWorld(0, height - 0.02, 0), 0, rotY, 0);
  col.addBox('darkPewter', width + 0.6, 0.08, 0.34, ...toWorld(0, height - 0.34, 0), 0, rotY, 0);
  col.addPlane('portalArchMat', width - 0.35, 1.38, ...toWorld(0, height - 0.96, 0), 0, rotY, 0);
  // Central glowing silver filigree crown medallion & hanging palace lantern
  col.addPlane('paifangMedallionMat', 1.45, 1.45, ...toWorld(0, height - 0.22, 0.22), 0, rotY, 0);
  col.addPlane('paifangMedallionMat', 1.45, 1.45, ...toWorld(0, height - 0.22, -0.22), 0, rotY + Math.PI, 0);
  emitPalaceLantern(col, ...toWorld(0, height - 1.52, 0), 0.72);

  // Miniature upturned silver-wire Xieshan canopy roof + corner wind chimes
  emitXieshanRoof(col, cx, y + height + 0.04, cz, width + wingW * 1.45, 2.55, {
    ridgeHeight: 1.55,
    eaveOverhang: 0.72,
    cornerLift: 0.55,
    rotY,
    tileSpacing: 0.46,
    spire: true,
    chiwen: true,
    chimes: true,
    detailed: true
  });
}
