import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT_DIR = path.join(ROOT, '_captures', 'c68_3way');
fs.mkdirSync(OUT_DIR, { recursive: true });

const TARGETS = [
  { id: 'c66_default', dir: path.join(ROOT, '_baselines', 'c66_dist'), query: '?ui=0', captureOnly: false },
  { id: 'c66_p1', dir: path.join(ROOT, '_baselines', 'c66_dist'), query: '?ui=0&perf=p1', captureOnly: false },
  { id: 'c67_default', dir: path.join(ROOT, '_baselines', 'c67_dist'), query: '?ui=0', captureOnly: false },
  { id: 'c68_default', dir: path.join(ROOT, 'dist'), query: '?ui=0', captureOnly: false }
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
  const bppMap = {
    0x1908: 4, 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, // RGBA8, SRGB8_ALPHA8, RGBA16F, RGBA32F
    0x1907: 3, 0x8051: 3, 0x881B: 6, 0x8815: 12,            // RGB8, RGB16F, RGB32F
    0x8229: 1, 0x822D: 2, 0x822E: 4, 0x822B: 2, 0x822F: 4,  // R8, R16F, R32F, RG8, RG16F
    0x81A6: 3, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 5, 0x1902: 3   // DEPTH24, DEPTH32F, DEPTH24_STENCIL8
  };
  const state = {
    gl: null, ext: null,
    active: false,
    frameDraws: 0, frameTris: 0, frameSubUp: 0,
    shadowRendered: false, mirrorRendered: false,
    curFbo: null, curVp: [0, 0],
    texBytes: new Map(), rbBytes: new Map(), bufBytes: new Map(),
    pendingQueries: [], completedGpuMs: []
  };
  window.__glProf = state;

  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const gl = origGetContext.call(this, type, attrs);
    if (!gl || (type !== 'webgl2' && type !== 'webgl') || state.gl) return gl;
    state.gl = gl;
    state.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');

    let boundTex = null, boundRb = null, boundBuf = {};
    const wrap = (name, fn) => {
      const orig = gl[name];
      if (!orig) return;
      gl[name] = function (...args) {
        return fn.call(this, orig, args);
      };
    };

    wrap('bindTexture', function (orig, args) { boundTex = args[1]; return orig.apply(this, args); });
    wrap('bindRenderbuffer', function (orig, args) { boundRb = args[1]; return orig.apply(this, args); });
    wrap('bindBuffer', function (orig, args) { boundBuf[args[0]] = args[1]; return orig.apply(this, args); });
    wrap('deleteTexture', function (orig, args) { state.texBytes.delete(args[0]); return orig.apply(this, args); });
    wrap('deleteRenderbuffer', function (orig, args) { state.rbBytes.delete(args[0]); return orig.apply(this, args); });
    wrap('deleteBuffer', function (orig, args) { state.bufBytes.delete(args[0]); return orig.apply(this, args); });

    wrap('texStorage2D', function (orig, args) {
      if (boundTex) {
        const [, levels, fmt, w, h] = args;
        const bpp = bppMap[fmt] || 4;
        const mult = levels > 1 ? 1.333 : 1.0;
        state.texBytes.set(boundTex, Math.round(w * h * bpp * mult));
      }
      return orig.apply(this, args);
    });
    wrap('texImage2D', function (orig, args) {
      if (boundTex && args[1] === 0) {
        const fmt = args[2];
        const bpp = bppMap[fmt] || 4;
        let w = 0, h = 0;
        if (typeof args[3] === 'number') { w = args[3]; h = args[4]; }
        else if (args[5] && args[5].width) { w = args[5].width; h = args[5].height; }
        if (w > 0 && h > 0) state.texBytes.set(boundTex, w * h * bpp);
      }
      return orig.apply(this, args);
    });
    wrap('generateMipmap', function (orig, args) {
      if (boundTex && state.texBytes.has(boundTex)) {
        state.texBytes.set(boundTex, Math.round(state.texBytes.get(boundTex) * 1.333));
      }
      return orig.apply(this, args);
    });
    wrap('renderbufferStorage', function (orig, args) {
      if (boundRb) state.rbBytes.set(boundRb, args[2] * args[3] * (bppMap[args[1]] || 4));
      return orig.apply(this, args);
    });
    wrap('renderbufferStorageMultisample', function (orig, args) {
      if (boundRb) state.rbBytes.set(boundRb, args[3] * args[4] * Math.max(1, args[1]) * (bppMap[args[2]] || 4));
      return orig.apply(this, args);
    });
    wrap('bufferData', function (orig, args) {
      const b = boundBuf[args[0]];
      if (b) {
        const sz = typeof args[1] === 'number' ? args[1] : (args[1]?.byteLength || 0);
        state.bufBytes.set(b, sz);
      }
      return orig.apply(this, args);
    });

    wrap('bindFramebuffer', function (orig, args) { state.curFbo = args[1]; return orig.apply(this, args); });
    wrap('viewport', function (orig, args) { state.curVp = [args[2], args[3]]; return orig.apply(this, args); });
    wrap('texSubImage2D', function (orig, args) {
      if (state.active) state.frameSubUp++;
      return orig.apply(this, args);
    });

    const recordDraw = (tris) => {
      if (!state.active) return;
      state.frameDraws++;
      state.frameTris += tris;
      if (state.curFbo) {
        const [w, h] = state.curVp;
        if (w === 2048 && h === 2048 && tris > 100) state.shadowRendered = true;
        else if ((w === 1024 || w === 768 || w === 640 || w === 512 || w === 384) && w === h && tris > 100) state.mirrorRendered = true;
      }
    };
    wrap('drawElements', function (orig, args) {
      if (args[0] === 4) recordDraw(args[1] / 3);
      return orig.apply(this, args);
    });
    wrap('drawArrays', function (orig, args) {
      if (args[0] === 4) recordDraw(args[2] / 3);
      return orig.apply(this, args);
    });
    wrap('drawElementsInstanced', function (orig, args) {
      if (args[0] === 4) recordDraw((args[1] / 3) * args[4]);
      return orig.apply(this, args);
    });
    wrap('drawArraysInstanced', function (orig, args) {
      if (args[0] === 4) recordDraw((args[2] / 3) * args[3]);
      return orig.apply(this, args);
    });

    const origGetExt = gl.getExtension.bind(gl);
    gl.getExtension = function (name) {
      const e = origGetExt(name);
      if (name === 'WEBGL_multi_draw' && e && !e.__wrapped) {
        e.__wrapped = true;
        const origMDE = e.multiDrawElementsWEBGL.bind(e);
        e.multiDrawElementsWEBGL = function (mode, countsList, countsOffset, type, offsetsList, offsetsOffset, drawcount) {
          if (state.active && mode === 4) {
            let sum = 0;
            for (let i = 0; i < drawcount; i++) sum += countsList[countsOffset + i];
            recordDraw(sum / 3);
          }
          return origMDE(mode, countsList, countsOffset, type, offsetsList, offsetsOffset, drawcount);
        };
      }
      return e;
    };
    return gl;
  };

  window.__glProfHelpers = {
    getVramMB: () => {
      let t = 0, r = 0, b = 0;
      for (const v of state.texBytes.values()) t += v;
      for (const v of state.rbBytes.values()) r += v;
      for (const v of state.bufBytes.values()) b += v;
      return {
        texMB: +(t / 1048576).toFixed(1),
        rbMB: +(r / 1048576).toFixed(1),
        bufMB: +(b / 1048576).toFixed(1),
        totalMB: +((t + r + b) / 1048576).toFixed(1)
      };
    },
    beginFrame: () => {
      state.active = true;
      state.frameDraws = 0;
      state.frameTris = 0;
      state.frameSubUp = 0;
      state.shadowRendered = false;
      state.mirrorRendered = false;
      if (state.ext && state.gl) {
        const q = state.gl.createQuery();
        state.gl.beginQuery(state.ext.TIME_ELAPSED_EXT, q);
        return q;
      }
      return null;
    },
    endFrame: (q) => {
      state.active = false;
      if (q && state.ext && state.gl) {
        state.gl.endQuery(state.ext.TIME_ELAPSED_EXT);
        state.pendingQueries.push(q);
      }
      return {
        draws: state.frameDraws,
        tris: Math.round(state.frameTris),
        subUp: state.frameSubUp,
        shadow: state.shadowRendered,
        mirror: state.mirrorRendered
      };
    },
    flushQueries: async () => {
      if (!state.ext || !state.gl) return [];
      const gl = state.gl;
      gl.finish();
      const out = [];
      for (let attempt = 0; attempt < 40 && state.pendingQueries.length > 0; attempt++) {
        const next = [];
        for (const q of state.pendingQueries) {
          if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
            const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
            out.push(ns / 1e6);
            gl.deleteQuery(q);
          } else {
            next.push(q);
          }
        }
        state.pendingQueries = next;
        if (next.length > 0) await new Promise((r) => setTimeout(r, 5));
      }
      for (const q of state.pendingQueries) gl.deleteQuery(q);
      state.pendingQueries = [];
      return out;
    }
  };
};

