import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT_DIR = path.join(ROOT, '_captures', 'c82_ab_isolation');
fs.mkdirSync(OUT_DIR, { recursive: true });

const CONDITIONS = [
  { id: 'c79_baseline', dir: path.join(ROOT, '_baselines', 'c79_dist'), query: '?ui=0', capture: true },
  { id: 'c82_railC79_wire2p', dir: path.join(ROOT, 'dist'), query: '?ui=0&rail=c79&wire1p=0', capture: false },
  { id: 'c82_railC80_wire2p', dir: path.join(ROOT, 'dist'), query: '?ui=0&rail=c80&wire1p=0', capture: false },
  { id: 'c82_railC79_wire1p', dir: path.join(ROOT, 'dist'), query: '?ui=0&rail=c79&wire1p=1', capture: true },
  { id: 'c82_railC80_wire1p', dir: path.join(ROOT, 'dist'), query: '?ui=0&rail=c80&wire1p=1', capture: true },
  { id: 'c82_railLean_wire1p', dir: path.join(ROOT, 'dist'), query: '?ui=0&rail=lean&wire1p=1', capture: true },
  { id: 'c82_railLean_wire2p', dir: path.join(ROOT, 'dist'), query: '?ui=0&rail=lean&wire1p=0', capture: true }
];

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

const HOOK = () => {
  const bppMap = {
    0x1908: 4, 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x8C3A: 4,
    0x1907: 3, 0x8051: 3, 0x881B: 6, 0x8815: 12,
    0x8229: 1, 0x822D: 2, 0x822E: 4, 0x822B: 2, 0x822F: 4,
    0x81A6: 3, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 5, 0x1902: 3
  };
  const st = { gl: null, ext: null, active: false, draws: 0, tris: 0, mainTris: 0, mirTris: 0, vp: [0, 0], buf: new Map(), tex: new Map(), rb: new Map(), qs: [] };
  window.__abProf = st;
  const oGC = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, a) {
    const gl = oGC.call(this, t, a);
    if (!gl || t !== 'webgl2' || st.gl) return gl;
    st.gl = gl;
    st.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    let bt = null, br = null, bb = {};
    const wrap = (n, fn) => { const o = gl[n]; if (o) gl[n] = function (...ar) { return fn.call(this, o, ar); }; };
    wrap('bindTexture', (o, ar) => { bt = ar[1]; return o.apply(gl, ar); });
    wrap('bindRenderbuffer', (o, ar) => { br = ar[1]; return o.apply(gl, ar); });
    wrap('bindBuffer', (o, ar) => { bb[ar[0]] = ar[1]; return o.apply(gl, ar); });
    wrap('deleteBuffer', (o, ar) => { st.buf.delete(ar[0]); return o.apply(gl, ar); });
    wrap('bufferData', (o, ar) => { const b = bb[ar[0]]; if (b) st.buf.set(b, typeof ar[1] === 'number' ? ar[1] : (ar[1]?.byteLength || 0)); return o.apply(gl, ar); });
    wrap('texStorage2D', (o, ar) => { if (bt) st.tex.set(bt, Math.round(ar[3] * ar[4] * (bppMap[ar[2]] || 4) * (ar[1] > 1 ? 1.333 : 1))); return o.apply(gl, ar); });
    wrap('texImage2D', (o, ar) => {
      if (bt && ar[1] === 0) {
        const bpp = bppMap[ar[2]] || 4;
        const w = typeof ar[3] === 'number' ? ar[3] : (ar[5]?.width || 0);
        const h = typeof ar[3] === 'number' ? ar[4] : (ar[5]?.height || 0);
        if (w > 0 && h > 0) st.tex.set(bt, w * h * bpp);
      }
      return o.apply(gl, ar);
    });
    wrap('generateMipmap', (o, ar) => { if (bt && st.tex.has(bt)) st.tex.set(bt, Math.round(st.tex.get(bt) * 1.333)); return o.apply(gl, ar); });
    wrap('renderbufferStorage', (o, ar) => { if (br) st.rb.set(br, ar[2] * ar[3] * (bppMap[ar[1]] || 4)); return o.apply(gl, ar); });
    wrap('renderbufferStorageMultisample', (o, ar) => { if (br) st.rb.set(br, ar[3] * ar[4] * Math.max(1, ar[1]) * (bppMap[ar[2]] || 4)); return o.apply(gl, ar); });
    wrap('viewport', (o, ar) => { st.vp = [ar[2], ar[3]]; return o.apply(gl, ar); });
    const rec = (tris) => {
      if (!st.active) return;
      st.draws++; st.tris += tris;
      if (st.vp[0] === 2880) st.mainTris += tris;
      else if (st.vp[0] === 768 || st.vp[0] === 512) st.mirTris += tris;
    };
    wrap('drawElements', (o, ar) => { if (ar[0] === 4) rec(ar[1] / 3); return o.apply(gl, ar); });
    wrap('drawArrays', (o, ar) => { if (ar[0] === 4) rec(ar[2] / 3); return o.apply(gl, ar); });
    wrap('drawElementsInstanced', (o, ar) => { if (ar[0] === 4) rec((ar[1] / 3) * ar[4]); return o.apply(gl, ar); });
    wrap('drawArraysInstanced', (o, ar) => { if (ar[0] === 4) rec((ar[2] / 3) * ar[3]); return o.apply(gl, ar); });
    return gl;
  };
  window.__abApi = {
    vram: () => {
      let t = 0, r = 0, b = 0;
      for (const v of st.tex.values()) t += v;
      for (const v of st.rb.values()) r += v;
      for (const v of st.buf.values()) b += v;
      return { bufMB: +(b / 1048576).toFixed(2), totalMB: +((t + r + b) / 1048576).toFixed(1) };
    },
    begin: () => {
      st.active = true; st.draws = 0; st.tris = 0; st.mainTris = 0; st.mirTris = 0;
      if (st.ext && st.gl) { const q = st.gl.createQuery(); st.gl.beginQuery(st.ext.TIME_ELAPSED_EXT, q); return q; }
      return null;
    },
    end: (q) => {
      st.active = false;
      if (q && st.ext && st.gl) { st.gl.endQuery(st.ext.TIME_ELAPSED_EXT); st.qs.push(q); }
      return { draws: st.draws, tris: st.tris, mainTris: st.mainTris, mirTris: st.mirTris };
    },
    flush: async () => {
      if (!st.ext || !st.gl) return [];
      const gl = st.gl; gl.finish(); const out = [];
      for (let a = 0; a < 40 && st.qs.length > 0; a++) {
        const nx = [];
        for (const q of st.qs) {
          if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { out.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
          else nx.push(q);
        }
        st.qs = nx;
        if (nx.length > 0) await new Promise((r) => setTimeout(r, 4));
      }
      return out;
    }
  };
};

