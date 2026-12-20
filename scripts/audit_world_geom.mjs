import * as THREE from 'three';
import { buildPalaceWorld } from '../src/world/PalaceWorld.js';

const dummyMat = new Proxy({}, {
  get(t, k) {
    if (!t[k]) t[k] = new THREE.MeshBasicMaterial({ name: String(k) });
    return t[k];
  }
});
const shared = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.76, 0.285, -0.58).normalize() },
  uFogCamYOverride: { value: -1e9 }
};
const scene = new THREE.Scene();
const m0 = process.memoryUsage();
const t0 = performance.now();
const world = buildPalaceWorld(scene, dummyMat, () => {}, shared, null);
const dt = performance.now() - t0;
const m1 = process.memoryUsage();
console.log(`buildPalaceWorld: ${dt.toFixed(0)}ms | heapUsed=${(m1.heapUsed / 1048576).toFixed(1)}MB (delta +${((m1.heapUsed - m0.heapUsed) / 1048576).toFixed(1)}MB) | arrayBuffers=${(m1.arrayBuffers / 1048576).toFixed(1)}MB | rss=${(m1.rss / 1048576).toFixed(1)}MB`);

function auditGroup(name, grp) {
  let meshes = 0, batched = 0, instanced = 0, totalTris = 0, totalInstTris = 0, geomBytes = 0, texCount = 0;
  const byMat = new Map();
  const big = [];
  grp.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    meshes++;
    const matName = o.material?.name || 'unknown';
    if (o.isBatchedMesh) {
      batched++;
      texCount += 2; // _matricesTexture + _indirectTexture
      const geoInfo = o._geometryInfo || [];
      const instInfo = o._instanceInfo || [];
      let bTris = 0;
      for (const inst of instInfo) {
        if (!inst || !inst.active) continue;
        const gi = geoInfo[inst.geometryIndex];
        if (gi) bTris += (gi.count || 0) / 3;
      }
      let baseTris = 0;
      for (const gi of geoInfo) if (gi) baseTris += (gi.count || 0) / 3;
      totalTris += baseTris;
      totalInstTris += bTris;
      byMat.set(matName, (byMat.get(matName) || 0) + bTris);
      big.push({ type: 'Batched', mat: matName, insts: instInfo.length, geos: geoInfo.length, tris: Math.round(bTris), baseTris: Math.round(baseTris) });
      for (const a of Object.values(o.geometry.attributes)) geomBytes += a.array.byteLength;
      if (o.geometry.index) geomBytes += o.geometry.index.array.byteLength;
    } else if (o.isInstancedMesh) {
      instanced++;
      const t = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      totalTris += t;
      totalInstTris += t * o.count;
      byMat.set(matName, (byMat.get(matName) || 0) + t * o.count);
      for (const a of Object.values(o.geometry.attributes)) geomBytes += a.array.byteLength;
      if (o.geometry.index) geomBytes += o.geometry.index.array.byteLength;
    } else {
      const t = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      totalTris += t;
      totalInstTris += t;
      byMat.set(matName, (byMat.get(matName) || 0) + t);
      if (t > 30000) big.push({ type: 'Mesh', mat: matName, tris: Math.round(t) });
      for (const a of Object.values(o.geometry.attributes)) geomBytes += a.array.byteLength;
      if (o.geometry.index) geomBytes += o.geometry.index.array.byteLength;
    }
  });
  big.sort((a, b) => b.tris - a.tris);
  const topMats = [...byMat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k}:${(v / 1e6).toFixed(2)}M`);
  console.log(`\n=== ${name} === meshes=${meshes} (batched=${batched}, inst=${instanced}, batchTexs=${texCount}) | BASE=${(totalTris / 1e6).toFixed(2)}M | INST_TRIS=${(totalInstTris / 1e6).toFixed(2)}M | geomBufMB=${(geomBytes / 1048576).toFixed(1)}`);
  console.log('  ByMat:', topMats.join(', '));
  console.log('  Top12:', JSON.stringify(big.slice(0, 12)));
}

auditGroup('worldGroup', world.worldGroup);
auditGroup('midRingGroup', world.midRingGroup);
auditGroup('distantRealmGroup', world.distantRealmGroup);
auditGroup('horizonExtGroup', world.horizonExtGroup);