const avg = (a) => (a.length ? +(a.reduce((s, v) => s + v, 0) / a.length).toFixed(2) : 0);
const p95 = (a) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return +s[Math.min(s.length - 1, Math.floor(s.length * 0.95))].toFixed(2);
};

const browser = await chromium.launch({
  executablePath: CHROME_PATH,
  headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-webgl']
});

const allResults = {};

try {
  for (const dev of DEVICES) {
    allResults[dev.id] = {};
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

      const fullUrl = `${url}/${target.query}${dev.mobileQuery}`;
      console.log(`\n>>> Benchmarking ${dev.id} | ${target.id} (${fullUrl})`);
      await page.goto(fullUrl, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForFunction(() => window.__silverPalace?.ready === true, { timeout: 90000 });
      // Ensure loading overlay CSS fade-out (0.6s) is 100% finished before deterministic screenshot capture
      await page.evaluate(() => {
        const ov = document.getElementById('loading-overlay');
        if (ov) { ov.style.transition = 'none'; ov.style.opacity = '0'; ov.style.display = 'none'; }
      });

      // Warm up GPU clocks & settle initial TAA/shaders
      await page.evaluate(async () => {
        const sp = window.__silverPalace;
        sp.setLoopPaused(true);
        sp.setView('arcade');
        for (let i = 0; i < 24; i++) sp.stepBenchmarkFrame(0.016);
        await window.__glProfHelpers.flushQueries();
      });

      // 1. Capture deterministic screenshots across 7 preset views + eave_closeup + 2 tour poses
      for (const v of VIEWS) {
        await page.evaluate((viewId) => {
          const sp = window.__silverPalace;
          sp.setView(viewId);
          for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
        }, v);
        await page.screenshot({ path: path.join(capDir, `${v}.png`) });
      }
      await page.evaluate(() => {
        const sp = window.__silverPalace;
        sp.setPose([-7.2, 6.2, 134.5], [-4.2, 9.2, 128.0], true);
        for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
      });
      await page.screenshot({ path: path.join(capDir, 'eave_closeup.png') });

      for (const [label, tVal] of [['tour_mid', 0.35], ['tour_north', 0.72]]) {
        await page.evaluate((t) => {
          const sp = window.__silverPalace;
          sp.setTourAt(t, 12.0);
          for (let i = 0; i < 4; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
        }, tVal);
        await page.screenshot({ path: path.join(capDir, `${label}.png`) });
      }

      // 2. Measure 7 Views (Idle / Head-Turn / Walk) + 48-Frame Continuous Moving Tour
      const metrics = await page.evaluate(async (views) => {
        const sp = window.__silverPalace;
        const gp = window.__glProfHelpers;
        sp.setLoopPaused(true);

        const viewStats = {};
        for (const v of views) {
          sp.setView(v);
          for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016);
          await gp.flushQueries();

          // Idle (6 frames)
          const idleRecs = [];
          for (let i = 0; i < 6; i++) {
            const q = gp.beginFrame();
            sp.stepBenchmarkFrame(0.016);
            idleRecs.push(gp.endFrame(q));
          }
          const idleGpu = await gp.flushQueries();
          const mainInfo = sp.getRenderInfo();

          // Head-Turn (10 frames)
          const turnRecs = [];
          for (let i = 0; i < 10; i++) {
            const q = gp.beginFrame();
            sp.stepBenchmarkFrame(0.016, { yawDelta: 0.015 });
            turnRecs.push(gp.endFrame(q));
          }
          const turnGpu = await gp.flushQueries();

          // Walk (14 frames)
          sp.setView(v);
          for (let i = 0; i < 3; i++) sp.stepBenchmarkFrame(0.016);
          await gp.flushQueries();
          const walkRecs = [];
          for (let i = 0; i < 14; i++) {
            const q = gp.beginFrame();
            sp.stepBenchmarkFrame(0.016, { forwardDist: 0.28 });
            walkRecs.push(gp.endFrame(q));
          }
          const walkGpu = await gp.flushQueries();

          viewStats[v] = {
            mainCalls: mainInfo.calls,
            mainTris: mainInfo.triangles,
            idleRecs, idleGpu,
            turnRecs, turnGpu,
            walkRecs, walkGpu
          };
        }

        // 48-Frame Continuous Moving Tour (t = 0.05 -> 0.94, exact real-world tour without forceAllMirrors after frame 0!)
        sp.setTourAt(0.05, 0.0);
        for (let i = 0; i < 4; i++) sp.stepBenchmarkFrame(0.016);
        await gp.flushQueries();
        const tourRecs = [];
        const tourCpu = [];
        for (let i = 0; i < 48; i++) {
          const t = 0.05 + (i / 47) * 0.89;
          // Use setTourAt? Wait: setTourAt calls renderFrame(0.016, true) which forces ALL mirrors!
          // Let's advance tour cleanly via controller? Look: setTourAt forces all mirrors; to test REAL continuous tour
          // across all 3 versions (c66, c67, c68), let's click #btn-tour and call stepBenchmarkFrame!
          // Wait: stepBenchmarkFrame doesn't step controller.update(dt), rAF does! Let's measure real rAF tour frames!
          break;
        }
        return {
          version: sp.version || 'c66',
          perfProfile: sp.perfProfile || 'unknown',
          postSizes: sp.getPostSizes ? sp.getPostSizes() : null,
          shaderStats: sp.getShaderStats ? sp.getShaderStats() : null,
          vram: gp.getVramMB(),
          jsHeapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
          viewStats
        };
      }, VIEWS);

      // 3. REAL Continuous Moving Tour (exact same method as Mac M3 Max: click btn-tour, run 60 live rAF frames!)
      const tourMetrics = await page.evaluate(async () => {
        const sp = window.__silverPalace;
        const gp = window.__glProfHelpers;
        sp.setTourAt(0.05, null);
        // Unpause loop & start real auto-tour!
        const btn = document.getElementById('btn-tour');
        if (btn && !sp.getControlState().tourActive) btn.click();
        sp.setLoopPaused(false);

        // Warmup 10 rAF frames
        for (let i = 0; i < 10; i++) await new Promise((r) => requestAnimationFrame(r));
        await gp.flushQueries();

        const recs = [];
        const frameWallMs = [];
        let lastT = performance.now();
        // Hook requestAnimationFrame cleanly for 55 continuous tour frames
        for (let i = 0; i < 55; i++) {
          const q = gp.beginFrame();
          await new Promise((r) => requestAnimationFrame(r));
          const now = performance.now();
          frameWallMs.push(now - lastT);
          lastT = now;
          recs.push(gp.endFrame(q));
        }
        const gpuMs = await gp.flushQueries();
        if (btn && sp.getControlState().tourActive) btn.click();
        sp.setLoopPaused(true);
        return { recs, gpuMs, frameWallMs, vramAfterTour: gp.getVramMB(), shaderStatsAfter: sp.getShaderStats ? sp.getShaderStats() : null };
      });

      const summarizeRecs = (recs, gpus) => ({
        avgDraws: avg(recs.map((r) => r.draws)),
        avgTrisM: +(avg(recs.map((r) => r.tris)) / 1e6).toFixed(2),
        peakTrisM: +(Math.max(...recs.map((r) => r.tris)) / 1e6).toFixed(2),
        avgSubUp: avg(recs.map((r) => r.subUp)),
        collisions: recs.filter((r) => r.shadow && r.mirror).length,
        avgGpuMs: avg(gpus),
        p95GpuMs: p95(gpus)
      });

      const summaryViews = {};
      for (const v of VIEWS) {
        const vs = metrics.viewStats[v];
        summaryViews[v] = {
          mainCalls: vs.mainCalls,
          mainTrisM: +(vs.mainTris / 1e6).toFixed(2),
          idle: summarizeRecs(vs.idleRecs, vs.idleGpu),
          turn: summarizeRecs(vs.turnRecs, vs.turnGpu),
          walk: summarizeRecs(vs.walkRecs, vs.walkGpu)
        };
      }
      const tourSummary = {
        ...summarizeRecs(tourMetrics.recs, tourMetrics.gpuMs),
        avgWallMs: avg(tourMetrics.frameWallMs),
        p95WallMs: p95(tourMetrics.frameWallMs)
      };

      const avgMainTrisM = +(avg(VIEWS.map((v) => summaryViews[v].mainTrisM))).toFixed(2);
      const avgMainCalls = avg(VIEWS.map((v) => summaryViews[v].mainCalls));
      const avgWalkTrisM = +(avg(VIEWS.map((v) => summaryViews[v].walk.avgTrisM))).toFixed(2);
      const avgWalkDraws = avg(VIEWS.map((v) => summaryViews[v].walk.avgDraws));
      const avgWalkSubUp = avg(VIEWS.map((v) => summaryViews[v].walk.avgSubUp));

      allResults[dev.id][target.id] = {
        version: metrics.version,
        perfProfile: metrics.perfProfile,
        postSizes: metrics.postSizes,
        shaderStats: tourMetrics.shaderStatsAfter || metrics.shaderStats,
        vram: tourMetrics.vramAfterTour || metrics.vram,
        jsHeapMB: metrics.jsHeapMB,
        consoleErrors,
        aggregate: { avgMainTrisM, avgMainCalls, avgWalkTrisM, avgWalkDraws, avgWalkSubUp },
        tour: tourSummary,
        views: summaryViews
      };

      console.log(
        `  [${dev.id} ${target.id}] VRAM=${allResults[dev.id][target.id].vram.totalMB}MB tex=${allResults[dev.id][target.id].shaderStats?.textures} ` +
        `| Main avg=${avgMainTrisM}M(${avgMainCalls}dc) | Walk avg=${avgWalkTrisM}M(${avgWalkDraws}dc, subUp=${avgWalkSubUp}) ` +
        `| Tour avg=${tourSummary.avgTrisM}M peak=${tourSummary.peakTrisM}M draws=${tourSummary.avgDraws} subUp=${tourSummary.avgSubUp} col=${tourSummary.collisions} GPU=${tourSummary.avgGpuMs}ms(p95 ${tourSummary.p95GpuMs}ms) | errs=${consoleErrors.length}`
      );

      await ctx.close();
      server.close();
    }
  }
} finally {
  await browser.close();
}

const outJson = path.join(OUT_DIR, 'benchmark_c68_3way.json');
fs.writeFileSync(outJson, JSON.stringify(allResults, null, 2));
console.log(`\nSaved full 3-way benchmark JSON to: ${outJson}`);
