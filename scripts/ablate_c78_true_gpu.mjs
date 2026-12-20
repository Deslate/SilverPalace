import { createServer } from 'http';
import { readFileSync, existsSync, statSync } from 'fs';
import { extname, join, resolve } from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css' };

function serve(dir) {
  return new Promise((res) => {
    const srv = createServer((req, resp) => {
      const u = (req.url || '/').split('?')[0];
      let fp = join(dir, u === '/' ? 'index.html' : u);
      if (!existsSync(fp) || statSync(fp).isDirectory()) fp = join(dir, 'index.html');
      resp.writeHead(200, { 'Content-Type': MIME[extname(fp)] || 'application/octet-stream' });
      resp.end(readFileSync(fp));
    });
    srv.listen(0, '127.0.0.1', () => res({ srv, port: srv.address().port }));
  });
}

const HOOK = () => {
  const origGC = HTMLCanvasElement.prototype.getContext;
  const st = { gl: null, tq: null, draws: 0, tris: 0, fboBinds: 0, progSwitches: 0 };
  HTMLCanvasElement.prototype.getContext = function (t, o) {
    const gl = origGC.call(this, t, o);
    if (!gl || t !== 'webgl2' || gl.__ab78) return gl;
    gl.__ab78 = true;
    st.gl = gl;
    st.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const origDA = gl.drawArrays.bind(gl);
    const origDE = gl.drawElements.bind(gl);
    const origDEI = gl.drawElementsInstanced.bind(gl);
    const origFB = gl.bindFramebuffer.bind(gl);
    const origUP = gl.useProgram.bind(gl);
    gl.drawArrays = (m, f, c) => { st.draws++; if (m === 4) st.tris += c / 3; return origDA(m, f, c); };
    gl.drawElements = (m, c, ty, off) => { st.draws++; if (m === 4) st.tris += c / 3; return origDE(m, c, ty, off); };
    gl.drawElementsInstanced = (m, c, ty, off, ic) => { st.draws++; if (m === 4) st.tris += (c / 3) * ic; return origDEI(m, c, ty, off, ic); };
    gl.bindFramebuffer = (t2, fb) => { st.fboBinds++; return origFB(t2, fb); };
    gl.useProgram = (p) => { st.progSwitches++; return origUP(p); };
    return gl;
  };
  window.__ab78 = {
    async measure(fn, runs = 16) {
      const arr = [];
      for (let i = 0; i < runs; i++) {
        st.draws = 0; st.tris = 0; st.fboBinds = 0; st.progSwitches = 0;
        const q = st.gl.createQuery();
        st.gl.beginQuery(st.tq.TIME_ELAPSED_EXT, q);
        const t0 = performance.now();
        fn(i);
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
        arr.push({ gpuMs, cpuMs, draws: st.draws, trisM: +(st.tris / 1e6).toFixed(2), fbo: st.fboBinds, prg: st.progSwitches });
      }
      arr.sort((a, b) => a.gpuMs - b.gpuMs);
      const m = arr[Math.floor(arr.length / 2)];
      const avgGpu = arr.reduce((s, x) => s + x.gpuMs, 0) / arr.length;
      const avgCpu = arr.reduce((s, x) => s + x.cpuMs, 0) / arr.length;
      const avgTris = arr.reduce((s, x) => s + x.trisM, 0) / arr.length;
      const avgDraws = arr.reduce((s, x) => s + x.draws, 0) / arr.length;
      return {
        medGpu: +m.gpuMs.toFixed(3),
        avgGpu: +avgGpu.toFixed(3),
        avgCpu: +avgCpu.toFixed(2),
        draws: Math.round(avgDraws),
        trisM: +avgTris.toFixed(2),
        fbo: m.fbo,
        prg: m.prg
      };
    }
  };
};

const { srv, port } = await serve(join(ROOT, 'dist'));
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist']
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
await ctx.addInitScript(HOOK);
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${port}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction(() => window.__silverPalace?.ready, { timeout: 60000 });

// Warm GPU clocks thoroughly
await page.evaluate(() => {
  const sp = window.__silverPalace;
  sp.setLoopPaused(true);
  sp.setView('arcade');
  for (let i = 0; i < 40; i++) sp.stepBenchmarkFrame(0.016, { forwardDist: 0.08 });
});

for (const view of ['arcade', 'sky_bridge', 'mirror_cloister']) {
  const out = await page.evaluate(async (v) => {
    const sp = window.__silverPalace;
    const ab = window.__ab78;
    const runCase = async (flags = {}, move = true) => {
      sp.setView(v);
      sp.setDebugFlags({ gtao: true, bloom: true, mirrors: true, distant: true, mid: true, shadows: true, horizon: true, clouds: true, ...flags });
      for (let i = 0; i < 4; i++) sp.stepBenchmarkFrame(0.016, move ? { forwardDist: 0.15 } : {});
      return await ab.measure(() => sp.stepBenchmarkFrame(0.016, move ? { forwardDist: 0.15 } : {}), 16);
    };
    const res = {};
    res.FULL_MOVE = await runCase({}, true);
    res.FULL_IDLE = await runCase({}, false);
    for (const fl of ['mirrors', 'shadows', 'distant', 'mid', 'clouds', 'gtao', 'bloom']) {
      res['no_' + fl] = await runCase({ [fl]: false }, true);
    }
    sp.setDebugFlags({ gtao: true, bloom: true, mirrors: true, distant: true, mid: true, shadows: true, horizon: true, clouds: true });
    sp.setTaaEnabled(false);
    res.no_taa = await runCase({}, true);
    sp.setTaaEnabled(true);
    return res;
  }, view);

  const b = out.FULL_MOVE;
  console.log(`\n========== [${view}] TRUE FULL-FRAME GPU ABLATION (Retina 2880x1720, 16f avg/med) ==========`);
  console.log(`  FULL_MOVE : med=${b.medGpu}ms avg=${b.avgGpu}ms cpu=${b.avgCpu}ms | draws=${b.draws} tris=${b.trisM}M fbo=${b.fbo} prg=${b.prg}`);
  console.log(`  FULL_IDLE : med=${out.FULL_IDLE.medGpu}ms avg=${out.FULL_IDLE.avgGpu}ms cpu=${out.FULL_IDLE.avgCpu}ms | draws=${out.FULL_IDLE.draws} tris=${out.FULL_IDLE.trisM}M`);
  for (const k of Object.keys(out)) {
    if (!k.startsWith('no_')) continue;
    const x = out[k];
    const dMed = b.medGpu - x.medGpu;
    const dAvg = b.avgGpu - x.avgGpu;
    const pct = (dAvg / Math.max(b.avgGpu, 0.001)) * 100;
    console.log(`  ${k.padEnd(10)}: med=${x.medGpu}ms avg=${x.avgGpu}ms | SAVED avg=${dAvg.toFixed(3)}ms (${pct.toFixed(1)}%) med=${dMed.toFixed(3)}ms | d=${x.draws} tris=${x.trisM}M`);
  }
}

await browser.close();
srv.close();
