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
  const st = { gl: null, ext: null, active: false, fboMap: new Map(), nextId: 1, curFbo: 'SCREEN', curVp: [0, 0], passLog: [], curPass: null, texList: [], bufBytes: new Map(), boundTex: null, boundBuf: {} };
  window.__p70 = st;
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, a) {
    const gl = orig.call(this, t, a);
    if (!gl || (t !== 'webgl2' && t !== 'webgl') || st.gl) return gl;
    st.gl = gl;
    st.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const wrap = (n, fn) => { const o = gl[n]; if (o) gl[n] = function (...args) { return fn.call(this, o, args); }; };

    wrap('bindTexture', (o, args) => { st.boundTex = args[1]; return o.apply(gl, args); });
    wrap('bindBuffer', (o, args) => { st.boundBuf[args[0]] = args[1]; return o.apply(gl, args); });
    wrap('deleteBuffer', (o, args) => { st.bufBytes.delete(args[0]); return o.apply(gl, args); });
    wrap('bufferData', (o, args) => {
      const b = st.boundBuf[args[0]];
      if (b) st.bufBytes.set(b, typeof args[1] === 'number' ? args[1] : (args[1]?.byteLength || 0));
      return o.apply(gl, args);
    });
    wrap('texStorage2D', (o, args) => {
      if (st.boundTex) st.texList.push({ op: 'storage', fmt: '0x' + args[2].toString(16), w: args[3], h: args[4], levels: args[1] });
      return o.apply(gl, args);
    });
    wrap('texImage2D', (o, args) => {
      if (st.boundTex && args[1] === 0) {
        let w = 0, h = 0;
        if (typeof args[3] === 'number') { w = args[3]; h = args[4]; } else if (args[5]?.width) { w = args[5].width; h = args[5].height; }
        if (w >= 256 || h >= 256) st.texList.push({ op: 'image', fmt: '0x' + args[2].toString(16), w, h });
      }
      return o.apply(gl, args);
    });

    const endCurPass = () => {
      if (st.curPass && st.ext) {
        gl.endQuery(st.ext.TIME_ELAPSED_EXT);
        st.curPass = null;
      }
    };
    const startPass = (fboName) => {
      if (!st.active) return;
      endCurPass();
      const q = st.ext ? gl.createQuery() : null;
      if (q) gl.beginQuery(st.ext.TIME_ELAPSED_EXT, q);
      st.curPass = { fbo: fboName, vp: `${st.curVp[0]}x${st.curVp[1]}`, draws: 0, tris: 0, q };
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
    };
    wrap('drawElements', (o, a) => { if (a[0] === 4) rec(a[1] / 3); return o.apply(gl, a); });
    wrap('drawArrays', (o, a) => { if (a[0] === 4) rec(a[2] / 3); return o.apply(gl, a); });
    wrap('drawElementsInstanced', (o, a) => { if (a[0] === 4) rec((a[1] / 3) * a[4]); return o.apply(gl, a); });
    wrap('drawArraysInstanced', (o, a) => { if (a[0] === 4) rec((a[2] / 3) * a[3]); return o.apply(gl, a); });
    window.__p70End = endCurPass;
    return gl;
  };
  window.__p70MeasurePass = async (stepFn) => {
    st.passLog = []; st.curPass = null; st.active = true;
    stepFn();
    window.__p70End();
    st.active = false;
    st.gl.finish();
    const out = [];
    for (const p of st.passLog) {
      let ms = 0;
      if (p.q && st.ext) {
        for (let k = 0; k < 40 && !st.gl.getQueryParameter(p.q, st.gl.QUERY_RESULT_AVAILABLE); k++) await new Promise((r) => setTimeout(r, 2));
        ms = +(st.gl.getQueryParameter(p.q, st.gl.QUERY_RESULT) / 1e6).toFixed(3);
        st.gl.deleteQuery(p.q);
      }
      if (p.draws > 0 || ms > 0.02) out.push({ fbo: p.fbo, vp: p.vp, draws: p.draws, tris: Math.round(p.tris), ms });
    }
    return out;
  };
};

const { server, url } = await serveStatic(DIST_DIR);
const browser = await chromium.launch({
  executablePath: CHROME_PATH, headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-webgl']
});

try {
  for (const dpr of [2]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: dpr });
    await ctx.addInitScript(HOOK);
    const page = await ctx.newPage();
    await page.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.__silverPalace?.ready === true, { timeout: 60000 });

    const res = await page.evaluate(async () => {
      const sp = window.__silverPalace;
      sp.setLoopPaused(true);
      // Warmup 30 frames to lock GPU P0 clock
      sp.setView('arcade');
      for (let i = 0; i < 30; i++) sp.stepBenchmarkFrame(0.016, { forwardDist: 0.05 });

      const views = {};
      for (const v of ['arcade', 'mirror_cloister', 'sky_bridge', 'imperial_hall']) {
        sp.setView(v);
        for (let i = 0; i < 5; i++) sp.stepBenchmarkFrame(0.016);
        // Step forward 0.20m so mirror updates on this frame
        const passes = await window.__p70MeasurePass(() => sp.stepBenchmarkFrame(0.016, { forwardDist: 0.20 }));
        const totalMs = +passes.reduce((s, p) => s + p.ms, 0).toFixed(2);
        views[v] = { totalMs, passes };
      }
      // Top textures & buffer total
      const bufs = [...window.__p70.bufBytes.values()].sort((a, b) => b - a);
      const bufTotalMB = +(bufs.reduce((s, v) => s + v, 0) / 1048576).toFixed(1);
      return { views, bufCount: bufs.length, bufTotalMB, topBufsMB: bufs.slice(0, 12).map((x) => +(x / 1048576).toFixed(2)), largeTexCount: window.__p70.texList.length, largeTexSample: window.__p70.texList.slice(0, 20) };
    });

    console.log(`\n========== c70 PER-PASS BREAKDOWN @ 1440x860 DPR=${dpr} (${1440 * dpr}x${860 * dpr}) ==========`);
    if (dpr === 2) {
      console.log(`  Buffers: count=${res.bufCount}, total=${res.bufTotalMB}MB, top12MB=${JSON.stringify(res.topBufsMB)}`);
      console.log(`  Large Textures (>=256px): count=${res.largeTexCount}`);
      for (const t of res.largeTexSample) console.log(`    tex: ${t.op} ${t.w}x${t.h} fmt=${t.fmt} lvls=${t.levels || 1}`);
    }
    for (const [v, data] of Object.entries(res.views)) {
      console.log(`\n  [${v}] total=${data.totalMs}ms`);
      for (const p of data.passes) {
        if (p.ms >= 0.03 || p.draws >= 5) {
          console.log(`    ${p.fbo.padEnd(7)} vp=${p.vp.padEnd(10)} draws=${String(p.draws).padStart(4)} tris=${String(p.tris).padStart(8)} ms=${p.ms.toFixed(3)}`);
        }
      }
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
