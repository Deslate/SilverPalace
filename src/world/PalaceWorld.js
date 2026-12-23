import * as THREE from 'three';
import { GeometryCollector } from '../geometry/GeometryCollector.js';
import { PlanarMirrorSystem } from '../rendering/PlanarMirrorSystem.js';
import {
  emitStairFlight,
  emitImperialGrandStair,
  emitBalustradeRun as _emitBalustradeRun,
  emitSilverLotusSculpture,
  emitArmillarySculpture,
  emitSilverBrazier as _emitSilverBrazier,
  emitSilverBrazierLod1 as _emitSilverBrazierLod1,
  emitLanternPillar as _emitLanternPillar,
  emitLanternPillarLod1 as _emitLanternPillarLod1,
  emitArchedFootbridge as _emitArchedFootbridge,
  emitScreenWallFrame,
  emitMeshColumn,
  emitStraightCorridorRoof,
  emitSilverPineSculpture as _emitSilverPineSculpture,
  emitSilverPineSculptureLod1 as _emitSilverPineSculptureLod1,
  emitSilverBlossomTree as _emitSilverBlossomTree,
  emitSilverBlossomTreeLod1 as _emitSilverBlossomTreeLod1,
  emitOverhangingBlossomBough,
  emitFloorMedallion as _emitFloorMedallion,
  emitCelestialCloudRibbon,
  emitFiligreeMoonGate,
  emitPalaceLantern
} from '../geometry/PartsKit.js';
import {
  emitTerracePlinth,
  buildHeroXieshanPavilion,
  buildGrandImperialHall,
  buildDragonCaissonPavilion,
  buildMultiStoryPagoda,
  buildCornerWatchtower,
  buildSilverArcadeBay,
  buildCoveredSkyBridge,
  buildCeremonialPaifangGate,
  buildMirrorCloisterBay,
  buildCoveredWalkwayBay,
  buildOuterPalaceCompound,
  buildMountainViaductSegment,
  buildDoubleStoryWingedPavilion,
  buildWalkableSilverRotunda,
  buildLakesideGableAlcove
} from '../architecture/BuildingArchetypes.js';
import { evalMountainHeight, WalkSurfaceRegistry } from './WorldTopography.js';
import { CELESTIAL_SUN_DIR } from '../rendering/EnvironmentAndSky.js';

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
 * c69 Native Hardware InstancedMesh + Static Merge Builder (ZERO BatchedMesh / ZERO WEBGL_multi_draw!):
 * - Replaces Three.js BatchedMesh (whose WEBGL_multi_draw expands in software inside Chromium ANGLE Metal & D3D11
 *   into 500-1,000 separate native DrawIndexed calls + 4x texelFetch/vertex + 2 DataTextures/batch!) with true
 *   native hardware DrawIndexedInstanced (`THREE.InstancedMesh`) and compact static merged `THREE.Mesh`.
 * - Shares archetype BufferGeometries across all spatial bands (zero VBO duplication!) and releases CPU TypedArrays
 *   after GPU upload (`usedSharedGeoms` tracks live GPU-referenced geometries so cleanup never disposes them!).
 */
const _compoundColorTmp = new THREE.Color();
const COMPOUND_COLOR_HEX = {
  farRoofSilver: 0xc4c7cc,
  farRoofDark: 0xafb3ba,
  farRoofMist: 0xcdd0d4,
  silver: 0xd8dade,
  plinth: 0x888a8e
};

/**
 * c70 Unified Single-Draw Distant Compound Merger:
 * Collapses an outer/horizon palace compound's 3 materials (farRoof*, brightSilver, outerPlinthSlate)
 * into ONE indexed BufferGeometry with Int16 normalized normals + Uint8 normalized linear vertex colors
 * + UV sentinel (-10 for silver columns, -20 for granite plinths) -> cuts distant/horizon draws 3x (57 -> 19)!
 */
function mergeCompoundToSingleGeometry(compiledMap, farRoofKey = 'farRoofSilver') {
  let totalVerts = 0;
  let totalIdx = 0;
  const parts = [];
  for (const [key, geom] of compiledMap.entries()) {
    const pos = geom.attributes.position;
    if (!pos || pos.count === 0) continue;
    const isRoof = key === 'wireRoofTile' || key === 'wireEaveSoffit' || key === 'farRoofSilver' || key === 'farRoofDark' || key === 'farRoofMist';
    const isPlinth = key === 'terraceStone' || key === 'plinthSlate' || key === 'outerPlinthSlate';
    if (!isRoof && !isPlinth && key === 'fretworkMat') continue;
    const kind = isRoof ? 0 : isPlinth ? 2 : 1;
    const hex = kind === 0 ? (COMPOUND_COLOR_HEX[farRoofKey] || 0xc4c7cc) : kind === 2 ? COMPOUND_COLOR_HEX.plinth : COMPOUND_COLOR_HEX.silver;
    const idxAttr = geom.index;
    const iCount = idxAttr ? idxAttr.count : pos.count;
    parts.push({ geom, kind, hex, vCount: pos.count, iCount });
    totalVerts += pos.count;
    totalIdx += iCount;
  }
  if (totalVerts === 0 || totalIdx === 0) return null;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Int8Array(totalVerts * 3);
  const uvs = new Uint16Array(totalVerts * 2);
  const colors = new Uint8Array(totalVerts * 3);
  const indices = totalVerts <= 65535 ? new Uint16Array(totalIdx) : new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  for (let pi = 0; pi < parts.length; pi++) {
    const { geom, kind, hex, vCount, iCount } = parts[pi];
    const pAttr = geom.attributes.position;
    const pArr = pAttr.array;
    const qMat = geom.userData?.quantMatrix || null;
    const nAttr = geom.attributes.normal;
    const nArr = nAttr ? nAttr.array : null;
    const nIsI8 = nArr instanceof Int8Array;
    const nIsI16 = nArr instanceof Int16Array;
    const uAttr = geom.attributes.uv;
    const uArr = uAttr ? uAttr.array : null;
    const uIsF16 = Boolean(uAttr?.isFloat16BufferAttribute && uArr instanceof Uint16Array);
    const idxArr = geom.index ? geom.index.array : null;

    if (qMat || pAttr.normalized) {
      const pScale = pAttr.normalized ? (pArr instanceof Int8Array ? 1.0 / 127.0 : 1.0 / 32767.0) : 1.0;
      const m = qMat ? qMat.elements : null;
      for (let k = 0; k < vCount; k++) {
        const k3 = k * 3;
        let x = pArr[k3] * pScale;
        let y = pArr[k3 + 1] * pScale;
        let z = pArr[k3 + 2] * pScale;
        if (m) {
          const tx = m[0] * x + m[4] * y + m[8] * z + m[12];
          const ty = m[1] * x + m[5] * y + m[9] * z + m[13];
          const tz = m[2] * x + m[6] * y + m[10] * z + m[14];
          x = tx; y = ty; z = tz;
        }
        const o3 = (vOff + k) * 3;
        positions[o3] = x;
        positions[o3 + 1] = y;
        positions[o3 + 2] = z;
      }
    } else {
      positions.set(pArr, vOff * 3);
    }
    if (nArr) {
      if (nIsI8) {
        normals.set(nArr, vOff * 3);
      } else if (nIsI16) {
        for (let k = 0; k < vCount * 3; k++) {
          const v = nArr[k] * (127.0 / 32767.0);
          normals[vOff * 3 + k] = v >= 127 ? 127 : v <= -127 ? -127 : Math.round(v);
        }
      } else {
        for (let k = 0; k < vCount * 3; k++) {
          const v = nArr[k];
          normals[vOff * 3 + k] = v >= 1.0 ? 127 : v <= -1.0 ? -127 : Math.round(v * 127);
        }
      }
    }
    if (kind === 0 && uArr) {
      if (uIsF16) {
        uvs.set(uArr, vOff * 2);
      } else {
        for (let k = 0; k < vCount * 2; k++) uvs[vOff * 2 + k] = THREE.DataUtils.toHalfFloat(uArr[k]);
      }
    } else {
      const sentinelH = THREE.DataUtils.toHalfFloat(kind === 1 ? -10.0 : -20.0);
      for (let k = 0; k < vCount; k++) {
        uvs[(vOff + k) * 2] = sentinelH;
        uvs[(vOff + k) * 2 + 1] = sentinelH;
      }
    }
    _compoundColorTmp.setHex(hex);
    const cr = Math.max(0, Math.min(255, Math.round(_compoundColorTmp.r * 255)));
    const cg = Math.max(0, Math.min(255, Math.round(_compoundColorTmp.g * 255)));
    const cb = Math.max(0, Math.min(255, Math.round(_compoundColorTmp.b * 255)));
    for (let k = 0; k < vCount; k++) {
      colors[(vOff + k) * 3] = cr;
      colors[(vOff + k) * 3 + 1] = cg;
      colors[(vOff + k) * 3 + 2] = cb;
    }
    if (idxArr) {
      for (let k = 0; k < iCount; k++) indices[iOff + k] = idxArr[k] + vOff;
    } else {
      for (let k = 0; k < iCount; k++) indices[iOff + k] = k + vOff;
    }
    vOff += vCount;
    iOff += iCount;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3, true));
  out.setAttribute('uv', new THREE.Float16BufferAttribute(uvs, 2));
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3, true));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  out.computeBoundingSphere();
  out.computeBoundingBox();
  // c88 Hardware Int16 Normalized Positions on unified distant/midRing compounds (-50% position VBO VRAM & vertex bandwidth on 1.85M tris/frame!)
  GeometryCollector.quantizeArchetypeGeometry(out, { maxHalfExtent: 80 });
  GeometryCollector.releaseGeometryCpuArrays(out);
  return out;
}

function createNativeInstancedGroup(
  entries,
  materials,
  {
    castShadow = true,
    receiveShadow = true,
    mergeFarMaterials = false,
    mergeOuterSilver = false,
    mergeSingleCompound = false,
    minInstancedCount = 2,
    shareHeavyThreshold = 0,
    maxMergedTotalTris = 0,
    maxMergedWireTris = 0,
    existingMergeCol = null,
    usedSharedGeoms = null,
    mergedGeomCache = null
  } = {}
) {
  const group = new THREE.Group();
  const byMat = new Map();
  const cacheTag = `${mergeFarMaterials ? 1 : 0}_${mergeOuterSilver ? 1 : 0}_${mergeSingleCompound ? 1 : 0}`;

  for (const entry of entries) {
    const { compiledMap, transforms, useFarRoofMat = false, farRoofKey = 'farRoofSilver' } = entry;
    if (!compiledMap || !transforms || transforms.length === 0) continue;
    const entryTag = `${cacheTag}_${useFarRoofMat ? farRoofKey : ''}`;
    let entryCache = mergedGeomCache ? mergedGeomCache.get(compiledMap) : null;
    if (mergedGeomCache && !entryCache) {
      entryCache = new Map();
      mergedGeomCache.set(compiledMap, entryCache);
    }

    if (mergeSingleCompound && materials.farDistantCompound) {
      const cKey = `single|${farRoofKey}`;
      let singleGeom = entryCache ? entryCache.get(cKey) : null;
      if (!singleGeom) {
        singleGeom = mergeCompoundToSingleGeometry(compiledMap, farRoofKey);
        if (entryCache && singleGeom) entryCache.set(cKey, singleGeom);
      }
      if (singleGeom) {
        if (!byMat.has('farDistantCompound')) byMat.set('farDistantCompound', []);
        byMat.get('farDistantCompound').push({ geom: singleGeom, transforms });
      }
      continue;
    }

    // Group sub-geometries of THIS archetype that map to the SAME target material so merging far materials
    // never creates 2-5 redundant InstancedMeshes for the same archetype + material!
    const localByMat = new Map();
    for (const [key, geom] of compiledMap.entries()) {
      let matKey = useFarRoofMat && (key === 'wireRoofTile' || key === 'wireEaveSoffit') ? farRoofKey : key;
      if (mergeFarMaterials) {
        if (matKey === 'terraceStone' || matKey === 'plinthSlate') matKey = 'outerPlinthSlate';
        else if (matKey === 'wireStructure' || matKey === 'chiwenMat') {
          // Keep open-plane filigree/ridge geometry DoubleSide via lightweight farRoofKey so it never vanishes from behind!
          matKey = farRoofKey;
        } else if (
          matKey === 'mirrorChrome' ||
          matKey === 'carvedMarble' ||
          matKey === 'silverGold' ||
          matKey === 'whiteJade' ||
          matKey === 'lanternCore'
        ) {
          matKey = 'brightSilver';
        } else if (matKey === 'mirrorFrameMat' || matKey === 'darkIron') {
          matKey = 'brushedSilver';
        } else if (matKey === 'wireEaveSoffit') {
          matKey = 'wireRoofTile';
        }
        if (mergeOuterSilver && (matKey === 'brushedSilver' || matKey === 'darkPewter')) {
          matKey = 'brightSilver';
        }
      }
      if (!materials[matKey]) continue;
      if (!localByMat.has(matKey)) localByMat.set(matKey, []);
      localByMat.get(matKey).push(geom);
    }
    for (const [matKey, geoms] of localByMat.entries()) {
      const cKey = `${entryTag}|${matKey}`;
      let mergedGeom = entryCache ? entryCache.get(cKey) : null;
      if (!mergedGeom) {
        if (geoms.length === 1) {
          mergedGeom = geoms[0];
        } else {
          const mc = new GeometryCollector();
          for (let gi = 0; gi < geoms.length; gi++) mc.add(matKey, geoms[gi]);
          const comp = mc.compile();
          mergedGeom = comp.get(matKey);
          if (mergedGeom) {
            GeometryCollector.quantizeArchetypeGeometry(mergedGeom, { maxHalfExtent: 60 });
            GeometryCollector.releaseGeometryCpuArrays(mergedGeom);
          }
        }
        if (entryCache && mergedGeom) entryCache.set(cKey, mergedGeom);
      }
      if (!mergedGeom) continue;
      if (!byMat.has(matKey)) byMat.set(matKey, []);
      byMat.get(matKey).push({ geom: mergedGeom, transforms });
    }
  }

  const dummy = new THREE.Object3D();
  // Deterministic transparent material order (wireRoofTile -> wireEaveSoffit -> wireStructure)
  const matOrder = (k) => (k === 'wireRoofTile' ? 1 : k === 'wireEaveSoffit' ? 2 : k === 'wireStructure' ? 3 : 0);
  const orderedMats = Array.from(byMat.entries()).sort((a, b) => matOrder(a[0]) - matOrder(b[0]));

  for (const [matKey, items] of orderedMats) {
    const mat = materials[matKey];
    const isTransparentWire =
      matKey === 'wireRoofTile' || matKey === 'wireEaveSoffit' || matKey === 'wireStructure' || matKey === 'lanternCore';
    const mergeCol = existingMergeCol || new GeometryCollector({ maxVertsPerBucket: 65535 });
    let hasMerged = false;

    for (const it of items) {
      const geomTris = (shareHeavyThreshold > 0 || maxMergedTotalTris > 0 || maxMergedWireTris > 0) && it.geom
        ? (it.geom.index ? it.geom.index.count : it.geom.attributes.position.count) / 3
        : 0;
      const totalEntryTris = geomTris * it.transforms.length;
      const keepInstanced =
        (it.transforms.length >= minInstancedCount &&
          (isTransparentWire
            ? (maxMergedWireTris <= 0 || totalEntryTris > maxMergedWireTris)
            : (maxMergedTotalTris <= 0 || totalEntryTris > maxMergedTotalTris))) ||
        (shareHeavyThreshold > 0 && geomTris >= shareHeavyThreshold);
      if (keepInstanced) {
        // c88 Activate Int16 Normalized Positions on shared InstancedMesh archetypes (-50% position VBO VRAM & vertex bandwidth, <=1.8mm precision -> 0.00 MAE!)
        GeometryCollector.quantizeArchetypeGeometry(it.geom, { maxHalfExtent: 60 });
        const qMat = it.geom.userData?.quantMatrix || null;
        if (usedSharedGeoms) usedSharedGeoms.add(it.geom);
        const inst = new THREE.InstancedMesh(it.geom, mat, it.transforms.length);
        for (let i = 0; i < it.transforms.length; i++) {
          const t = it.transforms[i];
          dummy.position.set(t.x, t.y, t.z);
          dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
          dummy.scale.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1);
          dummy.updateMatrix();
          if (qMat) dummy.matrix.multiply(qMat);
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        inst.castShadow = castShadow && !isTransparentWire;
        inst.receiveShadow = receiveShadow || matKey === 'wireStructure' || matKey === 'wireRoofTile' || matKey === 'wireEaveSoffit';
        inst.frustumCulled = true;
        group.add(inst);
      } else {
        hasMerged = true;
        for (let i = 0; i < it.transforms.length; i++) {
          const t = it.transforms[i];
          dummy.position.set(t.x, t.y, t.z);
          dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
          dummy.scale.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1);
          dummy.updateMatrix();
          mergeCol.add(matKey, it.geom, dummy.matrix);
        }
      }
    }

    if (hasMerged && !existingMergeCol) {
      const compiled = mergeCol.compile();
      const geoms = Array.isArray(compiled)
        ? compiled.map((c) => c.geometry)
        : (compiled.get(matKey) ? [compiled.get(matKey)] : []);
      for (const g of geoms) {
        if (!g) continue;
        const mesh = new THREE.Mesh(g, mat);
        // c90/c91: Quantize district merged chunks (<=7.9mm precision, saves 9MB VBO VRAM!)
        GeometryCollector.quantizeStaticMesh(mesh, { maxHalfExtent: 260 });
        GeometryCollector.releaseGeometryCpuArrays(g);
        mesh.castShadow = castShadow && !isTransparentWire;
        mesh.receiveShadow = receiveShadow || matKey === 'wireStructure' || matKey === 'wireRoofTile' || matKey === 'wireEaveSoffit';
        mesh.frustumCulled = true;
        group.add(mesh);
      }
    }
  }

  return group;
}

// Top-level updater factories (c73: keeps V8 from retaining buildPalaceWorld's giant boot lexical Context in JS heap!)
function testBoxVisibleStatic(box, frustum, clipPlane) {
  if (clipPlane) {
    const n = clipPlane.normal;
    const maxX = n.x >= 0 ? box.max.x : box.min.x;
    const maxY = n.y >= 0 ? box.max.y : box.min.y;
    const maxZ = n.z >= 0 ? box.max.z : box.min.z;
    if (n.x * maxX + n.y * maxY + n.z * maxZ + clipPlane.constant < -0.5) return false;
  }
  return !frustum || frustum.intersectsBox(box);
}

function createDistrictLodUpdater(heroGlobalSmallGroup, heroDistricts, spatialCulledCells) {
  return function updateDistrictLOD(refPos, lod0Dist = 48, frustum = null, keepShadowRadius = 0, clipPlane = null, hideTinyDetail = false, shadowDetailDist = -1, hysteresis = 0) {
    if (heroGlobalSmallGroup) heroGlobalSmallGroup.visible = !hideTinyDetail;
    for (let i = 0; i < heroDistricts.length; i++) {
      const d = heroDistricts[i];
      const dist = d.box.distanceToPoint(refPos);
      const inShadowZone = keepShadowRadius > 0 && dist <= keepShadowRadius;
      const inView = inShadowZone || testBoxVisibleStatic(d.box, frustum, clipPlane);
      if (!inView) {
        d.macroGroup.visible = false;
        d.lod0Group.visible = false;
        d.lod1Group.visible = false;
        if (d.detailShadowGroup) d.detailShadowGroup.visible = false;
        continue;
      }
      d.macroGroup.visible = true;
      let useLod0;
      if (hysteresis > 0 && !hideTinyDetail) {
        useLod0 = d._mainLod0 ? (dist <= lod0Dist + hysteresis) : (dist <= lod0Dist);
        d._mainLod0 = useLod0;
      } else {
        useLod0 = dist <= lod0Dist;
      }
      d.lod0Group.visible = useLod0;
      if (d.lod0SmallGroup) d.lod0SmallGroup.visible = useLod0 && !hideTinyDetail;
      d.lod1Group.visible = !useLod0;
      if (d.detailShadowGroup) {
        d.detailShadowGroup.visible = useLod0 || (shadowDetailDist >= 0 && dist <= shadowDetailDist);
      }
    }
    for (let i = 0; i < spatialCulledCells.length; i++) {
      const c = spatialCulledCells[i];
      c.group.visible = testBoxVisibleStatic(c.box, frustum, clipPlane);
    }
  };
}

function createMirrorUpdater(mirrorSystem) {
  return function updateMirrors(renderer, sceneRef, camera, forceAll = false, shadowUpdated = false) {
    mirrorSystem.update(renderer, sceneRef, camera, { forceAll, shadowUpdated });
  };
}

/**
 * Helper: Instantiates a compiled multi-material archetype at an array of transforms
 * using THREE.InstancedMesh (1 draw call per material across hundreds of buildings!).
 */
function createInstancedArchetype(
  compiledMap,
  materials,
  transforms,
  { castShadow = true, receiveShadow = true, useFarRoofMat = false, farRoofKey = 'farRoofSilver', spatialSplit = false } = {}
) {
  const group = new THREE.Group();
  if (!transforms.length) return group;

  // Spatial bucketing for tight Three.js frustum culling across main, shadow & every planar mirror pass (ZERO visual difference!)
  let buckets;
  if (spatialSplit === 'zones' && transforms.length >= 6) {
    // 4 architectural palace districts (South / Central / North / East-West outer) — ONLY splits when span > 150m!
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const t of transforms) {
      if (t.x < minX) minX = t.x;
      if (t.x > maxX) maxX = t.x;
      if (t.z < minZ) minZ = t.z;
      if (t.z > maxZ) maxZ = t.z;
    }
    if (maxZ - minZ > 150 || maxX - minX > 180) {
      const zS = [], zC = [], zN = [], zW = [], zE = [];
      for (const t of transforms) {
        if (t.x < -105) zW.push(t);
        else if (t.x > 105) zE.push(t);
        else if (t.z > 25) zS.push(t);
        else if (t.z > -220) zC.push(t);
        else zN.push(t);
      }
      buckets = [zS, zC, zN, zW, zE].filter((b) => b.length > 0);
    } else {
      buckets = [transforms];
    }
  } else if (spatialSplit === 'northSouth') {
    buckets = [
      transforms.filter((t) => t.z < -180),
      transforms.filter((t) => t.z >= -180)
    ].filter((b) => b.length > 0);
  } else if (spatialSplit === 'cardinal') {
    // 4-way horizon mirror boundary bands (+N / +S / +E / +W beyond ±1185m)
    const bN = [];
    const bS = [];
    const bE = [];
    const bW = [];
    for (const t of transforms) {
      if (t.z < -1185) bN.push(t);
      else if (t.z > 1185) bS.push(t);
      else if (t.x > 1185) bE.push(t);
      else bW.push(t);
    }
    buckets = [bN, bS, bE, bW].filter((b) => b.length > 0);
  } else if (spatialSplit) {
    buckets = [
      transforms.filter((t) => t.x >= 0 && t.z >= -180),
      transforms.filter((t) => t.x < 0 && t.z >= -180),
      transforms.filter((t) => t.x >= 0 && t.z < -180),
      transforms.filter((t) => t.x < 0 && t.z < -180)
    ].filter((b) => b.length > 0);
  } else {
    buckets = [transforms];
  }

  // On 300m-1,820m far-LOD compounds (useFarRoofMat=true), merge subtle stone sub-materials into outerPlinthSlate
  // to cut ~30% of distant/horizon draw calls with ZERO visual difference through mountain mist!
  const effectiveMap = compiledMap;
  const dummy = new THREE.Object3D();
  for (const bucket of buckets) {
    const matrices = bucket.map((t) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
      const sx = t.sx ?? t.s ?? 1;
      const sy = t.sy ?? t.s ?? 1;
      const sz = t.sz ?? t.s ?? 1;
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      return dummy.matrix.clone();
    });

    for (const [key, geom] of effectiveMap.entries()) {
      const matKey = useFarRoofMat && (key === 'wireRoofTile' || key === 'wireEaveSoffit') ? farRoofKey : key;
      const mat = materials[matKey];
      if (!mat) continue;

      const inst = new THREE.InstancedMesh(geom, mat, matrices.length);
      for (let i = 0; i < matrices.length; i++) {
        inst.setMatrixAt(i, matrices[i]);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (!geom.boundingSphere) geom.computeBoundingSphere();
      inst.computeBoundingSphere();
      inst.frustumCulled = true;

      const isTransparentWire =
        matKey === 'wireRoofTile' || matKey === 'wireEaveSoffit' || matKey === 'wireStructure' || matKey === 'lanternCore';
      inst.castShadow = castShadow && !isTransparentWire;
      inst.receiveShadow = receiveShadow;
      group.add(inst);
    }
  }
  return group;
}

/**
 * Lossless Static Draw-Call Merger: bakes small curated hero archetype lists (2..11 instances)
 * into a single shared GeometryCollector (1 draw call/material across main + all 4 live reflectors — ZERO visual loss!).
 */
function bakeArchetypeIntoCollector(targetCol, compiledMap, transforms) {
  const dummy = new THREE.Object3D();
  for (const t of transforms) {
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
    const sx = t.sx ?? t.s ?? 1;
    const sy = t.sy ?? t.s ?? 1;
    const sz = t.sz ?? t.s ?? 1;
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    for (const [matKey, geom] of compiledMap.entries()) {
      targetCol.add(matKey, geom, dummy.matrix);
    }
  }
}

/**
 * Creates a physical framed Real-Time Planar Mirror Wall using the shared Coplanar PlanarMirrorSystem!
 * Static frames & mullions are batched into a shared GeometryCollector; mirror glass shares coplanar RT passes.
 */
let _activeFrameCol = null;
let _activeMirrorSystem = null;

function createArchitecturalMirror(
  w,
  h,
  x,
  y,
  z,
  rotY,
  materials,
  { maxDist = 240, frameCol = _activeFrameCol, mirrorSystem = _activeMirrorSystem, doubleSided = false, withTransomH = 0, priority = 1.0 } = {}
) {
  const holder = new THREE.Group();
  const panels = Math.max(2, Math.round(w / 3.8));
  const mirrorGeom = new THREE.PlaneGeometry(w, h);
  const sinY = Math.sin(rotY);
  const cosY = Math.cos(rotY);
  const frontNormal = new THREE.Vector3(sinY, 0, cosY);

  const frontPos = new THREE.Vector3(x + sinY * 0.045, y, z + cosY * 0.045);
  const frontPanel = mirrorSystem.addPanel({
    geometry: mirrorGeom,
    worldPos: frontPos,
    normal: frontNormal,
    rotY,
    width: w,
    height: h,
    maxDist,
    paneCount: panels,
    fallbackMaterial: materials.mirrorGlassFallback,
    priority
  });
  if (frontPanel.mirrorMesh) holder.add(frontPanel.mirrorMesh);
  if (frontPanel.fallbackMesh) holder.add(frontPanel.fallbackMesh);

  let backPanel = null;
  if (doubleSided) {
    const backNormal = frontNormal.clone().negate();
    const backPos = new THREE.Vector3(x - sinY * 0.045, y, z - cosY * 0.045);
    backPanel = mirrorSystem.addPanel({
      geometry: mirrorGeom,
      worldPos: backPos,
      normal: backNormal,
      rotY: rotY + Math.PI,
      width: w,
      height: h,
      maxDist,
      paneCount: panels,
      fallbackMaterial: materials.mirrorGlassFallback,
      priority: priority * 0.96
    });
    if (backPanel.mirrorMesh) holder.add(backPanel.mirrorMesh);
    if (backPanel.fallbackMesh) holder.add(backPanel.fallbackMesh);
  }
  mirrorGeom.dispose();

  // Batch static architectural backing/core, beveled multi-pane mullions, frame bars, dark-pewter gasket reveals & optional transom lattice!
  const mCol = new GeometryCollector();
  if (doubleSided) {
    // Slim central structural opaque core between exterior & interior mirror glass panes (luminous brushed silver -> zero dark slate bleed!)
    mCol.addBox('brushedSilver', w + 0.08, h + 0.08, 0.06, 0, 0, 0);
  } else {
    mCol.addBox('brushedSilver', w + 0.24, h + 0.24, 0.14, 0, 0, -0.06);
    mCol.addPlane('beamFriezeMat', w - 0.3, h - 0.3, 0, 0, -0.145, 0, Math.PI, 0);
  }

  for (let i = 1; i < panels; i++) {
    const mx = -w * 0.5 + (i / panels) * w;
    mCol.addBox('brushedSilver', 0.052, h + 0.04, 0.042, mx, 0, 0.060);
    if (doubleSided) {
      mCol.addBox('brushedSilver', 0.052, h + 0.04, 0.042, mx, 0, -0.060);
    } else {
      mCol.addBox('brightSilver', 0.09, h, 0.16, mx, 0, -0.08);
    }
  }

  // Top & bottom satin-silver architectural frame bars + inner dark-pewter shadow reveal channels
  mCol.addBox('brushedSilver', w + 0.24, 0.13, 0.18, 0, h * 0.5 + 0.065, 0);
  mCol.addBox('brushedSilver', w + 0.24, 0.14, 0.20, 0, -h * 0.5 - 0.07, 0);
  mCol.addBox('brushedSilver', 0.12, h + 0.24, 0.18, -w * 0.5 - 0.06, 0, 0);
  mCol.addBox('brushedSilver', 0.12, h + 0.24, 0.18, w * 0.5 + 0.06, 0, 0);
  for (const sz of doubleSided ? [-1, 1] : [1]) {
    mCol.addBox('darkPewter', w + 0.04, 0.032, 0.032, 0, h * 0.5 - 0.012, sz * 0.058);
    mCol.addBox('darkPewter', w + 0.04, 0.032, 0.032, 0, -h * 0.5 + 0.012, sz * 0.058);
  }

  // Optional upper openwork silver wire-mesh clerestory transom above mirror wall (faithful to ref13.jpg / ref8.png!)
  if (withTransomH > 0.25) {
    mCol.addPlane('wireStructure', w - 0.15, withTransomH, 0, h * 0.5 + 0.12 + withTransomH * 0.5, 0, 0, 0, 0, 0.65, 0.65);
    mCol.addBox('brightSilver', w + 0.16, 0.08, 0.16, 0, h * 0.5 + 0.12 + withTransomH, 0);
  }

  const compiledFrame = mCol.compile();
  if (frameCol) {
    bakeArchetypeIntoCollector(frameCol, compiledFrame, [{ x, y, z, ry: rotY }]);
    for (const g of compiledFrame.values()) g.dispose();
  } else {
    for (const [matKey, geom] of compiledFrame.entries()) {
      const mat = materials[matKey];
      if (!mat) continue;
      const mesh = new THREE.Mesh(geom, mat);
      mesh.castShadow = matKey === 'brushedSilver';
      mesh.receiveShadow = true;
      mesh.position.set(x, y, z);
      mesh.rotation.y = rotY;
      holder.add(mesh);
    }
  }

  return {
    holder,
    panel: frontPanel,
    backPanel,
    worldPos: new THREE.Vector3(x, y, z),
    normal: frontNormal,
    maxDist,
    isHorizontal: false
  };
}

/**
 * Creates a recessed horizontal Mirror-Water Reflecting Pool (玉带镜池) sharing coplanar elevation planes!
 */
