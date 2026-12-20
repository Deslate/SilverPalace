import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';
import http from 'http';
import fs from 'fs';
import path from 'path';

const DIST = 'D:/Projects/SilverPalace_Celestial_c67_20261220/_baselines/c67_dist';
const PORT = 5391;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const srv = http.createServer((req, res) => {
  const u = (req.url || '/').split('?')[0];
  const fp = path.join(DIST, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));

// Per-FBO-Pass WebGL2 GPU Timer Query Profiler:
// Tracks viewport size + draws + tris + exact GPU ms for EVERY render pass in a frame!
const HOOK = `
(() => {
  const origGC = HTMLCanvasElement.prototype.getContext;
  const st = {
    gl: null,
    tq: null,
    recording: false,
    curPass: null,
    passes: [],
    vp: [0, 0, 0, 0],
    fboIds: new WeakMap(),
    nextFboId: 1
  };
  function startPass(fbo) {
    const gl = st.gl;
    if (st.curPass && st.curPass.q) {
      gl.endQuery(st.tq.TIME_ELAPSED_EXT);
    }
    let fid = 'SCREEN';
    if (fbo) {
      fid = st.fboIds.get(fbo);
      if (!fid) { fid = 'FBO#' + (st.nextFboId++); st.fboIds.set(fbo, fid); }
    }
    const q = st.tq ? gl.createQuery() : null;
    if (q) gl.beginQuery(st.tq.TIME_ELAPSED_EXT, q);
    st.curPass = { fid, vp: '', draws: 0, tris: 0, q, texSubUploads: 0 };
    st.passes.push(st.curPass);
  }
  HTMLCanvasElement.prototype.getContext = function(type, opts) {
    const gl = origGC.call(this, type, opts);
    if (!gl || type !== 'webgl2' || gl.__passHook) return gl;
    gl.__passHook = true;
    st.gl = gl;
    st.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');

    const origBindFbo = gl.bindFramebuffer.bind(gl);
    gl.bindFramebuffer = (t, fbo) => {
      const r = origBindFbo(t, fbo);
      if (st.recording && (t === gl.FRAMEBUFFER || t === gl.DRAW_FRAMEBUFFER)) {
        startPass(fbo);
      }
      return r;
    };
    const origVp = gl.viewport.bind(gl);
    gl.viewport = (x, y, w, h) => {
      st.vp = [x, y, w, h];
      if (st.recording && st.curPass) st.curPass.vp = w + 'x' + h;
      return origVp(x, y, w, h);
    };
    const origSub = gl.texSubImage2D.bind(gl);
    gl.texSubImage2D = (...a) => {
      if (st.recording && st.curPass) st.curPass.texSubUploads++;
      return origSub(...a);
    };
    const origDA = gl.drawArrays.bind(gl);
    const origDE = gl.drawElements.bind(gl);
    const origDEI = gl.drawElementsInstanced.bind(gl);
    gl.drawArrays = (m, f, c) => {
      if (st.recording && st.curPass) { st.curPass.draws++; if (m === 4) st.curPass.tris += c / 3; }
      return origDA(m, f, c);
    };
    gl.drawElements = (m, c, t, o) => {
      if (st.recording && st.curPass) { st.curPass.draws++; if (m === 4) st.curPass.tris += c / 3; }
      return origDE(m, c, t, o);
    };
    gl.drawElementsInstanced = (m, c, t, o, ic) => {
      if (st.recording && st.curPass) { st.curPass.draws++; if (m === 4) st.curPass.tris += (c / 3) * ic; }
      return origDEI(m, c, t, o, ic);
    };
    const origGE = gl.getExtension.bind(gl);
    gl.getExtension = (n) => {
      const ext = origGE(n);
      if (n === 'WEBGL_multi_draw' && ext && !ext.__passHook) {
        ext.__passHook = true;
        const origMDE = ext.multiDrawElementsWEBGL.bind(ext);
        ext.multiDrawElementsWEBGL = (m, counts, co, t, offs, oo, dc) => {
          if (st.recording && st.curPass) {
            st.curPass.draws++;
            if (m === 4) {
              let s = 0;
              for (let i = 0; i < dc; i++) s += counts[co + i];
              st.curPass.tris += s / 3;
            }
          }
          return origMDE(m, counts, co, t, offs, oo, dc);
        };
      }
      return ext;
    };
    return gl;
  };
  window.__passProf = {
    async capture(fn) {
      st.passes = [];
      st.curPass = null;
      st.recording = true;
      const t0 = performance.now();
      fn();
      const cpuMs = performance.now() - t0;
      if (st.curPass && st.curPass.q) st.gl.endQuery(st.tq.TIME_ELAPSED_EXT);
      st.recording = false;
      st.gl.flush();
      const out = [];
      for (const p of st.passes) {
        let ms = 0;
        if (p.q) {
          for (let tries = 0; tries < 250; tries++) {
            if (st.gl.getQueryParameter(p.q, st.gl.QUERY_RESULT_AVAILABLE)) {
              ms = st.gl.getQueryParameter(p.q, st.gl.QUERY_RESULT) / 1e6;
              break;
            }
            await new Promise((r) => setTimeout(r, 1));
          }
          st.gl.deleteQuery(p.q);
        }
        if (p.draws > 0 || ms > 0.05) {
          out.push({ fid: p.fid, vp: p.vp, draws: p.draws, tris: Math.round(p.tris), gpuMs: +ms.toFixed(3), subUploads: p.texSubUploads });
        }
      }
      return { cpuMs: +cpuMs.toFixed(2), totalGpuMs: +out.reduce((s, x) => s + x.gpuMs, 0).toFixed(2), passes: out };
    }
  };
})();
`;

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
});

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.addInitScript(HOOK);
  await page.goto(`http://127.0.0.1:${PORT}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace?.ready, { timeout: 60000 });
  await page.evaluate(() => window.__silverPalace.setLoopPaused(true));

  // Sample realistic moving tour frames (with shadow+mirror, mirror-only, and main-only) across key locations!
  const samples = [
    { label: 'arcade_walk', view: 'arcade', fwd: 0.35, yaw: 0.02 },
    { label: 'mirror_cloister_walk', view: 'mirror_cloister', fwd: 0.35, yaw: 0.02 },
    { label: 'imperial_hall_walk', view: 'imperial_hall', fwd: 0.35, yaw: 0.02 },
    { label: 'sky_bridge_walk', view: 'sky_bridge', fwd: 0.35, yaw: 0.02 }
  ];

  for (const s of samples) {
    const data = await page.evaluate(async (cfg) => {
      const sp = window.__silverPalace;
      sp.setView(cfg.view);
      // Warm 4 moving steps first, then capture 5th moving step + 1 shadow-triggering jump step!
      for (let i = 0; i < 4; i++) sp.stepBenchmarkFrame(0.016, { forwardDist: cfg.fwd, yawDelta: cfg.yaw });
      const normalMove = await window.__passProf.capture(() => sp.stepBenchmarkFrame(0.016, { forwardDist: cfg.fwd, yawDelta: cfg.yaw }));
      // Trigger shadow update step (forwardDist 2.2m)
      const shadowMove = await window.__passProf.capture(() => sp.stepBenchmarkFrame(0.016, { forwardDist: 2.2, yawDelta: 0.01 }));
      return { normalMove, shadowMove };
    }, s);

    console.log(`\n==================== ${s.label} (normal moving frame: GPU=${data.normalMove.totalGpuMs}ms, CPU=${data.normalMove.cpuMs}ms) ====================`);
    for (const p of data.normalMove.passes) {
      console.log(`  ${p.fid.padEnd(8)} vp=${(p.vp || '?').padEnd(10)} draws=${String(p.draws).padStart(4)} tris=${String(p.tris).padStart(9)} gpu=${String(p.gpuMs).padStart(6)}ms subUp=${p.subUploads}`);
    }
    console.log(`--- ${s.label} (with shadow rebuild: GPU=${data.shadowMove.totalGpuMs}ms, CPU=${data.shadowMove.cpuMs}ms) ---`);
    for (const p of data.shadowMove.passes) {
      if (p.gpuMs >= 0.25 || p.draws > 5) {
        console.log(`  ${p.fid.padEnd(8)} vp=${(p.vp || '?').padEnd(10)} draws=${String(p.draws).padStart(4)} tris=${String(p.tris).padStart(9)} gpu=${String(p.gpuMs).padStart(6)}ms subUp=${p.subUploads}`);
      }
    }
  }
  await ctx.close();
} finally {
  await browser.close();
  srv.close();
}