const avg = (a) => (a.length ? +(a.reduce((s, v) => s + v, 0) / a.length).toFixed(3) : 0);
const p95 = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(s.length * 0.95))].toFixed(3); };

const browser = await chromium.launch({
  executablePath: CHROME_PATH, headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-webgl']
});

// Run AB + BA order (forward then reverse) to cancel thermal/clock drift!
const results = {};
for (const c of CONDITIONS) results[c.id] = { runs: [] };

const schedule = [...CONDITIONS, ...[...CONDITIONS].reverse()];

try {
  for (let runIdx = 0; runIdx < schedule.length; runIdx++) {
    const cond = schedule[runIdx];
    const isFirstPass = runIdx < CONDITIONS.length;
    const { server, url } = await serveStatic(cond.dir);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(HOOK);
    const page = await ctx.newPage();

    const t0 = Date.now();
    await page.goto(`${url}/${cond.query}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => window.__silverPalace?.ready === true, { timeout: 90000 });
    const bootMs = Date.now() - t0;

    await page.evaluate(async () => {
      const ov = document.getElementById('loading-overlay');
      if (ov) { ov.style.display = 'none'; }
      const sp = window.__silverPalace;
      sp.setLoopPaused(true);
      sp.setView('arcade');
      for (let i = 0; i < 20; i++) sp.stepBenchmarkFrame(0.016, { forwardDist: 0.1 });
      await window.__abApi.flush();
    });

    if (isFirstPass && cond.capture) {
      const capDir = path.join(OUT_DIR, cond.id);
      fs.mkdirSync(capDir, { recursive: true });
      for (const [name, fn] of [
        ['sky_bridge', () => { const sp = window.__silverPalace; sp.setView('sky_bridge'); for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 }); }],
        ['tour_mid', () => { const sp = window.__silverPalace; sp.setTourAt(0.35, 12.0); for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 }); }],
        ['tour_north', () => { const sp = window.__silverPalace; sp.setTourAt(0.72, 12.0); for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 }); }],
        ['eave_closeup', () => { const sp = window.__silverPalace; sp.setPose([-7.2, 6.2, 134.5], [-4.2, 9.2, 128.0], true); for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 }); }]
      ]) {
        await page.evaluate(fn);
        await page.screenshot({ path: path.join(capDir, `${name}.png`) });
      }
    }

    const m = await page.evaluate(async () => {
      const sp = window.__silverPalace; const ab = window.__abApi;
      const runSeq = async (setup, step, n) => {
        setup();
        for (let i = 0; i < 6; i++) step(i);
        await ab.flush();
        const recs = [];
        for (let i = 0; i < n; i++) { const q = ab.begin(); step(i + 6); recs.push(ab.end(q)); }
        const gpus = await ab.flush();
        return { recs, gpus };
      };
      // 1. Open Auto-Tour continuous motion (60 frames stepping smoothly along tour spline without forced syncAll)
      const tour = await runSeq(
        () => { sp.setTourAt(0.08, null); },
        () => {
          const btn = document.getElementById('btn-tour');
          if (btn && !sp.getControlState().tourActive) btn.click();
          sp.stepBenchmarkFrame(0.016);
        },
        0
      );
      // Use real requestAnimationFrame live tour for 60 frames!
      sp.setTourAt(0.08, null);
      const btn = document.getElementById('btn-tour');
      if (btn && !sp.getControlState().tourActive) btn.click();
      sp.setLoopPaused(false);
      for (let i = 0; i < 10; i++) await new Promise((r) => requestAnimationFrame(r));
      await ab.flush();
      const tourRecs = [];
      for (let i = 0; i < 60; i++) { const q = ab.begin(); await new Promise((r) => requestAnimationFrame(r)); tourRecs.push(ab.end(q)); }
      const tourGpu = await ab.flush();
      if (btn && sp.getControlState().tourActive) btn.click();
      sp.setLoopPaused(true);

      const sky = await runSeq(() => sp.setView('sky_bridge'), () => sp.stepBenchmarkFrame(0.016, { forwardDist: 0.25 }), 20);
      const cloister = await runSeq(() => sp.setView('mirror_cloister'), () => sp.stepBenchmarkFrame(0.016, { forwardDist: 0.25 }), 20);

      return {
        abFlags: sp.abFlags || null,
        progs: sp.getShaderStats().programs,
        vram: ab.vram(),
        tourRecs, tourGpu,
        skyRecs: sky.recs, skyGpu: sky.gpus,
        cloRecs: cloister.recs, cloGpu: cloister.gpus
      };
    });

    const sumSeq = (recs, gpus) => ({
      avgGpu: avg(gpus), p95Gpu: p95(gpus),
      avgDraws: Math.round(avg(recs.map((r) => r.draws))),
      avgTrisM: +(avg(recs.map((r) => r.tris)) / 1e6).toFixed(2),
      mainTrisM: +(avg(recs.map((r) => r.mainTris)) / 1e6).toFixed(2),
      mirTrisM: +(avg(recs.map((r) => r.mirTris)) / 1e6).toFixed(2)
    });

    const entry = {
      pass: isFirstPass ? 'AB' : 'BA',
      bootMs,
      progs: m.progs,
      vram: m.vram,
      tour: sumSeq(m.tourRecs, m.tourGpu),
      sky: sumSeq(m.skyRecs, m.skyGpu),
      cloister: sumSeq(m.cloRecs, m.cloGpu)
    };
    results[cond.id].runs.push(entry);
    console.log(
      `[${entry.pass}] ${cond.id.padEnd(20)} | boot=${String(bootMs).padStart(4)}ms prog=${m.progs} buf=${m.vram.bufMB}MB ` +
      `| Tour GPU=${entry.tour.avgGpu.toFixed(2)}ms(p95 ${entry.tour.p95Gpu.toFixed(2)}) d=${entry.tour.avgDraws} tris=${entry.tour.avgTrisM}M(main=${entry.tour.mainTrisM}M mir=${entry.tour.mirTrisM}M) ` +
      `| Sky=${entry.sky.avgGpu.toFixed(2)}ms(${entry.sky.avgTrisM}M) | Clo=${entry.cloister.avgGpu.toFixed(2)}ms(${entry.cloister.avgTrisM}M)`
    );

    await ctx.close();
    server.close();
  }
} finally {
  await browser.close();
}

console.log('\n=== AB+BA PAIRED AVERAGES (Retina 1440x860 DPR2) ===');
const summary = {};
for (const c of CONDITIONS) {
  const rs = results[c.id].runs;
  const meanOf = (fn) => +(rs.reduce((s, r) => s + fn(r), 0) / rs.length).toFixed(2);
  summary[c.id] = {
    bootMs: Math.round(meanOf((r) => r.bootMs)),
    progs: rs[0].progs,
    bufMB: rs[0].vram.bufMB,
    tourGpu: meanOf((r) => r.tour.avgGpu),
    tourP95: meanOf((r) => r.tour.p95Gpu),
    tourDraws: Math.round(meanOf((r) => r.tour.avgDraws)),
    tourTrisM: meanOf((r) => r.tour.avgTrisM),
    skyGpu: meanOf((r) => r.sky.avgGpu),
    skyTrisM: meanOf((r) => r.sky.avgTrisM),
    cloGpu: meanOf((r) => r.cloister.avgGpu),
    cloTrisM: meanOf((r) => r.cloister.avgTrisM)
  };
  const s = summary[c.id];
  console.log(
    `  ${c.id.padEnd(20)} | boot=${String(s.bootMs).padStart(4)}ms prog=${s.progs} buf=${String(s.bufMB).padStart(5)}MB ` +
    `| Tour=${s.tourGpu.toFixed(2)}ms(p95 ${s.tourP95.toFixed(2)}) d=${s.tourDraws} tris=${s.tourTrisM.toFixed(2)}M ` +
    `| Sky=${s.skyGpu.toFixed(2)}ms(${s.skyTrisM.toFixed(2)}M) | Clo=${s.cloGpu.toFixed(2)}ms(${s.cloTrisM.toFixed(2)}M)`
  );
}

fs.writeFileSync(path.join(OUT_DIR, 'ab_isolation_results.json'), JSON.stringify({ summary, raw: results }, null, 2));
