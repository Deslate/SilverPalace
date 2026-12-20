import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';
import http from 'http';
import fs from 'fs';
import path from 'path';

const ROOT = 'D:/Projects/SilverPalace_Celestial_c67_20261220';
const OUT_DIR = path.join(ROOT, 'captures', 'c67_benchmark');
fs.mkdirSync(OUT_DIR, { recursive: true });

const BUILDS = {
  c66: path.join(ROOT, '_baselines', 'c66_dist'),
  c67: path.join(ROOT, 'dist')
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json'
};

function startStaticServer(dir, port) {
  const srv = http.createServer((req, res) => {
    const u = (req.url || '/').split('?')[0];
    const fp = path.join(dir, u === '/' ? 'index.html' : u);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(fp);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise((resolve) => srv.listen(port, '127.0.0.1', () => resolve(srv)));
}

const HOOK_SCRIPT = `
(() => {
  const origGetContext = HTMLCanvasElement.prototype.getContext;
  const stats = {
    buffers: new Map(),
    rbs: new Map(),
    texs: new Map(),
    frameDraws: 0,
    frameTris: 0,
    frameFbo: 0,
    gl: null,
    tq: null
  };
  const bppOf = (ifmt) => {
    switch (ifmt) {
      case 0x881A: return 8;
      case 0x8814: return 16;
      case 0x8058: case 0x8C43: case 0x1908: return 4;
      case 0x8229: case 0x822D: return 1;
      case 0x822E: return 4;
      case 0x822B: return 2;
      case 0x822F: return 4;
      case 0x81A6: case 0x88F0: case 0x8CAC: return 4;
      case 0x81A5: return 2;
      case 0x8CAD: return 5;
      default: return 4;
    }
  };
  HTMLCanvasElement.prototype.getContext = function(type, opts) {
    const gl = origGetContext.call(this, type, opts);
    if (!gl || (type !== 'webgl2' && type !== 'webgl')) return gl;
    if (gl.__hooked) return gl;
    gl.__hooked = true;
    stats.gl = gl;
    stats.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');

    let curBufs = {};
    const origBindBuf = gl.bindBuffer.bind(gl);
    const origDelBuf = gl.deleteBuffer.bind(gl);
    const origBufData = gl.bufferData.bind(gl);
    gl.bindBuffer = (t, b) => { curBufs[t] = b; return origBindBuf(t, b); };
    gl.deleteBuffer = (b) => { stats.buffers.delete(b); return origDelBuf(b); };
    gl.bufferData = (t, data, u, ...rest) => {
      const b = curBufs[t];
      if (b) stats.buffers.set(b, typeof data === 'number' ? data : (data?.byteLength || 0));
      return origBufData(t, data, u, ...rest);
    };

    let curRb = null;
    const origBindRb = gl.bindRenderbuffer.bind(gl);
    const origDelRb = gl.deleteRenderbuffer.bind(gl);
    const origRbStore = gl.renderbufferStorage.bind(gl);
    const origRbStoreMS = gl.renderbufferStorageMultisample?.bind(gl);
    gl.bindRenderbuffer = (t, rb) => { curRb = rb; return origBindRb(t, rb); };
    gl.deleteRenderbuffer = (rb) => { stats.rbs.delete(rb); return origDelRb(rb); };
    gl.renderbufferStorage = (t, ifmt, w, h) => {
      if (curRb) stats.rbs.set(curRb, w * h * bppOf(ifmt));
      return origRbStore(t, ifmt, w, h);
    };
    if (origRbStoreMS) {
      gl.renderbufferStorageMultisample = (t, samples, ifmt, w, h) => {
        if (curRb) stats.rbs.set(curRb, w * h * Math.max(1, samples) * bppOf(ifmt));
        return origRbStoreMS(t, samples, ifmt, w, h);
      };
    }

    let curTex = {};
    const origBindTex = gl.bindTexture.bind(gl);
    const origDelTex = gl.deleteTexture.bind(gl);
    const origTexImg2D = gl.texImage2D.bind(gl);
    const origTexStore2D = gl.texStorage2D?.bind(gl);
    const origTexImg3D = gl.texImage3D?.bind(gl);
    const origTexStore3D = gl.texStorage3D?.bind(gl);
    const origGenMip = gl.generateMipmap.bind(gl);
    gl.bindTexture = (t, tex) => { curTex[t] = tex; return origBindTex(t, tex); };
    gl.deleteTexture = (tex) => { stats.texs.delete(tex); return origDelTex(tex); };
    gl.texImage2D = (...args) => {
      const tex = curTex[args[0]];
      if (tex && args.length >= 6 && typeof args[3] === 'number' && typeof args[4] === 'number' && args[1] === 0) {
        stats.texs.set(tex, { bytes: args[3] * args[4] * bppOf(args[2]), mips: false });
      }
      return origTexImg2D(...args);
    };
    if (origTexStore2D) {
      gl.texStorage2D = (t, levels, ifmt, w, h) => {
        const tex = curTex[t];
        if (tex) stats.texs.set(tex, { bytes: Math.round(w * h * bppOf(ifmt) * (levels > 1 ? 1.333 : 1)), mips: levels > 1 });
        return origTexStore2D(t, levels, ifmt, w, h);
      };
    }
    if (origTexImg3D) {
      gl.texImage3D = (t, level, ifmt, w, h, d, ...rest) => {
        const tex = curTex[t];
        if (tex && level === 0) stats.texs.set(tex, { bytes: w * h * d * bppOf(ifmt), mips: false });
        return origTexImg3D(t, level, ifmt, w, h, d, ...rest);
      };
    }
    if (origTexStore3D) {
      gl.texStorage3D = (t, levels, ifmt, w, h, d) => {
        const tex = curTex[t];
        if (tex) stats.texs.set(tex, { bytes: Math.round(w * h * d * bppOf(ifmt) * (levels > 1 ? 1.333 : 1)), mips: levels > 1 });
        return origTexStore3D(t, levels, ifmt, w, h, d);
      };
    }
    gl.generateMipmap = (t) => {
      const tex = curTex[t];
      const e = tex && stats.texs.get(tex);
      if (e && !e.mips) { e.mips = true; e.bytes = Math.round(e.bytes * 1.333); }
      return origGenMip(t);
    };

    const origBindFbo = gl.bindFramebuffer.bind(gl);
    gl.bindFramebuffer = (t, f) => { stats.frameFbo++; return origBindFbo(t, f); };
    const origDA = gl.drawArrays.bind(gl);
    const origDE = gl.drawElements.bind(gl);
    const origDEI = gl.drawElementsInstanced?.bind(gl);
    const origDAI = gl.drawArraysInstanced?.bind(gl);
    gl.drawArrays = (m, f, c) => { stats.frameDraws++; if (m === 4) stats.frameTris += c / 3; return origDA(m, f, c); };
    gl.drawElements = (m, c, t, o) => { stats.frameDraws++; if (m === 4) stats.frameTris += c / 3; return origDE(m, c, t, o); };
    if (origDEI) gl.drawElementsInstanced = (m, c, t, o, ic) => { stats.frameDraws++; if (m === 4) stats.frameTris += (c / 3) * ic; return origDEI(m, c, t, o, ic); };
    if (origDAI) gl.drawArraysInstanced = (m, f, c, ic) => { stats.frameDraws++; if (m === 4) stats.frameTris += (c / 3) * ic; return origDAI(m, f, c, ic); };

    const origGE = gl.getExtension.bind(gl);
    gl.getExtension = (n) => {
      const ext = origGE(n);
      if (n === 'WEBGL_multi_draw' && ext && !ext.__hooked) {
        ext.__hooked = true;
        const origMDE = ext.multiDrawElementsWEBGL.bind(ext);
        ext.multiDrawElementsWEBGL = (m, counts, co, t, offs, oo, dc) => {
          stats.frameDraws++;
          if (m === 4) {
            let sum = 0;
            for (let i = 0; i < dc; i++) sum += counts[co + i];
            stats.frameTris += sum / 3;
          }
          return origMDE(m, counts, co, t, offs, oo, dc);
        };
      }
      return ext;
    };
    return gl;
  };

  window.__bench = {
    vram() {
      let buf = 0, rb = 0, tex = 0;
      for (const b of stats.buffers.values()) buf += b;
      for (const r of stats.rbs.values()) rb += r;
      for (const t of stats.texs.values()) tex += t.bytes;
      return {
        bufMB: +(buf / 1048576).toFixed(1),
        rbMB: +(rb / 1048576).toFixed(1),
        texMB: +(tex / 1048576).toFixed(1),
        totalMB: +((buf + rb + tex) / 1048576).toFixed(1)
      };
    },
    async runFrames(stepFn, count) {
      const gl = stats.gl;
      const tq = stats.tq;
      const frames = [];
      for (let i = 0; i < count; i++) {
        const q = tq ? gl.createQuery() : null;
        stats.frameDraws = 0;
        stats.frameTris = 0;
        stats.frameFbo = 0;
        if (q) gl.beginQuery(tq.TIME_ELAPSED_EXT, q);
        const t0 = performance.now();
        stepFn(i);
        const cpuMs = performance.now() - t0;
        if (q) gl.endQuery(tq.TIME_ELAPSED_EXT);
        gl.flush();
        let gpuMs = null;
        if (q) {
          for (let tries = 0; tries < 250; tries++) {
            if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
              gpuMs = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
              break;
            }
            await new Promise((r) => setTimeout(r, 2));
          }
          gl.deleteQuery(q);
        }
        const mTel = window.__silverPalace.getMirrorTelemetry();
        frames.push({
          gpuMs: gpuMs ?? 0,
          cpuMs,
          draws: stats.frameDraws,
          trisM: stats.frameTris / 1e6,
          fbo: stats.frameFbo,
          mirrorPasses: mTel.renderedPassesThisFrame,
          cacheHits: mTel.homographyCacheHitsThisFrame
        });
      }
      const gpuSorted = frames.map((f) => f.gpuMs).sort((a, b) => a - b);
      const cpuSorted = frames.map((f) => f.cpuMs).sort((a, b) => a - b);
      const avg = (arr) => arr.reduce((s, x) => s + x, 0) / arr.length;
      return {
        gpuMedMs: +gpuSorted[Math.floor(gpuSorted.length / 2)].toFixed(2),
        gpuMaxMs: +gpuSorted[gpuSorted.length - 1].toFixed(2),
        cpuMedMs: +cpuSorted[Math.floor(cpuSorted.length / 2)].toFixed(2),
        avgTrisM: +avg(frames.map((f) => f.trisM)).toFixed(2),
        maxTrisM: +Math.max(...frames.map((f) => f.trisM)).toFixed(2),
        avgDraws: Math.round(avg(frames.map((f) => f.draws))),
        avgFbo: +avg(frames.map((f) => f.fbo)).toFixed(1),
        avgMirrorPasses: +avg(frames.map((f) => f.mirrorPasses)).toFixed(2),
        avgCacheHits: +avg(frames.map((f) => f.cacheHits)).toFixed(2)
      };
    }
  };
})();
`;

const VIEWS = ['arcade', 'hero_pavilion', 'mirror_cloister', 'imperial_hall', 'imperial_interior', 'sky_bridge', 'aerial_realm'];

const srv66 = await startStaticServer(BUILDS.c66, 5396);
const srv67 = await startStaticServer(BUILDS.c67, 5397);

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-precise-memory-info']
});

