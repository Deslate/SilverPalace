import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PREV_DIR = path.join(ROOT, '_captures', 'c69_5way');
const OUT_DIR = path.join(ROOT, '_captures', 'c93_eval');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Same-session fresh comparison of c90_default vs c92_default vs c93_default
const TARGETS = [
  { id: 'c90_default', dir: path.join(ROOT, '_baselines', 'c90_dist'), query: '?ui=0' },
  { id: 'c92_default', dir: path.join(ROOT, '_baselines', 'c92_dist'), query: '?ui=0' },
  { id: 'c93_default', dir: path.join(ROOT, 'dist'), query: '?ui=0' }
];

const DEVICES = [
  { id: 'mobile', viewport: { width: 390, height: 844 }, dpr: 2, mobileQuery: '&mobile=1' },
  { id: 'retina', viewport: { width: 1440, height: 860 }, dpr: 2, mobileQuery: '' }
];
const VIEWS = ['arcade', 'hero_pavilion', 'mirror_cloister', 'imperial_hall', 'imperial_interior', 'sky_bridge', 'aerial_realm'];

function serveStatic(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/') urlPath = '/index.html';
      const filePath = path.join(rootDir, urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) { res.writeHead(404); res.end(); return; }
      const ext = path.extname(filePath);
      const mime = ext === '.html' ? 'text/html' : ext === '.js' ? 'application/javascript' : ext === '.css' ? 'text/css' : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

const GL_HOOK_SCRIPT = () => {
  window.__bootPeakHeapMB = 0;
  const sampleH = () => {
    if (performance.memory) {
      const u = performance.memory.usedJSHeapSize / 1048576;
      if (u > window.__bootPeakHeapMB) window.__bootPeakHeapMB = u;
    }
  };
  sampleH();
  window.__bootHeapTimer = setInterval(sampleH, 25);

  const bppMap = {
    0x1908: 4, 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x8C3A: 4,
    0x1907: 3, 0x8051: 3, 0x881B: 6, 0x8815: 12,
    0x8229: 1, 0x822D: 2, 0x822E: 4, 0x822B: 2, 0x822F: 4,
    0x81A6: 3, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 5, 0x1902: 3
  };
  const state = {
    gl: null, ext: null, active: false,
    frameDraws: 0, frameNativeDraws: 0, frameTris: 0, frameSubUp: 0, frameFboBinds: 0,
    shadowRendered: false, mirrorRendered: false,
    curFbo: null, curVp: [0, 0],
    texBytes: new Map(), texHasMip: new Set(), rbBytes: new Map(), bufBytes: new Map(),
    pendingQueries: []
  };
  window.__glProf = state;

  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const gl = origGetContext.call(this, type, attrs);
    if (!gl || (type !== 'webgl2' && type !== 'webgl') || state.gl) return gl;
    state.gl = gl;
    state.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');

    let boundTex = null, boundRb = null, boundBuf = {}, lastDrawFbo = Symbol();
    const wrap = (name, fn) => { const orig = gl[name]; if (orig) gl[name] = function (...args) { return fn.call(this, orig, args); }; };

    wrap('bindTexture', (o, a) => { boundTex = a[1]; return o.apply(gl, a); });
    wrap('bindRenderbuffer', (o, a) => { boundRb = a[1]; return o.apply(gl, a); });
    wrap('bindBuffer', (o, a) => { boundBuf[a[0]] = a[1]; return o.apply(gl, a); });
    wrap('deleteTexture', (o, a) => { state.texBytes.delete(a[0]); state.texHasMip.delete(a[0]); return o.apply(gl, a); });
    wrap('deleteRenderbuffer', (o, a) => { state.rbBytes.delete(a[0]); return o.apply(gl, a); });
    wrap('deleteBuffer', (o, a) => { state.bufBytes.delete(a[0]); return o.apply(gl, a); });
    wrap('texStorage2D', (o, a) => { if (boundTex) { state.texBytes.set(boundTex, Math.round(a[3] * a[4] * (bppMap[a[2]] || 4) * (a[1] > 1 ? 1.333 : 1.0))); if (a[1] > 1) state.texHasMip.add(boundTex); else state.texHasMip.delete(boundTex); } return o.apply(gl, a); });
    wrap('texImage2D', (o, a) => {
      if (boundTex && a[1] === 0) {
        const bpp = bppMap[a[2]] || 4;
        let w = 0, h = 0;
        if (typeof a[3] === 'number') { w = a[3]; h = a[4]; } else if (a[5]?.width) { w = a[5].width; h = a[5].height; }
        if (w > 0 && h > 0) { state.texBytes.set(boundTex, w * h * bpp); state.texHasMip.delete(boundTex); }
      }
      return o.apply(gl, a);
    });
    wrap('generateMipmap', (o, a) => { if (boundTex && state.texBytes.has(boundTex) && !state.texHasMip.has(boundTex)) { state.texHasMip.add(boundTex); state.texBytes.set(boundTex, Math.round(state.texBytes.get(boundTex) * 1.333)); } return o.apply(gl, a); });
    wrap('renderbufferStorage', (o, a) => { if (boundRb) state.rbBytes.set(boundRb, a[2] * a[3] * (bppMap[a[1]] || 4)); return o.apply(gl, a); });
    wrap('renderbufferStorageMultisample', (o, a) => { if (boundRb) state.rbBytes.set(boundRb, a[3] * a[4] * Math.max(1, a[1]) * (bppMap[a[2]] || 4)); return o.apply(gl, a); });
    wrap('bufferData', (o, a) => { const b = boundBuf[a[0]]; if (b) state.bufBytes.set(b, typeof a[1] === 'number' ? a[1] : (a[1]?.byteLength || 0)); return o.apply(gl, a); });
    wrap('bindFramebuffer', (o, a) => {
      if (a[0] === 0x8D40 || a[0] === 0x8CA9) {
        state.curFbo = a[1];
        if (state.active && a[1] !== lastDrawFbo) { state.frameFboBinds++; lastDrawFbo = a[1]; }
      }
      return o.apply(gl, a);
    });
    wrap('viewport', (o, a) => { state.curVp = [a[2], a[3]]; return o.apply(gl, a); });
    wrap('texSubImage2D', (o, a) => { if (state.active) state.frameSubUp++; return o.apply(gl, a); });

    const rec = (tris, nativeEquiv = 1) => {
      if (!state.active) return;
      state.frameDraws++; state.frameNativeDraws += nativeEquiv; state.frameTris += tris;
      if (state.curFbo) {
        const [w, h] = state.curVp;
        if ((w === 2048 || w === 1536) && w === h && tris > 100) state.shadowRendered = true;
        else if ((w === 1024 || w === 768 || w === 640 || w === 512 || w === 384) && w === h && tris > 100) state.mirrorRendered = true;
      }
    };
    wrap('drawElements', (o, a) => { if (a[0] === 4) rec(a[1] / 3, 1); return o.apply(gl, a); });
    wrap('drawArrays', (o, a) => { if (a[0] === 4) rec(a[2] / 3, 1); return o.apply(gl, a); });
    wrap('drawElementsInstanced', (o, a) => { if (a[0] === 4) rec((a[1] / 3) * a[4], 1); return o.apply(gl, a); });
    wrap('drawArraysInstanced', (o, a) => { if (a[0] === 4) rec((a[2] / 3) * a[3], 1); return o.apply(gl, a); });
    return gl;
  };

  window.__glProfHelpers = {
    getVramMB: () => {
      let t = 0, r = 0, b = 0;
      for (const v of state.texBytes.values()) t += v;
      for (const v of state.rbBytes.values()) r += v;
      for (const v of state.bufBytes.values()) b += v;
      return { texMB: +(t / 1048576).toFixed(1), rbMB: +(r / 1048576).toFixed(1), bufMB: +(b / 1048576).toFixed(1), totalMB: +((t + r + b) / 1048576).toFixed(1) };
    },
    beginFrame: () => {
      state.active = true; state.frameDraws = 0; state.frameNativeDraws = 0; state.frameTris = 0; state.frameSubUp = 0; state.frameFboBinds = 0; state.shadowRendered = false; state.mirrorRendered = false;
      if (state.ext && state.gl) { const q = state.gl.createQuery(); state.gl.beginQuery(state.ext.TIME_ELAPSED_EXT, q); return q; }
      return null;
    },
    endFrame: (q) => {
      state.active = false;
      if (q && state.ext && state.gl) { state.gl.endQuery(state.ext.TIME_ELAPSED_EXT); state.pendingQueries.push(q); }
      return { draws: state.frameDraws, nativeDraws: state.frameNativeDraws, fboBinds: state.frameFboBinds, tris: Math.round(state.frameTris), subUp: state.frameSubUp, shadow: state.shadowRendered, mirror: state.mirrorRendered };
    },
    flushQueries: async () => {
      if (!state.ext || !state.gl) return [];
      const gl = state.gl; gl.finish(); const out = [];
      for (let attempt = 0; attempt < 40 && state.pendingQueries.length > 0; attempt++) {
        const next = [];
        for (const q of state.pendingQueries) {
          if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { out.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
          else next.push(q);
        }
        state.pendingQueries = next;
        if (next.length > 0) await new Promise((r) => setTimeout(r, 4));
      }
      for (const q of state.pendingQueries) gl.deleteQuery(q);
      state.pendingQueries = [];
      return out;
    }
  };
};

const avg = (a) => (a.length ? +(a.reduce((s, v) => s + v, 0) / a.length).toFixed(2) : 0);
const p95 = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(s.length * 0.95))].toFixed(2); };

