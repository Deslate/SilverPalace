import { createServer } from 'http';
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'fs';
import { extname, join, resolve } from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const OUT_DIR = join(ROOT, '_captures', 'c76_diag');
mkdirSync(OUT_DIR, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css' };

function serve(dir) {
  return new Promise((res) => {
    const srv = createServer((req, resp) => {
      const u = (req.url || '/').split('?')[0];
      let fp = join(dir, u === '/' ? 'index.html' : u);
      if (!existsSync(fp) || statSync(fp).isDirectory()) fp = join(dir, 'index.html');
      resp.writeHead(200, { 'Content-Type': MIME[extname(fp)] || 'application/octet-stream' });
      resp.end(readFileSync(fp));
    });
    srv.listen(0, '127.0.0.1', () => res({ srv, port: srv.address().port }));
  });
}

// Accurate GL shader & pass profiler (uses unique shader fingerprints, NOT accidental substring matches!)
const DIAG_PROBE = () => {
  const origGet = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const gl = origGet.call(this, type, attrs);
    if (!gl || (type !== 'webgl2' && type !== 'webgl') || gl.__c76Diag) return gl;
    gl.__c76Diag = true;
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const shaderSrc = new Map();
    const progSrc = new Map();
    const oSrc = gl.shaderSource.bind(gl);
    gl.shaderSource = (s, src) => { shaderSrc.set(s, src); return oSrc(s, src); };
    const oAtt = gl.attachShader.bind(gl);
    gl.attachShader = (p, s) => {
      const src = shaderSrc.get(s) || '';
      if (src.includes('pc_fragColor') || src.includes('gl_FragColor')) progSrc.set(p, src);
      return oAtt(p, s);
    };
    let curProg = null;
    const oUse = gl.useProgram.bind(gl);
    gl.useProgram = (p) => { curProg = p; return oUse(p); };

    const classify = (p) => {
      const s = progSrc.get(p) || '';
      if (!s) return 'unknown';
      if (s.includes('uWireScale')) return 'WireMesh_Trans_PBR';
      if (s.includes('vWireUv.x > -15.0')) return 'farCompound_Lambert';
      if (s.includes('vWireUv') && s.includes('evalFilteredGrid') && !s.includes('uWireScale')) return 'farRoof_Lambert';
      if (s.includes('#define USE_ALPHATEST')) return 'Filigree_AlphaTest_PBR';
      if (s.includes('_mPat')) return 'SolidSilver_Metal_PBR';
      if (s.includes('_spIsFloor')) return 'Stone_PBR';
      if (s.includes('cliffSteep')) return 'Rock_PBR';
      if (s.includes('evalSilverRad')) return 'Other_Standard_PBR';
      if (s.includes('tBakedSky')) return 'BakedSky';
      if (s.includes('evalSilverIrr')) return 'Other_Lambert';
      if (s.includes('uDepthTexture') && s.includes('uNoise')) return 'GTAO';
      if (s.includes('uCloudColor') || s.includes('uCoarseSteps')) return 'VolumetricClouds';
      if (s.includes('tHistory')) return 'TAA_Composite';
      if (s.includes('uMirrorTex') || s.includes('tDiffuse') && s.includes('uSheen')) return 'MirrorSurface';
      return 'PostOrShadowOrFX';
    };

    let rec = false;
    let curFbo = null;
    let curVp = [0, 0, 0, 0];
    let shadowTriggered = false;
    let mirrorTriggered = false;
    const fboIds = new Map();
    let nextFbo = 1;
    let curPass = null;
    let passes = [];
    const oVp = gl.viewport.bind(gl);
    gl.viewport = (x, y, w, h) => { curVp = [x, y, w, h]; return oVp(x, y, w, h); };
    const endPass = () => {
      if (curPass && ext && curPass.q) gl.endQuery(ext.TIME_ELAPSED_EXT);
      curPass = null;
    };
    const oBind = gl.bindFramebuffer.bind(gl);
    gl.bindFramebuffer = (t, obj) => {
      if (rec && (t === 0x8D40 || t === 0x8CA9) && obj !== curFbo) {
        endPass();
        curFbo = obj;
        if (obj && !fboIds.has(obj)) fboIds.set(obj, nextFbo++);
        const q = ext ? gl.createQuery() : null;
        if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        curPass = { id: obj ? `FBO#${fboIds.get(obj)}` : 'SCREEN', vp: [...curVp], draws: 0, tris: 0, byMat: {}, q };
        passes.push(curPass);
      }
      return oBind(t, obj);
    };
    const tally = (tris) => {
      if (!rec) return;
      if (curVp[2] === curVp[3] && curVp[2] >= 1536 && tris > 100) shadowTriggered = true;
      else if (curVp[2] === curVp[3] && (curVp[2] === 1024 || curVp[2] === 768 || curVp[2] === 512 || curVp[2] === 384) && tris > 100) mirrorTriggered = true;
      if (!curPass) return;
      curPass.vp = [...curVp];
      curPass.draws++;
      curPass.tris += tris;
      const m = classify(curProg);
      if (!curPass.byMat[m]) curPass.byMat[m] = { draws: 0, tris: 0 };
      curPass.byMat[m].draws++;
      curPass.byMat[m].tris += tris;
    };
    const oEl = gl.drawElements.bind(gl);
    gl.drawElements = (m, c, t, o) => { tally(c / 3); return oEl(m, c, t, o); };
    const oInst = gl.drawElementsInstanced.bind(gl);
    gl.drawElementsInstanced = (m, c, t, o, ic) => { tally((c / 3) * ic); return oInst(m, c, t, o, ic); };
    const oArr = gl.drawArrays.bind(gl);
    gl.drawArrays = (m, f, c) => { tally(c / 3); return oArr(m, f, c); };

    window.__c76 = {
      start: () => { passes = []; curFbo = Symbol('init'); shadowTriggered = false; mirrorTriggered = false; rec = true; },
      stop: async () => {
        endPass();
        rec = false;
        gl.finish();
        const out = [];
        for (const p of passes) {
          let ms = null;
          if (ext && p.q) {
            for (let k = 0; k < 25; k++) {
              if (gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) break;
              await new Promise((r) => setTimeout(r, 2));
            }
            if (gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) ms = +(gl.getQueryParameter(p.q, gl.QUERY_RESULT) / 1e6).toFixed(3);
            gl.deleteQuery(p.q);
          }
          out.push({ id: p.id, vp: `${p.vp[2]}x${p.vp[3]}`, draws: p.draws, tris: Math.round(p.tris), ms, byMat: p.byMat });
        }
        return { shadowTriggered, mirrorTriggered, passes: out };
      }
    };
    return gl;
  };
};

