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

// Measure BOTH:
// 1. High-frequency 25ms JS heap trajectory during boot (peak transient heap + post-boot + post-GC!)
// 2. Exact per-FBO + per-pass GPU time & exact material-name draw/tri breakdown in Main Pass & Mirror Pass!
const PROBE = () => {
  window.__heapSamples = [];
  const t0 = performance.now();
  const sampleHeap = () => {
    if (performance.memory) {
      window.__heapSamples.push({
        t: Math.round(performance.now() - t0),
        usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1),
        totalMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(1)
      });
    }
  };
  sampleHeap();
  window.__heapTimer = setInterval(sampleHeap, 25);

  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const gl = origGetContext.call(this, type, attrs);
    if (!gl || (type !== 'webgl2' && type !== 'webgl') || gl.__c75Hooked) return gl;
    gl.__c75Hooked = true;
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const progSrc = new Map();
    const shaderSrc = new Map();
    const origShaderSrc = gl.shaderSource.bind(gl);
    gl.shaderSource = (s, src) => { shaderSrc.set(s, src); return origShaderSrc(s, src); };
    const origAttach = gl.attachShader.bind(gl);
    gl.attachShader = (p, s) => {
      const src = shaderSrc.get(s) || '';
      if (src.includes('gl_FragColor') || src.includes('pc_fragColor')) progSrc.set(p, src);
      return origAttach(p, s);
    };
    let curProg = null;
    const origUse = gl.useProgram.bind(gl);
    gl.useProgram = (p) => { curProg = p; return origUse(p); };

    const classify = (p) => {
      const s = progSrc.get(p) || '';
      if (!s) return 'unknown';
      if (s.includes('evalFilteredGrid') && s.includes('uWireScale')) return 'WireMesh_Trans';
      if (s.includes('vWireUv.x > -15.0')) return 'farCompound_Lambert';
      if (s.includes('uFogDistStart') && s.includes('USE_ALPHATEST')) return 'Filigree_AlphaTest';
      if (s.includes('uFogDistStart') && s.includes('evalSilverRad') && s.includes('_mPat')) return 'SolidSilver_PBR_Metal';
      if (s.includes('uFogDistStart') && s.includes('evalSilverRad') && s.includes('_spIsFloor')) return 'Stone_PBR';
      if (s.includes('uFogDistStart') && s.includes('evalSilverRad') && s.includes('cliffSteep')) return 'Rock_PBR';
      if (s.includes('uFogDistStart') && s.includes('evalSilverRad')) return 'Other_PBR';
      if (s.includes('uFogDistStart')) return 'Other_Lambert';
      if (s.includes('tBakedSky')) return 'BakedSky';
      if (s.includes('gtao')) return 'GTAO';
      if (s.includes('uCloud')) return 'VolumetricClouds';
      if (s.includes('tHistory')) return 'TAA_Composite';
      if (s.includes('bloom') || s.includes('gaussian')) return 'Bloom';
      return 'PostOrMirrorOrFX';
    };

    let recording = false;
    let curFbo = null;
    const fboIds = new Map();
    let nextFbo = 1;
    let curVp = [0, 0, 0, 0];
    let passes = [];
    let curPass = null;
    const origVp = gl.viewport.bind(gl);
    gl.viewport = (x, y, w, h) => { curVp = [x, y, w, h]; return origVp(x, y, w, h); };

    const endCurPass = () => {
      if (curPass && ext && curPass.q) gl.endQuery(ext.TIME_ELAPSED_EXT);
      curPass = null;
    };
    const origBindFbo = gl.bindFramebuffer.bind(gl);
    gl.bindFramebuffer = (t, obj) => {
      if (recording && (t === 0x8D40 || t === 0x8CA9)) {
        if (obj !== curFbo) {
          endCurPass();
          curFbo = obj;
          if (obj && !fboIds.has(obj)) fboIds.set(obj, nextFbo++);
          const id = obj ? `FBO#${fboIds.get(obj)}` : 'SCREEN';
          const q = ext ? gl.createQuery() : null;
          if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
          curPass = { id, vp: [...curVp], draws: 0, tris: 0, byMat: {}, q };
          passes.push(curPass);
        }
      }
      return origBindFbo(t, obj);
    };

    const tally = (tris) => {
      if (!recording || !curPass) return;
      curPass.vp = [...curVp];
      curPass.draws++;
      curPass.tris += tris;
      const m = classify(curProg);
      if (!curPass.byMat[m]) curPass.byMat[m] = { draws: 0, tris: 0 };
      curPass.byMat[m].draws++;
      curPass.byMat[m].tris += tris;
    };
    const origEl = gl.drawElements.bind(gl);
    gl.drawElements = (m, c, t, o) => { tally(c / 3); return origEl(m, c, t, o); };
    const origInst = gl.drawElementsInstanced.bind(gl);
    gl.drawElementsInstanced = (m, c, t, o, ic) => { tally((c / 3) * ic); return origInst(m, c, t, o, ic); };
    const origArr = gl.drawArrays.bind(gl);
    gl.drawArrays = (m, f, c) => { tally(c / 3); return origArr(m, f, c); };

    window.__c75GL = {
      start: () => { passes = []; curFbo = Symbol('init'); recording = true; },
      stop: async () => {
        endCurPass();
        recording = false;
        gl.finish();
        const out = [];
        for (const p of passes) {
          let ms = null;
          if (ext && p.q) {
            for (let k = 0; k < 20; k++) {
              if (gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) break;
              await new Promise((r) => setTimeout(r, 2));
            }
            if (gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) {
              ms = +(gl.getQueryParameter(p.q, gl.QUERY_RESULT) / 1e6).toFixed(3);
            }
            gl.deleteQuery(p.q);
          }
          out.push({ id: p.id, vp: `${p.vp[2]}x${p.vp[3]}`, draws: p.draws, tris: Math.round(p.tris), ms, byMat: p.byMat });
        }
        return out;
      }
    };
    return gl;
  };
};