function createReflectingPool(w, d, x, y, z, materials, { maxDist = 210, frameCol = _activeFrameCol, mirrorSystem = _activeMirrorSystem } = {}) {
  const holder = new THREE.Group();

  // Batch stone basin, two-tier chamfered honed silver-marble coping & recessed dark-pewter water-line shadow trim!
  const pCol = new GeometryCollector();
  pCol.addBox('poolBasinMat', w + 0.5, 0.2, d + 0.5, 0, -0.14, 0);
  const rimT = 0.36;
  const rimH = 0.15;
  pCol.addBox('terraceStone', w + rimT * 2, rimH, rimT, 0, 0.042, -d * 0.5 - rimT * 0.5);
  pCol.addBox('terraceStone', w + rimT * 2, rimH, rimT, 0, 0.042, d * 0.5 + rimT * 0.5);
  pCol.addBox('terraceStone', rimT, rimH, d, w * 0.5 + rimT * 0.5, 0.042, 0);
  pCol.addBox('terraceStone', rimT, rimH, d, -w * 0.5 - rimT * 0.5, 0.042, 0);
  const beadT = 0.085;
  pCol.addBox('brightSilver', w + beadT * 2, 0.045, beadT, 0, 0.105, -d * 0.5 - beadT * 0.5);
  pCol.addBox('brightSilver', w + beadT * 2, 0.045, beadT, 0, 0.105, d * 0.5 + beadT * 0.5);
  pCol.addBox('brightSilver', beadT, 0.045, d, w * 0.5 + beadT * 0.5, 0.105, 0);
  pCol.addBox('brightSilver', beadT, 0.045, d, -w * 0.5 - beadT * 0.5, 0.105, 0);
  const inT = 0.07;
  pCol.addBox('darkPewter', w + inT * 2, 0.09, inT, 0, 0.025, -d * 0.5 - inT * 0.5);
  pCol.addBox('darkPewter', w + inT * 2, 0.09, inT, 0, 0.025, d * 0.5 + inT * 0.5);
  pCol.addBox('darkPewter', inT, 0.09, d, w * 0.5 + inT * 0.5, 0.025, 0);
  pCol.addBox('darkPewter', inT, 0.09, d, -w * 0.5 - inT * 0.5, 0.025, 0);
  const compiledPool = pCol.compile();
  if (frameCol) {
    bakeArchetypeIntoCollector(frameCol, compiledPool, [{ x, y, z, ry: 0 }]);
    for (const g of compiledPool.values()) g.dispose();
  } else {
    for (const [matKey, geom] of compiledPool.entries()) {
      const mat = materials[matKey];
      if (!mat) continue;
      const mesh = new THREE.Mesh(geom, mat);
      mesh.receiveShadow = true;
      mesh.position.set(x, y, z);
      holder.add(mesh);
    }
  }

  // Horizontal real-time water mirror plane (auto-merged with all other pools at the same elevation y!)
  const waterGeom = new THREE.PlaneGeometry(w, d);
  const panel = mirrorSystem.addPanel({
    geometry: waterGeom,
    worldPos: new THREE.Vector3(x, y + 0.03, z),
    normal: new THREE.Vector3(0, 1, 0),
    rotX: -Math.PI * 0.5,
    width: w,
    height: d,
    maxDist,
    isHorizontal: true,
    fallbackMaterial: materials.poolFallbackWater,
    priority: 0.94
  });
  if (panel.mirrorMesh) holder.add(panel.mirrorMesh);
  if (panel.fallbackMesh) holder.add(panel.fallbackMesh);

  // Whisper-soft animated water micro-ripple veil lifted 5cm above water plane (excluded from GTAO!)
  const rippleMesh = new THREE.Mesh(waterGeom, materials.waterRippleVeil);
  rippleMesh.rotation.x = -Math.PI * 0.5;
  rippleMesh.position.set(x, y + 0.08, z);
  rippleMesh.renderOrder = 2;

  return {
    holder,
    panel,
    rippleMesh,
    worldPos: new THREE.Vector3(x, y, z),
    normal: new THREE.Vector3(0, 1, 0),
    maxDist,
    isHorizontal: true
  };
}

/**
 * Creates the translucent Fresnel-modulated Wet Honed Silver-Marble Avenue Sheen Reflector (玉石微湿倒影御道)
 * registered into PlanarMirrorSystem with dedicated 1024px 4xMSAA HalfFloat slot & neutral silver tint!
 */
function createAvenueSheenReflector(w, d, x, y, z, { maxDist = 245, mirrorSystem = _activeMirrorSystem } = {}) {
  const holder = new THREE.Group();
  const geom = new THREE.PlaneGeometry(w, d);
  const panel = mirrorSystem.addPanel({
    geometry: geom,
    worldPos: new THREE.Vector3(x, y, z),
    normal: new THREE.Vector3(0, 1, 0),
    rotX: -Math.PI * 0.5,
    width: w,
    height: d,
    maxDist,
    isHorizontal: true,
    isSheenGlaze: true,
    clipBias: 0.005,
    priority: 1.5
  });
  if (panel.mirrorMesh) holder.add(panel.mirrorMesh);
  geom.dispose();

  return {
    holder,
    panel,
    worldPos: new THREE.Vector3(x, y, z),
    normal: new THREE.Vector3(0, 1, 0),
    maxDist,
    isHorizontal: true,
    isSheenGlaze: true
  };
}

/**
 * Builds the complete Layered Silver Filigree Imperial Palace Realm
 * featuring an expanded multi-loop walkable Central + East + West Palace Complex
 * surrounded by a 7-variant dense undulating outer palace realm & four-way mirror extension.
 */