const { srv, port } = await serve(join(ROOT, 'dist'));
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist']
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
await ctx.addInitScript(DIAG_PROBE);
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${port}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction(() => window.__silverPalace?.ready, { timeout: 60000 });

// Warm GPU clocks so GPU timings reflect true boosted ratios!
await page.evaluate(() => {
  const sp = window.__silverPalace;
  sp.setLoopPaused(true);
  sp.setView('arcade');
  for (let i = 0; i < 40; i++) sp.stepBenchmarkFrame(0.016, { yawDelta: 0.005 });
});

// 1. TRUE PER-MATERIAL MAIN + MIRROR + POST PASS BREAKDOWN
const breakdown = {};
for (const v of ['arcade', 'mirror_cloister', 'sky_bridge', 'imperial_hall', 'aerial_realm']) {
  const res = await page.evaluate(async (vid) => {
    const sp = window.__silverPalace;
    sp.setView(vid);
    for (let i = 0; i < 5; i++) sp.stepBenchmarkFrame(0.016, { forwardDist: 0.25 });
    window.__c76.start();
    sp.stepBenchmarkFrame(0.016, { forwardDist: 0.25 });
    return await window.__c76.stop();
  }, v);
  const totMs = +(res.passes.reduce((s, p) => s + (p.ms || 0), 0)).toFixed(3);
  breakdown[v] = { totMs, majorPasses: res.passes.filter((p) => p.draws > 5 || (p.ms || 0) >= 0.05) };
  console.log(`\n=== [${v}] TOTAL BOOSTED GPU = ${totMs} ms ===`);
  for (const p of breakdown[v].majorPasses) {
    console.log(`  ${p.id.padEnd(7)} vp=${p.vp.padEnd(10)} draws=${String(p.draws).padStart(3)} tris=${(p.tris / 1e6).toFixed(3)}M  ms=${p.ms}`);
    if (p.draws > 5) {
      for (const [mk, mv] of Object.entries(p.byMat).sort((a, b) => b[1].tris - a[1].tris)) {
        console.log(`     - ${mk.padEnd(24)} draws=${String(mv.draws).padStart(3)} tris=${(mv.tris / 1e6).toFixed(3)}M`);
      }
    }
  }
}

