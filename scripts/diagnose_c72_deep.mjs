import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const DIST_DIR = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220/dist');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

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

// Intercept gl.bufferData AND gl.draw* to profile buffer sizes & draw distribution!
const HOOK = () => {
  const st = { gl: null, ext: null, bufSizes: [], totalBufBytes: 0, boundBuf: {}, bufMap: new Map() };
  window.__d72 = st;
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, a) {
    const gl = orig.call(this, t, a);
    if (!gl || (t !== 'webgl2' && t !== 'webgl') || st.gl) return gl;
    st.gl = gl;
    st.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const wrap = (n, fn) => { const o = gl[n]; if (o) gl[n] = function (...args) { return fn.call(this, o, args); }; };
    wrap('bindBuffer', (o, args) => { st.boundBuf[args[0]] = args[1]; return o.apply(gl, args); });
    wrap('deleteBuffer', (o, args) => { st.bufMap.delete(args[0]); return o.apply(gl, args); });
    wrap('bufferData', (o, args) => {
      const b = st.boundBuf[args[0]];
      const bytes = typeof args[1] === 'number' ? args[1] : (args[1]?.byteLength || 0);
      if (b) st.bufMap.set(b, { target: args[0] === 0x8893 ? 'IBO' : 'VBO', bytes });
      return o.apply(gl, args);
    });
    return gl;
  };
};

const { server, url } = await serveStatic(DIST_DIR);
const browser = await chromium.launch({
  executablePath: CHROME_PATH, headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-webgl']
});

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(HOOK);
  const page = await ctx.newPage();
  await page.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace?.ready === true, { timeout: 60000 });

  const out = await page.evaluate(() => {
    const sp = window.__silverPalace;
    sp.setLoopPaused(true);

    // 1. Buffer size histogram (VBO vs IBO)
    let vboBytes = 0, iboBytes = 0, vboCount = 0, iboCount = 0;
    const bigBufs = [];
    for (const info of window.__d72.bufMap.values()) {
      if (info.target === 'IBO') { iboBytes += info.bytes; iboCount++; }
      else { vboBytes += info.bytes; vboCount++; }
      if (info.bytes >= 400000) bigBufs.push({ target: info.target, mb: +(info.bytes / 1048576).toFixed(2) });
    }
    bigBufs.sort((a, b) => b.mb - a.mb);

    // 2. Visible breakdown per view
    const views = {};
    for (const v of ['arcade', 'mirror_cloister', 'sky_bridge', 'imperial_hall', 'aerial_realm']) {
      sp.setView(v);
      sp.stepBenchmarkFrame(0.016);
      const bd = sp.getVisibleBreakdown();
      const rows = Object.entries(bd).sort((a, b) => b[1].tris - a[1].tris);
      views[v] = {
        totalTrisM: +(rows.reduce((s, [, r]) => s + r.tris, 0) / 1e6).toFixed(2),
        totalDraws: rows.reduce((s, [, r]) => s + r.draws, 0),
        top: rows.slice(0, 12).map(([k, r]) => ({ k, d: r.draws, tM: +(r.tris / 1e6).toFixed(3) }))
      };
    }

    // 3. Motion mirror cadence audit (20 walking frames at mirror_cloister & arcade)
    const motionAudit = {};
    for (const v of ['mirror_cloister', 'arcade']) {
      sp.setView(v);
      sp.stepBenchmarkFrame(0.016, { forceAllMirrors: true });
      let renders = 0, hits = 0, maxGap = 0, curGap = 0;
      const pattern = [];
      for (let i = 0; i < 20; i++) {
        sp.stepBenchmarkFrame(0.016, { forwardDist: 0.16, yawDelta: 0.008 });
        const tel = sp.getMirrorTelemetry();
        if (tel.renderedPassesThisFrame > 0) {
          renders++;
          pattern.push('R');
          if (curGap > maxGap) maxGap = curGap;
          curGap = 0;
        } else {
          hits++;
          pattern.push('.');
          curGap++;
        }
      }
      if (curGap > maxGap) maxGap = curGap;
      motionAudit[v] = { renders, hits, maxGapFrames: maxGap, pattern: pattern.join('') };
    }

    return {
      vboMB: +(vboBytes / 1048576).toFixed(1),
      vboCount,
      iboMB: +(iboBytes / 1048576).toFixed(1),
      iboCount,
      bigBufCount: bigBufs.length,
      bigBufSumMB: +(bigBufs.reduce((s, b) => s + b.mb, 0)).toFixed(1),
      top25Bufs: bigBufs.slice(0, 25),
      views,
      motionAudit
    };
  });

  console.log(`\n=== BUFFER ANATOMY: VBO=${out.vboMB}MB (${out.vboCount}), IBO=${out.iboMB}MB (${out.iboCount}), TOTAL=${(out.vboMB + out.iboMB).toFixed(1)}MB ===`);
  console.log(`  Buffers >= 0.4MB: count=${out.bigBufCount}, sum=${out.bigBufSumMB}MB`);
  console.log(`  Top 25: ${out.top25Bufs.map((b) => `${b.target}:${b.mb}MB`).join(', ')}`);

  for (const [v, d] of Object.entries(out.views)) {
    console.log(`\n=== ${v} (${d.totalTrisM}M tris, ${d.totalDraws} draws) ===`);
    for (const r of d.top) console.log(`  ${r.k.padEnd(24)} draws=${String(r.d).padStart(3)} tris=${r.tM.toFixed(3)}M`);
  }

  console.log(`\n=== MOTION MIRROR CADENCE AUDIT (20 steps @ 0.16m/frame = 9.6m/s) ===`);
  for (const [v, a] of Object.entries(out.motionAudit)) {
    console.log(`  ${v.padEnd(16)}: renders=${a.renders}/20, maxGap=${a.maxGapFrames} frames, pattern=${a.pattern}`);
  }
  await ctx.close();
} finally {
  await browser.close();
  server.close();
}