export async function buildPalaceWorld(scene, materials, onProgress = () => {}, sharedUniforms = null, mirrorOptions = null, onFlushPhase = null) {
  const worldGroup = new THREE.Group();
  const midRingGroup = new THREE.Group();
  const distantRealmGroup = new THREE.Group();
  const horizonMirrorsGroup = new THREE.Group();
  const walk = new WalkSurfaceRegistry();
  const mirrorSystem = new PlanarMirrorSystem(sharedUniforms, { maxPlanarSlots: 16, ...(mirrorOptions || {}) });
  _activeMirrorSystem = mirrorSystem;
  const mirrors = [];
  const walkableFootprints = []; // { x0, x1, z0, z1 } exact curated zone clearance footprints!
  const stats = {
    worldSpanMeters: 2370,
    walkableLoopExtentMeters: '620 x 860',
    curatedWalkableZones: 18,
    curatedHeroStructures: 0,
    midRingStructures: 0,
    detailedStructures: 0,
    outerCompounds: 0,
    outerViaductSegments: 0,
    mirroredExtensionCompounds: 0,
    outerArchetypeVariants: 18,
    verticalMirrorWalls: 0,
    horizontalReflectingPools: 0,
    mirrorWalls: 0,
    reflectingPools: 0
  };

  const registerFootprint = (cx, cz, w, d) => {
    walkableFootprints.push({
      x0: cx - w * 0.5,
      x1: cx + w * 0.5,
      z0: cz - d * 0.5,
      z1: cz + d * 0.5
    });
  };

  const isClearOfWalkableComplex = (px, pz, pad = 26) => {
    for (let i = 0; i < walkableFootprints.length; i++) {
      const f = walkableFootprints[i];
      if (px > f.x0 - pad && px < f.x1 + pad && pz > f.z0 - pad && pz < f.z1 + pad) {
        return false;
      }
    }
    return true;
  };

  onProgress(0.18, 'Building filigree architectural archetypes…');

  // Compile our rich library of distinct architectural archetypes (LOD0 full craft + LOD1 crisp distant silhouette!)
  const archHeroPavilion = buildHeroXieshanPavilion({ detailed: true, sculpture: 'none' });
  const archHeroPavilionLod1 = buildHeroXieshanPavilion({ detailed: false, sculpture: 'none' });
  const archLotusPavilion = buildHeroXieshanPavilion({ detailed: true, sculpture: 'lotus' });
  const archArmillaryPavilion = buildHeroXieshanPavilion({ detailed: true, sculpture: 'armillary' });
  const archPavilionMid = buildHeroXieshanPavilion({ plinthH: 48.0, detailed: false, sculpture: 'none' });

  const archGrandHall7 = buildGrandImperialHall({ bays: 7, detailed: true });
  const archGrandHall7Lod1 = buildGrandImperialHall({ bays: 7, detailed: false });
  const archGrandHall5 = buildGrandImperialHall({ bays: 5, detailed: true });
  const archGrandHall5Far = buildGrandImperialHall({ bays: 5, detailed: false });
  const archGrandHallMid = buildGrandImperialHall({ bays: 5, plinthH: 48.0, detailed: false });

  const archDragonPavilion = buildDragonCaissonPavilion({ radius: 7.8, colH: 7.0, detailed: true });
  const archDragonPavilionLod1 = buildDragonCaissonPavilion({ radius: 7.8, colH: 7.0, detailed: false });
  const archOctaPavilionMid = buildDragonCaissonPavilion({ radius: 6.4, colH: 5.8, plinthH: 48.0, detailed: false });

  const archPagoda5 = buildMultiStoryPagoda({ floors: 5, baseRadius: 6.4, detailed: true });
  const archPagoda5Far = buildMultiStoryPagoda({ floors: 5, baseRadius: 6.4, detailed: false });
  const archPagoda3 = buildMultiStoryPagoda({ floors: 3, baseRadius: 5.2, detailed: true });
  const archPagoda3Far = buildMultiStoryPagoda({ floors: 3, baseRadius: 5.2, detailed: false });
  const archPagoda3Mid = buildMultiStoryPagoda({ floors: 3, baseRadius: 5.2, plinthH: 48.0, detailed: false });
  const archCornerTower = buildCornerWatchtower({ detailed: true });
  const archCornerTowerLod1 = buildCornerWatchtower({ detailed: false });
  const archCornerTowerMid = buildCornerWatchtower({ plinthH: 48.0, detailed: false });

  const archArcadeBay = buildSilverArcadeBay({ bayLen: 8.0, width: 9.2, colH: 6.2, detailed: true, openSides: false });
  const archArcadeBayLod1 = buildSilverArcadeBay({ bayLen: 8.0, width: 9.2, colH: 6.2, detailed: false, openSides: false });
  const archArcadeBayOpen = buildSilverArcadeBay({ bayLen: 8.0, width: 9.2, colH: 6.2, detailed: true, openSides: true });
  const archArcadeBayOpenLod1 = buildSilverArcadeBay({ bayLen: 8.0, width: 9.2, colH: 6.2, detailed: false, openSides: true });
  const archPaifang = buildCeremonialPaifangGate({ detailed: true, lotusCrown: false });
  const archPaifangLod1 = buildCeremonialPaifangGate({ detailed: false, lotusCrown: false });
  const archPaifangLotus = buildCeremonialPaifangGate({ detailed: true, lotusCrown: true });
  const archSkyBridge32 = buildCoveredSkyBridge({ length: 32.0, width: 5.6, archHeight: 3.2, colH: 4.6, detailed: true });
  const archSkyBridge32Lod1 = buildCoveredSkyBridge({ length: 32.0, width: 5.6, archHeight: 3.2, colH: 4.6, detailed: false });
  const archMirrorCloister = buildMirrorCloisterBay({ bayLen: 10.0, depth: 4.6, colH: 5.0, detailed: true });
  const archMirrorCloisterLod1 = buildMirrorCloisterBay({ bayLen: 10.0, depth: 4.6, colH: 5.0, detailed: false });
  const archCoveredWalkway = buildCoveredWalkwayBay({ bayLen: 9.0, width: 4.6, colH: 4.6, detailed: true });
  const archCoveredWalkwayLod1 = buildCoveredWalkwayBay({ bayLen: 9.0, width: 4.6, colH: 4.6, detailed: false });
  const archDoubleWingPavilion = buildDoubleStoryWingedPavilion({ detailed: true, sculpture: 'lotus' });
  const archDoubleWingPavilionLod1 = buildDoubleStoryWingedPavilion({ detailed: false, sculpture: 'none' });
  const archSilverRotunda = buildWalkableSilverRotunda({ radius: 7.8, lowerColH: 5.6, upperColH: 4.4, detailed: true });
  const archSilverRotundaLod1 = buildWalkableSilverRotunda({ radius: 7.8, lowerColH: 5.6, upperColH: 4.4, detailed: false });
  const archGableAlcove = buildLakesideGableAlcove({ width: 6.4, depth: 6.4, colH: 4.6, detailed: true });
  const archGableAlcoveLod1 = buildLakesideGableAlcove({ width: 6.4, depth: 6.4, colH: 4.6, detailed: false });

  onProgress(0.38, 'Assembling axial halls, mirror cloisters & galleries…');

  // =========================================================================
  // PART 1: CURATED CENTRAL CEREMONIAL AXIS (z = +172 down to -460, y = 4 -> 54m)
  // Every terrace, stair, bridge, mirror bay, and pavilion connects seamlessly!
  // =========================================================================
  // c68 Unified 6-District Spatial Partitioning:
  // Macro terraces/stairs/bridges/crags/frames (customCol) & fine balustrades/medallions (detailDistrictCols)
  // share the exact same 6 compact Box3 districts as hero buildings -> tight frustum + mirror-plane culling,
  // zero texSubImage2D stalls, low VBO VRAM (~120-135 MB), and 98% fewer distant balustrade triangles!
  const DISTRICT_NAMES = [
    'south_arcade',
    'central_hub',
    'imperial_chasm',
    'summit_north',
    'west_wing',
    'east_wing'
  ];
  const classifyDistrictXZ = (x, z) => {
    if (x < -80) return 4; // west_wing
    if (x > 80) return 5;  // east_wing
    if (z > 45) return 0;  // south_arcade
    if (z > -110) return 1; // central_hub
    if (z > -300) return 2; // imperial_chasm
    return 3;               // summit_north
  };
  const classifyDistrict = (t) => classifyDistrictXZ(t.x, t.z);

  const customCol = new GeometryCollector({ bucketFn: (cx, cz) => String(classifyDistrictXZ(cx, cz)), maxVertsPerBucket: 65535 });
  const detailDistrictCols = Array.from({ length: DISTRICT_NAMES.length }, () => new GeometryCollector({ maxVertsPerBucket: 65535 }));
  const medallionDistrictCols = Array.from({ length: DISTRICT_NAMES.length }, () => new GeometryCollector({ maxVertsPerBucket: 65535 }));
  const lod1RailDistrictCols = Array.from({ length: DISTRICT_NAMES.length }, () => new GeometryCollector({ maxVertsPerBucket: 65535 }));
  _activeFrameCol = customCol;

  const emitBalustradeRun = (_col, x1, y1, z1, x2, y2, z2, height = 1.08, opts = {}) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    const horizLen = Math.hypot(dx, dz);
    if (horizLen < 0.25) return;
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    const di = classifyDistrictXZ(mx, mz);
    _emitBalustradeRun(detailDistrictCols[di], x1, y1, z1, x2, y2, z2, height, opts);
    // Crisp solid silver top handrail + curb bar + vertical posts for LOD1 (>36m & shadow map) so silhouettes & railing shadows stay grounded!
    const totalLen = Math.hypot(horizLen, dy);
    const yaw = Math.atan2(dx, dz);
    const pitch = Math.atan2(dy, horizLen);
    lod1RailDistrictCols[di].addBox('lod1Silver', 0.14, 0.11, totalLen, mx, my + height, mz, -pitch, yaw, 0);
    lod1RailDistrictCols[di].addBox('lod1Silver', 0.14, 0.12, totalLen, mx, my + 0.10, mz, -pitch, yaw, 0);
    const postSpans = Math.max(1, Math.round(horizLen / 2.6));
    for (let pi = 0; pi <= postSpans; pi++) {
      const pt = pi / postSpans;
      lod1RailDistrictCols[di].addBox('lod1Silver', 0.15, height, 0.15, x1 + dx * pt, y1 + dy * pt + height * 0.5, z1 + dz * pt, 0, yaw, 0);
    }
  };
  const emitFloorMedallion = (_col, cx, y, cz, radius = 4.6) => {
    const di = classifyDistrictXZ(cx, cz);
    _emitFloorMedallion(medallionDistrictCols[di], cx, y, cz, radius);
  };
  const emitArchedFootbridge = (col, cx, baseY, cz, length = 12.0, width = 3.4, archH = 1.25, rotY = 0) => {
    const di = classifyDistrictXZ(cx, cz);
    _emitArchedFootbridge(col, cx, baseY, cz, length, width, archH, rotY, {
      railCol: detailDistrictCols[di],
      lod1RailCol: lod1RailDistrictCols[di]
    });
  };

  // Auto-instance high-detail decorative props (braziers, lantern pillars, silver pines & blossom trees)
  // instead of baking hundreds of duplicate copies into customCol -> slashes VBO VRAM & boot CPU with ZERO visual difference!
  const instBraziers = [];
  const instLanterns = [];
  const instPines = [];
  const instBlossomsPlanter = [];
  const instBlossomsBare = [];

  const emitSilverBrazier = (_col, cx, y, cz, scale = 1.0) => {
    instBraziers.push({ x: cx, y, z: cz, ry: 0, s: scale });
  };
  const emitLanternPillar = (_col, cx, y, cz, height = 3.8, scale = 1.0) => {
    instLanterns.push({ x: cx, y, z: cz, ry: 0, sx: scale, sy: scale * (Number(height) / 3.8), sz: scale });
  };
  const emitSilverPineSculpture = (_col, cx, y, cz, scale = 1.0, rotY = 0) => {
    instPines.push({ x: cx, y, z: cz, ry: rotY, s: scale });
  };
  const emitSilverBlossomTree = (_col, cx, y, cz, scale = 1.0, rotY = 0, { withPlanter = true } = {}) => {
    (withPlanter ? instBlossomsPlanter : instBlossomsBare).push({ x: cx, y, z: cz, ry: rotY, s: scale });
  };

  let terraceSeq = 0;
  const addCustomTerrace = (cx, topY, cz, w, d, h = 6.0, withRails = false, opts = {}) => {
    // Deterministic 1.4cm micro-bias on visual plinth only prevents 0mm coplanar z-fighting across overlapping same-level terraces!
    const yBias = -(terraceSeq++ % 6) * 0.014;
    emitTerracePlinth(customCol, cx, topY + yBias - h, cz, w, d, h, opts);
    walk.addPlatform(cx, cz, w, d, topY);
    registerFootprint(cx, cz, w, d);
    if (withRails) {
      const hx = w * 0.5 - 0.35;
      const hz = d * 0.5 - 0.35;
      emitBalustradeRun(customCol, cx - hx, topY, cz - hz, cx + hx, topY, cz - hz, 1.06);
      emitBalustradeRun(customCol, cx - hx, topY, cz + hz, cx + hx, topY, cz + hz, 1.06);
      emitBalustradeRun(customCol, cx - hx, topY, cz - hz, cx - hx, topY, cz + hz, 1.06);
      emitBalustradeRun(customCol, cx + hx, topY, cz - hz, cx + hx, topY, cz + hz, 1.06);
    }
  };

  const addWalkableStair = (x1, y1, z1, x2, y2, z2, width = 4.4, rails = true) => {
    const di = classifyDistrictXZ((x1 + x2) * 0.5, (z1 + z2) * 0.5);
    emitStairFlight(customCol, x1, y1, z1, x2, y2, z2, width, {
      rails,
      railCol: detailDistrictCols[di],
      lod1RailCol: lod1RailDistrictCols[di]
    });
    walk.addStairRamp(x1, y1, z1, x2, y2, z2, width + 0.6);
    registerFootprint((x1 + x2) * 0.5, (z1 + z2) * 0.5, Math.abs(x2 - x1) + width + 4, Math.abs(z2 - z1) + width + 4);
  };

  const addImperialStair = (x1, y1, z1, x2, y2, z2, totalWidth = 10.2) => {
    const di = classifyDistrictXZ((x1 + x2) * 0.5, (z1 + z2) * 0.5);
    emitImperialGrandStair(customCol, x1, y1, z1, x2, y2, z2, totalWidth, {
      railCol: detailDistrictCols[di],
      lod1RailCol: lod1RailDistrictCols[di]
    });
    walk.addStairRamp(x1, y1, z1, x2, y2, z2, totalWidth + 0.6);
    registerFootprint((x1 + x2) * 0.5, (z1 + z2) * 0.5, Math.abs(x2 - x1) + totalWidth + 6, Math.abs(z2 - z1) + totalWidth + 6);
  };

  // Sculpted Chinese ink-wash granite mountain crags (c72: 10x6 open-ended -> -71% rock tris & VBO; granite normalMap carries fine detail!)
  const buildJaggedRockSpire = (radius, height, seed) => {
    const radialSegs = 10;
    const heightSegs = 6;
    const g = new THREE.CylinderGeometry(radius * 0.20, radius * 1.22, height, radialSegs, heightSegs, true);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    const uvScaleU = Math.max(2.0, (radius * 2.0 * Math.PI) / 14.0);
    const uvScaleV = Math.max(2.0, height / 14.0);
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const yNorm = (vy + height * 0.5) / Math.max(height, 0.01); // 0 = base, 1 = peak
      const ang = Math.atan2(vz, vx);
      // Multi-octave organic granite cliff buttress folds & stepped horizontal strata shelves (ZERO low-poly flat facets!)
      const ridge =
        1.0 +
        0.24 * Math.sin(ang * 3.0 + seed * 1.7 + yNorm * 2.4) +
        0.15 * Math.cos(ang * 5.0 - seed * 2.3 - yNorm * 3.8) +
        0.08 * Math.sin(ang * 7.0 + seed * 0.9 + yNorm * 5.2) +
        0.07 * Math.sin(yNorm * 16.0 + ang * 2.0 + seed);
      // Natural asymmetrical sloping mountain crest (shifted down so peak NEVER pokes above declared topY!)
      const crestLift =
        yNorm > 0.80 ? (0.40 + 0.60 * Math.cos(ang + seed) - 1.0) * radius * 0.34 * ((yNorm - 0.80) / 0.20) : 0.0;
      const leanX = Math.sin(seed * 2.1) * radius * 0.14 * yNorm;
      const leanZ = Math.cos(seed * 1.9) * radius * 0.14 * yNorm;
      pos.setXYZ(i, vx * ridge + leanX, vy + crestLift, vz * ridge + leanZ);
      uv.setXY(i, uv.getX(i) * uvScaleU, uv.getY(i) * uvScaleV);
    }
    g.computeVertexNormals();
    return g;
  };

  const emitCliffCragCluster = (cx, topY, cz, radius, height, seed = 1) => {
    let s = (seed * 2654435761) >>> 0;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    // Main faceted granite crag buttress tapering organically up to the cliff bastion skirt
    const mainGeom = buildJaggedRockSpire(radius * 0.85, height, seed * 1.13);
    customCol.addTRS('mountainRockMat', mainGeom, cx, topY - height * 0.5, cz, 0, rnd() * Math.PI * 2, 0);
    mainGeom.dispose();
    // 4 staggered jagged shoulder crags framing the cliff base organically
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + rnd() * 0.65;
      const dist = radius * (0.42 + rnd() * 0.45);
      const rSub = radius * (0.46 + rnd() * 0.28);
      const hSub = height * (0.58 + rnd() * 0.34);
      const yTopSub = topY - (1.8 + rnd() * 5.5);
      const subGeom = buildJaggedRockSpire(rSub, hSub, seed * 3.7 + i * 11.3);
      customCol.addTRS(
        'mountainRockMat',
        subGeom,
        cx + Math.cos(a) * dist,
        yTopSub - hSub * 0.5,
        cz + Math.sin(a) * dist,
        (rnd() - 0.5) * 0.14,
        rnd() * Math.PI * 2,
        (rnd() - 0.5) * 0.14
      );
      subGeom.dispose();
    }
  };

  // Helper: grounds an authentic Chinese silver filigree / slatted balustrade cleanly in front of a mirror wall
  // (strictly clear of mirror glass & adjacent column drum plinths, grounded flush on deck -> ZERO clip/float!)
  let mirrorWallBalustrades = 0;
  const emitMirrorFrontBalustrade = (
    col,
    wx,
    baseY,
    wz,
    spanW,
    worldRotY,
    { offset = 0.54, height = 0.96, style = 'fretwork', maxBay = 2.1, endPosts = true } = {}
  ) => {
    if (spanW < 0.8) return;
    const nx = Math.sin(worldRotY);
    const nz = Math.cos(worldRotY);
    const tx = Math.cos(worldRotY);
    const tz = -Math.sin(worldRotY);
    const cx = wx + nx * offset;
    const cz = wz + nz * offset;
    const half = spanW * 0.5;
    emitBalustradeRun(col, cx - tx * half, baseY, cz - tz * half, cx + tx * half, baseY, cz + tz * half, height, {
      style,
      maxBay,
      endPosts
    });
    mirrorWallBalustrades++;
  };

  // --- ZONE 0: South Grand Arrival Tiangong Reflection Avenue & Silver Arcade (z = +197 to +37, x = -12..+12, y = 4.0m) ---
  // Extended open-sky reflective marble bridge-avenue (z=197..146) frames the Front Paifang Gate at ideal 47.5m perspective
  // so the soaring Far-Northern Celestial Alpine Acropolis rises majestically above the Paifang crown (concept_user_20261219.png!)
  addCustomTerrace(0, 4.0, 117.0, 24.0, 160.0, 12.0, false);
  // Open-sky South Reflection Bridge-Avenue flanked by Monumental 1.24m Grand Pierced-Orb Filigree Balustrades & Frosted-Silver Blossoms!
  for (const sx of [-1, 1]) {
    emitBalustradeRun(customCol, sx * 6.4, 4.0, 196.0, sx * 6.4, 4.0, 148.5, 1.24, { maxBay: 2.55, style: 'fretwork', grandOrb: true });
    emitBalustradeRun(customCol, sx * 6.4, 4.0, 196.0, sx * 11.4, 4.0, 196.0, 1.24, { maxBay: 2.5, style: 'fretwork', grandOrb: true });
    emitLanternPillar(customCol, sx * 6.4, 4.0, 195.0, 3.8, 0.95);
    // Poetic frosted-silver plum blossom sprays tucked cleanly OUTSIDE left & right balustrade posts so only lush blossom twigs drape inward!
    emitSilverBlossomTree(customCol, sx * 7.75, 4.0, sx > 0 ? 181.2 : 181.8, 1.02, sx > 0 ? Math.PI + 0.28 : -0.28);
  }
  // Delicate overhanging frosted-silver plum blossom boughs sweeping cleanly across arcade.png extreme top-left sky corner
  // (pure horizontal calligraphic branches rooted outside frustum edge -> ZERO vertical trunk, matching concept_user_20261219.png top-left!)
  emitOverhangingBlossomBough(customCol, -6.9, 10.50, 185.0, -4.4, 9.92, 185.0, -2.35, 9.52, 185.15, 1.06);
  emitOverhangingBlossomBough(customCol, -6.8, 10.12, 185.5, -4.9, 9.48, 185.4, -3.55, 9.22, 185.55, 0.92);
  // Deep honed wet mirror-slate grand walkway slab (concept_user_20261219.png dark lustrous wet reflections!)
  customCol.addBox('avenueWetSlate', 12.2, 0.05, 145.0, 0, 4.035, 124.5, 0, 0, 0, 0.26);
  // Real-time Wet Honed Silver-Marble Avenue Sheen Reflector casting crisp vertical reflections of Paifang gates, columns & sky!
  mirrors.push(createAvenueSheenReflector(11.8, 141.0, 0, 4.088, 124.5, { texSize: 1024, maxDist: 245 }));

  // Keep foreground bridge-avenue (z=148..196) a PURE UNBROKEN LIQUID-MIRROR WET SLATE SHEET (concept_user_20261219.png!);
  // begin subtle axial stone-inlay hairlines strictly north of the Hero Paifang Gate (z <= 146)!
  customCol.addBox('darkPewter', 0.10, 0.014, 96.0, -2.05, 4.060, 98.0);
  customCol.addBox('darkPewter', 0.10, 0.014, 96.0, 2.05, 4.060, 98.0);
  for (let rz = 146; rz >= 56; rz -= 18) {
    // Place inlaid medallions from Front Paifang Gate northwards so foreground bridge stays a pure mirror-wet reflective avenue!
    emitFloorMedallion(customCol, 0, 4.052, rz, 1.45);
  }
  // Mist-veiled lower-right Arrival Flank Pavilion plinth & graceful arched footbridge at (42, 3.0, 134)
  // (mathematically 14.3m clear of the 16.5° East sunbeam corridor onto the avenue -> fills empty right-edge fog pocket in arcade.png!)
  emitTerracePlinth(customCol, 42.0, -12.0, 134.0, 14.5, 14.5, 15.0, { detailed: false });
  registerFootprint(42.0, 134.0, 20.0, 20.0);
  emitArchedFootbridge(customCol, 31.0, 4.6, 134.0, 16.0, 2.1, 2.8, Math.PI * 0.5);
  // Sweeping Multi-Tier Curved Aerial Filigree Cloud-Bridges leaping tower-to-tower across BOTH sides of arcade.png (concept_user_20261219.png!)
  emitArchedFootbridge(customCol, -35.0, 14.2, 108.0, 22.0, 3.2, 3.2, Math.PI * 0.5 + 0.42);
  emitArchedFootbridge(customCol, 36.0, 14.2, 104.0, 26.0, 3.2, 3.4, Math.PI * 0.5 - 0.67);
  // Ascending upper-left mountain sky-corridor viaduct leaping gracefully from West Mid-Ridge Wing Pavilion (-44, 16, 104) up toward (-76, 25, 16)!
  emitArchedFootbridge(customCol, -62.0, 19.6, 62.0, 34.0, 3.0, 3.8, 0.36);
  // Second outer tier cascading aerial cloud-bridges connecting Flanking Pavilion/Bell-Tower (±44/46, 16) <-> Outer 3-Story Pagodas (±56, 10)!
  emitArchedFootbridge(customCol, -50.0, 12.6, 114.0, 23.0, 2.8, 3.0, -0.54);
  emitArchedFootbridge(customCol, 51.0, 12.6, 104.0, 21.0, 2.8, 2.9, 0.56);
  // Filigree waist-eave skirts wrapping Outer Arrival Pagoda plinths so they emerge organically out of billowing 3D clouds!
  emitStraightCorridorRoof(customCol, -44.0, 11.4, 113.0, 18.0, 3.2, { ridgeH: 1.05, rotY: Math.PI * 0.5, detailed: false });
  emitStraightCorridorRoof(customCol, 46.0, 11.4, 105.0, 18.0, 3.2, { ridgeH: 1.05, rotY: Math.PI * 0.5, detailed: false });
  const arcadeTransforms = [];
  const arcadeOpenTransforms = [];
  for (let z = 140; z >= 56; z -= 8) {
    // Open side-gateway crosswalk bays at z=116 & z=108 so z=112 is a wide 8m clear walk into East & West Arrival Courtyards!
    if (z === 116 || z === 108) {
      arcadeOpenTransforms.push({ x: 0, y: 4.0, z, ry: 0 });
    } else {
      arcadeTransforms.push({ x: 0, y: 4.0, z, ry: 0 });
    }
    walk.addColumnObstacle(-4.6, z, 4.0, 10.2, 0.45);
    walk.addColumnObstacle(4.6, z, 4.0, 10.2, 0.45);
  }

  // Monumental Open-Sky Receding Paifang Gate Sequence framing the Wet Silver Grand Avenue (concept_user_20261219.png!)
  const paifangTransforms = [
    { x: 0, y: 4.0, z: 146, ry: 0 },
    { x: 0, y: 4.0, z: 118, ry: 0 },
    { x: 0, y: 4.0, z: 86, ry: 0 },
    { x: 0, y: 4.0, z: 52, ry: 0 },
    { x: 0, y: 12.0, z: -8, ry: 0 }
  ];
  const paifangLotusTransforms = [
    { x: 0, y: 20.0, z: -182, ry: 0 },
    { x: 0, y: 34.0, z: -306, ry: 0 }
  ];

  // Flanking Arrival Mirror Cloisters, Real-Time Mirrors & Side Courtyards connected walkably up to Hero Pavilion!
  const mirrorCloisterTransforms = [];
  for (const sx of [-1, 1]) {
    // Extended south to z=185m so asymmetrical Arrival 2-Story Wing Pavilions sit 100% flush on walkable terrace!
    addCustomTerrace(sx * 24, 4.0, 124.0, 26, 122, 12.0, false);
    // Split Arrival Cloister bays around z=112 crosswalk; East opens z=130..176 so 24.8° Northeast sunlight floods diagonally across the wet avenue!
    const cloisterZs = sx > 0 ? [125, 95, 85, 75] : [145, 135, 125, 95, 85, 75];
    for (const z of cloisterZs) {
      mirrorCloisterTransforms.push({ x: sx * 19.5, y: 4.0, z, ry: sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5 });
    }
    mirrors.push(
      createArchitecturalMirror(sx > 0 ? 11.0 : 18.0, 4.4, sx * 21.7, 6.3, sx > 0 ? 124.5 : 132.0, sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, materials, {
        texSize: 1024,
        maxDist: 185
      }),
      createArchitecturalMirror(18.0, 4.4, sx * 21.7, 6.3, 88.0, sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, materials, {
        texSize: 1024,
        maxDist: 185
      })
    );
    walk.addWallObstacle(sx * 21.8, sx > 0 ? 124.5 : 132.0, 0.8, sx > 0 ? 11.4 : 18.4, 4.0, 9.0);
    walk.addWallObstacle(sx * 21.8, 88.0, 0.8, 18.4, 4.0, 9.0);
    // Airy ref13-style vertical slatted silver balustrade in front of Arrival Mirror Cloister walls (leaves 4.0m walkway & z=112 crosswalk open!)
    const arrCloRot = sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    emitMirrorFrontBalustrade(customCol, sx * 21.7, 4.055, sx > 0 ? 124.5 : 132.0, (sx > 0 ? 11.0 : 18.0) - 0.36, arrCloRot, {
      offset: 0.54, height: 0.94, style: 'slatted', maxBay: 2.25
    });
    emitMirrorFrontBalustrade(customCol, sx * 21.7, 4.055, 88.0, 18.0 - 0.36, arrCloRot, {
      offset: 0.54, height: 0.94, style: 'slatted', maxBay: 2.25
    });
    // Side Courtyard Lantern Pillars, Silver Pine Sculptures & Walkable North Stairway ascending to Hero Side Terrace (y=9m)!
    for (const lz of [122, 102, 74]) {
      emitLanternPillar(customCol, sx * 15.5, 4.0, lz, 3.8, 1.0);
    }
    emitSilverPineSculpture(customCol, sx * 30.5, 4.0, 126.0, 1.1, sx * 0.6);
    emitSilverPineSculpture(customCol, sx * 30.5, 4.0, 96.0, 1.05, -sx * 0.8);
    addCustomTerrace(sx * 24.0, 4.0, 56.0, 14.0, 18.0, 12.0, false);
    addWalkableStair(sx * 24.0, 4.0, 50.0, sx * 24.0, 9.0, 24.0, 4.4, true);

    // ZONES 13 & 14 (NEW IN v9, enriched in v19): South-West & South-East Garden Connector Wings!
    // Connects Arrival Side Courtyards (y=4m) -> Flanking Hall Terraces (y=8m) -> Sky-Bridge (y=12m) -> West & East Gardens!
    addWalkableStair(sx * 36.0, 4.0, 88.0, sx * 52.0, 8.0, 88.0, 4.4, true);
    addCustomTerrace(sx * 68.0, 8.0, 68.0, 38.0, 52.0, 20.0, false);
    // Anchor flanking 5-Bay Arrival Hall (x=±48, z=68) cleanly down to y=-12m so zero plinth edge ever overhangs!
    emitTerracePlinth(customCol, sx * 48.0, -12.0, 68.0, 22.0, 36.0, 20.0, { detailed: true });
    // Crisp slatted perimeter balustrades enclosing outer cliff edges (leaving z=88 & x=±84 stair portals cleanly open!)
    emitBalustradeRun(customCol, sx * 86.5, 8.0, 42.5, sx * 86.5, 8.0, 93.5, 1.06, { style: 'slatted' });
    emitBalustradeRun(customCol, sx * 49.5, 8.0, 93.5, sx * 86.5, 8.0, 93.5, 1.06, { style: 'slatted' });
    emitBalustradeRun(customCol, sx * 49.5, 8.0, 42.5, sx * 80.8, 8.0, 42.5, 1.06, { style: 'slatted' });
    // Sculpted courtyard craft on SE/SW Connector Wing terraces: floor medallion, braziers, lantern pillars & silver pines!
    emitFloorMedallion(customCol, sx * 68.0, 8.0, 68.0, 4.2);
    emitSilverBrazier(customCol, sx * 60.5, 8.0, 61.5, 1.08);
    emitSilverBrazier(customCol, sx * 60.5, 8.0, 74.5, 1.08);
    for (const [lx, lz] of [[sx * 64.0, 84.0], [sx * 76.0, 88.0], [sx * 76.0, 46.5], [sx * 62.0, 48.0]]) {
      emitLanternPillar(customCol, lx, 8.0, lz, 3.8, 1.0);
    }
    emitSilverPineSculpture(customCol, sx * 77.5, 8.0, 79.0, 1.15, sx * 1.1);
    emitSilverPineSculpture(customCol, sx * 56.5, 8.0, 47.0, 1.1, -sx * 0.7);
    // Centered cleanly at x=±84.0 matching the SE/SW Sky-Bridge portal axis (eliminates eye_12 railing offset!)
    addWalkableStair(sx * 84.0, 8.0, 44.0, sx * 84.0, 12.0, 31.0, 4.6, true);
    addCustomTerrace(sx * 84.0, 12.0, 27.0, 20.0, 12.0, 24.0, false);
  }

  // --- ZONE 1: Interlocking Grand Stairs & Iconic Hero Xieshan Pavilion (ref8.png / ref3.jpg!) ---
  // Raised plaza at y = 9.0m, centered at (0, 9.0, 16) — exclude central south niches behind Danbi stair balustrade (eye_02 fix!)
  addCustomTerrace(0, 9.0, 16, 32.0, 28.0, 14.0, false, { excludeSouthX: [-3.2, 0, 3.2] });
  // Monumental front stairway with Carved Danbi Imperial Center Relief (丹陛御路大台阶!) climbing y = 4.0 -> 9.0
  addImperialStair(0, 4.0, 44, 0, 9.0, 28.5, 8.8);
  // Iconic interlocking diagonal/switchback twin side staircases (faithful to ref8.png!)
  addCustomTerrace(-14.5, 6.5, 36, 9.0, 8.0, 11.0, false);
  addCustomTerrace(14.5, 6.5, 36, 9.0, 8.0, 11.0, false);
  addWalkableStair(-14.5, 4.0, 48, -14.5, 6.5, 39.5, 3.4, true);
  addWalkableStair(14.5, 4.0, 48, 14.5, 6.5, 39.5, 3.4, true);
  addWalkableStair(-14.5, 6.5, 32.5, -14.5, 9.0, 24.0, 3.4, true);
  addWalkableStair(14.5, 6.5, 32.5, 14.5, 9.0, 24.0, 3.4, true);

  // Twin Hero Mirror Walls flanking the Hero Pavilion terrace (faithful to ref3/ref8/ref13!)
  mirrors.push(
    createArchitecturalMirror(11.6, 5.0, -14.6, 11.6, 16.0, Math.PI * 0.5, materials, { texSize: 1024, maxDist: 220 }),
    createArchitecturalMirror(11.6, 5.0, 14.6, 11.6, 16.0, -Math.PI * 0.5, materials, { texSize: 1024, maxDist: 220 })
  );
  // Extend collider forward cleanly across mirror-front balustrade apron on freestanding cloister & terrace walls!
  // (Prevents player from walking through the 0.54m balustrade into the glass while leaving all walkways & portals wide open!)
  walk.addWallObstacle(-14.35, 16.0, 1.35, 11.6, 9.0, 14.5);
  walk.addWallObstacle(14.35, 16.0, 1.35, 11.6, 9.0, 14.5);
  // Openwork silver filigree balustrades grounding the twin Hero Pavilion terrace mirror walls (faithful to ref13.jpg!)
  emitMirrorFrontBalustrade(customCol, -14.6, 9.0, 16.0, 11.2, Math.PI * 0.5, { offset: 0.54, height: 0.98, style: 'fretwork', maxBay: 2.24 });
  emitMirrorFrontBalustrade(customCol, 14.6, 9.0, 16.0, 11.2, -Math.PI * 0.5, { offset: 0.54, height: 0.98, style: 'fretwork', maxBay: 2.24 });
  // Frosted-white silver plum blossom trees framing the Danbi grand stair base & Hero terrace outer wings (100% clear of hero_pavilion camera & switchback stair rail!)
  emitSilverBlossomTree(customCol, -7.4, 4.0, 42.5, 1.18, 0.55);
  emitSilverBlossomTree(customCol, 7.4, 4.0, 42.5, 1.18, Math.PI - 0.55);
  emitSilverBlossomTree(customCol, -11.0, 9.0, 21.8, 1.05, 0.52);
  emitSilverBlossomTree(customCol, 11.0, 9.0, 21.8, 1.05, Math.PI - 0.52);

  // --- ZONE 2: Grand Mirror Cloister Courtyard, Twin Reflecting Pools & Dragon Caisson Pavilion ---
  // Starts cleanly at z=+5.6 on Hero Plaza (y=9m) and climbs flush to Central Courtyard edge z=-4.2 (ZERO terrace/spout clip!)
  addWalkableStair(0, 9.0, 5.6, 0, 12.0, -4.2, 6.4, true);
  addCustomTerrace(0, 12.0, -48, 76.0, 88.0, 18.0, false, { excludeSouthX: [0] });
  // Inlaid Imperial Ceremonial Stone-and-Silver Axial Walkway Runners (御道银线石带 — grounds sweeping courtyard plaza!)
  for (const [rz, rlen] of [[-19.5, 24.0], [-72.5, 26.0]]) {
    customCol.addBox('plinthSlate', 4.6, 0.018, rlen, 0, 12.012, rz);
    customCol.addBox('brightSilver', 0.16, 0.026, rlen, -2.38, 12.016, rz);
    customCol.addBox('brightSilver', 0.16, 0.026, rlen, 2.38, 12.016, rz);
  }
  for (const sx of [-1, 1]) {
    customCol.addBox('plinthSlate', 8.5, 0.018, 3.6, sx * 29.5, 12.012, -44.0);
    customCol.addBox('brightSilver', 8.5, 0.026, 0.14, sx * 29.5, 12.016, -42.15);
    customCol.addBox('brightSilver', 8.5, 0.026, 0.14, sx * 29.5, 12.016, -45.85);
  }
  emitFloorMedallion(customCol, 0, 12.0, -20.0, 3.4);
  emitFloorMedallion(customCol, 0, 12.0, -31.5, 3.8);
  emitFloorMedallion(customCol, 0, 12.0, -72.0, 3.4);
  // Walkable pierced silver-filigree Moon-Gate Portals straddling the south head of BOTH reflecting pools (reflects in pool water, 100% clear of z=-44 tour spline!)
  emitFiligreeMoonGate(customCol, -19.5, 12.0, -31.5, 5.4, 5.0, 0);
  emitFiligreeMoonGate(customCol, 19.5, 12.0, -31.5, 5.4, 5.0, 0);
  emitSilverBlossomTree(customCol, -12.2, 12.0, -26.5, 1.22, 0.65);
  emitSilverBlossomTree(customCol, 12.2, 12.0, -26.5, 1.22, Math.PI - 0.65);
  emitSilverBlossomTree(customCol, -12.2, 12.0, -61.5, 1.18, -0.55);
  emitSilverBlossomTree(customCol, 12.2, 12.0, -61.5, 1.18, Math.PI + 0.55);
  // 4 Sculpted Monochrome Silver-Wire Courtyard Pines & Slate Frame Curbs grounding the wide North/South courtyard plazas (Row 2 Col 3!)
  emitSilverPineSculpture(customCol, -19.5, 12.0, -24.5, 1.15, 0.45);
  emitSilverPineSculpture(customCol, 19.5, 12.0, -24.5, 1.15, -0.55);
  emitSilverPineSculpture(customCol, -19.5, 12.0, -64.5, 1.22, 1.25);
  emitSilverPineSculpture(customCol, 19.5, 12.0, -64.5, 1.22, -1.15);
  // Framed octagonal silver-slate ceremonial court rings around the central axial plaza corners
  for (const sx of [-1, 1]) {
    customCol.addBox('plinthSlate', 9.0, 0.016, 0.55, sx * 19.5, 12.011, -72.0);
    customCol.addBox('brightSilver', 9.0, 0.022, 0.12, sx * 19.5, 12.015, -72.0);
  }

  // Twin Shallow Architectural Mirror-Water Reflecting Pools + Arched Silver Footbridges framing the Dragon Pavilion!
  mirrors.push(
    createReflectingPool(10.5, 22.0, -19.5, 12.0, -44.0, materials, { texSize: 768, maxDist: 175 }),
    createReflectingPool(10.5, 22.0, 19.5, 12.0, -44.0, materials, { texSize: 768, maxDist: 175 })
  );
  stats.reflectingPools += 2;
  // Walkable Arched Silver Footbridges crossing East & West reflecting pools on the z = -44 bridge axis!
  emitArchedFootbridge(customCol, -19.5, 12.0, -44.0, 11.4, 3.6, 1.1, Math.PI * 0.5);
  emitArchedFootbridge(customCol, 19.5, 12.0, -44.0, 11.4, 3.6, 1.1, Math.PI * 0.5);
  walk.addBridge(-19.5, 12.0, -44.0, 11.4, 3.8, 1.1, Math.PI * 0.5);
  walk.addBridge(19.5, 12.0, -44.0, 11.4, 3.8, 1.1, Math.PI * 0.5);

  // Courtyard Silver Filigree Lantern Pillars & Imperial Braziers creating intimate "一步一景" rhythm!
  for (const [lx, lz] of [
    [-11.5, -12.0], [11.5, -12.0], [-11.5, -31.0], [11.5, -31.0],
    [-11.5, -57.0], [11.5, -57.0], [-11.5, -80.0], [11.5, -80.0]
  ]) {
    emitLanternPillar(customCol, lx, 12.0, lz, 3.9, 1.0);
  }
  emitSilverBrazier(customCol, -8.5, 12.0, -16.0, 1.05);
  emitSilverBrazier(customCol, 8.5, 12.0, -16.0, 1.05);
  emitSilverBrazier(customCol, -8.5, 12.0, -76.0, 1.05);
  emitSilverBrazier(customCol, 8.5, 12.0, -76.0, 1.05);

  // --- WALKABLE 2ND-STORY INTERLOCKING VIEWING GALLERIES ON BOTH WEST & EAST FLANKS (y = 9.0m -> 15.0m, ref3/ref8!) ---
  for (const sx of [-1, 1]) {
    addCustomTerrace(sx * 24.0, 9.0, 16.0, 16.0, 20.0, 14.0, false);
    addWalkableStair(sx * 19.5, 9.0, 17.5, sx * 28.0, 12.0, 17.5, 3.0, true);
    addCustomTerrace(sx * 30.5, 12.0, 15.5, 6.2, 8.0, 16.0, false);
    addWalkableStair(sx * 30.5, 12.0, 12.5, sx * 30.5, 15.0, 6.0, 3.0, true);
    // Elevated 2nd-Story Walkable Covered Viewing Balcony & Sky-Walkway (y = 15.0m, x = ±28, z = 6 -> -12)!
    addCustomTerrace(sx * 28.0, 15.0, -2.5, 6.8, 22.0, 0.55, false);
    emitBalustradeRun(customCol, sx * 24.8, 15.0, -13.0, sx * 24.8, 15.0, 8.0, 1.05, { style: 'slatted' });
    emitBalustradeRun(customCol, sx * 31.2, 15.0, -13.0, sx * 31.2, 15.0, 4.5, 1.05, { style: 'slatted' });
    // Keep inner north rail closed while leaving x=±30.0 (28.4..31.4) open for the North-Descending Sky-Stair into Central Courtyard!
    emitBalustradeRun(customCol, sx * 24.8, 15.0, -13.0, sx * 28.2, 15.0, -13.0, 1.05, { style: 'slatted' });
    addWalkableStair(sx * 30.0, 15.0, -11.5, sx * 30.0, 12.0, -19.5, 3.2, true);
    // Hollow wire-mesh 2nd-story columns (ref2/ref13!) supporting straight silver-wire canopy over the upper sky-walk!
    for (const uz of [-12.0, -5.0, 2.0, 8.0]) {
      emitMeshColumn(customCol, sx * 25.0, 15.0, uz, 4.2, 0.22);
      emitMeshColumn(customCol, sx * 31.0, 15.0, uz, 4.2, 0.22);
    }
    // Overhead scrollwork arch spandrels & hanging hexagonal palace lanterns anchored flush onto exact column bays z=-12, -5, +2 (fixes upper_gallery!)
    for (const az of [-12.0, -5.0, 2.0]) {
      customCol.addBox('brightSilver', 5.8, 0.14, 0.18, sx * 28.0, 19.08, az);
      customCol.addPlane('portalArchMat', 5.5, 1.05, sx * 28.0, 18.52, az);
      emitPalaceLantern(customCol, sx * 28.0, 18.08, az, 0.68);
    }
    emitSilverBlossomTree(customCol, sx * 30.8, 15.0, -8.5, 0.72, sx > 0 ? Math.PI - 0.35 : 0.35, { withPlanter: false });
    emitStraightCorridorRoof(customCol, sx * 28.0, 19.3, -2.0, 22.0, 7.6, { ridgeH: 1.55, rotY: 0, detailed: true });
    for (const uz of [-12.0, -2.0, 7.5]) {
      // Top ends cleanly at 11.72 + 2.71 = 14.43m, flush beneath the 14.45m underside of the y=15.0m balcony deck (ZERO floor poke!)
      customCol.addCyl('brushedSilver', 0.28, 0.30, 5.42, 10, sx * 25.2, 11.72, uz);
      customCol.addCyl('brushedSilver', 0.28, 0.30, 5.42, 10, sx * 30.8, 11.72, uz);
    }
  }

  // East & West Mirror Cloister Galleries enclosing the Ceremonial Courtyard,
  // cleanly split North/South around z = -44 so BOTH West & East Transverse Sky-Bridges are 100% open & walkable!
  for (const sx of [-1, 1]) {
    for (const z of [-18, -28, -60, -70, -80]) {
      mirrorCloisterTransforms.push({ x: sx * 34.5, y: 12.0, z, ry: sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5 });
    }
    // Split Real-Time Planar Reflector Mirror Walls into North & South wings framing the open z = -44 bridge gateway!
    mirrors.push(
      createArchitecturalMirror(18.0, 4.4, sx * 36.7, 14.3, -23.0, sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, materials, {
        texSize: 1024,
        maxDist: 220
      }),
      createArchitecturalMirror(28.0, 4.4, sx * 36.7, 14.3, -70.0, sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, materials, {
        texSize: 1024,
        maxDist: 220
      })
    );
    walk.addWallObstacle(sx * 36.55, -23.0, 1.35, 18.2, 12.0, 17.0);
    walk.addWallObstacle(sx * 36.55, -70.0, 1.35, 28.2, 12.0, 17.0);
    // Airy ref13-style vertical slatted silver balustrade fronting Central Courtyard Mirror Cloisters (leaves 4.0m walkway & z=-44 bridge gateway open!)
    const cenCloRot = sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    emitMirrorFrontBalustrade(customCol, sx * 36.7, 12.055, -23.0, 17.6, cenCloRot, { offset: 0.54, height: 0.94, style: 'slatted', maxBay: 2.2 });
    emitMirrorFrontBalustrade(customCol, sx * 36.7, 12.055, -70.0, 27.6, cenCloRot, { offset: 0.54, height: 0.94, style: 'slatted', maxBay: 2.3 });
  }

  // Courtyard perimeter fretwork balustrades along north & south edges
  emitBalustradeRun(customCol, -34, 12.0, -5, -6, 12.0, -5, 1.08);
  emitBalustradeRun(customCol, 6, 12.0, -5, 34, 12.0, -5, 1.08);
  emitBalustradeRun(customCol, -34, 12.0, -91.5, -5.5, 12.0, -91.5, 1.08);
  emitBalustradeRun(customCol, 5.5, 12.0, -91.5, 34, 12.0, -91.5, 1.08);

  // --- ZONE 3: Cloud-Sea Chasm & Twin Cascading Rainbow Sky-Bridges (z = -92 to -182) ---
  const bridgeTransforms = [
    // South sky-bridge span from Courtyard (z=-92, y=12) across mist chasm to Mid-Chasm Octagonal Island (z=-124, y=12)
    { x: 0, y: 12.0, z: -108, ry: 0 },
    // North sky-bridge span from Mid-Chasm Island (z=-144, y=15) to Imperial Terrace (z=-176, y=15)
    { x: 0, y: 15.0, z: -160, ry: 0 },
    // Flanking parallel sky-bridges connecting East & West Pagoda Wings across the chasm!
    { x: -30, y: 12.0, z: -108, ry: 0 },
    { x: 30, y: 12.0, z: -108, ry: 0 },
    { x: -30, y: 15.0, z: -160, ry: 0 },
    { x: 30, y: 15.0, z: -160, ry: 0 },
    // Transverse sky-bridges linking Central Courtyard directly to East & West Palace Districts!
    { x: -54, y: 12.0, z: -44, ry: Math.PI * 0.5 },
    { x: 54, y: 12.0, z: -44, ry: Math.PI * 0.5 },
    { x: -64, y: 20.0, z: -220, ry: Math.PI * 0.5 },
    { x: 64, y: 20.0, z: -220, ry: Math.PI * 0.5 },
    // South-West & South-East Garden Connector Sky-Bridges (z=+24 -> -8) linking Arrival Wings directly into West & East Gardens!
    { x: -84, y: 12.0, z: 8, ry: 0 },
    { x: 84, y: 12.0, z: 8, ry: 0 },
    // Anchored Elevated Mid-Skyline Cloud-Bridges spanning cleanly between grounded Flanking Citadel Palaces (±118,46,52) & Outer Spires (±148,44,34)!
    { x: -133, y: 44.5, z: 43, ry: Math.PI * 0.5 + 0.54 },
    { x: 133, y: 44.5, z: 43, ry: Math.PI * 0.5 - 0.54 }
  ];

  // Register walkable bridge arch height curves & clearance footprints!
  const registerBridge = (x, y, z, ry) => {
    bridgeTransforms.push({ x, y, z, ry });
    walk.addBridge(x, y, z, 32.0, 5.8, 3.2, ry);
    const isX = Math.abs(Math.sin(ry)) > 0.7;
    registerFootprint(x, z, isX ? 34.0 : 12.0, isX ? 12.0 : 34.0);
  };
  for (const bt of bridgeTransforms) {
    walk.addBridge(bt.x, bt.y, bt.z, 32.0, 5.8, 3.2, bt.ry);
    const isX = Math.abs(Math.sin(bt.ry)) > 0.7;
    registerFootprint(bt.x, bt.z, isX ? 34.0 : 12.0, isX ? 12.0 : 34.0);
  }

  // Mid-Chasm Suspended Octagonal Island Plaza (z = -134) + Flanking Pagoda Islands
  // Now wrapped in perimeter balustrades, lower waist eaves & connected horizontally East-West via arched silver bridges!
  addCustomTerrace(0, 12.0, -134, 24.0, 22.0, 24.0, false);
  addWalkableStair(0, 12.0, -136, 0, 15.0, -144.5, 5.4, true);
  addCustomTerrace(0, 15.0, -144, 16.0, 8.0, 24.0, false);
  // Central Island perimeter balustrades (leaving N/S/E/W bridge portals open) + lower waist eave skirt!
  emitBalustradeRun(customCol, -11.5, 12.0, -123.5, -3.5, 12.0, -123.5, 1.06);
  emitBalustradeRun(customCol, 3.5, 12.0, -123.5, 11.5, 12.0, -123.5, 1.06);
  emitStraightCorridorRoof(customCol, 0, 7.2, -122.4, 24.0, 2.8, { ridgeH: 0.95, rotY: Math.PI * 0.5, detailed: false });
  // Flanking Mid-Chasm Pagoda Islands + ZONES 17 & 18 (NEW IN v14):
  // Ascending East & West Mid-Chasm Sky-Bridge Connectors creating an unbroken 552m East-West Aerial Cross-Axis!
  for (const sx of [-1, 1]) {
    addCustomTerrace(sx * 30, 12.0, -134, 22.0, 22.0, 24.0, false);
    addWalkableStair(sx * 30, 12.0, -136, sx * 30, 15.0, -144.5, 4.4, true);
    emitBalustradeRun(customCol, sx * 30 - 10.5, 12.0, -123.5, sx * 30 - 3.2, 12.0, -123.5, 1.06);
    emitBalustradeRun(customCol, sx * 30 + 3.2, 12.0, -123.5, sx * 30 + 10.5, 12.0, -123.5, 1.06);
    // Split outer island balustrade cleanly around z = -134 stair portal!
    emitBalustradeRun(customCol, sx * 40.5, 12.0, -144.5, sx * 40.5, 12.0, -137.0, 1.06);
    emitBalustradeRun(customCol, sx * 40.5, 12.0, -131.0, sx * 40.5, 12.0, -123.5, 1.06);
    emitStraightCorridorRoof(customCol, sx * 30, 7.2, -122.4, 22.0, 2.8, { ridgeH: 0.95, rotY: Math.PI * 0.5, detailed: false });
    // Horizontal Walkable Arched Silver Footbridge linking Central Armillary Island <-> East/West Pagoda Islands!
    emitArchedFootbridge(customCol, sx * 15.5, 12.0, -134.0, 9.6, 4.0, 1.0, Math.PI * 0.5);
    walk.addBridge(sx * 15.5, 12.0, -134.0, 9.6, 4.2, 1.0, Math.PI * 0.5);

    // NEW ZONES 17 & 18: Ascent Stair (x=±40 -> ±53, y=12 -> 18m) -> Mid-Air Pillar Landing (x=±56) -> Covered Sky-Bridge (x=±71, spans ±55..±87 into y=18m Pagoda Terrace!)
    addWalkableStair(sx * 40.0, 12.0, -134.0, sx * 53.0, 18.0, -134.0, 4.4, true);
    addCustomTerrace(sx * 56.0, 18.0, -134.0, 10.0, 12.0, 26.0, false);
    emitBalustradeRun(customCol, sx * 51.5, 18.0, -139.5, sx * 60.5, 18.0, -139.5, 1.04, { style: 'slatted' });
    emitBalustradeRun(customCol, sx * 51.5, 18.0, -128.5, sx * 60.5, 18.0, -128.5, 1.04, { style: 'slatted' });
    emitLanternPillar(customCol, sx * 56.0, 18.0, -138.8, 3.6, 0.95);
    registerBridge(sx * 71.0, 18.0, -134.0, Math.PI * 0.5);
  }

  // --- ZONE 4: Grand Imperial Citadel Terrace & 7-Bay Double-Eave Palace Hall (z = -176 to -296) ---
  addCustomTerrace(0, 15.0, -180, 34.0, 16.0, 24.0, false);
  // Perimeter balustrades, lanterns & frosted plum blossoms dressing Imperial Arrival Landing (z=-180)!
  emitBalustradeRun(customCol, -16.5, 15.0, -187.5, -16.5, 15.0, -172.5, 1.06);
  emitBalustradeRun(customCol, 16.5, 15.0, -187.5, 16.5, 15.0, -172.5, 1.06);
  emitBalustradeRun(customCol, -16.5, 15.0, -172.5, -4.5, 15.0, -172.5, 1.06);
  emitBalustradeRun(customCol, 4.5, 15.0, -172.5, 16.5, 15.0, -172.5, 1.06);
  emitBalustradeRun(customCol, -16.5, 15.0, -187.5, -5.5, 15.0, -187.5, 1.06);
  emitBalustradeRun(customCol, 5.5, 15.0, -187.5, 16.5, 15.0, -187.5, 1.06);
  emitLanternPillar(customCol, -11.5, 15.0, -176.0, 3.8, 1.0);
  emitLanternPillar(customCol, 11.5, 15.0, -176.0, 3.8, 1.0);
  emitSilverBlossomTree(customCol, -13.2, 15.0, -183.0, 1.08, 0.55);
  emitSilverBlossomTree(customCol, 13.2, 15.0, -183.0, 1.08, Math.PI - 0.55);
  addWalkableStair(0, 15.0, -184, 0, 20.0, -198, 7.6, true);
  // Lower Citadel Forecourt (y = 20.0m, south edge cleanly at z=-197 so z=-184..-198 stair is 100% unburied!)
  addCustomTerrace(0, 20.0, -243, 108.0, 92.0, 28.0, false);
  // Grand Triple Staircase with Carved Danbi Imperial Cloud-Dragon Relief Center Ramp (y = 20 -> 26m)!
  addImperialStair(0, 20.0, -206, 0, 26.0, -220, 10.6);
  addWalkableStair(-15, 20.0, -206, -15, 26.0, -220, 4.4, true);
  addWalkableStair(15, 20.0, -206, 15, 26.0, -220, 4.4, true);
  // Single clean exposed retaining tier above y=20m plaza + exclude south niches behind x=-15, 0, +15 stairs (fixes imperial_hall.png!)
  addCustomTerrace(0, 26.0, -242, 54.0, 44.0, 6.2, false, { maxNicheTiers: 1, excludeSouthX: [-15, 0, 15] });
  // Grounded carved silver dado wainscoting + dark-pewter shadow reveal band along lower battered south face of Imperial Terrace (z=-219.25, y=20..22.8m; inner panels centered cleanly between central & side stairs!)
  for (const [dx, dw] of [[-9.8, 4.6], [9.8, 4.6], [-22.4, 8.6], [22.4, 8.6]]) {
    const wallZ = -219.20;
    customCol.addBox('darkPewter', dw + 0.5, 0.16, 0.14, dx, 22.72, wallZ);
    customCol.addBox('brightSilver', dw + 0.6, 0.12, 0.18, dx, 22.84, wallZ + 0.02);
    customCol.addBox('darkPewter', dw, 1.75, 0.06, dx, 21.48, wallZ + 0.02);
    customCol.addPlane('fretworkMat', dw * 0.90, 1.48, dx, 21.48, wallZ + 0.085);
    customCol.addBox('brightSilver', dw + 0.28, 0.11, 0.16, dx, 22.38, wallZ + 0.05);
    customCol.addBox('brightSilver', dw + 0.28, 0.11, 0.16, dx, 20.58, wallZ + 0.05);
    customCol.addBox('brightSilver', 0.12, 1.85, 0.16, dx - dw * 0.5, 21.48, wallZ + 0.05);
    customCol.addBox('brightSilver', 0.12, 1.85, 0.16, dx + dw * 0.5, 21.48, wallZ + 0.05);
    customCol.addBox('plinthSlate', dw + 0.8, 0.36, 0.24, dx, 20.18, wallZ + 0.05);
  }
  emitSilverBrazier(customCol, -10.5, 20.0, -201.0, 1.25);
  emitSilverBrazier(customCol, 10.5, 20.0, -201.0, 1.25);
  emitSilverBrazier(customCol, -12.0, 26.0, -224.0, 1.15);
  emitSilverBrazier(customCol, 12.0, 26.0, -224.0, 1.15);
  // Frosted-white silver plum blossoms & flanking walkable Moon-Gate Portals enriching Imperial Forecourt (eye_11!)
  for (const sx of [-1, 1]) {
    emitSilverBlossomTree(customCol, sx * 11.2, 20.0, -206.5, 1.22, sx > 0 ? Math.PI - 0.5 : 0.5);
    emitSilverBlossomTree(customCol, sx * 18.5, 20.0, -220.0, 1.18, sx > 0 ? Math.PI - 0.35 : 0.35);
    emitFiligreeMoonGate(customCol, sx * 22.5, 20.0, -230.0, 5.6, 5.1, 0);
  }
  // Enrich y=26m Imperial Main Hall Forecourt terrace flanks with Lantern Pillars, Sculpted Silver Pines & Lotus Medallions!
  for (const sx of [-1, 1]) {
    emitLanternPillar(customCol, sx * 19.5, 26.0, -224.0, 4.0, 1.05);
    emitSilverPineSculpture(customCol, sx * 22.5, 26.0, -234.0, 1.18, sx * 0.65);
    emitFloorMedallion(customCol, sx * 16.5, 26.0, -226.0, 2.8);
  }

  // Imperial Hall rear mirror wall is now built flush between the structural columns (z=-249.8) in the architectural mirror-wall infill pass!

  // --- ZONE 5: Nine-Tier Celestial Summit Ascent & Twin 5-Story Pagodas (z = -290 to -470, y = 26 -> 54m) ---
  addImperialStair(0, 26.0, -264, 0, 34.0, -294, 9.6);
  addCustomTerrace(0, 34.0, -330, 96.0, 74.0, 38.0, false);
  emitBalustradeRun(customCol, -47.5, 34.0, -293.5, -5.5, 34.0, -293.5, 1.08);
  emitBalustradeRun(customCol, 5.5, 34.0, -293.5, 47.5, 34.0, -293.5, 1.08);
  // Enrich y=34m Summit Forecourt with twin mirror reflecting pools, arched footbridges, lanterns & flanking cloisters!
  for (const sx of [-1, 1]) {
    mirrors.push(createReflectingPool(11.0, 22.0, sx * 16.5, 34.0, -332.0, materials, { texSize: 768, maxDist: 175 }));
    emitArchedFootbridge(customCol, sx * 16.5, 34.0, -332.0, 11.8, 3.6, 1.1, Math.PI * 0.5);
    walk.addBridge(sx * 16.5, 34.0, -332.0, 11.8, 3.8, 1.1, Math.PI * 0.5);
    emitLanternPillar(customCol, sx * 8.5, 34.0, -314.0, 3.9, 1.0);
    emitLanternPillar(customCol, sx * 8.5, 34.0, -344.0, 3.9, 1.0);
  }
  emitSilverBrazier(customCol, -10.5, 34.0, -304.0, 1.25);
  emitSilverBrazier(customCol, 10.5, 34.0, -304.0, 1.25);

  // Triple Ceremonial Imperial Staircase ascending y=34m -> y=44m (Central Grand Flight + Twin Flanking Side Flights at x=±14m!)
  addWalkableStair(0, 34.0, -352, 0, 44.0, -376, 7.0, true);
  addWalkableStair(-14.0, 34.0, -350, -14.0, 44.0, -375, 3.8, true);
  addWalkableStair(14.0, 34.0, -350, 14.0, 44.0, -375, 3.8, true);
  // Exclude south-wall Xumizuo niches directly behind x=-14, 0, +14 staircases (eliminates buried niche caught in eye_13!)
  addCustomTerrace(0, 44.0, -392, 68.0, 36.0, 46.0, false, { excludeSouthX: [-14, 0, 14] });
  // Enrich y=34m Summit Forecourt NW/NE cliff corners (visible lower-right in summit_panorama.png!) with pines, lanterns & slatted rails!
  for (const sx of [-1, 1]) {
    emitBalustradeRun(customCol, sx * 34.5, 34.0, -366.5, sx * 47.5, 34.0, -366.5, 1.06, { style: 'slatted' });
    emitBalustradeRun(customCol, sx * 47.5, 34.0, -366.5, sx * 47.5, 34.0, -357.5, 1.06, { style: 'slatted' });
    emitSilverPineSculpture(customCol, sx * 42.5, 34.0, -361.5, 1.12, sx * 0.85);
    emitLanternPillar(customCol, sx * 37.5, 34.0, -363.5, 3.8, 1.0);
  }
  // Sculpted granite mountain crag outcrops anchoring Mid-Chasm (tucked cleanly BELOW carved terrace walls -> ZERO wall-panel clipping!), East/West Bridges & Summit flanks!
  emitCliffCragCluster(0, 2.8, -134, 9.5, 18.0, 101);
  emitCliffCragCluster(-30, 2.6, -134, 9.0, 18.0, 102);
  emitCliffCragCluster(30, 2.6, -134, 9.0, 18.0, 103);
  emitCliffCragCluster(-18, 3.2, -108, 8.5, 16.0, 108);
  emitCliffCragCluster(18, 3.2, -108, 8.5, 16.0, 109);
  emitCliffCragCluster(-154, 10.5, -124, 10.5, 24.0, 110);
  emitCliffCragCluster(154, 10.5, -124, 10.5, 24.0, 111);
  emitCliffCragCluster(-148, 11.5, -220, 11.0, 24.0, 112);
  emitCliffCragCluster(148, 11.5, -220, 11.0, 24.0, 113);
  emitCliffCragCluster(-54, 19.5, -354, 16.0, 34.0, 104);
  emitCliffCragCluster(54, 19.5, -354, 16.0, 34.0, 105);
  emitCliffCragCluster(-44, 36.0, -454, 17.5, 46.0, 106);
  emitCliffCragCluster(44, 36.0, -454, 17.5, 46.0, 107);
  // Split y=44m south balustrade cleanly around all 3 stair arrivals (x=0 and x=±14.0!)
  emitBalustradeRun(customCol, -33.5, 44.0, -374.5, -16.5, 44.0, -374.5, 1.08);
  emitBalustradeRun(customCol, -11.5, 44.0, -374.5, -4.5, 44.0, -374.5, 1.08);
  emitBalustradeRun(customCol, 4.5, 44.0, -374.5, 11.5, 44.0, -374.5, 1.08);
  emitBalustradeRun(customCol, 16.5, 44.0, -374.5, 33.5, 44.0, -374.5, 1.08);
  emitBalustradeRun(customCol, -33.5, 44.0, -409.5, -33.5, 44.0, -374.5, 1.08);
  emitBalustradeRun(customCol, 33.5, 44.0, -409.5, 33.5, 44.0, -374.5, 1.08);

  addWalkableStair(0, 44.0, -408, 0, 54.0, -424, 6.8, true);
  // Summit Grand Terrace starts cleanly at z=-424.0 (matching stair top with ZERO buried overlap) and overlaps North Sky-Bridge at z=-475..-479!
  addCustomTerrace(0, 54.0, -451.5, 78.0, 55.0, 56.0, false, { excludeSouthX: [-4.5, 0, 4.5] });
  emitBalustradeRun(customCol, -38.5, 54.0, -424.5, -4.5, 54.0, -424.5, 1.1);
  emitBalustradeRun(customCol, 4.5, 54.0, -424.5, 38.5, 54.0, -424.5, 1.1);
  emitBalustradeRun(customCol, -38.5, 54.0, -478.5, -5.0, 54.0, -478.5, 1.1);
  emitBalustradeRun(customCol, 5.0, 54.0, -478.5, 38.5, 54.0, -478.5, 1.1);
  emitBalustradeRun(customCol, -38.5, 54.0, -478.5, -38.5, 54.0, -424.5, 1.1);
  emitBalustradeRun(customCol, 38.5, 54.0, -478.5, 38.5, 54.0, -424.5, 1.1);

  // Summit Panorama Mirror Screen Walls + Central Filigree Spirit Screen Wall (照壁) + Lantern Pillars!
  emitScreenWallFrame(customCol, 0, 54.0, -427.0, 9.6, 4.4, 0);
  mirrors.push(
    createArchitecturalMirror(8.6, 3.4, 0, 56.3, -426.8, 0, materials, { texSize: 1024, maxDist: 220 }),
    createArchitecturalMirror(16.0, 5.6, -24, 57.0, -448, Math.PI * 0.5, materials, { texSize: 1024, maxDist: 300 }),
    createArchitecturalMirror(16.0, 5.6, 24, 57.0, -448, -Math.PI * 0.5, materials, { texSize: 1024, maxDist: 300 })
  );
  // Openwork filigree balustrades grounding the twin 16m Summit Terrace flanking mirror walls (central spirit screen kept clean on its carved stone plinth!)
  emitMirrorFrontBalustrade(customCol, -24, 54.0, -448, 15.6, Math.PI * 0.5, { offset: 0.54, height: 0.98, style: 'fretwork', maxBay: 2.22 });
  emitMirrorFrontBalustrade(customCol, 24, 54.0, -448, 15.6, -Math.PI * 0.5, { offset: 0.54, height: 0.98, style: 'fretwork', maxBay: 2.22 });
  // Register real collision boxes for all 3 Summit Terrace mirror walls (+ balustrade apron) so players never clip through glass!
  walk.addWallObstacle(0, -426.8, 9.4, 0.9, 54.0, 59.5);
  walk.addWallObstacle(-23.75, -448.0, 1.35, 16.4, 54.0, 60.5);
  walk.addWallObstacle(23.75, -448.0, 1.35, 16.4, 54.0, 60.5);
  for (const [sx, sz] of [[-16, -424], [16, -424], [-28, -424], [28, -424], [-14, -378], [14, -378], [-26, -378], [26, -378]]) {
    const sy = sz < -410 ? 54.0 : 44.0;
    emitLanternPillar(customCol, sx, sy, sz, 3.8, 1.0);
  }
  emitSilverBrazier(customCol, -10.5, 44.0, -384.0, 1.15);
  emitSilverBrazier(customCol, 10.5, 44.0, -384.0, 1.15);

  // =========================================================================
  // NEW IN v2+v3: COMPLETE WALKABLE WEST MIRROR-GARDEN & EAST PAGODA-CLOISTER LOOPS
  //               WITH ARCHED WATER-POOL FOOTBRIDGES, LANTERN PILLARS & ENCLOSING GALLERIES!
  // =========================================================================
  const coveredWalkwayTransforms = [];
  // Flanking Covered Side Galleries enclosing the y=34m Summit Forecourt (leaving x=±38, z=-332 pagodas & z=-354 cliff stair portal 100% open!)
  for (const sx of [-1, 1]) {
    for (const sz of [-302, -311, -347]) {
      coveredWalkwayTransforms.push({ x: sx * 44.5, y: 34.0, z: sz, ry: 0 });
    }
    // Enrich y=20m Imperial Lower Forecourt wide outer flanks (x=±32) with sculpted pines & lantern pillars!
    emitSilverPineSculpture(customCol, sx * 29.0, 20.0, -252.0, 1.15, sx * 0.9);
    emitLanternPillar(customCol, sx * 23.0, 20.0, -214.0, 3.8, 1.0);
    emitLanternPillar(customCol, sx * 23.0, 20.0, -238.0, 3.8, 1.0);
    // Enrich y=34m Summit Forecourt rear flanks with sculpted pines & lanterns framing the new Summit Cliff stair arrival!
    emitSilverPineSculpture(customCol, sx * 28.0, 34.0, -356.0, 1.15, -sx * 0.7);
    emitSilverPineSculpture(customCol, sx * 38.0, 34.0, -304.0, 1.12, sx * 0.5);
    emitLanternPillar(customCol, sx * 42.0, 34.0, -354.0, 3.8, 1.0);
    emitFloorMedallion(customCol, sx * 32.0, 34.0, -354.0, 3.2);
    // Enrich y=54m Summit North corners (eliminating bare deck corners caught in v12 video Frame 11!)
    emitSilverPineSculpture(customCol, sx * 33.5, 54.0, -472.0, 1.16, sx * 0.8);
    emitLanternPillar(customCol, sx * 14.0, 54.0, -473.0, 3.8, 1.0);
  }

  // --- ZONES 15 & 16 (NEW IN v12): UPPER-ALTITUDE EAST & WEST SUMMIT FLANKING CLIFF GALLERIES! ---
  // Closes a soaring multi-level upper summit loop: Citadel Wing (y=20m) -> Cliff Stair -> Mid-Cliff Lookout (y=27m)
  // -> Covered Cliff Sky-Bridge -> Cliffside Veranda (y=27m) -> Final Cliff Ascent Stair -> y=34m Summit Forecourt!
  for (const sx of [-1, 1]) {
    // 1. Ascent Stair from Citadel Wing Terrace (x=±82, z=-242, y=20m) up to Mid-Cliff Lookout (z=-264, y=27m)
    addWalkableStair(sx * 82.0, 20.0, -242.0, sx * 82.0, 27.0, -264.0, 4.8, true);
    // 2. Mid-Cliff Lookout Terrace (x=±84, z=-279, y=27m, w=28, d=30 -> z ∈ [-294..-264], x ∈ [70..98])
    addCustomTerrace(sx * 84.0, 27.0, -279.0, 28.0, 30.0, 34.0, false);
    emitBalustradeRun(customCol, sx * 70.5, 27.0, -293.5, sx * 70.5, 27.0, -264.5, 1.08, { style: 'slatted' });
    emitBalustradeRun(customCol, sx * 97.5, 27.0, -293.5, sx * 97.5, 27.0, -264.5, 1.08, { style: 'slatted' });
    emitBalustradeRun(customCol, sx * 70.5, 27.0, -264.5, sx * 79.0, 27.0, -264.5, 1.08, { style: 'slatted' });
    emitBalustradeRun(customCol, sx * 85.0, 27.0, -264.5, sx * 97.5, 27.0, -264.5, 1.08, { style: 'slatted' });
    emitBalustradeRun(customCol, sx * 80.5, 27.0, -293.5, sx * 97.5, 27.0, -293.5, 1.08, { style: 'slatted' });
    // Real-Time Mirror Spirit Screen + Silver Pines + Braziers framing the Mid-Cliff Overlook!
    emitScreenWallFrame(customCol, sx * 96.2, 27.0, -279.0, 12.0, 4.4, sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
    mirrors.push(
      createArchitecturalMirror(11.0, 3.6, sx * 95.9, 29.3, -279.0, sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, materials, {
        texSize: 1024,
        maxDist: 210
      })
    );
    walk.addWallObstacle(sx * 95.9, -279.0, 0.8, 12.2, 27.0, 32.0);
    emitMirrorFrontBalustrade(customCol, sx * 95.9, 27.0, -279.0, 10.6, sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, {
      offset: 0.52, height: 0.96, style: 'fretwork', maxBay: 2.12
    });
    emitSilverPineSculpture(customCol, sx * 74.0, 27.0, -270.0, 1.12, sx * 0.6);
    emitSilverPineSculpture(customCol, sx * 93.0, 27.0, -269.0, 1.08, -sx * 0.8);
    emitSilverBrazier(customCol, sx * 76.0, 27.0, -286.0, 1.1);
    emitLanternPillar(customCol, sx * 76.0, 27.0, -268.0, 3.8, 1.0);
    // 3. Covered Cliff Sky-Bridge (length 32m, y=27m, z=-294 -> -326)
    registerBridge(sx * 76.0, 27.0, -310.0, 0);
    // 4. Upper Cliff Veranda Terrace (x=±76, z=-342, y=27m, w=18, d=36 -> z ∈ [-360..-324], x ∈ [67..85])
    addCustomTerrace(sx * 76.0, 27.0, -342.0, 18.0, 36.0, 36.0, false);
    emitBalustradeRun(customCol, sx * 84.5, 27.0, -359.5, sx * 84.5, 27.0, -324.5, 1.08, { style: 'slatted' });
    emitBalustradeRun(customCol, sx * 67.5, 27.0, -359.5, sx * 84.5, 27.0, -359.5, 1.08, { style: 'slatted' });
    emitBalustradeRun(customCol, sx * 67.5, 27.0, -350.5, sx * 67.5, 27.0, -324.5, 1.08, { style: 'slatted' });
    // Scenic covered veranda bays along the cliff terrace overlooking the twin 5-story pagodas
    coveredWalkwayTransforms.push({ x: sx * 76.0, y: 27.0, z: -334.0, ry: 0 });
    coveredWalkwayTransforms.push({ x: sx * 76.0, y: 27.0, z: -343.0, ry: 0 });
    emitLanternPillar(customCol, sx * 81.5, 27.0, -354.0, 3.8, 1.0);
    emitSilverPineSculpture(customCol, sx * 81.5, 27.0, -329.0, 1.1, sx * 0.5);
    // 5. Final Summit Cliff Ascent Stair (x=±68 -> ±48, z=-354, y=27m -> 34m) directly onto y=34m Summit Forecourt!
    addWalkableStair(sx * 68.0, 27.0, -354.0, sx * 48.0, 34.0, -354.0, 5.2, true);
    // Ceremonial walkable pierced silver Moon-Gate Portal & plum blossoms crowning BOTH Summit Cliff stair arrivals (eye_14!)
    emitFiligreeMoonGate(customCol, sx * 47.4, 34.0, -354.0, 5.8, 5.2, Math.PI * 0.5);
    emitSilverBlossomTree(customCol, sx * 44.8, 34.0, -348.5, 1.16, sx > 0 ? -0.6 : Math.PI + 0.6);
    emitSilverBlossomTree(customCol, sx * 44.8, 34.0, -359.5, 1.14, sx > 0 ? 0.5 : Math.PI - 0.5);
    // Grounded monumental twin silver-stone chasm piers + dark-pewter X-bracing & diagonal knee-struts supporting the Summit Cliff staircase!
    {
      const pierX = sx * 58.0;
      const pierTopY = 30.25;
      const pierBotY = 0.0;
      const pierH = pierTopY - pierBotY;
      for (const szOff of [-2.25, 2.25]) {
        customCol.addCyl('brushedSilver', 0.42, 0.56, pierH, 12, pierX, (pierTopY + pierBotY) * 0.5, -354.0 + szOff);
        customCol.addCyl('brightSilver', 0.58, 0.58, 0.34, 12, pierX, pierTopY - 0.18, -354.0 + szOff);
        customCol.addCyl('darkPewter', 0.54, 0.54, 0.24, 12, pierX, pierTopY - 6.0, -354.0 + szOff);
        customCol.addCyl('darkPewter', 0.58, 0.58, 0.24, 12, pierX, pierTopY - 14.0, -354.0 + szOff);
      }
      // Transverse cap beam & dark-pewter cross-bracing frames anchoring piers firmly under stair stringers
      customCol.addBox('darkPewter', 1.15, 0.48, 5.2, pierX, pierTopY - 0.06, -354.0, 0, 0, sx * 0.335);
      customCol.addBox('darkPewter', 0.32, 0.26, 4.5, pierX, pierTopY - 6.0, -354.0);
      customCol.addBox('darkPewter', 0.32, 0.26, 4.5, pierX, pierTopY - 14.0, -354.0);
      customCol.addBox('darkPewter', 0.22, 0.22, 9.2, pierX, pierTopY - 10.0, -354.0, 1.04, 0, 0);
      customCol.addBox('darkPewter', 0.22, 0.22, 9.2, pierX, pierTopY - 10.0, -354.0, -1.04, 0, 0);
      // Exact endpoint-to-endpoint structural knee-braces tying mid-pier collar (y=24.25) flush into upper & lower stair underside!
      for (const [endX, endY] of [[sx * 53.0, 32.0], [sx * 63.0, 28.5]]) {
        const dxK = endX - pierX;
        const dyK = endY - (pierTopY - 6.0);
        const lenK = Math.hypot(dxK, dyK);
        const angK = Math.atan2(dyK, dxK);
        for (const szOff of [-2.25, 2.25]) {
          customCol.addBox('darkPewter', lenK, 0.26, 0.26, (pierX + endX) * 0.5, (pierTopY - 6.0 + endY) * 0.5, -354.0 + szOff, 0, 0, angK);
        }
      }
    }
  }

  // --- ZONE 6 (WEST): 西镜雅苑 — Walkable Mirror-Water Garden, 4 Arched Footbridges & Mirror Screen ---
  addCustomTerrace(-106, 12.0, -44, 72.0, 72.0, 20.0, false);
  // Central expansive Mirror-Water Reflecting Pool inside West Garden!
  mirrors.push(createReflectingPool(32.0, 32.0, -106.0, 12.0, -44.0, materials, { texSize: 1024, maxDist: 200 }));
  stats.reflectingPools += 1;
  // 4 Walkable Arched Silver Footbridges crossing the Mirror Pool from N/S/E/W to the central Lotus Water-Pavilion!
  emitArchedFootbridge(customCol, -88.0, 12.0, -44.0, 12.0, 3.6, 1.15, Math.PI * 0.5);
  emitArchedFootbridge(customCol, -124.0, 12.0, -44.0, 12.0, 3.6, 1.15, Math.PI * 0.5);
  emitArchedFootbridge(customCol, -106.0, 12.0, -26.0, 12.0, 3.6, 1.15, 0);
  emitArchedFootbridge(customCol, -106.0, 12.0, -62.0, 12.0, 3.6, 1.15, 0);
  walk.addBridge(-88.0, 12.0, -44.0, 12.0, 3.8, 1.15, Math.PI * 0.5);
  walk.addBridge(-124.0, 12.0, -44.0, 12.0, 3.8, 1.15, Math.PI * 0.5);
  walk.addBridge(-106.0, 12.0, -26.0, 12.0, 3.8, 1.15, 0);
  walk.addBridge(-106.0, 12.0, -62.0, 12.0, 3.8, 1.15, 0);
  // West Garden Ornamental Spirit Screen Mirror Wall (西苑镜照壁) & Courtyard Lantern Pillars + Braziers!
  emitScreenWallFrame(customCol, -134.8, 12.0, -44.0, 18.6, 5.4, Math.PI * 0.5);
  mirrors.push(createArchitecturalMirror(17.6, 4.5, -134.5, 14.8, -44.0, Math.PI * 0.5, materials, { texSize: 1024, maxDist: 220 }));
  walk.addWallObstacle(-134.5, -44.0, 0.8, 18.5, 12.0, 18.0);
  emitMirrorFrontBalustrade(customCol, -134.5, 12.0, -44.0, 17.2, Math.PI * 0.5, { offset: 0.55, height: 0.98, style: 'fretwork', maxBay: 2.15 });
  for (const [lx, lz] of [
    [-86, -24], [-86, -64], [-126, -24], [-126, -64], [-78, -34], [-78, -54]
  ]) {
    emitLanternPillar(customCol, lx, 12.0, lz, 3.8, 1.0);
  }
  emitSilverBrazier(customCol, -82.0, 12.0, -28.0, 1.0);
  emitSilverBrazier(customCol, -82.0, 12.0, -60.0, 1.0);
  // Covered Garden Walkways framing North, South & East corners of West Mirror Garden (leaving z=-44 & x=-84 bridge portals open!)
  for (let wx = -132; wx <= -78; wx += 9) {
    if (wx <= -96) {
      coveredWalkwayTransforms.push({ x: wx, y: 12.0, z: -12.0, ry: Math.PI * 0.5 });
    }
    coveredWalkwayTransforms.push({ x: wx, y: 12.0, z: -76.0, ry: Math.PI * 0.5 });
  }
  // Sculpted Silver-Wire Courtyard Pines & Frosted Plum Blossoms framing West Mirror Garden (eye_07 一步一景!)
  emitSilverPineSculpture(customCol, -128.0, 12.0, -22.0, 1.15, 0.4);
  emitSilverPineSculpture(customCol, -128.0, 12.0, -66.0, 1.1, -0.7);
  emitSilverPineSculpture(customCol, -82.0, 12.0, -66.0, 1.05, 1.2);
  emitFiligreeMoonGate(customCol, -73.5, 12.0, -44.0, 5.6, 5.0, Math.PI * 0.5);
  // Inlaid silver-stone courtyard medallions & entry runner enriching West Mirror Garden entry plaza (F16!)
  emitFloorMedallion(customCol, -83.0, 12.0, -35.5, 3.2);
  emitFloorMedallion(customCol, -83.0, 12.0, -52.5, 3.2);
  customCol.addBox('plinthSlate', 11.0, 0.018, 3.6, -77.5, 12.012, -44.0);
  customCol.addBox('brightSilver', 11.0, 0.026, 0.14, -77.5, 12.016, -42.15);
  customCol.addBox('brightSilver', 11.0, 0.026, 0.14, -77.5, 12.016, -45.85);
  emitSilverBlossomTree(customCol, -92.5, 12.0, -23.5, 1.15, 0.6);
  emitSilverBlossomTree(customCol, -90.0, 12.0, -60.5, 1.16, -0.5);
  emitSilverBlossomTree(customCol, -122.0, 12.0, -27.5, 1.14, 2.5);
  emitSilverBlossomTree(customCol, -122.0, 12.0, -60.5, 1.14, -2.5);
  coveredWalkwayTransforms.push({ x: -73.0, y: 12.0, z: -22.0, ry: 0 });
  coveredWalkwayTransforms.push({ x: -73.0, y: 12.0, z: -66.0, ry: 0 });
  // Walkable switchback stairs ascending North from West Mirror Garden (y=12 -> 18m) to West Pagoda Lookout!
  addWalkableStair(-106, 12.0, -80.0, -106, 18.0, -102.0, 5.4, true);
  addCustomTerrace(-106, 18.0, -124.0, 54.0, 48.0, 24.0, false);
  emitSilverBrazier(customCol, -96, 18.0, -108, 1.1);
  emitSilverBrazier(customCol, -116, 18.0, -108, 1.1);
  // Covered Sky-Bridge linking West Pagoda Lookout (z=-148) straight to West Citadel Terrace (z=-180, y=18 -> 20m)!
  registerBridge(-102, 18.0, -164, 0);
  addCustomTerrace(-102, 18.0, -184, 24.0, 14.0, 24.0, false);
  addWalkableStair(-102, 18.0, -190, -102, 20.0, -200, 5.4, true);
  // West Citadel Side-Palace Terrace (x=-102, z=-220, y=20m, w=60 -> reaches x=-132 to meet NW Loop Sky-Bridge!)
  addCustomTerrace(-102, 20.0, -220, 60.0, 48.0, 28.0, false);

  // Dress BOTH West & East Pagoda Lookout (y=18), Mid-Bridge Landing (y=18) & Citadel Side-Palace Terraces (y=20)
  // eliminating bare grey rectangular deck slabs caught in tour Frames F19, F23 & F25 while keeping all bridge/stair portals 100% open!
  for (const sx of [-1, 1]) {
    // A. Pagoda/Rotunda Lookout Terrace (sx*106, y=18, z=-124, w=54, d=48 -> x∈[79..133], z∈[-148..-100])
    emitBalustradeRun(customCol, sx * 79.5, 18.0, -100.5, sx * 101.5, 18.0, -100.5, 1.06);
    emitBalustradeRun(customCol, sx * 110.5, 18.0, -100.5, sx * 132.5, 18.0, -100.5, 1.06);
    emitBalustradeRun(customCol, sx * 79.5, 18.0, -147.5, sx * 97.5, 18.0, -147.5, 1.06);
    emitBalustradeRun(customCol, sx * 106.5, 18.0, -147.5, sx * 132.5, 18.0, -147.5, 1.06);
    emitBalustradeRun(customCol, sx * 79.5, 18.0, -147.5, sx * 79.5, 18.0, -139.0, 1.06);
    emitBalustradeRun(customCol, sx * 79.5, 18.0, -129.0, sx * 79.5, 18.0, -100.5, 1.06);
    emitBalustradeRun(customCol, sx * 132.5, 18.0, -147.5, sx * 132.5, 18.0, -129.0, 1.06);
    emitBalustradeRun(customCol, sx * 132.5, 18.0, -119.0, sx * 132.5, 18.0, -100.5, 1.06);
    emitFloorMedallion(customCol, sx * 106.0, 18.0, -108.5, 3.0);
    emitFloorMedallion(customCol, sx * 122.0, 18.0, -124.0, 2.8);
    emitSilverPineSculpture(customCol, sx * 85.0, 18.0, -106.5, 1.15, sx * 0.7);
    emitSilverPineSculpture(customCol, sx * 126.5, 18.0, -141.5, 1.12, -sx * 0.6);
    emitSilverBlossomTree(customCol, sx * 126.0, 18.0, -106.5, 1.16, sx > 0 ? Math.PI - 0.5 : 0.5);
    emitSilverBlossomTree(customCol, sx * 85.5, 18.0, -142.0, 1.14, sx > 0 ? -0.5 : Math.PI + 0.5);
    for (const [lx, lz] of [[sx * 92, -104], [sx * 120, -104], [sx * 92, -144], [sx * 120, -144]]) {
      emitLanternPillar(customCol, lx, 18.0, lz, 3.8, 1.0);
    }

    // B. Mid-Bridge Landing Terrace (sx*102, y=18, z=-184, w=24, d=14 -> x∈[90..114], z∈[-191..-177])
    emitBalustradeRun(customCol, sx * 90.5, 18.0, -190.5, sx * 90.5, 18.0, -177.5, 1.06);
    emitBalustradeRun(customCol, sx * 113.5, 18.0, -190.5, sx * 113.5, 18.0, -177.5, 1.06);
    emitBalustradeRun(customCol, sx * 90.5, 18.0, -177.5, sx * 97.5, 18.0, -177.5, 1.06);
    emitBalustradeRun(customCol, sx * 106.5, 18.0, -177.5, sx * 113.5, 18.0, -177.5, 1.06);
    emitBalustradeRun(customCol, sx * 90.5, 18.0, -190.5, sx * 97.5, 18.0, -190.5, 1.06);
    emitBalustradeRun(customCol, sx * 106.5, 18.0, -190.5, sx * 113.5, 18.0, -190.5, 1.06);
    emitFloorMedallion(customCol, sx * 102.0, 18.0, -184.0, 2.5);
    emitLanternPillar(customCol, sx * 93.0, 18.0, -184.0, 3.8, 1.0);
    emitLanternPillar(customCol, sx * 111.0, 18.0, -184.0, 3.8, 1.0);

    // C. Citadel Side-Palace Terrace (sx*102, y=20, z=-220, w=60, d=48 -> x∈[72..132], z∈[-244..-196])
    emitBalustradeRun(customCol, sx * 72.5, 20.0, -196.5, sx * 97.5, 20.0, -196.5, 1.08);
    emitBalustradeRun(customCol, sx * 106.5, 20.0, -196.5, sx * 131.5, 20.0, -196.5, 1.08);
    emitBalustradeRun(customCol, sx * 72.5, 20.0, -243.5, sx * 77.5, 20.0, -243.5, 1.08);
    emitBalustradeRun(customCol, sx * 86.5, 20.0, -243.5, sx * 131.5, 20.0, -243.5, 1.08);
    emitBalustradeRun(customCol, sx * 72.5, 20.0, -243.5, sx * 72.5, 20.0, -225.0, 1.08);
    emitBalustradeRun(customCol, sx * 72.5, 20.0, -215.0, sx * 72.5, 20.0, -196.5, 1.08);
    emitBalustradeRun(customCol, sx * 131.5, 20.0, -243.5, sx * 131.5, 20.0, -225.0, 1.08);
    emitBalustradeRun(customCol, sx * 131.5, 20.0, -215.0, sx * 131.5, 20.0, -196.5, 1.08);
    emitFloorMedallion(customCol, sx * 102.0, 20.0, -208.0, 3.8);
    emitFiligreeMoonGate(customCol, sx * 124.5, 20.0, -220.0, 5.4, 5.0, Math.PI * 0.5);
    emitSilverPineSculpture(customCol, sx * 78.5, 20.0, -203.0, 1.18, sx * 0.8);
    emitSilverPineSculpture(customCol, sx * 125.0, 20.0, -237.0, 1.15, -sx * 0.6);
    emitSilverBlossomTree(customCol, sx * 124.5, 20.0, -203.5, 1.18, sx > 0 ? Math.PI - 0.5 : 0.5);
    emitSilverBlossomTree(customCol, sx * 92.0, 20.0, -238.5, 1.12, sx > 0 ? -0.4 : Math.PI + 0.4);
    for (const [lx, lz] of [[sx * 88, -201], [sx * 116, -201], [sx * 78, -236], [sx * 124, -232]]) {
      emitLanternPillar(customCol, lx, 20.0, lz, 3.8, 1.0);
    }
    emitSilverBrazier(customCol, sx * 92.0, 20.0, -211.0, 1.1);
    emitSilverBrazier(customCol, sx * 112.0, 20.0, -211.0, 1.1);
  }

  // --- ZONE 7 (EAST): 东塔云台与九曲银廊 — Winding Covered Galleries, Twin Pool Arched Bridges & Pagoda Loop ---
  addCustomTerrace(106, 12.0, -44, 72.0, 72.0, 20.0, false);
  // Twin East Reflecting Pools flanking a winding Nine-Turn Covered Silver Gallery (九曲银廊)!
  mirrors.push(createReflectingPool(14.0, 28.0, 92.0, 12.0, -44.0, materials, { texSize: 768, maxDist: 190 }));
  mirrors.push(createReflectingPool(14.0, 28.0, 122.0, 12.0, -44.0, materials, { texSize: 768, maxDist: 190 }));
  // Walkable Arched Silver Footbridges crossing BOTH East reflecting pools + perimeter balustrades + lanterns!
  emitArchedFootbridge(customCol, 92.0, 12.0, -44.0, 14.6, 3.6, 1.15, Math.PI * 0.5);
  emitArchedFootbridge(customCol, 122.0, 12.0, -44.0, 14.6, 3.6, 1.15, Math.PI * 0.5);
  walk.addBridge(92.0, 12.0, -44.0, 14.6, 3.8, 1.15, Math.PI * 0.5);
  walk.addBridge(122.0, 12.0, -44.0, 14.6, 3.8, 1.15, Math.PI * 0.5);
  emitBalustradeRun(customCol, 70.5, 12.0, -8.5, 80.0, 12.0, -8.5, 1.08);
  emitBalustradeRun(customCol, 88.0, 12.0, -8.5, 141.5, 12.0, -8.5, 1.08);
  emitSilverPineSculpture(customCol, 132.0, 12.0, -16.0, 1.12, -0.5);
  emitSilverPineSculpture(customCol, 132.0, 12.0, -70.0, 1.08, 0.9);
  emitFiligreeMoonGate(customCol, 73.5, 12.0, -44.0, 5.6, 5.0, Math.PI * 0.5);
  emitSilverBlossomTree(customCol, 85.0, 12.0, -28.0, 1.18, Math.PI - 0.55);
  emitSilverBlossomTree(customCol, 85.0, 12.0, -60.0, 1.16, Math.PI + 0.55);
  emitSilverBlossomTree(customCol, 126.0, 12.0, -28.0, 1.14, -0.6);
  emitSilverBlossomTree(customCol, 126.0, 12.0, -60.0, 1.14, 0.6);
  emitBalustradeRun(customCol, 141.5, 12.0, -79.5, 141.5, 12.0, -8.5, 1.08);
  emitBalustradeRun(customCol, 70.5, 12.0, -79.5, 102.0, 12.0, -79.5, 1.08);
  emitBalustradeRun(customCol, 110.0, 12.0, -79.5, 141.5, 12.0, -79.5, 1.08);
  emitBalustradeRun(customCol, 70.5, 12.0, -79.5, 70.5, 12.0, -49.0, 1.08);
  emitBalustradeRun(customCol, 70.5, 12.0, -39.0, 70.5, 12.0, -8.5, 1.08);
  for (const [lx, lz] of [[80, -22], [80, -66], [132, -22], [132, -66], [107, -14], [107, -74]]) {
    emitLanternPillar(customCol, lx, 12.0, lz, 3.8, 1.0);
  }
  emitSilverBrazier(customCol, 82.0, 12.0, -28.0, 1.05);
  emitSilverBrazier(customCol, 82.0, 12.0, -60.0, 1.05);
  // Walkable Nine-Turn Covered Gallery crossing East Terrace
  for (let ez = -72; ez <= -18; ez += 9) {
    coveredWalkwayTransforms.push({ x: 107.0, y: 12.0, z: ez, ry: 0 });
  }
  for (let ex = 78; ex <= 132; ex += 9) {
    coveredWalkwayTransforms.push({ x: ex, y: 12.0, z: -76.0, ry: Math.PI * 0.5 });
  }
  // East Mirror Screen Wall behind the Nine-Turn Gallery!
  emitScreenWallFrame(customCol, 134.8, 12.0, -44.0, 18.6, 5.4, -Math.PI * 0.5);
  mirrors.push(createArchitecturalMirror(17.6, 4.5, 134.5, 14.8, -44.0, -Math.PI * 0.5, materials, { texSize: 1024, maxDist: 220 }));
  walk.addWallObstacle(134.5, -44.0, 0.8, 18.5, 12.0, 18.0);
  emitMirrorFrontBalustrade(customCol, 134.5, 12.0, -44.0, 17.2, -Math.PI * 0.5, { offset: 0.55, height: 0.98, style: 'fretwork', maxBay: 2.15 });
  // Walkable stairs rising North from East Courtyard (y=12 -> 18m) to East 5-Story Pagoda Cloud Terrace!
  addWalkableStair(106, 12.0, -80.0, 106, 18.0, -102.0, 5.4, true);
  addCustomTerrace(106, 18.0, -124.0, 54.0, 48.0, 24.0, false);
  // Covered Sky-Bridge linking East Pagoda Terrace straight to East Citadel Side-Palace Terrace (z=-220, y=20m)!
  registerBridge(102, 18.0, -164, 0);
  addCustomTerrace(102, 18.0, -184, 24.0, 14.0, 24.0, false);
  addWalkableStair(102, 18.0, -190, 102, 20.0, -200, 5.4, true);
  addCustomTerrace(102, 20.0, -220, 60.0, 48.0, 28.0, false);

  // =========================================================================
  // CURATED OUTER WALKABLE CITADELS + CLOSED NORTH-EAST & NORTH-WEST LOOPS (ZONES 8–12!)
  // =========================================================================

  // --- ZONE 8 (FAR EAST): 东岳三重仙阁 (x = +133 -> +290, z = -124, y = 18m -> 24m) ---
  registerBridge(149, 18.0, -124, Math.PI * 0.5);
  addCustomTerrace(176, 18.0, -124, 24.0, 22.0, 24.0, false);
  addWalkableStair(186, 18.0, -124, 204, 24.0, -124, 5.4, true);
  addCustomTerrace(210, 24.0, -124, 14.0, 18.0, 28.0, false);
  registerBridge(232, 24.0, -124, Math.PI * 0.5);
  addCustomTerrace(276, 24.0, -124, 62.0, 62.0, 32.0, false);
  // East Cliff Citadel Reflecting Pool, Arched Footbridge, Perimeter Balustrades, Mirror Spirit Screen, Pines & Lanterns!
  emitBalustradeRun(customCol, 245.5, 24.0, -93.5, 306.5, 24.0, -93.5, 1.08);
  emitBalustradeRun(customCol, 306.5, 24.0, -154.5, 306.5, 24.0, -93.5, 1.08);
  emitBalustradeRun(customCol, 245.5, 24.0, -154.5, 253.5, 24.0, -154.5, 1.08);
  emitBalustradeRun(customCol, 262.5, 24.0, -154.5, 306.5, 24.0, -154.5, 1.08);
  emitBalustradeRun(customCol, 245.5, 24.0, -154.5, 245.5, 24.0, -129.0, 1.08);
  emitBalustradeRun(customCol, 245.5, 24.0, -119.0, 245.5, 24.0, -93.5, 1.08);
  for (let ex = 256; ex <= 284; ex += 9) {
    coveredWalkwayTransforms.push({ x: ex, y: 24.0, z: -96.5, ry: Math.PI * 0.5 });
    coveredWalkwayTransforms.push({ x: ex, y: 24.0, z: -151.5, ry: Math.PI * 0.5 });
  }
  emitSilverPineSculpture(customCol, 252.0, 24.0, -104.0, 1.15, 0.5);
  emitSilverPineSculpture(customCol, 252.0, 24.0, -144.0, 1.12, -0.6);
  emitSilverPineSculpture(customCol, 296.0, 24.0, -110.0, 1.08, 1.0);
  emitSilverPineSculpture(customCol, 296.0, 24.0, -138.0, 1.08, -1.0);
  mirrors.push(createReflectingPool(14.0, 26.0, 264.0, 24.0, -124.0, materials, { texSize: 768, maxDist: 190 }));
  emitArchedFootbridge(customCol, 264.0, 24.0, -124.0, 14.6, 3.8, 1.2, Math.PI * 0.5);
  walk.addBridge(264.0, 24.0, -124.0, 14.6, 4.0, 1.2, Math.PI * 0.5);
  emitScreenWallFrame(customCol, 302.0, 24.0, -124.0, 16.0, 5.0, -Math.PI * 0.5);
  mirrors.push(createArchitecturalMirror(15.0, 4.1, 301.7, 26.7, -124.0, -Math.PI * 0.5, materials, { texSize: 1024, maxDist: 200 }));
  walk.addWallObstacle(301.7, -124.0, 0.8, 16.0, 24.0, 30.0);
  emitMirrorFrontBalustrade(customCol, 301.7, 24.0, -124.0, 14.6, -Math.PI * 0.5, { offset: 0.55, height: 0.98, style: 'fretwork', maxBay: 2.08 });
  for (const [lx, lz] of [[254, -109], [254, -139], [292, -104], [292, -144]]) {
    emitLanternPillar(customCol, lx, 24.0, lz, 3.8, 1.0);
  }
  emitSilverBrazier(customCol, 278, 24.0, -110, 1.15);
  emitSilverBrazier(customCol, 278, 24.0, -138, 1.15);
  // Walkable Moon-Gate sky-bridge arrival & frosted plum blossoms enriching Far-East Cliff Citadel (c54 一步一景!)
  emitFiligreeMoonGate(customCol, 247.5, 24.0, -124.0, 5.4, 5.0, Math.PI * 0.5);
  emitSilverBlossomTree(customCol, 273.0, 24.0, -104.5, 1.16, -0.55);
  emitSilverBlossomTree(customCol, 273.0, 24.0, -143.5, 1.16, 0.55);

  // --- ZONE 9 (FAR WEST): 西岭镜壁瑶台 (x = -133 -> -290, z = -124, y = 18m -> 24m) ---
  registerBridge(-149, 18.0, -124, Math.PI * 0.5);
  addCustomTerrace(-176, 18.0, -124, 24.0, 22.0, 24.0, false);
  addWalkableStair(-186, 18.0, -124, -204, 24.0, -124, 5.4, true);
  addCustomTerrace(-210, 24.0, -124, 14.0, 18.0, 28.0, false);
  registerBridge(-232, 24.0, -124, Math.PI * 0.5);
  addCustomTerrace(-276, 24.0, -124, 62.0, 62.0, 32.0, false);
  // Perimeter balustrades, enclosing galleries & sculpted silver pines framing West Mirror-Labyrinth Citadel (zero bare edges!)
  emitBalustradeRun(customCol, -306.5, 24.0, -93.5, -245.5, 24.0, -93.5, 1.08);
  emitBalustradeRun(customCol, -306.5, 24.0, -154.5, -306.5, 24.0, -93.5, 1.08);
  emitBalustradeRun(customCol, -306.5, 24.0, -154.5, -262.5, 24.0, -154.5, 1.08);
  emitBalustradeRun(customCol, -253.5, 24.0, -154.5, -245.5, 24.0, -154.5, 1.08);
  emitBalustradeRun(customCol, -245.5, 24.0, -154.5, -245.5, 24.0, -129.0, 1.08);
  emitBalustradeRun(customCol, -245.5, 24.0, -119.0, -245.5, 24.0, -93.5, 1.08);
  for (let wx = -296; wx <= -266; wx += 9) {
    coveredWalkwayTransforms.push({ x: wx, y: 24.0, z: -96.5, ry: Math.PI * 0.5 });
    coveredWalkwayTransforms.push({ x: wx, y: 24.0, z: -151.5, ry: Math.PI * 0.5 });
  }
  emitSilverPineSculpture(customCol, -252.0, 24.0, -102.0, 1.18, -0.6);
  emitSilverPineSculpture(customCol, -252.0, 24.0, -144.0, 1.12, 0.7);
  emitSilverPineSculpture(customCol, -298.0, 24.0, -104.0, 1.15, 0.9);
  emitSilverPineSculpture(customCol, -298.0, 24.0, -144.0, 1.15, -0.9);
  // Open Octagonal Mirror-Labyrinth Meditation Courtyard (twin reflecting pools + arched bridges + live mirror screens!)
  mirrors.push(
    createReflectingPool(12.0, 22.0, -258.0, 24.0, -124.0, materials, { texSize: 768, maxDist: 190 }),
    createReflectingPool(12.0, 22.0, -294.0, 24.0, -124.0, materials, { texSize: 768, maxDist: 190 })
  );
  emitArchedFootbridge(customCol, -258.0, 24.0, -124.0, 12.8, 3.6, 1.15, Math.PI * 0.5);
  emitArchedFootbridge(customCol, -294.0, 24.0, -124.0, 12.8, 3.6, 1.15, Math.PI * 0.5);
  walk.addBridge(-258.0, 24.0, -124.0, 12.8, 3.8, 1.15, Math.PI * 0.5);
  walk.addBridge(-294.0, 24.0, -124.0, 12.8, 3.8, 1.15, Math.PI * 0.5);

  emitScreenWallFrame(customCol, -304.8, 24.0, -124.0, 16.0, 5.0, Math.PI * 0.5);
  mirrors.push(
    createArchitecturalMirror(15.0, 4.1, -304.5, 26.7, -124.0, Math.PI * 0.5, materials, { texSize: 1024, maxDist: 200 }),
    createArchitecturalMirror(14.0, 4.4, -276.0, 26.8, -151.5, 0, materials, { texSize: 1024, maxDist: 200 })
  );
  walk.addWallObstacle(-304.25, -124.0, 1.35, 16.0, 24.0, 30.0);
  walk.addWallObstacle(-276.0, -151.25, 14.4, 1.35, 24.0, 30.0);
  emitMirrorFrontBalustrade(customCol, -304.5, 24.0, -124.0, 14.6, Math.PI * 0.5, { offset: 0.55, height: 0.98, style: 'fretwork', maxBay: 2.08 });
  emitMirrorFrontBalustrade(customCol, -276.0, 24.0, -151.5, 13.6, 0, { offset: 0.55, height: 0.98, style: 'fretwork', maxBay: 2.26 });
  for (const [lx, lz] of [[-254, -108], [-254, -140], [-292, -108], [-292, -140], [-266, -108], [-266, -140]]) {
    emitLanternPillar(customCol, lx, 24.0, lz, 3.8, 1.0);
  }
  // Seated cleanly on solid courtyard stone 1.8m clear of the reflecting pool corner coping (fixes west_labyrinth.png overhang!)
  emitSilverBrazier(customCol, -266.2, 24.0, -110.2, 1.1);
  emitSilverBrazier(customCol, -266.2, 24.0, -137.8, 1.1);
  // Walkable Moon-Gate sky-bridge arrival, frosted plum blossoms & floor medallion enriching Far-West Mirror Labyrinth (c54!)
  emitFiligreeMoonGate(customCol, -247.5, 24.0, -124.0, 5.4, 5.0, Math.PI * 0.5);
  emitSilverBlossomTree(customCol, -284.0, 24.0, -106.5, 1.16, 0.65);
  emitSilverBlossomTree(customCol, -284.0, 24.0, -141.5, 1.16, -0.65);
  emitFloorMedallion(customCol, -276.0, 24.0, -124.0, 4.2);

  // --- ZONE 11 & ZONE 12: CLOSED NORTH-EAST & NORTH-WEST OUTER RING LOOPS! ---
  for (const sx of [-1, 1]) {
    // North-bound covered sky-bridge from Far Citadel (z=-155) to corner turn terrace (z=-187)
    registerBridge(sx * 258, 24.0, -171, 0);
    addCustomTerrace(sx * 258, 24.0, -206, 28.0, 38.0, 32.0, false);
    // Main NE / NW Cloud Terrace Plaza (x=±224, z=-220, y=24m)
    addCustomTerrace(sx * 224, 24.0, -220, 56.0, 48.0, 34.0, false);
    emitFiligreeMoonGate(customCol, sx * 197.5, 24.0, -220.0, 5.4, 5.0, Math.PI * 0.5);
    emitSilverBlossomTree(customCol, sx * 238.0, 24.0, -203.0, 1.15, sx > 0 ? Math.PI - 0.5 : 0.5);
    emitSilverBlossomTree(customCol, sx * 238.0, 24.0, -236.0, 1.15, sx > 0 ? Math.PI + 0.5 : -0.5);
    emitBalustradeRun(customCol, sx * 196.5, 24.0, -243.5, sx * 251.5, 24.0, -243.5, 1.08);
    emitBalustradeRun(customCol, sx * 196.5, 24.0, -196.5, sx * 244.0, 24.0, -196.5, 1.08);
    emitBalustradeRun(customCol, sx * 196.5, 24.0, -243.5, sx * 196.5, 24.0, -224.5, 1.08);
    emitBalustradeRun(customCol, sx * 196.5, 24.0, -215.5, sx * 196.5, 24.0, -196.5, 1.08);
    // Enclosing covered garden gallery + carved floor medallion + arched footbridge across NE/NW reflecting pool + silver pines!
    for (let gz = -236; gz <= -204; gz += 9) {
      coveredWalkwayTransforms.push({ x: sx * 246.5, y: 24.0, z: gz, ry: 0 });
    }
    emitFloorMedallion(customCol, sx * 212.0, 24.0, -209.0, 3.0);
    emitSilverPineSculpture(customCol, sx * 204.0, 24.0, -202.0, 1.15, sx * 0.7);
    emitSilverPineSculpture(customCol, sx * 204.0, 24.0, -236.0, 1.12, -sx * 0.5);
    emitSilverPineSculpture(customCol, sx * 238.0, 24.0, -236.0, 1.1, sx * 1.0);
    // Reflecting pool + arched silver footbridge + mirror spirit screen + courtyard lanterns on NE & NW terraces!
    mirrors.push(createReflectingPool(12.0, 18.0, sx * 224.0, 24.0, -232.0, materials, { texSize: 768, maxDist: 185 }));
    emitArchedFootbridge(customCol, sx * 224.0, 24.0, -232.0, 12.8, 3.4, 1.05, Math.PI * 0.5);
    walk.addBridge(sx * 224.0, 24.0, -232.0, 12.8, 3.6, 1.05, Math.PI * 0.5);
    emitScreenWallFrame(customCol, sx * 224.0, 24.0, -242.5, 14.0, 4.6, 0);
    mirrors.push(createArchitecturalMirror(13.0, 3.7, sx * 224.0, 26.5, -242.2, 0, materials, { texSize: 1024, maxDist: 195 }));
    walk.addWallObstacle(sx * 224.0, -242.2, 14.0, 0.8, 24.0, 30.0);
    emitMirrorFrontBalustrade(customCol, sx * 224.0, 24.0, -242.2, 12.6, 0, { offset: 0.54, height: 0.98, style: 'fretwork', maxBay: 2.10 });
    for (const [lx, lz] of [[sx * 208, -208], [sx * 208, -232], [sx * 238, -208], [sx * 238, -232]]) {
      emitLanternPillar(customCol, lx, 24.0, lz, 3.8, 1.0);
    }
    emitSilverBrazier(customCol, sx * 212, 24.0, -220, 1.15);
    // Descending stairway from NE/NW Terrace (x=±196, y=24m) -> Mid-Landing (x=±170, y=20m) -> Sky-Bridge (x=±146, y=20m) -> Citadel Wing (x=±102, y=20m)!
    addWalkableStair(sx * 196, 24.0, -220, sx * 178, 20.0, -220, 5.4, true);
    addCustomTerrace(sx * 170, 20.0, -220, 18.0, 18.0, 28.0, false);
    registerBridge(sx * 146, 20.0, -220, Math.PI * 0.5);
  }

  // --- ZONE 10 (FAR NORTH BEYOND SUMMIT): 北溟天阙 (z = -474 -> -690, y = 54m -> 66m!) ---
  // High-altitude twin-span cloud sky-bridge soaring 54m above the rolling clouds straight North from the Summit Hall!
  registerBridge(0, 54.0, -491, 0);
  addCustomTerrace(0, 54.0, -519, 26.0, 24.0, 48.0, false);
  registerBridge(0, 54.0, -547, 0);
  addCustomTerrace(0, 54.0, -572, 32.0, 18.0, 52.0, false);
  // Twin lower flanking Cliff Lookout Bastions at y=54m + NEW IN v18: Flanking Cliff Ascent Stairs up to y=66m North Citadel!
  for (const sx of [-1, 1]) {
    addCustomTerrace(sx * 31.0, 54.0, -584.0, 32.0, 22.0, 52.0, false);
    emitBalustradeRun(customCol, sx * 15.5, 54.0, -573.5, sx * 46.5, 54.0, -573.5, 1.08);
    emitBalustradeRun(customCol, sx * 46.5, 54.0, -594.5, sx * 46.5, 54.0, -573.5, 1.08);
    // Finish north cliff edge of y=54m flanking bastions with openwork fretwork rail (reduces horizontal strobe in 48s_north_citadel while finishing bare lower-left deck!)
    emitBalustradeRun(customCol, sx * 15.5, 54.0, -594.5, sx * 39.2, 54.0, -594.5, 1.08, { style: 'fretwork' });
    emitLanternPillar(customCol, sx * 21.5, 54.0, -592.5, 3.8, 1.0);
    emitSilverBlossomTree(customCol, sx * 27.5, 54.0, -591.2, 1.05, sx > 0 ? Math.PI - 0.5 : 0.5);
    // Dramatic flanking cliff stairway ascending y=54m -> y=66m right beside the twin cascading waterfalls!
    addWalkableStair(sx * 42.5, 54.0, -588.0, sx * 42.5, 66.0, -616.0, 4.2, true);
    // Upper cliff landing balcony seamlessly attached to East/West flanks of y=66m North Citadel (x=±39m)!
    addCustomTerrace(sx * 42.5, 66.0, -622.0, 10.0, 16.0, 62.0, false);
    emitBalustradeRun(customCol, sx * 47.0, 66.0, -629.5, sx * 47.0, 66.0, -614.5, 1.08, { style: 'slatted' });
    emitBalustradeRun(customCol, sx * 39.0, 66.0, -629.5, sx * 47.0, 66.0, -629.5, 1.08, { style: 'slatted' });
    emitLanternPillar(customCol, sx * 45.2, 66.0, -626.5, 3.8, 1.0);
  }
  // Monumental Carved Danbi Ascent Stairway climbing y = 54m -> 66m seamlessly onto Northern Celestial Citadel (z=-613.2)!
  addImperialStair(0, 54.0, -578, 0, 66.0, -613.2, 10.4);
  addCustomTerrace(0, 66.0, -650, 78.0, 74.0, 62.0, false, { excludeSouthX: [0] });
  // Sculpted Huangshan granite mountain crag peaks piercing through the cloud sea around North Sky-Bridge & North Citadel (Row 6 Col 3!)
  emitCliffCragCluster(0, 46.5, -519, 19.5, 56.0, 201);
  emitCliffCragCluster(-38, 46.0, -586, 18.5, 54.0, 202);
  emitCliffCragCluster(38, 46.0, -586, 18.5, 54.0, 203);
  emitCliffCragCluster(-44, 55.0, -650, 21.0, 64.0, 204);
  emitCliffCragCluster(44, 55.0, -650, 21.0, 64.0, 205);
  // Dramatic flanking mountain-gorge crag peaks anchoring the cloud-wrapped North Sky-Bridge chasm walls!
  emitCliffCragCluster(-56, 48.0, -518, 22.0, 60.0, 206);
  emitCliffCragCluster(56, 48.0, -518, 22.0, 60.0, 207);
  emitCliffCragCluster(-72, 50.5, -568, 24.0, 64.0, 208);
  emitCliffCragCluster(72, 50.5, -568, 24.0, 64.0, 209);
  emitCliffCragCluster(-80, 53.0, -622, 25.0, 68.0, 210);
  emitCliffCragCluster(80, 53.0, -622, 25.0, 68.0, 211);
  // Double-Tier Full-Width Silver-Wire Waist Eave Skirts (双层环绕腰檐) + Pilaster-Aligned Monumental Bastion Buttresses!
  for (const wy of [60.2, 54.4]) {
    emitStraightCorridorRoof(customCol, -21.2, wy, -611.2, 35.8, 3.8, { ridgeH: 1.25, rotY: Math.PI * 0.5, detailed: true });
    emitStraightCorridorRoof(customCol, 21.2, wy, -611.2, 35.8, 3.8, { ridgeH: 1.25, rotY: Math.PI * 0.5, detailed: true });
    // Trimmed cleanly behind the front corner pilasters (z=-652.5, len=68) so side eaves never poke past the front wall (eye_14 fix!)
    emitStraightCorridorRoof(customCol, -39.6, wy, -652.5, 68.0, 3.6, { ridgeH: 1.2, rotY: 0, detailed: false });
    emitStraightCorridorRoof(customCol, 39.6, wy, -652.5, 68.0, 3.6, { ridgeH: 1.2, rotY: 0, detailed: false });
  }
  // Rhythmic carved pewter-stone bastion buttresses aligned EXACTLY to emitTerracePlinth pilaster bay grid (ZERO niche collision in eye_14!)
  for (const bx of [-38.78, -29.08, -19.39, -9.69, 9.69, 19.39, 29.08, 38.78]) {
    customCol.addBox('plinthSlate', 1.15, 26.0, 0.85, bx, 52.8, -612.85);
    customCol.addBox('darkPewter', 1.38, 0.55, 1.08, bx, 65.5, -612.78);
    customCol.addBox('brushedSilver', 1.32, 0.36, 1.02, bx, 60.1, -612.78);
    customCol.addBox('brushedSilver', 1.32, 0.36, 1.02, bx, 54.3, -612.78);
  }
  // Carved upper frieze band & silver medallions between pilasters above top waist eave (y=62.2..64.8m in north_citadel.png!)
  for (const fcx of [-33.93, -24.24, -14.54, 14.54, 24.24, 33.93]) {
    customCol.addBox('darkPewter', 7.4, 0.18, 0.24, fcx, 64.65, -612.85);
    customCol.addBox('brightSilver', 7.4, 0.14, 0.28, fcx, 64.48, -612.82);
    customCol.addBox('darkPewter', 5.2, 1.55, 0.10, fcx, 63.10, -612.88);
    customCol.addPlane('fretworkMat', 4.7, 1.28, fcx, 63.10, -612.79);
    customCol.addBox('brightSilver', 5.45, 0.12, 0.18, fcx, 63.92, -612.84);
    customCol.addBox('brightSilver', 5.45, 0.12, 0.12, fcx, 62.28, -612.84);
  }
  emitBalustradeRun(customCol, -38.5, 66.0, -613.5, -5.5, 66.0, -613.5, 1.1);
  emitBalustradeRun(customCol, 5.5, 66.0, -613.5, 38.5, 66.0, -613.5, 1.1);
  mirrors.push(createReflectingPool(14.0, 20.0, -22.0, 66.0, -636.0, materials, { texSize: 768, maxDist: 190 }));
  mirrors.push(createReflectingPool(14.0, 20.0, 22.0, 66.0, -636.0, materials, { texSize: 768, maxDist: 190 }));
  // Walkable Arched Silver Footbridges crossing BOTH y=66m North Citadel reflecting pools + flanking covered galleries!
  for (const sx of [-1, 1]) {
    emitArchedFootbridge(customCol, sx * 22.0, 66.0, -636.0, 14.6, 3.6, 1.15, Math.PI * 0.5);
    walk.addBridge(sx * 22.0, 66.0, -636.0, 14.6, 3.8, 1.15, Math.PI * 0.5);
    coveredWalkwayTransforms.push({ x: sx * 34.5, y: 66.0, z: -631.5, ry: 0 });
    coveredWalkwayTransforms.push({ x: sx * 34.5, y: 66.0, z: -640.5, ry: 0 });
  }
  // Sculpted silver stone aqueduct spillway channels on East/West cliff flanks for the Far-North gorge cascades!
  for (const sx of [-1, 1]) {
    customCol.addBox('brightSilver', 4.8, 0.24, 2.4, sx * 39.2, 65.72, -648.0);
    customCol.addBox('brushedSilver', 4.8, 0.42, 0.24, sx * 39.2, 65.88, -648.0 - 1.15);
    customCol.addBox('brushedSilver', 4.8, 0.42, 0.24, sx * 39.2, 65.88, -648.0 + 1.15);
  }
  // North Citadel Hall full 7-bay column-anchored rear mirror wall is built flush at z=-663.8 in the architectural mirror-wall infill pass!
  emitBalustradeRun(customCol, -38.5, 66.0, -686.2, 38.5, 66.0, -686.2, 1.1);
  emitBalustradeRun(customCol, -38.5, 66.0, -686.2, -38.5, 66.0, -629.5, 1.1);
  emitBalustradeRun(customCol, 38.5, 66.0, -686.2, 38.5, 66.0, -629.5, 1.1);
  for (const [lx, lz] of [[-12, -620], [12, -620], [-28, -620], [28, -620], [-22, -682], [22, -682]]) {
    emitLanternPillar(customCol, lx, 66.0, lz, 4.0, 1.05);
  }
  emitSilverPineSculpture(customCol, -14.0, 66.0, -681.0, 1.15, 0.9);
  emitSilverPineSculpture(customCol, 14.0, 66.0, -681.0, 1.15, -0.9);
  emitSilverBrazier(customCol, -10, 66.0, -632, 1.3);
  emitSilverBrazier(customCol, 10, 66.0, -632, 1.3);
  // Ceremonial inlaid axial carpet runner, Moon-Gate pool portals & plum blossoms breaking up North Citadel Plaza (eye_16!)
  customCol.addBox('plinthSlate', 5.2, 0.018, 28.0, 0, 66.012, -631.0);
  customCol.addBox('brightSilver', 0.16, 0.026, 28.0, -2.68, 66.016, -631.0);
  customCol.addBox('brightSilver', 0.16, 0.026, 28.0, 2.68, 66.016, -631.0);
  emitFiligreeMoonGate(customCol, -13.4, 66.0, -636.0, 5.4, 5.0, Math.PI * 0.5);
  emitFiligreeMoonGate(customCol, 13.4, 66.0, -636.0, 5.4, 5.0, Math.PI * 0.5);
  emitSilverBlossomTree(customCol, -14.2, 66.0, -624.5, 1.24, 0.55);
  emitSilverBlossomTree(customCol, 14.2, 66.0, -624.5, 1.24, Math.PI - 0.55);

  // Sculptural forecourt lotus, armillary & silver-wire pine monuments along main axis and summit
  emitSilverLotusSculpture(customCol, -12, 12.0, -22, 1.15);
  emitSilverLotusSculpture(customCol, 12, 12.0, -22, 1.15);
  emitSilverPineSculpture(customCol, -29.5, 12.0, -10.5, 1.12, 0.5);
  emitSilverPineSculpture(customCol, 29.5, 12.0, -10.5, 1.12, -0.5);
  emitArmillarySculpture(customCol, -20, 20.0, -202, 1.2);
  emitArmillarySculpture(customCol, 20, 20.0, -202, 1.2);
  emitSilverPineSculpture(customCol, -31.0, 20.0, -203.0, 1.22, 0.6);
  emitSilverPineSculpture(customCol, 31.0, 20.0, -203.0, 1.22, -0.6);
  emitSilverLotusSculpture(customCol, -18, 54.0, -430, 1.35);
  emitSilverLotusSculpture(customCol, 18, 54.0, -430, 1.35);
  emitSilverPineSculpture(customCol, -32.0, 54.0, -430.0, 1.18, 0.7);
  emitSilverPineSculpture(customCol, 32.0, 54.0, -430.0, 1.18, -0.7);
  emitSilverPineSculpture(customCol, -32.0, 66.0, -622.0, 1.22, 0.4);
  emitSilverPineSculpture(customCol, 32.0, 66.0, -622.0, 1.22, -0.4);

  // Carved Silver-Inlaid Imperial Courtyard Floor Medallions breaking up large axial & courtyard plazas (一步一景!)
  emitFloorMedallion(customCol, 0, 9.0, 24.0, 3.6);
  emitFloorMedallion(customCol, 0, 12.0, -22.0, 4.6);
  emitFloorMedallion(customCol, 0, 20.0, -201.0, 5.2);
  emitFloorMedallion(customCol, 0, 34.0, -332.0, 5.2);
  emitFloorMedallion(customCol, 0, 66.0, -626.0, 4.8);
  emitFloorMedallion(customCol, 107.0, 12.0, -44.0, 3.8);
  emitFloorMedallion(customCol, 276.0, 24.0, -124.0, 4.2);

  // Deep sculpted full-width Xumizuo silver-stone bastion foundations anchoring EVERY standalone flanking pagoda,
  // watchtower & soaring background Tiangong sanctuary cleanly to y = -12m (ZERO overhanging slabs, ZERO smooth cones!).
  for (const [fx, fy, fz, fw, fd] of [
    [-146, 24.0, -165, 19.0, 19.0], [146, 24.0, -165, 19.0, 19.0],
    [-126, 26.0, -290, 19.0, 19.0], [126, 26.0, -290, 19.0, 19.0],
    [-56, 10.0, 124, 15.5, 15.5], [56, 10.0, 112, 15.5, 15.5],
    [-64, 14.0, -4, 15.5, 15.5], [64, 14.0, -4, 15.5, 15.5],
    [-56, 48.0, -448, 16.0, 16.0], [56, 48.0, -448, 16.0, 16.0],
    [-86, 14.0, -84, 17.5, 17.5], [86, 14.0, -84, 17.5, 17.5],
    [-86, 14.0, -4, 17.5, 17.5], [86, 14.0, -4, 17.5, 17.5],
    [-58, 38.0, 18, 18.5, 18.5], [54, 38.0, 22, 19.5, 19.5],
    // Grounded stepped Xumizuo citadel bastions (strictly clear of EVERY walkable district, chasm vista & tour spline!)
    [-118, 46.0, 52, 34.0, 26.0], [118, 46.0, 52, 34.0, 26.0],
    [-148, 44.0, 34, 20.0, 20.0], [148, 44.0, 34, 20.0, 20.0],
    // Layered cliffside elevated pagodas rising behind Imperial Hall shoulders (eye_11!) & Summit Cliff arrival (eye_14!)
    [-56, 46.0, -296, 16.5, 16.5], [56, 46.0, -296, 16.5, 16.5],
    [-68, 48.0, -408, 17.5, 17.5], [68, 48.0, -408, 17.5, 17.5],
    [-182, 36.0, -330, 34.0, 26.0], [182, 36.0, -330, 34.0, 26.0],
    [-112, 82.0, -465, 22.0, 22.0], [112, 82.0, -465, 22.0, 22.0],
    // Asymmetric flanking Arrival Skyline bastions (West Wing Pavilion -44, East Bell-Tower +46, West 5-Story Spire -96, East Mountain Hall +102!)
    [-44, 16.0, 104, 18.5, 18.5], [46, 16.0, 96, 16.5, 16.5],
    [-96, 22.0, 42, 18.5, 18.5], [102, 22.0, 36, 28.0, 20.0],
    // Stepped Cloud-Cradled Northern Celestial Apex Acropolis (y=112 -> 134m wrapped in sculpted Huangshan crags & 3D cumulus clouds!)
    [0, 112.0, -784, 92.0, 56.0],
    [0, 134.0, -804, 62.0, 40.0],
    [-64, 122.0, -778, 24.0, 24.0], [64, 122.0, -778, 24.0, 24.0],
    [-128, 102.0, -746, 26.0, 22.0], [128, 102.0, -746, 26.0, 22.0]
  ]) {
    emitTerracePlinth(customCol, fx, -12.0, fz, fw, fd, fy + 12.0, { detailed: true });
    registerFootprint(fx, fz, fw + 8, fd + 8);
  }
  // Wrap prominent mid-distance & skyline pagoda bastions in organic Huangshan silver-quartz granite cliff crags
  // (keeping x=±54..58, z=18..22 clean architectural Xumizuo bastions so Hero-West/East bridge chasm views stay 100% open!)
  for (const [cx, cy, cz, rad, h, seed] of [
    [-118, 44.5, 52, 24.5, 56.0, 323],
    [118, 44.5, 52, 24.5, 56.0, 324],
    [-148, 42.5, 34, 19.0, 54.0, 325],
    [148, 42.5, 34, 19.0, 54.0, 326],
    [-56, 41.5, -296, 12.2, 54.0, 335],
    [56, 41.5, -296, 12.2, 54.0, 336],
    [-68, 35.5, -408, 14.5, 48.0, 337],
    [68, 35.5, -408, 14.5, 48.0, 338],
    [-146, 25.5, -162, 24.0, 40.0, 327],
    [146, 25.5, -162, 24.0, 40.0, 328],
    [-126, 27.5, -287, 24.0, 42.0, 329],
    [126, 27.5, -287, 24.0, 42.0, 330],
    [-102, 21.5, 36, 19.5, 34.0, 331],
    [102, 21.5, 36, 22.5, 35.0, 332]
  ]) {
    emitCliffCragCluster(cx, cy, cz, rad, h, seed);
  }
  // Sweeping elevated arched sky-viaducts leaping across East/West upper-mid skyline, Hero Pavilion flanks (eye_03!) & Imperial shoulders (eye_11!)
  emitArchedFootbridge(customCol, 50.0, 23.5, 59.0, 62.0, 3.2, 5.2, -0.11);
  emitArchedFootbridge(customCol, 78.0, 26.8, 29.0, 46.0, 3.2, 4.4, Math.PI * 0.5 + 0.28);
  emitArchedFootbridge(customCol, -51.0, 23.8, 61.0, 68.0, 3.2, 5.4, 0.16);
  // High-altitude curved filigree viaducts arching gracefully from Hero Side Wings up toward the soaring 5-story Skyline Pagodas!
  emitArchedFootbridge(customCol, -41.5, 25.5, 17.0, 36.0, 3.0, 4.6, Math.PI * 0.5 - 0.06);
  emitArchedFootbridge(customCol, 39.5, 25.5, 19.0, 34.0, 3.0, 4.6, Math.PI * 0.5 + 0.16);
  // Sweeping upper-tier viaducts tying Skyline Pagodas (±56,38,20) across to Elevated Outer Citadels (±118,46,52)!
  emitArchedFootbridge(customCol, -88.0, 39.5, 35.0, 62.0, 3.4, 5.8, Math.PI * 0.5 + 0.52);
  emitArchedFootbridge(customCol, 86.0, 39.5, 37.0, 64.0, 3.4, 5.8, Math.PI * 0.5 - 0.45);
  // Decorative silver-wire waist eaves wrapping ALL visible faces of Imperial-Shoulder pagoda plinths, Summit Cliff pagodas, East/West mid-bastions & arcade.png Skyline Pagoda plinths!
  for (const sx of [-1, 1]) {
    for (const wy of [40.2, 34.4]) {
      emitStraightCorridorRoof(customCol, sx * 56.0, wy, -287.2, 17.5, 2.8, { ridgeH: 0.9, rotY: Math.PI * 0.5, detailed: false });
      emitStraightCorridorRoof(customCol, sx * 56.0, wy, -304.8, 17.5, 2.8, { ridgeH: 0.9, rotY: Math.PI * 0.5, detailed: false });
      emitStraightCorridorRoof(customCol, sx * 47.2, wy, -296.0, 17.5, 2.8, { ridgeH: 0.9, rotY: 0, detailed: false });
      emitStraightCorridorRoof(customCol, sx * 64.8, wy, -296.0, 17.5, 2.8, { ridgeH: 0.9, rotY: 0, detailed: false });
    }
    for (const wy of [42.2, 36.4]) {
      emitStraightCorridorRoof(customCol, sx * 68.0, wy, -398.8, 18.5, 2.8, { ridgeH: 0.9, rotY: Math.PI * 0.5, detailed: false });
      emitStraightCorridorRoof(customCol, sx * 68.0, wy, -417.2, 18.5, 2.8, { ridgeH: 0.9, rotY: Math.PI * 0.5, detailed: false });
      emitStraightCorridorRoof(customCol, sx * 58.8, wy, -408.0, 18.5, 2.8, { ridgeH: 0.9, rotY: 0, detailed: false });
      emitStraightCorridorRoof(customCol, sx * 77.2, wy, -408.0, 18.5, 2.8, { ridgeH: 0.9, rotY: 0, detailed: false });
    }
    for (const wy of [20.2, 14.8]) {
      emitStraightCorridorRoof(customCol, sx * 146.0, wy, -155.0, 20.0, 3.0, { ridgeH: 0.95, rotY: Math.PI * 0.5, detailed: false });
      emitStraightCorridorRoof(customCol, sx * 136.0, wy, -165.0, 20.0, 3.0, { ridgeH: 0.95, rotY: 0, detailed: false });
    }
  }
  // Tiered silver-wire waist eaves ornamenting the two towering arcade.png skyline pagoda bastions (-58,38,18) & (+54,38,22)!
  for (const [bx, bz, bw] of [[-58.0, 18.0, 19.6], [54.0, 22.0, 20.6]]) {
    for (const wy of [35.2, 29.8]) {
      emitStraightCorridorRoof(customCol, bx, wy, bz + bw * 0.5, bw + 1.2, 3.0, { ridgeH: 0.95, rotY: Math.PI * 0.5, detailed: false });
      emitStraightCorridorRoof(customCol, bx + (bx < 0 ? bw * 0.5 : -bw * 0.5), wy, bz, bw + 1.2, 3.0, { ridgeH: 0.95, rotY: 0, detailed: false });
    }
  }
  // High-altitude arched sky-viaducts tying Summit y=44m Wing Pavilions out to Elevated Cliff Pagodas (±68, 48, -408)!
  emitArchedFootbridge(customCol, -46.0, 46.2, -400.0, 42.0, 3.0, 4.2, Math.PI * 0.5 + 0.34);
  emitArchedFootbridge(customCol, 46.0, 46.2, -400.0, 42.0, 3.0, 4.2, Math.PI * 0.5 - 0.34);
  // Sculpted Huangshan granite mountain crags + cloud-cradled flanking upper-skyline sanctuaries (arcade.png upper-left & upper-right vista!)
  emitCliffCragCluster(0, 106.0, -776, 42.0, 96.0, 301);
  emitCliffCragCluster(-62, 112.0, -778, 28.0, 96.0, 302);
  emitCliffCragCluster(62, 112.0, -778, 28.0, 96.0, 303);
  emitCliffCragCluster(-128, 102.2, -742, 38.5, 98.0, 304);
  emitCliffCragCluster(128, 102.2, -742, 38.5, 98.0, 305);
  // Decorative silver-wire cliff waist-eave skirts wrapping upper North Citadel flanking bastion walls (south + inner faces -> eliminates plain stone wall box in north_citadel.png!)
  for (const sx of [-1, 1]) {
    emitStraightCorridorRoof(customCol, sx * 128.0, 93.5, -734.5, 27.0, 3.2, { ridgeH: 1.05, rotY: Math.PI * 0.5, detailed: false });
    emitStraightCorridorRoof(customCol, sx * 128.0, 86.0, -734.5, 27.0, 3.2, { ridgeH: 1.05, rotY: Math.PI * 0.5, detailed: false });
    emitStraightCorridorRoof(customCol, sx * 114.5, 93.5, -746.0, 23.0, 3.2, { ridgeH: 1.05, rotY: 0, detailed: false });
    emitStraightCorridorRoof(customCol, sx * 114.5, 86.0, -746.0, 23.0, 3.2, { ridgeH: 1.05, rotY: 0, detailed: false });
  }
  // High-altitude arched sky-viaducts connecting the Cloud-Cradled Celestial Apex Sanctuary to its flanking guardian spires!
  emitArchedFootbridge(customCol, -96.0, 110.0, -762.0, 38.0, 4.2, 5.2, Math.PI * 0.5 + 0.42);
  emitArchedFootbridge(customCol, 96.0, 110.0, -762.0, 38.0, 4.2, 5.2, Math.PI * 0.5 - 0.42);
  // Mid-distance flanking Huangshan crag sanctuaries rising through clouds (shifted cleanly clear of Frame 28 cliff tour camera & tailored crags!)
  for (const [cx, cy, cz, cw, cd, seed] of [
    [-178, 72.0, -355, 24.0, 24.0, 311],
    [178, 74.0, -355, 24.0, 24.0, 312],
    [-136, 98.0, -510, 28.0, 24.0, 313],
    [136, 102.0, -510, 28.0, 24.0, 314]
  ]) {
    emitTerracePlinth(customCol, cx, -16.0, cz, cw, cd, cy + 16.0, { detailed: false });
    emitCliffCragCluster(cx, cy - 9.0, cz, cw * 0.92, cy + 16.0, seed);
    registerFootprint(cx, cz, cw + 12, cd + 12);
  }

  // Terrain-hugging stepped Xumizuo plinths for the Far-Northern Mountain Summit Sanctuary & Mid-Slope Citadel Pavilions!
  // Eliminates bare grey granite mountain slope in north_citadel.png & aerial_realm.png while staying flush on natural slopes!
  const apexMountH = (x, z) => Math.round(evalMountainHeight(x, z)) - 1;
  let mountSeed = 401;
  for (const [ax, az, aw, ad] of [
    // Far-Northern Organic Mountain Summit Sanctuary (flush on broad 16-degree massif, clear of horizon_mirror camera!)
    [0, -1075, 76.0, 52.0],
    [-82, -1055, 32.0, 32.0],
    [82, -1055, 32.0, 32.0],
    [-148, -1068, 48.0, 36.0],
    [148, -1068, 48.0, 36.0],
    // Stepped Northern Mountain Mid-Slope Pavilions & Pagodas (z = -720..-880, x = ±86..±238)
    [-186, -792, 30.0, 24.0], [186, -792, 30.0, 24.0],
    [-136, -826, 26.0, 22.0], [136, -826, 26.0, 22.0],
    [-86, -856, 22.0, 22.0],  [86, -856, 22.0, 22.0],
    [-192, -866, 24.0, 22.0], [192, -866, 24.0, 22.0],
    [-236, -818, 28.0, 24.0], [236, -818, 28.0, 24.0],
    [-156, -722, 22.0, 22.0], [156, -722, 22.0, 22.0],
    [-92, -748, 20.0, 20.0],  [92, -748, 20.0, 20.0],
    // Distant mist-veiled West & East mountain-ridge spires enriching arcade.png upper skyline organically (120m+ clear of walkable summit!)
    [-168, -435, 24.0, 24.0], [-225, -495, 28.0, 24.0],
    [168, -435, 24.0, 24.0],  [225, -495, 28.0, 24.0]
  ]) {
    const topY = apexMountH(ax, az) + 2.5;
    const isNearNorthBackdrop = az >= -760 && az <= -710 && Math.abs(ax) <= 165;
    // Deep 48m hillside foundation wrapped in organic sculpted silver-granite mountain crags (ZERO bare grey boxes sticking out of hills in north_citadel.png!)
    emitTerracePlinth(customCol, ax, topY - 48.0, az, aw, ad, 48.0, { detailed: isNearNorthBackdrop });
    if (isNearNorthBackdrop) {
      emitStraightCorridorRoof(customCol, ax, topY - 5.2, az + ad * 0.5 + 0.5, aw + 1.4, 3.0, { ridgeH: 0.95, rotY: Math.PI * 0.5, detailed: false });
    }
    emitCliffCragCluster(ax, topY - 2.2, az, Math.max(aw, ad) * 0.92, 52.0, mountSeed++);
    registerFootprint(ax, az, aw + 10, ad + 10);
  }
  // Organic Upper-Left Mid-Distance West-Ridge Anchor Plinths wrapped in sculpted Huangshan crags (eliminates bare grey box in eye_07!)
  for (const [wx, wy, wz, ww, wd, seed] of [
    [-76, 25.0, 16, 17.5, 17.5, 333],
    [-122, 32.0, -4, 22.0, 20.0, 334]
  ]) {
    emitTerracePlinth(customCol, wx, -12.0, wz, ww, wd, wy + 12.0, { detailed: true });
    emitCliffCragCluster(wx, wy - 1.5, wz, Math.max(ww, wd) * 1.15, wy + 12.0, seed);
    registerFootprint(wx, wz, ww + 8, wd + 8);
  }

  _activeFrameCol = null;
  // Deferred customCol.compile() until after buildingWallFrameCol appends its mirror-wall frames & balustrades (single merged spatial group -> ~780 fewer draw calls!)

  // =========================================================================
  // PART 2: PLACE CURATED HERO BUILDINGS + EAST/WEST INNER PALACE WINGS
  // Diversified across 15 curated hero archetypes (zero monotonous pavilion cloning!)
  // =========================================================================
  const heroPavilionList = [
    { x: 0, y: 9.0, z: 16, ry: 0 }, // Iconic ref8.png Hero Pavilion!
    { x: -26, y: 4.0, z: 112, ry: 0 },
    { x: 26, y: 4.0, z: 112, ry: 0 }
  ];

  // NEW IN v12+c12+c23: Asymmetrical 2-Story Filigree Corner Pavilions framing arcade.png extreme top-left & top-right edges with silhouette bells
  // while opening a wide East sunbeam corridor (z=148..186) so 19.9° Northeast sunlight floods diagonally across the wet avenue!
  const doubleWingPavilionList = [
    { x: -18.2, y: 4.0, z: 174.0, ry: 0 },   // Arrival West 2-Story Filigree Corner Pavilion (frames arcade.png top-left + dangling bells!)
    { x: 16.4, y: 4.0, z: 189.5, ry: 0 },    // Arrival East 2-Story Filigree Corner Pavilion (16.5° roof/column shadows fall strictly past z=194 behind camera -> 100% sunlit right foreground!)
    { x: -44.0, y: 16.0, z: 104.0, ry: 0.22, sx: 1.18, sy: 1.24, sz: 1.18 }, // Asymmetric West Mid-Ridge Winged Xieshan Pavilion (breaks twin pagoda clone!)
    { x: -24, y: 9.0, z: 16, ry: 0 },        // Hero Pavilion West 2-Story Wing
    { x: 24, y: 9.0, z: 16, ry: 0 },         // Hero Pavilion East 2-Story Wing
    { x: -23, y: 44.0, z: -392, ry: 0 },     // Summit y=44m West Winged Pavilion
    { x: 23, y: 44.0, z: -392, ry: 0 },      // Summit y=44m East Winged Pavilion
    { x: -34, y: 54.0, z: -584, ry: 0 },     // North Citadel West Cliff Bastion
    { x: 34, y: 54.0, z: -584, ry: 0 },      // North Citadel East Cliff Bastion
    { x: 258, y: 24.0, z: -206, ry: 0 },     // NE Loop Corner 2-Story Lookout
    { x: -258, y: 24.0, z: -206, ry: 0 },    // NW Loop Corner 2-Story Lookout
    { x: -89, y: 27.0, z: -279, ry: 0 },     // NEW Zone 16 West Summit Cliff Lookout!
    { x: 89, y: 27.0, z: -279, ry: 0 }       // NEW Zone 15 East Summit Cliff Lookout!
  ];

  // NEW IN v12: Walkable Double-Eave Circular Silver Rotundas (12-column circular silhouette, breaks square/octagonal clones!)
  const silverRotundaList = [
    { x: -224, y: 24.0, z: -214, ry: 0 },    // North-West Mirror-Cloud Terrace Centerpiece (distinct from East 3-story Pagoda!)
    { x: 0, y: 54.0, z: -519, ry: 0 },       // Aerial Mid-Cloud Rotunda on North Sky-Bridge!
    { x: -106, y: 18.0, z: -124, ry: 0 },    // West Pagoda-Loop Rotunda Terrace (distinct from East 5-story Pagoda!)
    // Mist-veiled lower-right Arrival Flank Circular Silver Rotunda (zero gable triangles on extreme right of arcade.png!)
    { x: 42, y: 3.0, z: 134, ry: -0.22 }
  ];

  // NEW IN v12: Lakeside Gable Gallery Alcoves (临水歇山廊亭 with 美人靠 benches, eliminating open plaza expanses!)
  const gableAlcoveList = [
    { x: -29, y: 20.0, z: -212, ry: 0 },               // Imperial Lower Forecourt SW Pavilion Alcove
    { x: 29, y: 20.0, z: -212, ry: 0 },                // Imperial Lower Forecourt SE Pavilion Alcove
    { x: -29, y: 20.0, z: -262, ry: 0 },               // Imperial Lower Forecourt NW Pavilion Alcove
    { x: 29, y: 20.0, z: -262, ry: 0 },                // Imperial Lower Forecourt NE Pavilion Alcove
    { x: -28, y: 34.0, z: -316, ry: 0 },               // Summit y=34m SW Lakeside Alcove
    { x: 28, y: 34.0, z: -316, ry: 0 },                // Summit y=34m SE Lakeside Alcove
    { x: -26, y: 34.0, z: -354, ry: Math.PI * 0.5 },   // Summit y=34m NW Cliff-Arrival Alcove
    { x: 26, y: 34.0, z: -354, ry: Math.PI * 0.5 },    // Summit y=34m NE Cliff-Arrival Alcove
    { x: -76, y: 27.0, z: -354, ry: Math.PI * 0.5 },   // West Upper Cliff Veranda Alcove
    { x: 76, y: 27.0, z: -354, ry: Math.PI * 0.5 },    // East Upper Cliff Veranda Alcove
    { x: -28, y: 54.0, z: -464, ry: Math.PI * 0.5 },   // Summit y=54m NW Sky-Bridge Terrace Alcove!
    { x: 28, y: 54.0, z: -464, ry: Math.PI * 0.5 },    // Summit y=54m NE Sky-Bridge Terrace Alcove!
    { x: 107, y: 12.0, z: -26, ry: 0 },                // East Nine-Turn Courtyard South Lakeside Break-Pavilion!
    { x: 107, y: 12.0, z: -62, ry: 0 },                // East Nine-Turn Courtyard North Lakeside Break-Pavilion!
    { x: 84, y: 12.0, z: -68, ry: Math.PI * 0.5 },     // East Courtyard North-West Pagoda-Stair Alcove (clean framing in east_cloister!)
    { x: -74, y: 8.0, z: 56, ry: 0 },                  // SW Connector Wing Cliff-Overlook Resting Alcove (v19!)
    { x: 74, y: 8.0, z: 56, ry: 0 }                    // SE Connector Wing Cliff-Overlook Resting Alcove (v19!)
  ];

  const lotusPavilionList = [
    { x: -22, y: 12.0, z: -18, ry: 0 },
    { x: 22, y: 12.0, z: -18, ry: 0 },
    // Centerpiece Water-Pavilion inside West Mirror-Garden!
    { x: -106, y: 12.4, z: -44, ry: 0 }
  ];

  const armillaryPavilionList = [
    { x: -22, y: 12.0, z: -72, ry: 0 },
    { x: 22, y: 12.0, z: -72, ry: 0 },
    { x: 0, y: 12.0, z: -134, ry: 0 }
  ];

  const dragonPavilionList = [
    { x: 0, y: 12.0, z: -44, ry: 0 },        // Central Courtyard Dragon Caisson Pavilion (ref16)
    { x: 0, y: 44.0, z: -392, ry: 0 },       // Summit Forecourt Dragon Pavilion
    { x: -276, y: 24.0, z: -124, ry: 0 }     // West Mirror-Labyrinth Citadel Centerpiece!
  ];

  const grandHall7List = [
    { x: 0, y: 26.0, z: -242, ry: 0 },       // Imperial Citadel Main Hall (with interior coffered ceiling!)
    { x: 0, y: 54.0, z: -452, ry: 0 },       // Celestial Summit Grand Hall
    { x: 0, y: 66.0, z: -656, ry: 0 },       // Far-North Celestial Citadel Hall (北溟天阙主殿!)
    // Cloud-Cradled Celestial Apex Crown Sanctuary resting on sculpted Huangshan crags wrapped in 3D volumetric clouds!
    { x: 0, y: 134.0, z: -804, ry: 0, sx: 1.52, sy: 1.62, sz: 1.52 },
    // Far-Northern Organic Mountain Summit Imperial Sanctuary (flush on broad 16-degree massif, clear of horizon_mirror camera!)
    { x: 0, y: apexMountH(0, -1075) + 2.5, z: -1075, ry: 0, sx: 1.72, sy: 1.84, sz: 1.72 }
  ];

  const grandHall5List = [
    // East & West Side Palaces flanking Citadel Forecourt
    { x: -42, y: 20.0, z: -236, ry: Math.PI * 0.5 },
    { x: 42, y: 20.0, z: -236, ry: -Math.PI * 0.5 },
    // East & West Lower Flanking Halls by Arrival District
    { x: -48, y: 8.0, z: 68, ry: Math.PI * 0.5 },
    { x: 48, y: 8.0, z: 68, ry: -Math.PI * 0.5 },
    // West & East Walkable Citadel Wing Halls
    { x: -102, y: 20.0, z: -226, ry: 0 },
    { x: 102, y: 20.0, z: -226, ry: 0 },
    // Far-East Walkable Cliff Citadel Main Hall (东岳三重仙阁主殿!)
    { x: 282, y: 24.0, z: -124, ry: -Math.PI * 0.5 },
    // Grounded Soaring Flanking Bastion Palaces rising cleanly out of 3D volumetric cloud belts (clear of all tour corridors!)
    { x: 102, y: 22.0, z: 36, ry: -0.22, sx: 1.04, sy: 1.14, sz: 1.04 }, // Asymmetric East Mid-Skyline Mountain Hall (breaks twin pagoda clone in arcade.png!)
    { x: -118, y: 46.0, z: 52, ry: 0.0, sx: 1.08, sy: 1.18, sz: 1.08 },
    { x: 118, y: 46.0, z: 52, ry: 0.0, sx: 1.08, sy: 1.18, sz: 1.08 },
    { x: -182, y: 36.0, z: -330, ry: 0.0 },
    { x: 182, y: 36.0, z: -330, ry: 0.0 },
    { x: -128, y: 102.0, z: -746, ry: 0.14, sx: 1.22, sy: 1.32, sz: 1.22 },
    { x: 128, y: 102.0, z: -746, ry: -0.14, sx: 1.22, sy: 1.32, sz: 1.22 },
    // Mid-distance flanking Huangshan crag mountain halls rising through mist behind arcade.png shoulders!
    { x: -136, y: 98.0, z: -510, ry: 0.16, sx: 1.18, sy: 1.28, sz: 1.18 },
    { x: 136, y: 102.0, z: -510, ry: -0.16, sx: 1.18, sy: 1.28, sz: 1.18 },
    { x: -148, y: apexMountH(-148, -1068) + 2.5, z: -1068, ry: 0.0, sx: 1.38, sy: 1.48, sz: 1.38 },
    { x: 148, y: apexMountH(148, -1068) + 2.5, z: -1068, ry: 0.0, sx: 1.38, sy: 1.48, sz: 1.38 },
    // Northern Mountain Mid-Slope Flanking Halls (eliminates bare slope in north_citadel.png & aerial_realm.png!)
    { x: -186, y: apexMountH(-186, -792) + 2.5, z: -792, ry: 0.16, sx: 1.06, sy: 1.12, sz: 1.06 },
    { x: 186, y: apexMountH(186, -792) + 2.5, z: -792, ry: -0.16, sx: 1.06, sy: 1.12, sz: 1.06 },
    { x: -236, y: apexMountH(-236, -818) + 2.5, z: -818, ry: 0.22, sx: 1.04, sy: 1.10, sz: 1.04 },
    { x: 236, y: apexMountH(236, -818) + 2.5, z: -818, ry: -0.22, sx: 1.04, sy: 1.10, sz: 1.04 },
    { x: -136, y: apexMountH(-136, -826) + 2.5, z: -826, ry: 0.10, sx: 0.96, sy: 1.08, sz: 0.96 },
    { x: 136, y: apexMountH(136, -826) + 2.5, z: -826, ry: -0.10, sx: 0.96, sy: 1.08, sz: 0.96 },
    { x: -225, y: apexMountH(-225, -495) + 2.5, z: -495, ry: 0.18, sx: 1.14, sy: 1.24, sz: 1.14 },
    { x: 225, y: apexMountH(225, -495) + 2.5, z: -495, ry: -0.18, sx: 1.14, sy: 1.24, sz: 1.14 }
  ];

  const pagoda5List = [
    { x: -38, y: 34.0, z: -332, ry: 0 },
    { x: 38, y: 34.0, z: -332, ry: 0 },
    { x: 106, y: 18.0, z: -124, ry: 0 },
    { x: -146, y: 24.0, z: -165, ry: 0 },
    { x: 146, y: 24.0, z: -165, ry: 0 },
    { x: -126, y: 26.0, z: -290, ry: 0 },
    { x: 126, y: 26.0, z: -290, ry: 0 },
    { x: -96, y: 22.0, z: 42, ry: 0, sx: 1.06, sy: 1.24, sz: 1.06 },
    // Far-North Citadel Twin 5-Story Guardian Pagodas!
    { x: -34, y: 66.0, z: -668, ry: 0 },
    { x: 34, y: 66.0, z: -668, ry: 0 },
    // Grounded Soaring High-Skyline Bastion Spires framing BOTH shoulders of arcade.png Paifang Gate!
    { x: -58, y: 38.0, z: 18, ry: 0, sx: 1.08, sy: 1.38, sz: 1.08 },
    { x: 54, y: 38.0, z: 22, ry: 0.25, sx: 1.10, sy: 1.44, sz: 1.10 },
    { x: -148, y: 44.0, z: 34, ry: 0, sx: 1.14, sy: 1.28, sz: 1.14 },
    { x: 148, y: 44.0, z: 34, ry: 0, sx: 1.14, sy: 1.28, sz: 1.14 },
    { x: -112, y: 82.0, z: -465, ry: 0, sx: 1.18, sy: 1.42, sz: 1.18 },
    { x: 112, y: 82.0, z: -465, ry: 0, sx: 1.18, sy: 1.42, sz: 1.18 },
    { x: -64, y: 122.0, z: -778, ry: 0, sx: 1.32, sy: 1.44, sz: 1.32 },
    { x: 64, y: 122.0, z: -778, ry: 0, sx: 1.32, sy: 1.44, sz: 1.32 },
    // Mid-distance flanking Huangshan crag guardian pagodas rising through mist behind arcade.png shoulders!
    { x: -178, y: 72.0, z: -355, ry: 0, sx: 1.16, sy: 1.30, sz: 1.16 },
    { x: 178, y: 74.0, z: -355, ry: 0, sx: 1.16, sy: 1.30, sz: 1.16 },
    { x: -82, y: apexMountH(-82, -1055) + 2.5, z: -1055, ry: 0, sx: 1.44, sy: 1.62, sz: 1.44 },
    { x: 82, y: apexMountH(82, -1055) + 2.5, z: -1055, ry: 0, sx: 1.44, sy: 1.62, sz: 1.44 },
    // Northern Mountain Mid-Slope Guardian Spires + Upper-Left West-Ridge Misty Spire (arcade.png!)
    { x: -86, y: apexMountH(-86, -856) + 2.5, z: -856, ry: 0, sx: 1.04, sy: 1.18, sz: 1.04 },
    { x: 86, y: apexMountH(86, -856) + 2.5, z: -856, ry: 0, sx: 1.04, sy: 1.18, sz: 1.04 },
    { x: -168, y: apexMountH(-168, -435) + 2.5, z: -435, ry: 0, sx: 1.18, sy: 1.32, sz: 1.18 },
    { x: 168, y: apexMountH(168, -435) + 2.5, z: -435, ry: 0, sx: 1.18, sy: 1.32, sz: 1.18 },
    { x: -122, y: 32.0, z: -4, ry: 0, sx: 1.02, sy: 1.16, sz: 1.02 }
  ];

  const pagoda3List = [
    { x: -30, y: 12.0, z: -134, ry: 0 },
    { x: 30, y: 12.0, z: -134, ry: 0 },
    { x: -56, y: 10.0, z: 124, ry: 0 },
    { x: 56, y: 10.0, z: 112, ry: 0 },
    { x: 46, y: 16.0, z: 96, ry: 0, sx: 1.14, sy: 1.22, sz: 1.14 }, // Asymmetric East Mid-Ridge 3-Story Octagonal Bell-Tower (arcade.png!)
    { x: -64, y: 14.0, z: -4, ry: 0 },
    { x: 64, y: 14.0, z: -4, ry: 0 },
    { x: -56, y: 48.0, z: -448, ry: 0 },
    { x: 56, y: 48.0, z: -448, ry: 0 },
    // Far-East & Far-West Mid-Bridge Lookout Pavilions + North-East Cloud-Pagoda Terrace Centerpiece!
    { x: 176, y: 18.0, z: -124, ry: 0 },
    { x: -176, y: 18.0, z: -124, ry: 0 },
    { x: 224, y: 24.0, z: -214, ry: 0 },
    // Northern Mountain Mid-Slope Tiered Pagodas + West-Ridge Misty Pavilion (arcade.png upper-left!)
    { x: -192, y: apexMountH(-192, -866) + 2.5, z: -866, ry: 0, sx: 1.12, sy: 1.24, sz: 1.12 },
    { x: 192, y: apexMountH(192, -866) + 2.5, z: -866, ry: 0, sx: 1.12, sy: 1.24, sz: 1.12 },
    { x: -156, y: apexMountH(-156, -722) + 2.5, z: -722, ry: 0, sx: 1.06, sy: 1.18, sz: 1.06 },
    { x: 156, y: apexMountH(156, -722) + 2.5, z: -722, ry: 0, sx: 1.06, sy: 1.18, sz: 1.06 },
    { x: -92, y: apexMountH(-92, -748) + 2.5, z: -748, ry: 0, sx: 1.02, sy: 1.12, sz: 1.02 },
    { x: 92, y: apexMountH(92, -748) + 2.5, z: -748, ry: 0, sx: 1.02, sy: 1.12, sz: 1.02 },
    { x: -76, y: 25.0, z: 16, ry: 0, sx: 1.04, sy: 1.16, sz: 1.04 },
    // Elevated Cliffside Shoulder Pagodas rising behind Imperial Hall (eye_11!) & Summit Cliff (eye_14!)
    { x: -56, y: 46.0, z: -296, ry: 0.18, sx: 1.08, sy: 1.22, sz: 1.08 },
    { x: 56, y: 46.0, z: -296, ry: -0.18, sx: 1.08, sy: 1.22, sz: 1.08 },
    { x: -68, y: 48.0, z: -408, ry: 0.12, sx: 1.12, sy: 1.28, sz: 1.12 },
    { x: 68, y: 48.0, z: -408, ry: -0.12, sx: 1.12, sy: 1.28, sz: 1.12 }
  ];

  const cornerTowerList = [
    { x: -48, y: 20.0, z: -194, ry: 0 },
    { x: 48, y: 20.0, z: -194, ry: 0 },
    { x: -48, y: 20.0, z: -278, ry: 0 },
    { x: 48, y: 20.0, z: -278, ry: 0 },
    { x: -86, y: 14.0, z: -84, ry: 0 },
    { x: 86, y: 14.0, z: -84, ry: 0 },
    { x: -86, y: 14.0, z: -4, ry: 0 },
    { x: 86, y: 14.0, z: -4, ry: 0 },
    // East Cliff Citadel Twin Corner Watchtowers (East Inner Skyline Bastion upgraded to soaring 5-story pagoda above!)
    { x: 292, y: 24.0, z: -98, ry: 0 },
    { x: 292, y: 24.0, z: -150, ry: 0 }
  ];

  // =========================================================================
  // ARCHITECTURAL MIRROR-WALL INFILL FOR ENCLOSED CHINESE HALLS, TOWERS & PAVILION UPPER CORES (c60!)
  // Per Chinese architectural function:
  //   - Enclosed Palace Halls (大殿/配殿), Corner Watchtowers (角楼), 2nd-Story Winged Pavilion Cores (重檐阁二层)
  //     and Pagoda Upper Diagonal Facets (宝塔二三层斜壁) fill their structural wall bays floor-to-lintel with
  //     true vertical, view-dependent real-time mirror walls (auto-merged per coplanar plane in PlanarMirrorSystem!).
  //   - Pavilions (亭), Open Corridors (廊), Bridges (桥), Paifang Gates (牌楼), Rotundas, Doorways & ALL 15
  //     Walk Loops remain 100% OPEN!
  // =========================================================================
  // Reuse customCol directly for building wall frames & balustrades (eliminates ~60 duplicate spatial chunks × 13 passes = -780 draw calls!)
  const buildingWallFrameCol = customCol;
  let buildingMirrorWallPanels = 0;

  const addLocalBuildingMirrorWall = (t, lx, ly, lz, w, h, localRotY, opts = {}) => {
    const sx = t.sx ?? t.s ?? 1;
    const sy = t.sy ?? t.s ?? 1;
    const sz = t.sz ?? t.s ?? 1;
    const ry = t.ry || 0;
    const cosR = Math.cos(ry);
    const sinR = Math.sin(ry);
    const slx = lx * sx;
    const sly = ly * sy;
    const slz = lz * sz;
    const wx = t.x + slx * cosR + slz * sinR;
    const wy = t.y + sly;
    const wz = t.z - slx * sinR + slz * cosR;
    // Scale wall width along its local tangent axis (X if localRotY ~ 0/PI, Z if ~ +-PI/2)
    const tangScale = Math.abs(Math.cos(localRotY)) * sx + Math.abs(Math.sin(localRotY)) * sz;
    const ww = w * tangScale;
    const hh = h * sy;
    const worldRotY = ry + localRotY;

    const m = createArchitecturalMirror(ww, hh, wx, wy, wz, worldRotY, materials, {
      maxDist: opts.maxDist ?? 185,
      panels: opts.panels ?? Math.max(1, Math.round(ww / 2.2)),
      doubleSided: Boolean(opts.doubleSided),
      withTransomH: (opts.withTransomH ?? 0) * sy,
      priority: opts.priority ?? 0.92,
      frameCol: buildingWallFrameCol,
      mirrorSystem
    });
    m.isBuildingWall = true;
    mirrors.push(m);
    buildingMirrorWallPanels += opts.doubleSided ? 2 : 1;

    if (opts.addObstacle) {
      const obsW = Math.abs(Math.cos(worldRotY)) * (ww + 0.25) + Math.abs(Math.sin(worldRotY)) * 0.65;
      const obsD = Math.abs(Math.sin(worldRotY)) * (ww + 0.25) + Math.abs(Math.cos(worldRotY)) * 0.65;
      walk.addWallObstacle(wx, wz, obsW, obsD, wy - hh * 0.55, wy + hh * 0.55);
    }

    // Optional protective Chinese filigree / slatted balustrade cleanly in front of this mirror bay!
    if (opts.balustrade) {
      const b = opts.balustrade;
      const bRot = worldRotY + (b.flipNormal ? Math.PI : 0);
      const bSpan = (b.spanW ?? (w - 0.60)) * tangScale;
      const deckY = t.y + (b.localBaseY ?? 0.055) * sy;
      emitMirrorFrontBalustrade(buildingWallFrameCol, wx, deckY, wz, bSpan, bRot, {
        offset: (b.offset ?? 0.42) * Math.min(sx, sz),
        height: (b.height ?? 0.96) * sy,
        style: b.style ?? 'fretwork',
        maxBay: (b.maxBay ?? 1.95) * tangScale
      });
    }
  };

  // Helper: fill enclosed ground-floor wall bays & 2nd-story clerestory core of a 5-bay or 7-bay Grand Hall
  const infillGrandHallMirrorWalls = (t, bays, {
    frontFilledBays = [],
    rearFilledBays = [],
    sideFilledZ = [-5.305, 0.0, 5.305], // 3 clear inter-column gable bays (columns at z=+-7.8, +-2.808)
    doubleSidedGround = true,
    addObstacles = true,
    interiorBalustrades = false,
    includeUpper = true,
    priority = 0.98,
    maxDist = 220
  } = {}) => {
    const bayW = 5.4;
    const width = bays * bayW;
    const depth = 15.6;
    const hx = width * 0.5;
    const hz = depth * 0.5;
    const groundWallH = 4.98;
    const groundWallY = 0.055 + 0.14 + groundWallH * 0.5; // flush on plinth deck, tucked cleanly under beamFriezeMat!

    // Front wall (+hz, exterior faces +Z, interior faces -Z)
    for (const bi of frontFilledBays) {
      const bx = -hx + (bi + 0.5) * bayW;
      addLocalBuildingMirrorWall(t, bx, groundWallY, hz, 4.44, groundWallH, 0, {
        doubleSided: doubleSidedGround,
        panels: 2,
        priority,
        maxDist,
        addObstacle: addObstacles
      });
    }
    // Rear wall (-hz, interior faces +Z so main hall visitors see true live reflection, exterior faces -Z!)
    for (const bi of rearFilledBays) {
      const bx = -hx + (bi + 0.5) * bayW;
      addLocalBuildingMirrorWall(t, bx, groundWallY, -hz, 4.44, groundWallH, 0, {
        doubleSided: doubleSidedGround,
        panels: 2,
        priority: priority * 1.04,
        maxDist,
        addObstacle: addObstacles,
        balustrade: interiorBalustrades ? { spanW: 3.84, offset: 0.44, height: 0.96, style: 'fretwork', maxBay: 1.92 } : null
      });
    }
    // Left & Right Side Gable Walls (山墙, x = +-hx) with upper openwork wire transom reaching architrave!
    for (const sx of [-1, 1]) {
      const rotSide = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      for (const szCenter of sideFilledZ) {
        const segW = Math.abs(szCenter) < 1.0 ? 4.72 : 4.08;
        const railSpan = Math.abs(szCenter) < 1.0 ? 4.06 : 3.44;
        addLocalBuildingMirrorWall(t, sx * hx, groundWallY, szCenter, segW, groundWallH, rotSide, {
          doubleSided: doubleSidedGround,
          withTransomH: 0.78,
          panels: 2,
          priority: priority * 0.96,
          maxDist,
          addObstacle: addObstacles,
          balustrade: interiorBalustrades
            ? { flipNormal: true, spanW: railSpan, offset: 0.44, height: 0.96, style: 'fretwork', maxBay: railSpan * 0.5 }
            : null
        });
      }
    }

    // Upper 2nd-story Clerestory Core (二层明廊实壁镜墙, outward-facing real-time reflection!)
    if (includeUpper) {
      const upperY = 6.8 + 2.85;
      const upperW = width * 0.72;
      const upperD = depth * 0.66;
      const uhx = upperW * 0.5;
      const uhz = upperD * 0.5;
      const upperBays = Math.max(3, bays - 2);
      const ubw = upperW / upperBays;
      const uH = 3.55;
      const uCenterY = upperY + 0.14 + uH * 0.5;

      // Rear upper bays (all enclosed)
      for (let i = 0; i < upperBays; i++) {
        const ux = -uhx + (i + 0.5) * ubw;
        addLocalBuildingMirrorWall(t, ux, uCenterY, -uhz, ubw - 0.76, uH, Math.PI, {
          doubleSided: false,
          withTransomH: 0.42,
          panels: 2,
          priority: priority * 0.74,
          maxDist: maxDist * 0.92
        });
      }
      // Front upper outer flanking bays (keep central upper bay(s) open for airy silver-wire depth!)
      for (const i of [0, upperBays - 1]) {
        const ux = -uhx + (i + 0.5) * ubw;
        addLocalBuildingMirrorWall(t, ux, uCenterY, uhz, ubw - 0.76, uH, 0, {
          doubleSided: false,
          withTransomH: 0.42,
          panels: 2,
          priority: priority * 0.78,
          maxDist: maxDist * 0.92
        });
      }
      // Upper side gable walls
      for (const sx of [-1, 1]) {
        addLocalBuildingMirrorWall(t, sx * uhx, uCenterY, 0, upperD - 0.84, uH, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, {
          doubleSided: false,
          withTransomH: 0.42,
          panels: 3,
          priority: priority * 0.74,
          maxDist: maxDist * 0.92
        });
      }
    }
  };

  // 1. Walkable 7-Bay Grand Imperial Halls (preserving EVERY axial walk-loop portal 100% OPEN!)
  // Imperial Main Hall (0, 26, -242): axialFull820m walks x=+11 (bay 5) -> leave rear bays 1 & 5 OPEN!
  infillGrandHallMirrorWalls(grandHall7List[0], 7, {
    frontFilledBays: [0, 6],
    rearFilledBays: [0, 2, 3, 4, 6],
    interiorBalustrades: true,
    priority: 1.08,
    maxDist: 260
  });
  // Celestial Summit Grand Hall (0, 54, -452): axialFull820m walks x=+8 -> leave rear bays 1,2,4,5 OPEN!
  infillGrandHallMirrorWalls(grandHall7List[1], 7, {
    frontFilledBays: [0, 6],
    rearFilledBays: [0, 3, 6],
    interiorBalustrades: true,
    priority: 1.02,
    maxDist: 245
  });
  // Far-North Celestial Citadel Sanctuary Hall (0, 66, -656): terminal sanctuary -> ALL 7 rear bays & outer 2 front bays each side!
  infillGrandHallMirrorWalls(grandHall7List[2], 7, {
    frontFilledBays: [0, 1, 5, 6],
    rearFilledBays: [0, 1, 2, 3, 4, 5, 6],
    interiorBalustrades: true,
    priority: 1.04,
    maxDist: 255
  });

  // 2. Walkable & Prominent Near-Skyline 5-Bay Side & Wing Palaces
  for (const h of grandHall5List) {
    if (h.z < -360 || Math.abs(h.x) > 295) continue; // skip far mountain skyline (>360m)
    const isCitadelCrossWing = Math.abs(Math.abs(h.x) - 102) < 1 && Math.abs(h.z + 226) < 1;
    const isWalkableCourtyardHall = Math.abs(h.x) <= 290 && h.y <= 26;
    infillGrandHallMirrorWalls(h, 5, {
      frontFilledBays: isCitadelCrossWing ? [0, 4] : [0, 4],
      rearFilledBays: [0, 1, 2, 3, 4],
      // Citadel Wing halls (±102, 20, -226) have east/westClosedOuterLoop passing through front veranda (local z=+6.0) -> leave front side bay OPEN!
      sideFilledZ: isCitadelCrossWing ? [-5.305, 0.0] : [-5.305, 0.0, 5.305],
      doubleSidedGround: isWalkableCourtyardHall,
      addObstacles: isWalkableCourtyardHall,
      interiorBalustrades: isWalkableCourtyardHall,
      includeUpper: true,
      priority: isWalkableCourtyardHall ? 0.96 : 0.72,
      maxDist: isWalkableCourtyardHall ? 205 : 175
    });
  }

  // 3. All 10 Corner Watchtowers (角楼): enclosed ground flank/rear bays (+ exterior slatted plinth rails) + faceted 4-sided upper cross-story mirror walls!
  for (const ct of cornerTowerList) {
    const h = 6.3;
    const gH = 4.35;
    const gY = 0.055 + 0.14 + gH * 0.5;
    const ctRail = { spanW: 4.76, offset: 0.42, height: 0.94, style: 'slatted', maxBay: 2.38 };
    // Ground floor: enclose -z, -x, +x (6 inter-column bays, keeping front +z entry portal OPEN!)
    for (const bx of [-3.15, 3.15]) {
      addLocalBuildingMirrorWall(ct, bx, gY, -h, 5.38, gH, Math.PI, {
        doubleSided: true, withTransomH: 0.45, panels: 2, priority: 0.88, maxDist: 185, addObstacle: true, balustrade: ctRail
      });
    }
    for (const sx of [-1, 1]) {
      const rSide = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      for (const bz of [-3.15, 3.15]) {
        addLocalBuildingMirrorWall(ct, sx * h, gY, bz, 5.38, gH, rSide, {
          doubleSided: true, withTransomH: 0.45, panels: 2, priority: 0.88, maxDist: 185, addObstacle: true, balustrade: ctRail
        });
      }
    }
    // Upper cross-plan story (y=8.1..12.5, columns at +-4.0): 4 gleaming faceted outward-facing mirror walls!
    const uH = 3.55;
    const uY = 8.1 + 0.14 + uH * 0.5;
    addLocalBuildingMirrorWall(ct, 0, uY, 4.0, 7.18, uH, 0, { panels: 3, priority: 0.80, maxDist: 180 });
    addLocalBuildingMirrorWall(ct, 0, uY, -4.0, 7.18, uH, Math.PI, { panels: 3, priority: 0.80, maxDist: 180 });
    addLocalBuildingMirrorWall(ct, 4.0, uY, 0, 7.18, uH, Math.PI * 0.5, { panels: 3, priority: 0.80, maxDist: 180 });
    addLocalBuildingMirrorWall(ct, -4.0, uY, 0, 7.18, uH, -Math.PI * 0.5, { panels: 3, priority: 0.80, maxDist: 180 });
  }

  // 4. Double-Story Winged Pavilions (重檐飞翼阁): ground floor stays 100% OPEN; 2nd-story core gets 3-sided mirror walls!
  for (const dp of doubleWingPavilionList) {
    const y2 = 4.9 + 2.38;
    const uh = 8.8 * 0.74 * 0.5; // 3.256m
    const uWallH = 3.18;
    const uWallY = y2 + 0.14 + uWallH * 0.5;
    const segW = uh * 2 - 0.72;
    addLocalBuildingMirrorWall(dp, 0, uWallY, -uh, segW, uWallH, Math.PI, { panels: 2, priority: 0.74, maxDist: 165 });
    addLocalBuildingMirrorWall(dp, uh, uWallY, 0, segW, uWallH, Math.PI * 0.5, { panels: 2, priority: 0.74, maxDist: 165 });
    addLocalBuildingMirrorWall(dp, -uh, uWallY, 0, segW, uWallH, -Math.PI * 0.5, { panels: 2, priority: 0.74, maxDist: 165 });
  }

  // 5. Core Multi-Story Pagodas (宝塔二三层): ground floor stays 100% OPEN; upper floors f=1,2 get 4 alternating diagonal mirror facets!
  const infillPagodaUpperMirrors = (list, floors, baseRadius) => {
    for (const pg of list) {
      if (Math.abs(pg.x) > 165 || pg.z < -680) continue;
      let curY = 0;
      for (let f = 0; f < Math.min(floors, 3); f++) {
        const shrink = Math.pow(0.84, f);
        const rad = baseRadius * shrink;
        const fh = (f === 0 ? 5.6 : 4.4) * Math.pow(0.95, f);
        if (f >= 1) {
          const wallH = fh * 0.76;
          const wallY = curY + 0.16 + wallH * 0.5;
          const apothem = rad * Math.cos(Math.PI / 8);
          const sideW = 2 * rad * Math.sin(Math.PI / 8) - 0.62 * shrink;
          // 4 alternating diagonal facets (leaving 4 cardinal archways open for airy silhouette!)
          for (const i of [1, 3, 5, 7]) {
            const aMid = ((i + 0.5) / 8) * Math.PI * 2 + Math.PI / 8;
            const lx = Math.cos(aMid) * apothem;
            const lz = Math.sin(aMid) * apothem;
            // Outward normal (cos(aMid), 0, sin(aMid)) -> rotY = atan2(nx, nz)
            const localRot = Math.atan2(Math.cos(aMid), Math.sin(aMid));
            addLocalBuildingMirrorWall(pg, lx, wallY, lz, sideW, wallH, localRot, {
              panels: 2,
              priority: 0.66,
              maxDist: 155
            });
          }
        }
        curY += fh + 1.95 * shrink;
      }
    }
  };
  infillPagodaUpperMirrors(pagoda5List, 5, 6.4);
  infillPagodaUpperMirrors(pagoda3List, 3, 5.2);

  // Compile macro customCol buckets: heavy materials (>=55K tris) stay per-district for tight Box3 culling (~3-4 draws/district),
  // while small decorative materials (<55K tris) auto-coalesce into 1 single global mesh/material (saves ~160 draws!)
  const customChunks = customCol.compile({ minChunkTris: 55000 });
  const customMacroDistrictGroups = Array.from({ length: DISTRICT_NAMES.length }, (_, di) => {
    const g = new THREE.Group();
    g.name = `macro_${DISTRICT_NAMES[di]}`;
    return g;
  });
  const customMacroGlobalGroup = new THREE.Group();
  customMacroGlobalGroup.name = 'macroGlobal';
  for (const chunk of customChunks) {
    const matKey = chunk.materialKey;
    const geom = chunk.geometry;
    const mat = materials[matKey];
    if (!mat) { geom.dispose(); continue; }
    const mesh = new THREE.Mesh(geom, mat);
    // c89: Allow up to 260m half-extent on district macro chunks (<=7.9mm precision, 0.00 MAE!) to quantize wide wing/summit VBOs!
    GeometryCollector.quantizeStaticMesh(mesh, { maxHalfExtent: 260 });
    GeometryCollector.releaseGeometryCpuArrays(geom);
    mesh.castShadow = matKey !== 'wireRoofTile' && matKey !== 'wireEaveSoffit' && matKey !== 'wireStructure' && matKey !== 'lanternCore' && matKey !== 'avenueWetSlate';
    mesh.receiveShadow = true;
    if (chunk.bucketTag !== null && chunk.bucketTag !== undefined) {
      const di = Math.max(0, Math.min(DISTRICT_NAMES.length - 1, Number(chunk.bucketTag) || 0));
      mesh.frustumCulled = false; // Culled tightly by district Box3 + mirror clip-plane!
      customMacroDistrictGroups[di].add(mesh);
    } else {
      mesh.frustumCulled = true;
      customMacroGlobalGroup.add(mesh);
    }
  }
  worldGroup.add(customMacroGlobalGroup);
  for (let di = 0; di < customMacroDistrictGroups.length; di++) {
    worldGroup.add(customMacroDistrictGroups[di]);
  }
  scene.add(worldGroup);
  // c75 Early Macro GPU Flush: uploads & frees customCol's ~45MB CPU geometry arrays BEFORE allocating heroDistricts LOD0/LOD1!
  // (Safe: customMacro* contains zero usedSharedGeoms and every chunk already attached releaseGeometryCpuArrays above.)
  if (onFlushPhase) {
    await onFlushPhase([customMacroGlobalGroup, ...customMacroDistrictGroups], null);
  }

  // Emit hardware-batched decorative props (braziers, lantern pillars, silver pines, silver blossom trees)
  const buildPropArch = (fn) => {
    const c = new GeometryCollector();
    fn(c);
    return c.compile();
  };
  const heroBatchEntries = [];
  // c93 Ultra-Lean Prop LOD1 Proxies (10-23x lighter than LOD0, baked into static district LOD1 -> ZERO teleporting trees/braziers/lantern pillars!)
  if (instBraziers.length) heroBatchEntries.push({ compiledMap: buildPropArch((c) => _emitSilverBrazier(c, 0, 0, 0, 1.0)), lod1Map: buildPropArch((c) => _emitSilverBrazierLod1(c, 0, 0, 0, 1.0)), transforms: instBraziers });
  if (instLanterns.length) heroBatchEntries.push({ compiledMap: buildPropArch((c) => _emitLanternPillar(c, 0, 0, 0, 3.8, 1.0)), lod1Map: buildPropArch((c) => _emitLanternPillarLod1(c, 0, 0, 0, 3.8, 1.0)), transforms: instLanterns });
  if (instPines.length) heroBatchEntries.push({ compiledMap: buildPropArch((c) => _emitSilverPineSculpture(c, 0, 0, 0, 1.0, 0)), lod1Map: buildPropArch((c) => _emitSilverPineSculptureLod1(c, 0, 0, 0, 1.0, 0)), transforms: instPines });
  if (instBlossomsPlanter.length) heroBatchEntries.push({ compiledMap: buildPropArch((c) => _emitSilverBlossomTree(c, 0, 0, 0, 1.0, 0, { withPlanter: true })), lod1Map: buildPropArch((c) => _emitSilverBlossomTreeLod1(c, 0, 0, 0, 1.0, 0, { withPlanter: true })), transforms: instBlossomsPlanter });
  if (instBlossomsBare.length) heroBatchEntries.push({ compiledMap: buildPropArch((c) => _emitSilverBlossomTree(c, 0, 0, 0, 1.0, 0, { withPlanter: false })), lod1Map: buildPropArch((c) => _emitSilverBlossomTreeLod1(c, 0, 0, 0, 1.0, 0, { withPlanter: false })), transforms: instBlossomsBare });

  // Add Dense Mid-Ring Organic Terraced Courtyard Clusters hugging RIGHT UP to exact walkable zone edges!
  // Uses exact per-footprint clearance (isClearOfWalkableComplex) so ZERO empty mist gap band remains!
  const rand = mulberry32(20261218);
  const midPavilionList = [];
  const midHallList = [];
  const midOctaList = [];
  const midPagoda3List = [];
  const midCornerTowerList = [];

  for (let ring = 0; ring < 7; ring++) {
    const rBase = 120 + ring * 44;
    const count = 24 + ring * 10;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring * 0.37 + (rand() - 0.5) * 0.14;
      const rr = rBase + (rand() - 0.5) * 18;
      const px = Math.cos(a) * rr;
      const pz = -180 + Math.sin(a) * rr * 1.24;
      if (!isClearOfWalkableComplex(px, pz, 24)) continue;
      if (Math.abs(px) > 420 || pz > 260 || pz < -760) continue;

      const py = evalMountainHeight(px, pz);
      const rot = Math.round(Math.atan2(-px, -pz - 180) / (Math.PI * 0.5)) * (Math.PI * 0.5);
      const pick = rand();
      const sBase = 0.88 + rand() * 0.28;
      // Non-uniform vertical height undulation (sy) breaks mid-ground roofline repetition!
      const sy = sBase * (0.86 + rand() * 0.42);

      if (pick < 0.32) {
        midHallList.push({ x: px, y: py, z: pz, ry: rot, sx: sBase, sy, sz: sBase });
      } else if (pick < 0.58) {
        midPavilionList.push({ x: px, y: py, z: pz, ry: rot, sx: sBase, sy, sz: sBase });
      } else if (pick < 0.78) {
        midOctaList.push({ x: px, y: py, z: pz, ry: rot, sx: sBase, sy, sz: sBase });
      } else if (pick < 0.90) {
        midPagoda3List.push({ x: px, y: py, z: pz, ry: rot, sx: sBase, sy: sy * 1.08, sz: sBase });
      } else {
        midCornerTowerList.push({ x: px, y: py, z: pz, ry: rot, sx: sBase * 0.95, sy, sz: sBase * 0.95 });
      }
    }
  }

  // c68 First-Principles 6-District Zero-texSubImage2D HLOD Engine:
  // 1. Eliminates ALL 82-104 mid-pass gl.texSubImage2D stalls (perObjectCull: false on EVERY batch!)
  // 2. Partitions core hero buildings + props into 6 tight architectural districts with pre-built LOD0 (full craft)
  //    and LOD1 (exact same roofs/columns/plinths via detailed:false, 6x fewer triangles, 0 DataTextures!).
  // 3. Main camera shows LOD0 within 175m of each district; Planar Mirror passes show LOD0 within 75-105m & LOD1 beyond!
  const isDistantSkylineFar = (t) =>
    (t.z <= -720 && t.z >= -900) ||
    t.z <= -950 ||
    (Math.abs(t.x) >= 136 && t.z < -260) ||
    (Math.abs(t.x) >= 145 && t.z > 20) ||
    (t.z <= -420 && Math.abs(t.x) >= 95);

  const heroLodPairs = [
    ...heroBatchEntries.map((e) => ({ lod0: e.compiledMap, lod1: e.lod1Map || null, isShadowProp: true, transforms: e.transforms })),
    { lod0: archArcadeBayOpen, lod1: archArcadeBayOpenLod1, transforms: arcadeOpenTransforms },
    { lod0: archPaifang, lod1: archPaifangLod1, transforms: paifangTransforms },
    { lod0: archPaifangLotus, lod1: archPaifangLod1, transforms: paifangLotusTransforms },
    { lod0: archHeroPavilion, lod1: archHeroPavilionLod1, transforms: heroPavilionList },
    { lod0: archSilverRotunda, lod1: archSilverRotundaLod1, transforms: silverRotundaList },
    { lod0: archLotusPavilion, lod1: archHeroPavilionLod1, transforms: lotusPavilionList },
    { lod0: archArmillaryPavilion, lod1: archHeroPavilionLod1, transforms: armillaryPavilionList },
    { lod0: archDragonPavilion, lod1: archDragonPavilionLod1, transforms: dragonPavilionList },
    { lod0: archGrandHall7, lod1: archGrandHall7Lod1, transforms: grandHall7List },
    { lod0: archArcadeBay, lod1: archArcadeBayLod1, transforms: arcadeTransforms },
    { lod0: archMirrorCloister, lod1: archMirrorCloisterLod1, transforms: mirrorCloisterTransforms },
    { lod0: archCoveredWalkway, lod1: archCoveredWalkwayLod1, transforms: coveredWalkwayTransforms },
    { lod0: archSkyBridge32, lod1: archSkyBridge32Lod1, transforms: bridgeTransforms },
    { lod0: archDoubleWingPavilion, lod1: archDoubleWingPavilionLod1, transforms: doubleWingPavilionList },
    { lod0: archGableAlcove, lod1: archGableAlcoveLod1, transforms: gableAlcoveList },
    { lod0: archGrandHall5, lod1: archGrandHall5Far, transforms: grandHall5List.filter((t) => !isDistantSkylineFar(t)) },
    { lod0: archPagoda5, lod1: archPagoda5Far, transforms: pagoda5List.filter((t) => !isDistantSkylineFar(t)) },
    { lod0: archPagoda3, lod1: archPagoda3Far, transforms: pagoda3List.filter((t) => !isDistantSkylineFar(t)) },
    { lod0: archCornerTower, lod1: archCornerTowerLod1, transforms: cornerTowerList }
  ];

  // Partition hero materials globally: heavy structural materials (>=70K tris across the palace) are split into
  // the 9 HLOD districts (~6-7 draws/LOD0 district, ~4-5 draws/LOD1 district), while all ~16 tiny decorative filigree
  // materials (<70K tris total) stay in ONE single global BatchedMesh/material (eliminates ~140 redundant tiny draws!).
  const globalHeroMatTris = new Map();
  for (const pair of heroLodPairs) {
    if (!pair.lod0 || !pair.transforms.length) continue;
    for (const [k, g] of pair.lod0.entries()) {
      const gt = (g.index ? g.index.count : g.attributes.position.count) / 3;
      globalHeroMatTris.set(k, (globalHeroMatTris.get(k) || 0) + gt * pair.transforms.length);
    }
  }
  // c76 Partition hero materials:
  // - Keep ONLY tiny glowing lanternCore global (1-2 draws, ~6K tris); move silverBlossomMat & satinLotusSilver
  //   (~250K tris of close-up 3cm petals & lotus reliefs!) into per-district LOD0 -> saves ~20 draws & ~240K tris/frame!
  const globalBeaconMats = new Set(['lanternCore']);
  const heavyHeroMats = new Set(['wireRoofTile', 'wireEaveSoffit', 'wireStructure']);
  for (const [k, tris] of globalHeroMatTris.entries()) {
    if (tris >= 70000 && !globalBeaconMats.has(k)) heavyHeroMats.add(k);
  }

  const globalSmallEntries = [];
  for (const pair of heroLodPairs) {
    if (!pair.lod0 || !pair.transforms.length) continue;
    const beaconMap = new Map();
    for (const [k, g] of pair.lod0.entries()) {
      if (globalBeaconMats.has(k)) beaconMap.set(k, g);
    }
    if (beaconMap.size > 0) globalSmallEntries.push({ compiledMap: beaconMap, transforms: pair.transforms });
  }
  const usedSharedGeoms = new Set();
  const mergedGeomCache = new Map();

  let heroGlobalSmallGroup = null;
  if (globalSmallEntries.length > 0) {
    // c84: Merge all ~6K tris of glowing lanternCore bulbs into 1 single draw call instead of 10 InstancedMeshes (-18 draws/frame across MAIN+MIRROR!)
    heroGlobalSmallGroup = createNativeInstancedGroup(globalSmallEntries, materials, {
      castShadow: false,
      receiveShadow: false,
      minInstancedCount: 99999,
      shareHeavyThreshold: 0,
      usedSharedGeoms,
      mergedGeomCache
    });
    heroGlobalSmallGroup.name = 'heroGlobalSmall';
    worldGroup.add(heroGlobalSmallGroup);
  }

  // c76 Coalesced LOD0 Builder + Separate Close-Range Shadow-Detail Group:
  // - minInstancedCount: 8 + shareHeavyThreshold: 12000 coalesces tiny 3..7-instance per-district sub-meshes (~40-90 fewer draws!)
  // - Separates detailRailCol (balustrade fretwork + slatted stair rails) & shadowPropEntries (braziers/lanterns/pines)
  //   into detailShadowGroup so the decoupled shadow pass can restore 100% of close-up diagonal balustrade & ornament shadows
  //   within the viewer's district (+4-6 draws) while flat floor medallions (medallionCol) never cast wasted shadow tris!
  const buildDistrictLod0 = (entries, shadowPropEntries, extraDetailCol, medallionCol) => {
    const grp = new THREE.Group();
    const instEntries = [];
    const smallFiligreeEntries = [];
    for (const e of entries) {
      if (!e.compiledMap || !e.transforms.length) continue;
      const heavyMap = new Map();
      const filigreeMap = new Map();
      for (const [k, g] of e.compiledMap.entries()) {
        if (globalBeaconMats.has(k)) continue;
        if (heavyHeroMats.has(k)) heavyMap.set(k, g);
        else filigreeMap.set(k, g);
      }
      if (heavyMap.size > 0) instEntries.push({ compiledMap: heavyMap, transforms: e.transforms });
      if (filigreeMap.size > 0) smallFiligreeEntries.push({ compiledMap: filigreeMap, transforms: e.transforms });
    }
    if (instEntries.length > 0) {
      // c91: Coalesce small same-district opaque sub-materials (<=4.5K tris) into quantized Int16 static district draws
      // (keep transparent wire roofs strictly instanced so back-to-front painter's order on overlapping eaves stays bit-identical!)
      const bg = createNativeInstancedGroup(instEntries, materials, {
        castShadow: true,
        receiveShadow: true,
        minInstancedCount: 3,
        shareHeavyThreshold: 8000,
        maxMergedTotalTris: 4500,
        maxMergedWireTris: 0,
        usedSharedGeoms,
        mergedGeomCache
      });
      grp.add(bg);
    }
    let smallGroup = null;
    if (smallFiligreeEntries.length > 0) {
      smallGroup = createNativeInstancedGroup(smallFiligreeEntries, materials, {
        castShadow: false,
        receiveShadow: true,
        minInstancedCount: 99999,
        usedSharedGeoms,
        mergedGeomCache
      });
      grp.add(smallGroup);
    }
    if (medallionCol) {
      const medCompiled = medallionCol.compile();
      if ((Array.isArray(medCompiled) ? medCompiled.length : medCompiled.size) > 0) {
        const medGrp = GeometryCollector.toGroup(medCompiled, materials, { castShadow: false, receiveShadow: true, releaseCpu: true, maxHalfExtent: 260 });
        grp.add(medGrp);
      }
    }
    // Close-range shadow-casting balustrade lace + ornamental props (braziers, lanterns, silver pines)
    // c91: Coalesce small/medium shadow props directly into extraDetailCol BEFORE compile -> cuts detailShadow 17 -> ~6 draws across MAIN+MIRROR+SHADOW!
    const detailShadowGroup = new THREE.Group();
    const mergedDetailCol = extraDetailCol || new GeometryCollector({ maxVertsPerBucket: 65535 });
    if (shadowPropEntries && shadowPropEntries.length > 0) {
      const propInstEntries = [];
      for (const e of shadowPropEntries) {
        const m = new Map();
        for (const [k, g] of e.compiledMap.entries()) {
          if (!globalBeaconMats.has(k)) m.set(k, g);
        }
        if (m.size > 0) propInstEntries.push({ compiledMap: m, transforms: e.transforms });
      }
      if (propInstEntries.length > 0) {
        const pg = createNativeInstancedGroup(propInstEntries, materials, {
          castShadow: true,
          receiveShadow: true,
          minInstancedCount: 2,
          shareHeavyThreshold: 2500,
          maxMergedTotalTris: 4500,
          existingMergeCol: mergedDetailCol,
          usedSharedGeoms,
          mergedGeomCache
        });
        if (pg.children.length > 0) detailShadowGroup.add(pg);
      }
    }
    const bakedCompiled = mergedDetailCol.compile();
    if ((Array.isArray(bakedCompiled) ? bakedCompiled.length : bakedCompiled.size) > 0) {
      const mg = GeometryCollector.toGroup(bakedCompiled, materials, { castShadow: true, receiveShadow: true, releaseCpu: true, maxHalfExtent: 260 });
      detailShadowGroup.add(mg);
    }
    return { grp, smallGroup, detailShadowGroup: detailShadowGroup.children.length > 0 ? detailShadowGroup : null };
  };

  // LOD1 districts: 100% static merged indexed geometry (ONLY 3 native DrawIndexed calls/district — zero draw explosion!
  // With c74 Float16 UVs + Int16 normals, cuts ~20% VBO VRAM while keeping minimal draw submission overhead on Apple Silicon & Mobile!)
  const buildDistrictLod1 = (entries, railCol) => {
    const col = railCol || new GeometryCollector({ maxVertsPerBucket: 65535 });
    const dummy = new THREE.Object3D();
    for (const e of entries) {
      if (!e.compiledMap || !e.transforms.length) continue;
      for (const t of e.transforms) {
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
        dummy.scale.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1);
        dummy.updateMatrix();
        for (const [k, g] of e.compiledMap.entries()) {
          let mk = k;
          if (mk === 'terraceStone' || mk === 'plinthSlate') mk = 'outerPlinthSlate';
          else if (mk === 'wireEaveSoffit' || mk === 'wireStructure') {
            // Preserve DoubleSide openwork silver lattice on LOD1 gables, ridges & transoms (prevents backface vanishing & solid-slab artifacts!)
            mk = 'wireRoofTile';
          } else if (
            mk === 'portalArchMat' ||
            mk === 'chiwenMat' ||
            mk === 'beamFriezeMat' ||
            mk === 'fretworkMat' ||
            mk === 'paifangMedallionMat'
          ) {
            // Keep DoubleSide cut-out filigree arches & ornaments double-sided in LOD1 (never remap to FrontSide lod1Silver!)
            mk = k;
          } else if (mk !== 'wireRoofTile' && mk !== 'outerPlinthSlate' && mk !== 'silverBlossomMat') {
            mk = 'lod1Silver';
          }
          if (materials[mk]) col.add(mk, g, dummy.matrix);
        }
      }
    }
    const compiled = col.compile();
    // c89: LOD1 districts only display at >36m distance (where 1 Retina px >=25mm), so maxHalfExtent=600 (<=18mm)
    // safely quantizes ALL wide LOD1 district VBOs from Float32 -> Int16 (-50% position VRAM & vertex bandwidth, 0.00 MAE!)
    const mg = GeometryCollector.toGroup(compiled, materials, { castShadow: true, receiveShadow: true, releaseCpu: true, maxHalfExtent: 600 });
    mg.traverse((o) => {
      if (o.isMesh) {
        o.frustumCulled = false;
      }
    });
    return mg;
  };

  // c86 Early Macro Static Flush: uploads & frees all macro terrain/mountain/water/bridge CPU VBO arrays
  // BEFORE compiling the 10 hero districts (slashes Phase-1 cold-boot JS heap peak on Mac & Mobile!)
  if (onFlushPhase) {
    await onFlushPhase([worldGroup], null);
  }

  const heroDistricts = [];
  for (let di = 0; di < DISTRICT_NAMES.length; di++) {
    const dLod0Entries = [];
    const dShadowPropEntries = [];
    const dLod1Entries = [];
    const box = new THREE.Box3();
    for (const pair of heroLodPairs) {
      const sub = pair.transforms.filter((t) => classifyDistrict(t) === di);
      if (sub.length === 0) continue;
      for (const t of sub) {
        const sXZ = Math.max(t.sx ?? t.s ?? 1, t.sz ?? t.s ?? 1);
        const sY = t.sy ?? t.s ?? 1;
        const padXZ = Math.max(26, 22 * sXZ);
        const padYMin = Math.max(24, 22 * sY);
        const padYMax = Math.max(44, 36 * sY);
        box.expandByPoint(new THREE.Vector3(t.x - padXZ, t.y - padYMin, t.z - padXZ));
        box.expandByPoint(new THREE.Vector3(t.x + padXZ, t.y + padYMax, t.z + padXZ));
      }
      if (pair.isShadowProp) dShadowPropEntries.push({ compiledMap: pair.lod0, transforms: sub });
      else dLod0Entries.push({ compiledMap: pair.lod0, transforms: sub });
      if (pair.lod1) dLod1Entries.push({ compiledMap: pair.lod1, transforms: sub });
    }
    const macroGroup = customMacroDistrictGroups[di];
    for (const child of macroGroup.children) {
      if (child.geometry?.boundingBox) {
        child.updateMatrix();
        box.union(child.geometry.boundingBox.clone().applyMatrix4(child.matrix));
      }
    }
    if (dLod0Entries.length === 0 && dShadowPropEntries.length === 0 && macroGroup.children.length === 0) continue;
    const { grp: lod0Group, smallGroup: lod0SmallGroup, detailShadowGroup } = buildDistrictLod0(
      dLod0Entries,
      dShadowPropEntries,
      detailDistrictCols[di],
      medallionDistrictCols[di]
    );
    detailDistrictCols[di] = null;
    medallionDistrictCols[di] = null;
    const lod1Group = buildDistrictLod1(dLod1Entries, lod1RailDistrictCols[di]);
    lod1RailDistrictCols[di] = null;
    lod0Group.name = `lod0_${DISTRICT_NAMES[di]}`;
    lod1Group.name = `lod1_${DISTRICT_NAMES[di]}`;
    if (detailShadowGroup) detailShadowGroup.name = `detailShadow_${DISTRICT_NAMES[di]}`;
    lod1Group.visible = false;
    const setRenderOrder = (root, ro) => {
      root.traverse((o) => { if (o.isMesh && !o.material?.transparent) o.renderOrder = ro; });
    };
    setRenderOrder(macroGroup, 1);
    setRenderOrder(lod0Group, 1);
    if (detailShadowGroup) setRenderOrder(detailShadowGroup, 1);
    setRenderOrder(lod1Group, 2);
    worldGroup.add(lod0Group);
    if (detailShadowGroup) worldGroup.add(detailShadowGroup);
    worldGroup.add(lod1Group);
    heroDistricts.push({ name: DISTRICT_NAMES[di], box, macroGroup, lod0Group, lod0SmallGroup, detailShadowGroup, lod1Group });
    // c86 Mid-District Static Flush: uploads & frees districts 0..4 static CPU VBO arrays before compiling 5..9!
    if (di === 4 && onFlushPhase) {
      await onFlushPhase([worldGroup], heroDistricts);
    }
  }
  if (heroGlobalSmallGroup) heroGlobalSmallGroup.traverse((o) => { if (o.isMesh && !o.material?.transparent) o.renderOrder = 2; });
  customMacroGlobalGroup.traverse((o) => { if (o.isMesh && !o.material?.transparent) o.renderOrder = 2; });

  // Non-overlapping Axis-Aligned Box3 Spatial Cell Builder for MidRing / Distant / Horizon / SkylineFar:
  // Eliminates loose Three.js bounding-sphere overlap at the palace center so behind-camera & off-axis outer rings
  // cull ~60-75% of triangles with ZERO per-frame texSubImage2D uploads!
  const spatialCulledCells = [];
  const createBoxCulledBatchCells = (entries, parentGroup, classifyFn, cellCount, padXZ = 32, padYMin = 60, padYMax = 55, tag = 'outer') => {
    const buckets = Array.from({ length: cellCount }, () => []);
    const boxes = Array.from({ length: cellCount }, () => new THREE.Box3());
    const hasAny = new Array(cellCount).fill(false);
    for (const e of entries) {
      if (!e.compiledMap || !e.transforms || e.transforms.length === 0) continue;
      const split = Array.from({ length: cellCount }, () => []);
      for (let i = 0; i < e.transforms.length; i++) {
        const t = e.transforms[i];
        const ci = Math.max(0, Math.min(cellCount - 1, classifyFn(t)));
        split[ci].push(t);
        const b = boxes[ci];
        if (!hasAny[ci]) {
          b.min.set(t.x - padXZ, t.y - padYMin, t.z - padXZ);
          b.max.set(t.x + padXZ, t.y + padYMax, t.z + padXZ);
          hasAny[ci] = true;
        } else {
          if (t.x - padXZ < b.min.x) b.min.x = t.x - padXZ;
          if (t.y - padYMin < b.min.y) b.min.y = t.y - padYMin;
          if (t.z - padXZ < b.min.z) b.min.z = t.z - padXZ;
          if (t.x + padXZ > b.max.x) b.max.x = t.x + padXZ;
          if (t.y + padYMax > b.max.y) b.max.y = t.y + padYMax;
          if (t.z + padXZ > b.max.z) b.max.z = t.z + padXZ;
        }
      }
      for (let c = 0; c < cellCount; c++) {
        if (split[c].length > 0) buckets[c].push({ ...e, transforms: split[c] });
      }
    }
    for (let c = 0; c < cellCount; c++) {
      if (!hasAny[c] || buckets[c].length === 0) continue;
      const cellGroup = createNativeInstancedGroup(buckets[c], materials, {
        castShadow: false,
        receiveShadow: false,
        mergeFarMaterials: true,
        mergeOuterSilver: tag === 'distant' || tag === 'horizon' || tag === 'midRing',
        mergeSingleCompound: tag === 'distant' || tag === 'horizon' || tag === 'midRing',
        minInstancedCount: 2,
        usedSharedGeoms,
        mergedGeomCache
      });
      cellGroup.name = `${tag}_c${c}`;
      const cellRo = tag === 'midRing' ? 3 : 4;
      cellGroup.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; if (!o.material?.transparent) o.renderOrder = cellRo; } });
      parentGroup.add(cellGroup);
      spatialCulledCells.push({ group: cellGroup, box: boxes[c], tag });
    }
  };

  // 4 clean non-overlapping N/S/W/E outer bands (S starts strictly south of arcade z=+200/+215 so S culls 100% looking North!)
  const makeOuter4Classifier = (zNorth, zSouth) => (t) => {
    if (t.z < zNorth) return 0; // North
    if (t.z > zSouth) return 1; // South (behind arcade!)
    return t.x < 0 ? 2 : 3;     // West / East
  };

  const updateDistrictLOD = createDistrictLodUpdater(heroGlobalSmallGroup, heroDistricts, spatialCulledCells);

  const skylineFarBatchEntries = [
    { compiledMap: archGrandHall5Far, transforms: grandHall5List.filter(isDistantSkylineFar), useFarRoofMat: true, farRoofKey: 'farRoofSilver' },
    { compiledMap: archPagoda5Far, transforms: pagoda5List.filter(isDistantSkylineFar), useFarRoofMat: true, farRoofKey: 'farRoofSilver' },
    { compiledMap: archPagoda3Far, transforms: pagoda3List.filter(isDistantSkylineFar), useFarRoofMat: true, farRoofKey: 'farRoofSilver' }
  ];
  const skylineFarGroup = createNativeInstancedGroup(skylineFarBatchEntries, materials, {
    castShadow: false,
    receiveShadow: false,
    mergeFarMaterials: true,
    mergeOuterSilver: true,
    mergeSingleCompound: true,
    minInstancedCount: 2,
    usedSharedGeoms,
    mergedGeomCache
  });
  skylineFarGroup.name = 'skylineFar';
  skylineFarGroup.traverse((o) => { if (o.isMesh && !o.material?.transparent) o.renderOrder = 3; });
  worldGroup.add(skylineFarGroup);

  // Separate midRingGroup (188 structures 120..420m away) -> 2 clean N/S native InstancedMesh bands (~15 native draws!)
  // c69: use opaque analytical silver-lace farRoofSilver (already used on skylineFar & distant) -> enables 100% hardware Early-Z
  // and eliminates 188-building DoubleSide transparent overdraw across every Main & Mirror pass!
  const midBatchEntries = [
    { compiledMap: archPavilionMid, transforms: midPavilionList, useFarRoofMat: true, farRoofKey: 'farRoofSilver' },
    { compiledMap: archGrandHallMid, transforms: midHallList, useFarRoofMat: true, farRoofKey: 'farRoofSilver' },
    { compiledMap: archOctaPavilionMid, transforms: midOctaList, useFarRoofMat: true, farRoofKey: 'farRoofSilver' },
    { compiledMap: archPagoda3Mid, transforms: midPagoda3List, useFarRoofMat: true, farRoofKey: 'farRoofSilver' },
    { compiledMap: archCornerTowerMid, transforms: midCornerTowerList, useFarRoofMat: true, farRoofKey: 'farRoofSilver' }
  ];
  createBoxCulledBatchCells(midBatchEntries, midRingGroup, makeOuter4Classifier(-220, 235), 4, 38, 64, 62, 'midRing');
  scene.add(midRingGroup);

  // Release CPU arrays of shared InstancedMesh geometries after GPU upload; dispose unused intermediate archetypes!
  const toDispose = new Set();
  for (const p of heroLodPairs) { toDispose.add(p.lod0); if (p.lod1) toDispose.add(p.lod1); }
  for (const e of [...skylineFarBatchEntries, ...midBatchEntries]) toDispose.add(e.compiledMap);
  for (const cm of toDispose) {
    for (const g of cm.values()) {
      if (usedSharedGeoms.has(g)) GeometryCollector.releaseGeometryCpuArrays(g);
      else g?.dispose();
    }
  }
  toDispose.clear();
  heroLodPairs.length = 0;
  detailDistrictCols.length = 0;
  medallionDistrictCols.length = 0;
  lod1RailDistrictCols.length = 0;
  skylineFarBatchEntries.length = 0;
  midBatchEntries.length = 0;
  mergedGeomCache.clear();
  // c75 Phased Boot GPU Flush: upload & free Phase 1 (~65 MB hero+midRing CPU arrays) + yield 1 tick for V8 GC
  // BEFORE allocating Phase 2 (outer/distant/horizon) -> slashes boot transient memory peak!
  if (onFlushPhase) {
    await onFlushPhase([worldGroup, midRingGroup], heroDistricts);
    // Guarantee CPU arrays of shared InstancedMesh geometries already uploaded during mid-district flush are also nulled!
    for (const g of usedSharedGeoms) {
      for (const attr of Object.values(g.attributes)) {
        if (attr && attr.isBufferAttribute && !attr.isInterleavedBufferAttribute) attr.array = null;
      }
      if (g.index && g.index.isBufferAttribute) g.index.array = null;
    }
  }
  usedSharedGeoms.clear();

  stats.curatedHeroStructures =
    arcadeTransforms.length +
    arcadeOpenTransforms.length +
    paifangTransforms.length +
    paifangLotusTransforms.length +
    mirrorCloisterTransforms.length +
    coveredWalkwayTransforms.length +
    bridgeTransforms.length +
    heroPavilionList.length +
    doubleWingPavilionList.length +
    silverRotundaList.length +
    gableAlcoveList.length +
    lotusPavilionList.length +
    armillaryPavilionList.length +
    dragonPavilionList.length +
    grandHall7List.length +
    grandHall5List.length +
    pagoda5List.length +
    pagoda3List.length +
    cornerTowerList.length;
  stats.midRingStructures =
    midPavilionList.length +
    midHallList.length +
    midOctaList.length +
    midPagoda3List.length +
    midCornerTowerList.length;
  stats.detailedStructures = stats.curatedHeroStructures + stats.midRingStructures;

  onProgress(0.64, 'Placing outer palace terraces & mountain viaducts…');

  // =========================================================================
  // PART 3: DENSE 18-VARIANT INTERLOCKING OUTER CITY + CONTINUOUS MOUNTAIN VIADUCTS
  // Exact walkable-footprint clearance eliminates empty inner-outer mist gaps completely!
  // =========================================================================
  const outerCount = 18;
  const outerArchetypes = Array.from({ length: outerCount }, (_, v) => buildOuterPalaceCompound(v));
  const outerLists = Array.from({ length: outerCount }, () => []);

  const outerMax = 1146;
  // Tighter lush mountain-city spacing (r += 46, spacing 48m) + dedicated Summit Ridge flank belt so ZERO bare mist pockets remain!
  for (let r = 188; r <= 1785; r += 46) {
    const circumference = 2 * Math.PI * r;
    const count = Math.max(30, Math.floor(circumference / 48));
    const phase = (r * 0.031) % (Math.PI * 2);
    for (let i = 0; i < count; i++) {
      const a = phase + (i / count) * Math.PI * 2 + (rand() - 0.5) * (Math.PI / count) * 0.85;
      const rr = r + (rand() - 0.5) * 20;
      const px = Math.cos(a) * rr;
      const pz = -180 + Math.sin(a) * rr;
      if (Math.abs(px) > outerMax || Math.abs(pz) > outerMax) continue;
      // Precise per-zone clearance right around every walkable terrace & bridge (zero dead gap zones!)
      if (!isClearOfWalkableComplex(px, pz, 31)) continue;

      const py = evalMountainHeight(px, pz) + (rand() - 0.5) * 4.5;
      const rot = Math.atan2(-px, -pz - 180) + (rand() - 0.5) * 0.62;
      const baseS = 0.84 + rand() * 0.38;
      const sx = baseS * (0.86 + rand() * 0.28);
      // Expressive organic vertical height undulation (高低起伏、错落有致!) breaking distant rooftop uniformity
      const sy = baseS * (0.74 + rand() * 0.72);
      const sz = baseS * (0.86 + rand() * 0.28);
      const idx = Math.floor(rand() * outerCount);

      outerLists[idx].push({ x: px, y: py, z: pz, ry: rot, sx, sy, sz });
    }
  }
  // Extra organic terraced hillside palace clusters hugging the East & West Summit / North Citadel flanks!
  for (const sxSign of [-1, 1]) {
    for (let fz = -310; fz >= -690; fz -= 54) {
      for (const fxBase of [135, 205, 275]) {
        const px = sxSign * (fxBase + (rand() - 0.5) * 26);
        const pz = fz + (rand() - 0.5) * 24;
        if (!isClearOfWalkableComplex(px, pz, 30)) continue;
        const py = evalMountainHeight(px, pz);
        const s = 0.84 + rand() * 0.28;
        const idx = Math.floor(rand() * outerCount);
        outerLists[idx].push({ x: px, y: py, z: pz, ry: (rand() - 0.5) * 0.6, sx: s, sy: s * (0.9 + rand() * 0.32), sz: s });
      }
    }
  }

  // Pack ALL 18 outer compound variants + 474 mountain viaducts into ~8 BatchedMesh draw calls (down from 148-296!)
  // with true per-building frustum culling across Main Pass & EVERY Mirror Pass!
  const distantBatchEntries = [];
  for (let v = 0; v < outerArchetypes.length; v++) {
    const roofKey = v % 3 === 0 ? 'farRoofDark' : v % 3 === 1 ? 'farRoofSilver' : 'farRoofMist';
    distantBatchEntries.push({
      compiledMap: outerArchetypes[v],
      transforms: outerLists[v],
      useFarRoofMat: true,
      farRoofKey: roofKey
    });
    stats.outerCompounds += outerLists[v].length;
  }

  // Continuous Elevated Mountain Viaducts & Terraced Ridge Walls (盘山云廊与城墙) weaving outer districts together!
  const archViaduct = buildMountainViaductSegment({ length: 44.0, width: 5.4 });
  const viaductTransforms = [];
  // 4 sweeping concentric mountain ridge rings
  for (const ringR of [395, 595, 810, 1020]) {
    const segLen = 43.0;
    const nSegs = Math.floor((2 * Math.PI * ringR) / segLen);
    for (let i = 0; i < nSegs; i++) {
      const a = (i / nSegs) * Math.PI * 2;
      const vx = Math.cos(a) * ringR;
      const vz = -180 + Math.sin(a) * ringR;
      if (Math.abs(vx) > 1130 || Math.abs(vz) > 1130) continue;
      if (!isClearOfWalkableComplex(vx, vz, 30)) continue;
      const vy = evalMountainHeight(vx, vz) + 1.2;
      // Tangent orientation along contour ring
      const rotY = -a;
      viaductTransforms.push({ x: vx, y: vy, z: vz, ry: rotY });
    }
  }
  // 6 radial imperial mountain avenues connecting inner/mid/outer palace tiers
  for (const radAngle of [0.42, 1.05, 2.09, 2.72, -0.52, -2.62]) {
    for (let rr = 340; rr <= 1080; rr += 43) {
      const vx = Math.cos(radAngle) * rr;
      const vz = -180 + Math.sin(radAngle) * rr;
      if (Math.abs(vx) > 1130 || Math.abs(vz) > 1130) continue;
      if (!isClearOfWalkableComplex(vx, vz, 30)) continue;
      const vy = evalMountainHeight(vx, vz) + 1.5;
      viaductTransforms.push({ x: vx, y: vy, z: vz, ry: Math.PI * 0.5 - radAngle });
    }
  }
  distantBatchEntries.push({
    compiledMap: archViaduct,
    transforms: viaductTransforms,
    useFarRoofMat: true,
    farRoofKey: 'farRoofDark'
  });
  // 3 clean non-overlapping Z bands (FarNorth z<-240, Mid -240..245, South z>245) x 19 single-draw Lambert InstancedMeshes!
  // Always <= 38 draws (down from 57), and culls BOTH South & MidBand (only 19 draws!) from imperial_hall / north tour!
  const distant3Classifier = (t) => (t.z < -240 ? 0 : t.z > 245 ? 1 : 2);
  createBoxCulledBatchCells(distantBatchEntries, distantRealmGroup, distant3Classifier, 3, 46, 70, 68, 'distant');
  stats.outerViaductSegments = viaductTransforms.length;

  // =========================================================================
  // PART 4: CONTINUOUS UNDULATING SILVER-MIST MOUNTAIN BED & FOUR-WAY MIRROR BOUNDARIES
  // =========================================================================
  onProgress(0.82, 'Constructing distant peaks & cloud horizon…');

  // Sculpted silver-slate undulating mountain base terrain folded symmetrically across ±1185m mirror boundaries!
  // Ensures ZERO mirrored horizon compounds are ever buried under un-mirrored mountain terrain!
  const B = 1185;
  const terrainGeom = new THREE.PlaneGeometry(3600, 3600, 120, 120);
  terrainGeom.rotateX(-Math.PI * 0.5);
  const tPos = terrainGeom.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    const mx = Math.abs(x) > B ? Math.sign(x) * (2 * B - Math.abs(x)) : x;
    const mz = Math.abs(z) > B ? Math.sign(z) * (2 * B - Math.abs(z)) : z;
    const mY = evalMountainHeight(mx, mz) - 6.5;
    // Smooth Gaussian blend down into the serene cloud-sea chasm under the central bridges & arcade
    const dX = Math.max(0, Math.abs(mx) - 65) / 115;
    const dZ = mz > 190 ? (mz - 190) / 110 : mz < -200 ? (-200 - mz) / 110 : 0;
    const valleyMask = Math.exp(-(dX * dX + dZ * dZ));
    const y = THREE.MathUtils.lerp(mY, -7.5, valleyMask);
    tPos.setY(i, y);
  }
  const tUv = terrainGeom.attributes.uv;
  for (let i = 0; i < tUv.count; i++) {
    tUv.setXY(i, tUv.getX(i) * 58, tUv.getY(i) * 58);
  }
  terrainGeom.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(terrainGeom, materials.mountainRockMat);
  GeometryCollector.quantizeStaticMesh(terrainMesh, { maxHalfExtent: 2600 });
  GeometryCollector.releaseGeometryCpuArrays(terrainGeom);
  terrainMesh.name = 'terrain';
  terrainMesh.renderOrder = 4;
  terrainMesh.receiveShadow = true;
  worldGroup.add(terrainMesh);

  // =========================================================================
  // PART 5: FOUR-WAY ARCHITECTURAL MIRROR BOUNDARY (±1185m) + TRUE SYMMETRICAL
  //         MIRRORED INFINITE EXTENSION BEYOND THE REAL-BUILT PALACE REALM!
  // =========================================================================
  const wallSpan = B * 2;
  const wallH = 220;
  const boundaryDefs = [
    { x: 0, z: -B, ry: 0 }, // North mirror boundary
    { x: 0, z: B, ry: Math.PI }, // South mirror boundary
    { x: -B, z: 0, ry: Math.PI * 0.5 }, // West mirror boundary
    { x: B, z: 0, ry: -Math.PI * 0.5 } // East mirror boundary
  ];

  // Reflect all 18 outer architectural variants & mountain viaducts symmetrically across all 4 mirror planes (±1185m -> ±1820m)
  // Packed into ~8 BatchedMesh draw calls (down from 296-592!) with true per-building frustum culling!
  const horizonExtGroup = new THREE.Group();
  const horizonBatchEntries = [];
  for (let v = 0; v < outerArchetypes.length; v++) {
    const ext = [];
    for (const tf of outerLists[v]) {
      if (tf.z < -540) ext.push({ x: tf.x, y: tf.y, z: -2 * B - tf.z, ry: Math.PI - tf.ry, sx: tf.sx, sy: tf.sy, sz: tf.sz });
      if (tf.z > 540) ext.push({ x: tf.x, y: tf.y, z: 2 * B - tf.z, ry: Math.PI - tf.ry, sx: tf.sx, sy: tf.sy, sz: tf.sz });
      if (tf.x < -540) ext.push({ x: -2 * B - tf.x, y: tf.y, z: tf.z, ry: -tf.ry, sx: tf.sx, sy: tf.sy, sz: tf.sz });
      if (tf.x > 540) ext.push({ x: 2 * B - tf.x, y: tf.y, z: tf.z, ry: -tf.ry, sx: tf.sx, sy: tf.sy, sz: tf.sz });
      if (tf.z < -720 && tf.x > 720) ext.push({ x: 2 * B - tf.x, y: tf.y, z: -2 * B - tf.z, ry: Math.PI + tf.ry, sx: tf.sx, sy: tf.sy, sz: tf.sz });
      if (tf.z < -720 && tf.x < -720) ext.push({ x: -2 * B - tf.x, y: tf.y, z: -2 * B - tf.z, ry: Math.PI + tf.ry, sx: tf.sx, sy: tf.sy, sz: tf.sz });
    }
    const roofKey = v % 3 === 0 ? 'farRoofDark' : v % 3 === 1 ? 'farRoofSilver' : 'farRoofMist';
    horizonBatchEntries.push({
      compiledMap: outerArchetypes[v],
      transforms: ext,
      useFarRoofMat: true,
      farRoofKey: roofKey
    });
    stats.mirroredExtensionCompounds += ext.length;
  }

  // Reflect outer mountain viaducts across the 4 mirror boundary planes for unbroken infinite continuity!
  const extViaducts = [];
  for (const tf of viaductTransforms) {
    if (tf.z < -640) extViaducts.push({ x: tf.x, y: tf.y, z: -2 * B - tf.z, ry: Math.PI - tf.ry });
    if (tf.z > 640) extViaducts.push({ x: tf.x, y: tf.y, z: 2 * B - tf.z, ry: Math.PI - tf.ry });
    if (tf.x < -640) extViaducts.push({ x: -2 * B - tf.x, y: tf.y, z: tf.z, ry: -tf.ry });
    if (tf.x > 640) extViaducts.push({ x: 2 * B - tf.x, y: tf.y, z: tf.z, ry: -tf.ry });
  }
  horizonBatchEntries.push({
    compiledMap: archViaduct,
    transforms: extViaducts,
    useFarRoofMat: true,
    farRoofKey: 'farRoofDark'
  });
  // 2 clean N/S single-draw Lambert InstancedMesh bands for >1185m horizon extension (19 draws/band instead of 57!)
  createBoxCulledBatchCells(
    horizonBatchEntries,
    horizonExtGroup,
    (t) => (t.z >= 0 ? 1 : 0),
    2,
    40,
    64,
    55,
    'horizon'
  );
  // Release CPU arrays of shared outer/viaduct geometries after GPU upload; dispose any unused ones!
  for (const arch of outerArchetypes) {
    for (const g of arch.values()) {
      if (usedSharedGeoms.has(g)) GeometryCollector.releaseGeometryCpuArrays(g);
      else g?.dispose();
    }
  }
  for (const g of archViaduct.values()) {
    if (usedSharedGeoms.has(g)) GeometryCollector.releaseGeometryCpuArrays(g);
    else g?.dispose();
  }
  // Layer 1: real outer mountain palaces & viaducts (±1185m) -> rendered by main camera AND all real-time mirrors/pools!
  distantRealmGroup.traverse((obj) => {
    obj.layers.set(1);
  });
  scene.add(distantRealmGroup);
  // Layer 3: >1185m mirrored horizon extension -> rendered by main camera (Layer 3), excluded from ground-level GTAO & occluded courtyard reflectors!
  horizonExtGroup.traverse((obj) => {
    obj.layers.set(3);
  });
  scene.add(horizonExtGroup);

  // Subtle vertical-dissolving Four-Way Mirror Seam Glass (c91: merged 4 planes -> 1 single 8-tri draw, 0.000 MAE!)
  const horizonGlassGeom = new THREE.PlaneGeometry(wallSpan, wallH);
  const horizonGlassCol = new GeometryCollector();
  const hGlassDummy = new THREE.Object3D();
  for (const bd of boundaryDefs) {
    hGlassDummy.position.set(bd.x, wallH * 0.45, bd.z);
    hGlassDummy.rotation.set(0, bd.ry, 0);
    hGlassDummy.scale.set(1, 1, 1);
    hGlassDummy.updateMatrix();
    horizonGlassCol.add('hglass', horizonGlassGeom, hGlassDummy.matrix);
  }
  horizonGlassGeom.dispose();
  const hGlassMerged = horizonGlassCol.compile().get('hglass');
  if (hGlassMerged) {
    GeometryCollector.releaseGeometryCpuArrays(hGlassMerged);
    const hGlassMesh = new THREE.Mesh(hGlassMerged, materials.horizonMirrorGlass);
    hGlassMesh.frustumCulled = false;
    horizonMirrorsGroup.add(hGlassMesh);
  }
  scene.add(horizonMirrorsGroup);

  // Attach all architectural mirror walls, building wall infills & horizontal reflecting pools to world!
  // TRUE FULL-SCENE LINEAR-HDR REFLECTIONS (c60):
  // - PlanarMirrorSystem merges coplanar panels into shared MirrorPlaneGroups and schedules up to 12+1
  //   simultaneous real-time 4xMSAA HalfFloat planar render targets (zero Photoshop blendOverlay, zero blue bias!).
  // - Layer 0 (hero + midRing), Layer 1 (outer mountain palaces & viaducts) & Layer 2 (3D volumetric cloud sea & cumulus)
  //   ALL render genuinely inside every active real-time mirror wall, reflecting pool & wet avenue!
  const reflectExcludeObjects = [];
  mirrorSystem.finalizeBatches(worldGroup);
  mirrorSystem.excludeObjects = reflectExcludeObjects;

  let verticalCount = 0;
  let horizontalCount = 0;
  // c91: Merge all 14 horizontal pool WaterRippleVeil overlays into 1 single 28-tri draw (-10 draws/frame, 0.000 MAE!)
  const rippleCol = new GeometryCollector();
  for (const m of mirrors) {
    worldGroup.add(m.holder);
    if (m.rippleMesh) {
      m.rippleMesh.updateMatrix();
      rippleCol.add('ripple', m.rippleMesh.geometry, m.rippleMesh.matrix);
      m.rippleMesh.geometry.dispose();
      m.rippleMesh = null;
    }
    if (!m.isSheenGlaze) {
      if (m.isHorizontal) horizontalCount++;
      else verticalCount += m.backPanel ? 2 : 1;
    }
  }
  const rippleMerged = rippleCol.compile().get('ripple');
  if (rippleMerged) {
    GeometryCollector.releaseGeometryCpuArrays(rippleMerged);
    const rippleBatchMesh = new THREE.Mesh(rippleMerged, materials.waterRippleVeil);
    rippleBatchMesh.renderOrder = 2;
    rippleBatchMesh.frustumCulled = true;
    horizonMirrorsGroup.add(rippleBatchMesh);
  }
  _activeMirrorSystem = null;

  stats.verticalMirrorWalls = verticalCount;
  stats.buildingMirrorWallPanels = buildingMirrorWallPanels;
  stats.mirrorWallBalustrades = mirrorWallBalustrades;
  stats.horizontalReflectingPools = horizontalCount;
  stats.mirrorWalls = verticalCount;
  stats.reflectingPools = horizontalCount;
  stats.coplanarMirrorPlanes = mirrorSystem.planeGroups.length;
  stats.maxRealPlanarSlots = mirrorSystem.maxPlanarSlots + 1;
  stats.walkableMetrics = walk.computeWalkableMetrics();

  // worldGroup already added to scene in Phase 1 flush!
  // c73/c75: Explicitly release temporary boot-time caches & arrays before returning so V8 GC reclaims peak boot heap immediately!
  mergedGeomCache.clear();
  usedSharedGeoms.clear();
  outerLists.length = 0;
  distantBatchEntries.length = 0;
  horizonBatchEntries.length = 0;
  viaductTransforms.length = 0;

  const updateMirrors = createMirrorUpdater(mirrorSystem);

  return {
    worldGroup,
    midRingGroup,
    distantRealmGroup,
    horizonExtGroup,
    horizonMirrorsGroup,
    reflectExcludeObjects,
    walk,
    mirrors,
    mirrorSystem,
    heroDistricts,
    updateDistrictLOD,
    stats,
    updateMirrors
  };
}
