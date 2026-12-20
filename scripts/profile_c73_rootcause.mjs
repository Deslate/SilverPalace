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
  const st = { gl: null, ext: null, active: false, fboMap: new Map(), nextId: 1, curFbo: 'SCREEN', curVp: [0, 0], passLog: [], curPass: null, progMap: new Map(), curProg: null, progStats: new Map() };
  window.__p73 = st;
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, a) {
    const gl = orig.call(this, t, a);
    if (!gl || (t !== 'webgl2' && t !== 'webgl') || st.gl) return gl;
    st.gl = gl;
    st.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const wrap = (n, fn) => { const o = gl[n]; if (o) gl[n] = function (...args) { return fn.call(this, o, args); }; };

    // Track shader source tags to identify which material program runs each draw!
    const shaderSrc = new Map();
    wrap('shaderSource', (o, args) => { shaderSrc.set(args[0], args[1] || ''); return o.apply(gl, args); });
    wrap('attachShader', (o, args) => {
      const src = shaderSrc.get(args[1]) || '';
      if (src.includes('gl_FragColor') || src.includes('pc_fragColor')) {
        let tag = 'other';
        if (src.includes('silverRRTFit')) tag = 'POST_Grade';
        else if (src.includes('sampleFusedNeighbor')) tag = 'POST_FusedTAA';
        else if (src.includes('uCloudRes') && src.includes('tHeightmap')) tag = 'CLOUD_SeaRaymarch';
        else if (src.includes('uCloudRes')) tag = 'CLOUD_Cumulus';
        else if (src.includes('cosHorizons')) tag = 'POST_GTAO';
        else if (src.includes('depthPhi')) tag = 'POST_GTAO_PD';
        else if (src.includes('bloomTintColors') || src.includes('luminosityThreshold') || src.includes('colorTexture')) tag = 'POST_Bloom';
        else if (src.includes('tCloudBillow')) tag = 'CloudSeaPlane';
        else if (src.includes('vWireUv.x > -5.0')) tag = 'MAT_farCompound(Lambert)';
        else if (src.includes('filigreeTone')) tag = 'MAT_farRoof(Lambert)';
        else if (src.includes('uWireScale')) tag = 'MAT_WireMesh(PBR_Trans)';
        else if (src.includes('_spIsFloor')) tag = 'MAT_Stone(PBR)';
        else if (src.includes('_mPat')) tag = src.includes('USE_ALPHATEST') || src.includes('ALPHATEST') ? 'MAT_Filigree(PBR_AlphaTest)' : 'MAT_Metal(PBR)';
        else if (src.includes('cliffSteep')) tag = 'MAT_Rock(PBR)';
        else if (src.includes('fPat = spFbm')) tag = 'MAT_farPlinth(Lambert)';
        else if (src.includes('slabTiltX')) tag = 'MIRROR_AvenueSheen';
        else if (src.includes('uPaneCount')) tag = 'MIRROR_Wall';
        else if (src.includes('basinCol')) tag = 'MIRROR_Pool';
        else if (src.includes('vSilverWorldPos')) tag = 'MAT_OtherSilver(PBR)';
        else if (src.includes('depth_frag') || src.includes('packDepthToRGBA')) tag = 'SHADOW_Depth';
        st.progMap.set(args[0], tag);
      }
      return o.apply(gl, args);
    });
    wrap('useProgram', (o, args) => { st.curProg = st.progMap.get(args[0]) || 'unknown'; return o.apply(gl, args); });

    const endCurPass = () => {
      if (st.curPass && st.ext) { gl.endQuery(st.ext.TIME_ELAPSED_EXT); st.curPass = null; }
    };
    const startPass = (fboName) => {
      if (!st.active) return;
      endCurPass();
      const q = st.ext ? gl.createQuery() : null;
      if (q) gl.beginQuery(st.ext.TIME_ELAPSED_EXT, q);
      st.curPass = { fbo: fboName, vp: `${st.curVp[0]}x${st.curVp[1]}`, draws: 0, tris: 0, q, progs: {} };
      st.passLog.push(st.curPass);
    };
    wrap('bindFramebuffer', (o, args) => {
      const f = args[1];
      let name = 'SCREEN';
      if (f) {
        if (!st.fboMap.has(f)) st.fboMap.set(f, `FBO#${st.nextId++}`);
        name = st.fboMap.get(f);
      }
      st.curFbo = name;
      const r = o.apply(gl, args);
      if (st.active && (!st.curPass || st.curPass.fbo !== name)) startPass(name);
      return r;
    });
    wrap('viewport', (o, args) => {
      st.curVp = [args[2], args[3]];
      if (st.curPass) st.curPass.vp = `${args[2]}x${args[3]}`;
      return o.apply(gl, args);
    });
    const rec = (tris) => {
      if (!st.active) return;
      if (!st.curPass) startPass(st.curFbo);
      st.curPass.draws++;
      st.curPass.tris += tris;
      const p = st.curProg || 'unknown';
      if (!st.curPass.progs[p]) st.curPass.progs[p] = { d: 0, t: 0 };
      st.curPass.progs[p].d++;
      st.curPass.progs[p].t += Math.round(tris);
    };
    wrap('drawElements', (o, a) => { if (a[0] === 4) rec(a[1] / 3); return o.apply(gl, a); });
    wrap('drawArrays', (o, a) => { if (a[0] === 4) rec(a[2] / 3); return o.apply(gl, a); });
    wrap('drawElementsInstanced', (o, a) => { if (a[0] === 4) rec((a[1] / 3) * a[4]); return o.apply(gl, a); });
    wrap('drawArraysInstanced', (o, a) => { if (a[0] === 4) rec((a[2] / 3) * a[3]); return o.apply(gl, a); });
    window.__p73End = endCurPass;
    return gl;
  };
  window.__p73Measure = async (stepFn) => {
    st.passLog = []; st.curPass = null; st.active = true;
    const t0 = performance.now();
    stepFn();
    const cpuMs = +(performance.now() - t0).toFixed(2);
    window.__p73End();
    st.active = false;
    st.gl.finish();
    const out = [];
    for (const p of st.passLog) {
      let ms = 0;
      if (p.q && st.ext) {
        for (let k = 0; k < 50 && !st.gl.getQueryParameter(p.q, st.gl.QUERY_RESULT_AVAILABLE); k++) await new Promise((r) => setTimeout(r, 2));
        ms = +(st.gl.getQueryParameter(p.q, st.gl.QUERY_RESULT) / 1e6).toFixed(3);
        st.gl.deleteQuery(p.q);
      }
      if (p.draws > 0 || ms > 0.02) out.push({ fbo: p.fbo, vp: p.vp, draws: p.draws, tris: Math.round(p.tris), ms, progs: p.progs });
    }
    return { cpuMs, totalGpuMs: +out.reduce((s, p) => s + p.ms, 0).toFixed(3), passes: out };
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

  const res = await page.evaluate(async () => {
    const sp = window.__silverPalace;
    sp.setLoopPaused(true);
    sp.setView('arcade');
    for (let i = 0; i < 30; i++) sp.stepBenchmarkFrame(0.016, { forwardDist: 0.05 });

    const out = {};
    for (const v of ['arcade', 'mirror_cloister', 'sky_bridge', 'imperial_hall']) {
      sp.setView(v);
      for (let i = 0; i < 4; i++) sp.stepBenchmarkFrame(0.016);
      out[v] = await window.__p73Measure(() => sp.stepBenchmarkFrame(0.016, { forwardDist: 0.22 }));
    }
    return out;
  });

  for (const [v, data] of Object.entries(res)) {
    console.log(`\n========== c72 [${v}] CPU=${data.cpuMs}ms | GPU=${data.totalGpuMs}ms ==========`);
    for (const p of data.passes) {
      if (p.ms >= 0.025 || p.draws >= 5) {
        console.log(`  ${p.fbo.padEnd(7)} vp=${p.vp.padEnd(10)} draws=${String(p.draws).padStart(4)} tris=${String(p.tris).padStart(8)} ms=${p.ms.toFixed(3)}`);
        const topProgs = Object.entries(p.progs).sort((a, b) => b[1].t - a[1].t).slice(0, 8);
        if (topProgs.length > 1) {
          for (const [pn, ps] of topProgs) {
            console.log(`      - ${pn.padEnd(28)} draws=${String(ps.d).padStart(3)} tris=${(ps.t / 1e6).toFixed(3)}M`);
          }
        }
      }
    }
  }
  await ctx.close();
} finally {
  await browser.close();
  server.close();
}
