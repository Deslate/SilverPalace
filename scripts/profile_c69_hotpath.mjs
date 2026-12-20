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

const HOOK = () => {
  const st = { gl: null, ext: null, pending: [], active: false, draws: 0, tris: 0, mirrorPasses: 0, mirrorTris: 0, mainTris: 0, curFbo: null, curVp: [0, 0] };
  window.__hp = st;
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, a) {
    const gl = orig.call(this, t, a);
    if (!gl || (t !== 'webgl2' && t !== 'webgl') || st.gl) return gl;
    st.gl = gl;
    st.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const wrap = (n, fn) => { const o = gl[n]; if (o) gl[n] = function (...args) { return fn.call(this, o, args); }; };
    wrap('bindFramebuffer', (o, args) => { st.curFbo = args[1]; return o.apply(gl, args); });
    wrap('viewport', (o, args) => { st.curVp = [args[2], args[3]]; return o.apply(gl, args); });
    const rec = (tris) => {
      if (!st.active) return;
      st.draws++;
      st.tris += tris;
      const [w, h] = st.curVp;
      if (st.curFbo && w === h && (w === 1024 || w === 768 || w === 512) && tris > 100) st.mirrorTris += tris;
      else if (st.curFbo && w > 1000 && w !== h && tris > 100) st.mainTris += tris;
    };
    wrap('drawElements', (o, args) => { if (args[0] === 4) rec(args[1] / 3); return o.apply(gl, args); });
    wrap('drawArrays', (o, args) => { if (args[0] === 4) rec(args[2] / 3); return o.apply(gl, args); });
    wrap('drawElementsInstanced', (o, args) => { if (args[0] === 4) rec((args[1] / 3) * args[4]); return o.apply(gl, args); });
    const og = gl.getExtension.bind(gl);
    gl.getExtension = (n) => {
      const e = og(n);
      if (n === 'WEBGL_multi_draw' && e && !e.__w) {
        e.__w = true;
        const om = e.multiDrawElementsWEBGL.bind(e);
        e.multiDrawElementsWEBGL = function (m, cl, co, ty, ol, oo, dc) {
          if (st.active && m === 4) { let s = 0; for (let i = 0; i < dc; i++) s += cl[co + i]; rec(s / 3); }
          return om(m, cl, co, ty, ol, oo, dc);
        };
      }
      return e;
    };
    return gl;
  };
  window.__hpRun = async (fn, count = 12) => {
    const gl = st.gl, ext = st.ext;
    let sumDraws = 0, sumTris = 0, sumMirTris = 0, sumMainTris = 0;
    const qs = [];
    for (let i = 0; i < count; i++) {
      st.active = true; st.draws = 0; st.tris = 0; st.mirrorTris = 0; st.mainTris = 0;
      const q = ext ? gl.createQuery() : null;
      if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      fn(i);
      if (q) gl.endQuery(ext.TIME_ELAPSED_EXT);
      st.active = false;
      sumDraws += st.draws; sumTris += st.tris; sumMirTris += st.mirrorTris; sumMainTris += st.mainTris;
      if (q) qs.push(q);
    }
    gl.finish();
    const gpus = [];
    for (let a = 0; a < 40 && qs.length; a++) {
      for (let i = qs.length - 1; i >= 0; i--) {
        if (gl.getQueryParameter(qs[i], gl.QUERY_RESULT_AVAILABLE)) {
          gpus.push(gl.getQueryParameter(qs[i], gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(qs[i]);
          qs.splice(i, 1);
        }
      }
      if (qs.length) await new Promise((r) => setTimeout(r, 4));
    }
    const avgGpu = gpus.length ? +(gpus.reduce((s, v) => s + v, 0) / gpus.length).toFixed(2) : 0;
    return {
      gpuMs: avgGpu,
      draws: +(sumDraws / count).toFixed(1),
      trisM: +(sumTris / count / 1e6).toFixed(2),
      mirTrisM: +(sumMirTris / count / 1e6).toFixed(2),
      mainTrisM: +(sumMainTris / count / 1e6).toFixed(2)
    };
  };
};

const { server, url } = await serveStatic(DIST_DIR);
const browser = await chromium.launch({
  executablePath: CHROME_PATH,
  headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-webgl']
});

try {
  for (const dpr of [2]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: dpr });
    await ctx.addInitScript(HOOK);
    const page = await ctx.newPage();
    await page.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.__silverPalace?.ready === true, { timeout: 60000 });

    const out = await page.evaluate(async () => {
      const sp = window.__silverPalace;
      sp.setLoopPaused(true);
      // Warmup 30 frames to lock GPU P0 clock
      sp.setView('arcade');
      for (let i = 0; i < 30; i++) sp.stepBenchmarkFrame(0.016, { forwardDist: 0.05 });

      const cases = [
        { name: 'baseline_full', flags: { gtao: true, bloom: true, mirrors: true, distant: true, mid: true, shadows: true, clouds: true } },
        { name: 'no_mirrors', flags: { mirrors: false } },
        { name: 'no_distant', flags: { distant: false } },
        { name: 'no_mid', flags: { mid: false } },
        { name: 'no_shadows', flags: { shadows: false } },
        { name: 'no_post_all', flags: { gtao: false, bloom: false, clouds: false } }
      ];
      const res = {};
      for (const view of ['arcade', 'mirror_cloister', 'sky_bridge']) {
        res[view] = {};
        for (const c of cases) {
          sp.setDebugFlags({ gtao: true, bloom: true, mirrors: true, distant: true, mid: true, shadows: true, clouds: true, ...c.flags });
          sp.setView(view);
          for (let i = 0; i < 4; i++) sp.stepBenchmarkFrame(0.016);
          res[view][c.name] = await window.__hpRun(() => sp.stepBenchmarkFrame(0.016, { forwardDist: 0.25 }), 12);
        }
      }
      return res;
    });
    console.log(`\n========== c69 ABLATION @ 1440x860 DPR=${dpr} (${1440 * dpr}x${860 * dpr}) ==========`);
    for (const [view, map] of Object.entries(out)) {
      console.log(`  [${view}]`);
      for (const [k, r] of Object.entries(map)) {
        console.log(`    ${k.padEnd(15)}: GPU=${String(r.gpuMs).padStart(5)}ms | draws=${String(r.draws).padStart(5)} | total=${r.trisM.toFixed(2)}M (main=${r.mainTrisM.toFixed(2)}M, mir=${r.mirTrisM.toFixed(2)}M)`);
      }
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