// 2. DYNAMIC SHADOW-POPPING EVALUATION (continuous walking through arcade -> mirror_cloister across multiple 96-texel shadow rebuilds!)
console.log('\n=== DYNAMIC SHADOW-POPPING AUDIT (Continuous Walk 48 frames @ 0.48m/step) ===');
const shadowFramesDir = join(OUT_DIR, 'shadow_walk_frames');
mkdirSync(shadowFramesDir, { recursive: true });
await page.evaluate(() => {
  const sp = window.__silverPalace;
  sp.setLoopPaused(true);
  sp.setTaaEnabled(false); // Disable TAA ghosting so we measure PURE shadow stability!
  sp.setView('arcade');
  for (let i = 0; i < 4; i++) sp.stepBenchmarkFrame(0.033);
});
const shadowWalkLog = [];
for (let f = 0; f < 48; f++) {
  const rec = await page.evaluate(async () => {
    window.__c76.start();
    window.__silverPalace.stepBenchmarkFrame(0.033, { forwardDist: 0.48 });
    const r = await window.__c76.stop();
    const pos = window.__silverPalace.getPosition();
    const pArr = Array.isArray(pos) ? pos : [pos.x, pos.y, pos.z];
    return { shadow: r.shadowTriggered, mirror: r.mirrorTriggered, pos: pArr.map((v) => +Number(v).toFixed(2)) };
  });
  await page.screenshot({ path: join(shadowFramesDir, `f_${String(f).padStart(3, '0')}.png`) });
  shadowWalkLog.push({ f, ...rec });
}
await page.evaluate(() => window.__silverPalace.setTaaEnabled(true));
const shIndices = shadowWalkLog.filter((r) => r.shadow).map((r) => r.f);
console.log('  Shadow rebuild frame indices during 48-frame walk (23.0m):', shIndices);

// 3. DYNAMIC DISTANT-MIRROR CATCH-UP AUDIT (walk90 + strafe60 + real tour120, broken down by exact rank & distance!)
const mirrorAudit = await page.evaluate(async () => {
  const sp = window.__silverPalace;
  const collectTrajectory = async (name, setupFn, stepFn, count) => {
    setupFn();
    const perRank = {};
    for (let f = 0; f < count; f++) {
      await stepFn(f);
      const t = sp.getMirrorTelemetry();
      for (const r of t.rankAges) {
        if (r.isSheen) continue;
        const key = r.rank <= 4 ? `rank_${r.rank}` : 'rank_5plus';
        if (!perRank[key]) perRank[key] = { samples: 0, ages: [], dirties: [], dists: [], visStates: {} };
        const b = perRank[key];
        b.samples++;
        b.ages.push(r.ageFrames);
        b.dirties.push(r.dirtyFrames);
        b.dists.push(r.minDist);
        b.visStates[r.visState] = (b.visStates[r.visState] || 0) + 1;
      }
    }
    const stat = (arr) => {
      const a = [...arr].sort((x, y) => x - y);
      return a.length ? { p50: a[Math.floor(a.length * 0.5)], p95: a[Math.min(a.length - 1, Math.floor(a.length * 0.95))], max: a[a.length - 1] } : null;
    };
    const out = {};
    for (const [k, b] of Object.entries(perRank)) {
      out[k] = { samples: b.samples, distP50: stat(b.dists)?.p50, age: stat(b.ages), dirty: stat(b.dirties), visStates: b.visStates };
    }
    return out;
  };

  const walk = await collectTrajectory(
    'walk90',
    () => { sp.setLoopPaused(true); sp.setView('arcade'); for (let i = 0; i < 4; i++) sp.stepBenchmarkFrame(0.033); },
    async (f) => { sp.stepBenchmarkFrame(0.033, { forwardDist: 0.45, yawDelta: Math.sin(f * 0.12) * 0.008 }); },
    90
  );
  const strafe = await collectTrajectory(
    'arcadeStrafe60',
    () => { sp.setLoopPaused(true); sp.setPose([-10.5, 6.0, 184.0], [10.5, 6.0, 178.0], true); },
    async () => { sp.stepBenchmarkFrame(0.033, { forwardDist: 0.35, yawDelta: 0.006 }); },
    60
  );
  // Real rAF auto-tour
  sp.setTourAt(0.05, null);
  const btn = document.getElementById('btn-tour');
  if (btn && !sp.getControlState().tourActive) btn.click();
  sp.setLoopPaused(false);
  for (let i = 0; i < 10; i++) await new Promise((r) => requestAnimationFrame(r));
  const tour = await collectTrajectory(
    'tour120',
    () => {},
    async () => { await new Promise((r) => requestAnimationFrame(r)); },
    120
  );
  if (btn && sp.getControlState().tourActive) btn.click();
  sp.setLoopPaused(true);
  return { walk90: walk, arcadeStrafe60: strafe, tour120: tour };
});

console.log('\n=== DYNAMIC PER-RANK MIRROR CATCH-UP AUDIT ===');
console.log(JSON.stringify(mirrorAudit, null, 2));

writeFileSync(join(OUT_DIR, 'c76_diag.json'), JSON.stringify({ breakdown, shadowWalkLog, mirrorAudit }, null, 2));
await browser.close();
srv.close();