async function benchConfig(vpLabel, viewport, dpr, isMob, cfgLabel, port, query, captureShots = false) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: dpr, hasTouch: isMob });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(HOOK_SCRIPT);

  const tNav = Date.now();
  await page.goto(`http://127.0.0.1:${port}/?ui=0${isMob ? '&mobile=1' : ''}${query}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace?.ready, { timeout: 60000 });
  const navReadyMs = Date.now() - tNav;
  await page.evaluate(() => window.__silverPalace.setLoopPaused(true));

  const res = await page.evaluate(async (views) => {
    const sp = window.__silverPalace;
    const b = window.__bench;
    const viewMetrics = {};
    for (const v of views) {
      sp.setView(v);
      sp.stepBenchmarkFrame(0.016, {});
      const rInfo = sp.getRenderInfo();
      const idle = await b.runFrames(() => sp.stepBenchmarkFrame(0.016, {}), 6);
      sp.setView(v);
      const headTurn = await b.runFrames(() => sp.stepBenchmarkFrame(0.016, { yawDelta: 0.045 }), 12);
      sp.setView(v);
      const walkFwd = await b.runFrames(() => sp.stepBenchmarkFrame(0.016, { forwardDist: 0.24 }), 10);
      viewMetrics[v] = {
        mainPassTrisM: +(rInfo.triangles / 1e6).toFixed(2),
        mainPassCalls: rInfo.calls,
        idle,
        headTurn,
        walkFwd
      };
    }
    // Re-capture VRAM & heap AFTER all views warmed lazy slots
    const vram = b.vram();
    const shaderStats = sp.getShaderStats();
    const postSizes = sp.getPostSizes();
    const jsHeapMB = performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null;
    const tourAudit = sp.auditTourSpline ? sp.auditTourSpline(290) : null;
    const sceneProf = sp.getSceneProfile ? sp.getSceneProfile() : null;
    return {
      perfProfile: sp.perfProfile,
      bootTimings: sp.bootTimings,
      vram,
      shaderStats,
      postSizes,
      jsHeapMB,
      tourIssueCount: tourAudit?.issueCount ?? null,
      totalInstancedTrisM: sceneProf?.totalInstancedTris ? +(sceneProf.totalInstancedTris / 1e6).toFixed(2) : null,
      viewMetrics
    };
  }, VIEWS);

  if (captureShots) {
    for (const v of VIEWS) {
      await page.evaluate((vid) => {
        window.__silverPalace.setView(vid);
        window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: true });
      }, v);
      await page.screenshot({ path: path.join(OUT_DIR, `${vpLabel}_${cfgLabel}_${v}.png`) });
    }
    // Also capture close-up under-eave GTAO verification shot (Hero Pavilion eave brackets + columns!)
    await page.evaluate(() => {
      window.__silverPalace.setPose([4.5, 11.4, 24.5], [0.0, 14.2, 16.0], true);
      window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: true });
    });
    await page.screenshot({ path: path.join(OUT_DIR, `${vpLabel}_${cfgLabel}_eave_closeup.png`) });
  }

  await context.close();

  // Compute 7-view summaries
  const avgOf = (fn) => +(VIEWS.reduce((s, v) => s + fn(res.viewMetrics[v]), 0) / VIEWS.length).toFixed(2);
  const maxOf = (fn) => +Math.max(...VIEWS.map((v) => fn(res.viewMetrics[v]))).toFixed(2);
  const summary = {
    navReadyMs,
    errors,
    perfProfile: res.perfProfile,
    postSizes: res.postSizes,
    vram: res.vram,
    jsHeapMB: res.jsHeapMB,
    shaderStats: res.shaderStats,
    bootTimings: res.bootTimings,
    tourIssueCount: res.tourIssueCount,
    totalInstancedTrisM: res.totalInstancedTrisM,
    avg7: {
      mainPassTrisM: avgOf((m) => m.mainPassTrisM),
      mainPassCalls: Math.round(avgOf((m) => m.mainPassCalls)),
      idleGpuMs: avgOf((m) => m.idle.gpuMedMs),
      idleTrisM: avgOf((m) => m.idle.avgTrisM),
      idleDraws: Math.round(avgOf((m) => m.idle.avgDraws)),
      idleFbo: avgOf((m) => m.idle.avgFbo),
      turnGpuMs: avgOf((m) => m.headTurn.gpuMedMs),
      turnCpuMs: avgOf((m) => m.headTurn.cpuMedMs),
      turnTrisM: avgOf((m) => m.headTurn.avgTrisM),
      turnPeakTrisM: maxOf((m) => m.headTurn.maxTrisM),
      turnDraws: Math.round(avgOf((m) => m.headTurn.avgDraws)),
      turnFbo: avgOf((m) => m.headTurn.avgFbo),
      turnMirrorPasses: avgOf((m) => m.headTurn.avgMirrorPasses),
      walkGpuMs: avgOf((m) => m.walkFwd.gpuMedMs),
      walkCpuMs: avgOf((m) => m.walkFwd.cpuMedMs),
      walkTrisM: avgOf((m) => m.walkFwd.avgTrisM),
      walkPeakTrisM: maxOf((m) => m.walkFwd.maxTrisM),
      walkDraws: Math.round(avgOf((m) => m.walkFwd.avgDraws))
    },
    viewMetrics: res.viewMetrics
  };
  console.log(
    `[${vpLabel} | ${cfgLabel.padEnd(11)}] VRAM=${summary.vram.totalMB}MB (buf ${summary.vram.bufMB}, rb ${summary.vram.rbMB}, tex ${summary.vram.texMB}) | JSHeap=${summary.jsHeapMB}MB | texs=${summary.shaderStats.textures} | Main=${summary.avg7.mainPassTrisM}M(${summary.avg7.mainPassCalls}dc) | Idle=${summary.avg7.idleGpuMs}ms/${summary.avg7.idleTrisM}M/${summary.avg7.idleFbo}fbo | Turn=${summary.avg7.turnGpuMs}ms/${summary.avg7.turnTrisM}M(pk ${summary.avg7.turnPeakTrisM}M)/${summary.avg7.turnDraws}dc | Walk=${summary.avg7.walkGpuMs}ms/${summary.avg7.walkTrisM}M(pk ${summary.avg7.walkPeakTrisM}M)/${summary.avg7.walkDraws}dc | err=${errors.length}`
  );
  return summary;
}

const results = { mobile: {}, macRetina: {} };

try {
  console.log('=== MOBILE PORTRAIT (390x844 @ DPR2 -> 585x1266) ===');
  results.mobile.c66_default = await benchConfig('mob', { width: 390, height: 844 }, 2, true, 'c66_default', 5396, '', true);
  results.mobile.c66_p1 = await benchConfig('mob', { width: 390, height: 844 }, 2, true, 'c66_p1', 5396, '&perf=p1', true);
  results.mobile.c67_default = await benchConfig('mob', { width: 390, height: 844 }, 2, true, 'c67_default', 5397, '', true);

  console.log('\n=== MAC RETINA (1440x860 @ DPR2 -> 2880x1720, matching M3 Max benchmark viewport) ===');
  results.macRetina.c66_default = await benchConfig('mac', { width: 1440, height: 860 }, 2, false, 'c66_default', 5396, '', true);
  results.macRetina.c66_p1 = await benchConfig('mac', { width: 1440, height: 860 }, 2, false, 'c66_p1', 5396, '&perf=p1', true);
  results.macRetina.c67_default = await benchConfig('mac', { width: 1440, height: 860 }, 2, false, 'c67_default', 5397, '', true);
  results.macRetina.c67_p1 = await benchConfig('mac', { width: 1440, height: 860 }, 2, false, 'c67_p1', 5397, '&perf=p1', false);

  fs.writeFileSync(path.join(OUT_DIR, 'c67_vs_c66_benchmark.json'), JSON.stringify(results, null, 2));
  console.log('\nSaved benchmark JSON to', path.join(OUT_DIR, 'c67_vs_c66_benchmark.json'));
} finally {
  await browser.close();
  srv66.close();
  srv67.close();
}