const prevData = JSON.parse(fs.readFileSync(path.join(PREV_DIR, 'benchmark_c69_5way.json'), 'utf8'));
const allResults = {
  mobile: { c66_default: prevData.mobile.c66_default, c66_p1: prevData.mobile.c66_p1, c67_default: prevData.mobile.c67_default },
  retina: { c66_default: prevData.retina.c66_default, c66_p1: prevData.retina.c66_p1, c67_default: prevData.retina.c67_default }
};

const browser = await chromium.launch({
  executablePath: CHROME_PATH, headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-webgl']
});

try {
  for (const dev of DEVICES) {
    for (const target of TARGETS) {
      const { server, url } = await serveStatic(target.dir);
      const capDir = path.join(OUT_DIR, dev.id, target.id);
      fs.mkdirSync(capDir, { recursive: true });
      const ctx = await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: dev.dpr });
      await ctx.addInitScript(GL_HOOK_SCRIPT);
      const page = await ctx.newPage();
      const consoleErrors = [];
      page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
      page.on('pageerror', (e) => consoleErrors.push(e.message));

      console.log(`\n>>> Benchmarking ${dev.id} | ${target.id}`);
      const tGoto = Date.now();
      await page.goto(`${url}/${target.query}${dev.mobileQuery}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForFunction(() => window.__silverPalace?.ready === true, { timeout: 90000 });
      const wallBootMs = Date.now() - tGoto;
      const bootInfo = await page.evaluate(() => {
        clearInterval(window.__bootHeapTimer);
        const ov = document.getElementById('loading-overlay');
        if (ov) { ov.style.transition = 'none'; ov.style.opacity = '0'; ov.style.display = 'none'; }
        return { bootPeakHeapMB: +window.__bootPeakHeapMB.toFixed(1), bootTimings: window.__silverPalace.bootTimings };
      });

      await page.evaluate(async () => {
        const sp = window.__silverPalace;
        sp.setLoopPaused(true); sp.setView('arcade');
        for (let i = 0; i < 24; i++) sp.stepBenchmarkFrame(0.016);
        await window.__glProfHelpers.flushQueries();
      });

      for (const v of VIEWS) {
        await page.evaluate((viewId) => {
          const sp = window.__silverPalace; sp.setView(viewId);
          for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
        }, v);
        await page.screenshot({ path: path.join(capDir, `${v}.png`) });
      }
      await page.evaluate(() => {
        const sp = window.__silverPalace; sp.setPose([-7.2, 6.2, 134.5], [-4.2, 9.2, 128.0], true);
        for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
      });
      await page.screenshot({ path: path.join(capDir, 'eave_closeup.png') });
      for (const [label, tVal] of [['tour_mid', 0.35], ['tour_north', 0.72]]) {
        await page.evaluate((t) => {
          const sp = window.__silverPalace; sp.setTourAt(t, 12.0);
          for (let i = 0; i < 4; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
        }, tVal);
        await page.screenshot({ path: path.join(capDir, `${label}.png`) });
      }
      await page.evaluate(() => {
        const sp = window.__silverPalace; sp.setView('hero_pavilion');
        for (let i = 0; i < 12; i++) sp.stepBenchmarkFrame(0.016, { forwardDist: 0.22, yawDelta: 0.008, forceAllMirrors: i === 0 });
      });
      await page.screenshot({ path: path.join(capDir, 'dyn_walk_hero_f12.png') });
      await page.evaluate(() => {
        const sp = window.__silverPalace; sp.setView('mirror_cloister');
        for (let i = 0; i < 10; i++) sp.stepBenchmarkFrame(0.016, { forwardDist: 0.16, yawDelta: -0.014, forceAllMirrors: i === 0 });
      });
      await page.screenshot({ path: path.join(capDir, 'dyn_strafe_mirror_f10.png') });
      await page.evaluate(() => {
        const sp = window.__silverPalace; sp.setView('sky_bridge');
        for (let i = 0; i < 12; i++) sp.stepBenchmarkFrame(0.016, { forwardDist: 0.20, yawDelta: 0.010, forceAllMirrors: i === 0 });
      });
      await page.screenshot({ path: path.join(capDir, 'dyn_walk_bridge_f12.png') });

      const metrics = await page.evaluate(async (views) => {
        const sp = window.__silverPalace; const gp = window.__glProfHelpers;
        sp.setLoopPaused(true);
        const viewStats = {};
        for (const v of views) {
          sp.setView(v);
          for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016);
          await gp.flushQueries();
          const idleRecs = [];
          for (let i = 0; i < 6; i++) { const q = gp.beginFrame(); sp.stepBenchmarkFrame(0.016); idleRecs.push(gp.endFrame(q)); }
          const idleGpu = await gp.flushQueries();
          const mainInfo = sp.getRenderInfo();
          const turnRecs = [];
          for (let i = 0; i < 10; i++) { const q = gp.beginFrame(); sp.stepBenchmarkFrame(0.016, { yawDelta: 0.015 }); turnRecs.push(gp.endFrame(q)); }
          const turnGpu = await gp.flushQueries();
          sp.setView(v);
          for (let i = 0; i < 3; i++) sp.stepBenchmarkFrame(0.016);
          await gp.flushQueries();
          const walkRecs = [];
          const sheenAges = [];
          const r0Ages = [];
          for (let i = 0; i < 16; i++) {
            const q = gp.beginFrame();
            sp.stepBenchmarkFrame(0.016, { forwardDist: 0.14 });
            walkRecs.push(gp.endFrame(q));
            const mt = sp.getMirrorTelemetry();
            if (mt.sheenAge !== null && mt.sheenAge !== undefined) sheenAges.push(mt.sheenAge);
            if (mt.rank0Age !== null && mt.rank0Age !== undefined) r0Ages.push(mt.rank0Age);
          }
          const walkGpu = await gp.flushQueries();
          viewStats[v] = { mainCalls: mainInfo.calls, mainTris: mainInfo.triangles, idleRecs, idleGpu, turnRecs, turnGpu, walkRecs, walkGpu, sheenAges, r0Ages };
        }
        return {
          version: sp.version, perfProfile: sp.perfProfile, abFlags: sp.abFlags, postSizes: sp.getPostSizes(), shaderStats: sp.getShaderStats(),
          vram: gp.getVramMB(), jsHeapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, viewStats
        };
      }, VIEWS);

      const tourMetrics = await page.evaluate(async () => {
        const sp = window.__silverPalace; const gp = window.__glProfHelpers;
        sp.setTourAt(0.05, null);
        const btn = document.getElementById('btn-tour');
        if (btn && !sp.getControlState().tourActive) btn.click();
        sp.setLoopPaused(false);
        for (let i = 0; i < 10; i++) await new Promise((r) => requestAnimationFrame(r));
        await gp.flushQueries();
        const recs = [];
        for (let i = 0; i < 60; i++) { const q = gp.beginFrame(); await new Promise((r) => requestAnimationFrame(r)); recs.push(gp.endFrame(q)); }
        await gp.flushQueries();
        if (btn && sp.getControlState().tourActive) btn.click();
        sp.setLoopPaused(true);
        return { recs, vramAfterTour: gp.getVramMB(), shaderStatsAfter: sp.getShaderStats() };
      });

      const summarize = (recs, gpus = []) => ({
        avgDraws: avg(recs.map((r) => r.draws)), avgNativeDraws: avg(recs.map((r) => r.nativeDraws)),
        avgFboBinds: avg(recs.map((r) => r.fboBinds)),
        avgTrisM: +(avg(recs.map((r) => r.tris)) / 1e6).toFixed(2), peakTrisM: +(Math.max(...recs.map((r) => r.tris)) / 1e6).toFixed(2),
        avgSubUp: avg(recs.map((r) => r.subUp)), mirrorFrames: recs.filter((r) => r.mirror).length,
        shadowFrames: recs.filter((r) => r.shadow).length,
        collisions: recs.filter((r) => r.shadow && r.mirror).length, avgGpuMs: avg(gpus), p95GpuMs: p95(gpus)
      });

      const summaryViews = {};
      for (const v of VIEWS) {
        const vs = metrics.viewStats[v];
        summaryViews[v] = { mainCalls: vs.mainCalls, mainTrisM: +(vs.mainTris / 1e6).toFixed(2), idle: summarize(vs.idleRecs, vs.idleGpu), turn: summarize(vs.turnRecs, vs.turnGpu), walk: summarize(vs.walkRecs, vs.walkGpu), sheenAges: vs.sheenAges, r0Ages: vs.r0Ages };
      }
      const tourSummary = summarize(tourMetrics.recs);
      const avgIdleGpu = avg(VIEWS.map((v) => summaryViews[v].idle.avgGpuMs));
      const avgTurnGpu = avg(VIEWS.map((v) => summaryViews[v].turn.avgGpuMs));
      const avgWalkGpu = avg(VIEWS.map((v) => summaryViews[v].walk.avgGpuMs));
      const maxWalkP95 = +Math.max(...VIEWS.map((v) => summaryViews[v].walk.p95GpuMs)).toFixed(2);
      const avgWalkTrisM = +(avg(VIEWS.map((v) => summaryViews[v].walk.avgTrisM))).toFixed(2);
      const avgWalkNativeDraws = avg(VIEWS.map((v) => summaryViews[v].walk.avgNativeDraws));
      const avgWalkFboBinds = avg(VIEWS.map((v) => summaryViews[v].walk.avgFboBinds));

      allResults[dev.id][target.id] = {
        version: metrics.version, perfProfile: metrics.perfProfile, abFlags: metrics.abFlags, postSizes: metrics.postSizes,
        shaderStats: tourMetrics.shaderStatsAfter || metrics.shaderStats,
        vram: tourMetrics.vramAfterTour || metrics.vram,
        wallBootMs, bootTimings: bootInfo.bootTimings, bootPeakHeapMB: bootInfo.bootPeakHeapMB, jsHeapMB: metrics.jsHeapMB, consoleErrors,
        aggregate: { avgIdleGpu, avgTurnGpu, avgWalkGpu, maxWalkP95, avgWalkTrisM, avgWalkNativeDraws, avgWalkFboBinds },
        tour: tourSummary, views: summaryViews
      };

      const vr = allResults[dev.id][target.id].vram;
      const aSheen = summaryViews.arcade.sheenAges;
      const aR0 = summaryViews.arcade.r0Ages;
      console.log(
        `  [${dev.id} ${target.id}] boot=${wallBootMs}ms(js=${bootInfo.bootTimings?.totalBootMs}ms) VRAM=${vr.totalMB}MB(tex=${vr.texMB} rb=${vr.rbMB} buf=${vr.bufMB}) prog=${allResults[dev.id][target.id].shaderStats?.programs} bootPeak=${bootInfo.bootPeakHeapMB}MB heap=${metrics.jsHeapMB}MB ` +
        `| Walk GPU=${avgWalkGpu}ms(maxP95 ${maxWalkP95}ms) tris=${avgWalkTrisM}M draws=${avgWalkNativeDraws} fbos=${avgWalkFboBinds} ` +
        `| arcade sheenMax=${aSheen.length ? Math.max(...aSheen) : 'n/a'} r0Max=${aR0.length ? Math.max(...aR0) : 'n/a'} ` +
        `| Tour avg=${tourSummary.avgTrisM}M peak=${tourSummary.peakTrisM}M draws=${tourSummary.avgNativeDraws} mir=${tourSummary.mirrorFrames}/60 shd=${tourSummary.shadowFrames}/60 col=${tourSummary.collisions} | errs=${consoleErrors.length}`
      );

      await ctx.close();
      server.close();
    }
  }
} finally {
  await browser.close();
}

fs.writeFileSync(path.join(OUT_DIR, 'benchmark_c93_compare.json'), JSON.stringify(allResults, null, 2));
console.log(`\nSaved c93 benchmark results to ${path.join(OUT_DIR, 'benchmark_c93_compare.json')}`);