const { srv, port } = await serve(join(ROOT, 'dist'));
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--js-flags=--expose-gc']
});

for (const isMob of [false, true]) {
  const ctx = await browser.newContext({
    viewport: isMob ? { width: 390, height: 844 } : { width: 1440, height: 860 },
    deviceScaleFactor: 2
  });
  await ctx.addInitScript(PROBE);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await page.goto(`http://127.0.0.1:${port}/?ui=0${isMob ? '&mobile=1' : ''}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace?.ready, { timeout: 60000 });
  await page.waitForTimeout(250);

  const bootHeap = await page.evaluate(() => {
    clearInterval(window.__heapTimer);
    const s = window.__heapSamples;
    const peakUsed = Math.max(...s.map((x) => x.usedMB));
    const peakTotal = Math.max(...s.map((x) => x.totalMB));
    const endUsed = s[s.length - 1]?.usedMB;
    return {
      bootTimings: window.__silverPalace.bootTimings,
      peakUsedMB: peakUsed,
      peakTotalMB: peakTotal,
      endUsedMB: endUsed,
      sampleCount: s.length,
      timeline: s.filter((_, i) => i % Math.max(1, Math.floor(s.length / 18)) === 0 || i === s.length - 1)
    };
  });
  await cdp.send('HeapProfiler.collectGarbage');
  await page.waitForTimeout(150);
  const afterGC = await page.evaluate(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(1));
  console.log(`\n========== ${isMob ? 'MOBILE' : 'RETINA'} BOOT TRANSIENT HEAP ==========`);
  console.log(JSON.stringify({ ...bootHeap, afterGCMB: afterGC }, null, 2));

  if (!isMob) {
    // Detailed per-FBO + per-material GPU breakdown on arcade & sky_bridge!
    for (const v of ['arcade', 'sky_bridge', 'mirror_cloister']) {
      const passes = await page.evaluate(async (vid) => {
        const sp = window.__silverPalace;
        sp.setLoopPaused(true);
        sp.setView(vid);
        sp.stepBenchmarkFrame(0.016, { forwardDist: 0.35 });
        window.__c75GL.start();
        sp.stepBenchmarkFrame(0.016, { forwardDist: 0.35 });
        return await window.__c75GL.stop();
      }, v);
      const totMs = passes.reduce((s, p) => s + (p.ms || 0), 0);
      console.log(`\n========== RETINA [${v}] TOTAL GPU=${totMs.toFixed(3)}ms ==========`);
      for (const p of passes) {
        if (p.draws === 0 && (p.ms || 0) < 0.01) continue;
        console.log(`  ${p.id.padEnd(7)} vp=${p.vp.padEnd(10)} draws=${String(p.draws).padStart(3)} tris=${String(p.tris).padStart(8)} ms=${p.ms}`);
        const mats = Object.entries(p.byMat).sort((a, b) => b[1].tris - a[1].tris);
        if (p.draws > 5) {
          for (const [mk, mv] of mats) {
            console.log(`     - ${mk.padEnd(24)} draws=${String(mv.draws).padStart(3)} tris=${(mv.tris / 1e6).toFixed(3)}M`);
          }
        }
      }
    }
  }
  await ctx.close();
}

await browser.close();
srv.close();
