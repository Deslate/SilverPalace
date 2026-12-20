import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';
import http from 'http';
import fs from 'fs';
import path from 'path';

const DIST = 'D:/Projects/SilverPalace_Celestial_c67_20261220/_baselines/c67_dist';
const PORT = 5392;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const srv = http.createServer((req, res) => {
  const u = (req.url || '/').split('?')[0];
  const fp = path.join(DIST, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));

const HOOK = `
(() => {
  const origGC = HTMLCanvasElement.prototype.getContext;
  const st = { gl: null, tq: null, draws: 0, tris: 0, subUp: 0 };
  HTMLCanvasElement.prototype.getContext = function(t, o) {
    const gl = origGC.call(this, t, o);
    if (!gl || t !== 'webgl2' || gl.__ah) return gl;
    gl.__ah = true;
    st.gl = gl;
    st.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const origSub = gl.texSubImage2D.bind(gl);
    gl.texSubImage2D = (...a) => { st.subUp++; return origSub(...a); };
    const origDA = gl.drawArrays.bind(gl);
    const origDE = gl.drawElements.bind(gl);
    const origDEI = gl.drawElementsInstanced.bind(gl);
    gl.drawArrays = (m, f, c) => { st.draws++; if (m === 4) st.tris += c / 3; return origDA(m, f, c); };
    gl.drawElements = (m, c, ty, off) => { st.draws++; if (m === 4) st.tris += c / 3; return origDE(m, c, ty, off); };
    gl.drawElementsInstanced = (m, c, ty, off, ic) => { st.draws++; if (m === 4) st.tris += (c / 3) * ic; return origDEI(m, c, ty, off, ic); };
    const origGE = gl.getExtension.bind(gl);
    gl.getExtension = (n) => {
      const ext = origGE(n);
      if (n === 'WEBGL_multi_draw' && ext && !ext.__ah) {
        ext.__ah = true;
        const origMDE = ext.multiDrawElementsWEBGL.bind(ext);
        ext.multiDrawElementsWEBGL = (m, counts, co, ty, offs, oo, dc) => {
          st.draws++;
          if (m === 4) { let s = 0; for (let i = 0; i < dc; i++) s += counts[co + i]; st.tris += s / 3; }
          return origMDE(m, counts, co, ty, offs, oo, dc);
        };
      }
      return ext;
    };
    return gl;
  };
  window.__ab = {
    async time(fn, runs = 7) {
      const arr = [];
      for (let i = 0; i < runs; i++) {
        st.draws = 0; st.tris = 0; st.subUp = 0;
        const q = st.gl.createQuery();
        st.gl.beginQuery(st.tq.TIME_ELAPSED_EXT, q);
        const t0 = performance.now();
        fn();
        const cpuMs = performance.now() - t0;
        st.gl.endQuery(st.tq.TIME_ELAPSED_EXT);
        st.gl.flush();
        let gpuMs = 0;
        for (let k = 0; k < 250; k++) {
          if (st.gl.getQueryParameter(q, st.gl.QUERY_RESULT_AVAILABLE)) {
            gpuMs = st.gl.getQueryParameter(q, st.gl.QUERY_RESULT) / 1e6;
            break;
          }
          await new Promise((r) => setTimeout(r, 1));
        }
        st.gl.deleteQuery(q);
        arr.push({ gpuMs, cpuMs, draws: st.draws, trisM: +(st.tris / 1e6).toFixed(2), subUp: st.subUp });
      }
      arr.sort((a, b) => a.gpuMs - b.gpuMs);
      const m = arr[Math.floor(arr.length / 2)];
      return { gpuMs: +m.gpuMs.toFixed(2), cpuMs: +m.cpuMs.toFixed(2), draws: m.draws, trisM: m.trisM, subUp: m.subUp };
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

  const res = await page.evaluate(async () => {
    const sp = window.__silverPalace;
    const ab = window.__ab;
    const out = {};

    // Measure arcade IDLE (no mirror pass, pure main + post)
    sp.setView('arcade');
    sp.stepBenchmarkFrame(0.016, {});
    out.arcade_idle_full = await ab.time(() => sp.stepBenchmarkFrame(0.016, {}));

    for (const fl of ['distant', 'mid', 'shadows', 'mirrors', 'gtao', 'bloom', 'clouds']) {
      sp.setDebugFlags({ [fl]: false });
      out['arcade_idle_no_' + fl] = await ab.time(() => sp.stepBenchmarkFrame(0.016, {}));
      sp.setDebugFlags({ [fl]: true });
    }

    // Measure continuous tour along 8 points (t = 0.05..0.95) with live moving frames!
    out.tour = [];
    for (const t of [0.05, 0.18, 0.32, 0.46, 0.60, 0.74, 0.86, 0.94]) {
      sp.setTourAt(t);
      // Step 3 tiny tour deltas so we measure true continuous moving frame (not setTourAt forceAllMirrors!)
      let curT = t;
      const m = await ab.time(() => {
        curT = (curT + 0.0005) % 1;
        // Move smoothly without forcing all mirrors:
        sp.stepBenchmarkFrame(0.016, { forwardDist: 0.25, yawDelta: 0.01 });
      }, 5);
      out.tour.push({ t, ...m, pos: sp.getPosition().map((v) => +v.toFixed(1)) });
    }
    return out;
  });

  console.log('=== ARCADE IDLE ABLATION (Mac Retina 2880x1720) ===');
  const base = res.arcade_idle_full;
  console.log('  FULL       :', JSON.stringify(base));
  for (const [k, v] of Object.entries(res)) {
    if (k.startsWith('arcade_idle_no_')) {
      console.log(' ', k.replace('arcade_idle_', '').padEnd(11), ':', JSON.stringify(v), `| savedGpu=${(base.gpuMs - v.gpuMs).toFixed(2)}ms savedTris=${(base.trisM - v.trisM).toFixed(2)}M`);
    }
  }
  console.log('\n=== CONTINUOUS MOVING TOUR SAMPLES (Mac Retina 2880x1720) ===');
  for (const row of res.tour) {
    console.log(`  t=${row.t.toFixed(2)} pos=[${row.pos}] | gpu=${row.gpuMs}ms cpu=${row.cpuMs}ms | tris=${row.trisM}M draws=${row.draws} subUp=${row.subUp}`);
  }
  await ctx.close();
} finally {
  await browser.close();
  srv.close();
}
