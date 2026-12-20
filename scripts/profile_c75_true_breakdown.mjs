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
  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const gl = origGetContext.call(this, type, attrs);
    if (!gl || (type !== 'webgl2' && type !== 'webgl') || gl.__c75bHooked) return gl;
    gl.__c75bHooked = true;
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const shaderSrc = new Map();
    const progName = new Map();
    const origShaderSrc = gl.shaderSource.bind(gl);
    gl.shaderSource = (s, src) => { shaderSrc.set(s, src); return origShaderSrc(s, src); };
    const origAttach = gl.attachShader.bind(gl);
    gl.attachShader = (p, s) => {
      const src = shaderSrc.get(s) || '';
      if (src.includes('gl_FragColor') || src.includes('pc_fragColor')) {
        let name = 'Other';
        if (src.includes('uWireScale')) name = 'WireMesh_Trans_PBR';
        else if (src.includes('vWireUv.x > -15.0')) name = 'farCompound_Lambert';
        else if (src.includes('#define USE_ALPHATEST') || src.includes('alphaTest')) name = 'Filigree_AlphaTest_PBR';
        else if (src.includes('_mPat')) name = 'SolidSilver_Metal_PBR';
        else if (src.includes('_spIsFloor')) name = 'Stone_FloorWall_PBR';
        else if (src.includes('cliffSteep')) name = 'MountainRock_PBR';
        else if (src.includes('fPat') && !src.includes('evalSilverRad')) name = 'farPlinth_Lambert';
        else if (src.includes('evalSilverRad')) name = 'Simple_PBR';
        else if (src.includes('tBakedSky')) name = 'BakedSky';
        else if (src.includes('uCloud')) name = 'VolumetricClouds';
        else if (src.includes('tHistory')) name = 'TAA_Composite';
        else if (src.includes('silverRRTFit')) name = 'Grade_Final';
        else if (src.includes('LinearMirror') || src.includes('uMirrorTint') || src.includes('tDiffuse')) name = 'MirrorOrPost';
        progName.set(p, name);
      }
      return origAttach(p, s);
    };
    let curProg = null;
    const origUse = gl.useProgram.bind(gl);
    gl.useProgram = (p) => { curProg = p; return origUse(p); };

    let rec = false;
    let curVp = [0, 0, 0, 0];
    const origVp = gl.viewport.bind(gl);
    gl.viewport = (x, y, w, h) => { curVp = [x, y, w, h]; return origVp(x, y, w, h); };

    let activeBucket = null;
    let buckets = [];
    const endBucket = () => {
      if (activeBucket && ext && activeBucket.q) gl.endQuery(ext.TIME_ELAPSED_EXT);
      activeBucket = null;
    };
    const ensureBucket = (tag) => {
      if (!activeBucket || activeBucket.tag !== tag) {
        endBucket();
        const q = ext ? gl.createQuery() : null;
        if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        activeBucket = { tag, draws: 0, tris: 0, q };
        buckets.push(activeBucket);
      }
    };
    const onDraw = (tris) => {
      if (!rec) return;
      const vpKey = curVp[2] === 2880 ? 'MAIN' : curVp[2] === 2048 ? 'SHADOW' : (curVp[2] === 768 || curVp[2] === 512) ? 'MIRROR' : `POST_${curVp[2]}x${curVp[3]}`;
      const mat = progName.get(curProg) || 'Unknown';
      ensureBucket(`${vpKey}::${mat}`);
      activeBucket.draws++;
      activeBucket.tris += tris;
    };
    const origEl = gl.drawElements.bind(gl);
    gl.drawElements = (m, c, t, o) => { onDraw(c / 3); return origEl(m, c, t, o); };
    const origInst = gl.drawElementsInstanced.bind(gl);
    gl.drawElementsInstanced = (m, c, t, o, ic) => { onDraw((c / 3) * ic); return origInst(m, c, t, o, ic); };
    const origArr = gl.drawArrays.bind(gl);
    gl.drawArrays = (m, f, c) => { onDraw(c / 3); return origArr(m, f, c); };

    window.__c75MatProf = {
      start: () => { buckets = []; activeBucket = null; rec = true; },
      stop: async () => {
        endBucket();
        rec = false;
        gl.finish();
        const agg = {};
        for (const b of buckets) {
          let ms = 0;
          if (ext && b.q) {
            for (let k = 0; k < 20; k++) {
              if (gl.getQueryParameter(b.q, gl.QUERY_RESULT_AVAILABLE)) break;
              await new Promise((r) => setTimeout(r, 2));
            }
            if (gl.getQueryParameter(b.q, gl.QUERY_RESULT_AVAILABLE)) {
              ms = gl.getQueryParameter(b.q, gl.QUERY_RESULT) / 1e6;
            }
            gl.deleteQuery(b.q);
          }
          if (!agg[b.tag]) agg[b.tag] = { draws: 0, tris: 0, ms: 0 };
          agg[b.tag].draws += b.draws;
          agg[b.tag].tris += b.tris;
          agg[b.tag].ms += ms;
        }
        return Object.entries(agg)
          .map(([tag, v]) => ({ tag, draws: v.draws, trisM: +(v.tris / 1e6).toFixed(3), ms: +v.ms.toFixed(3) }))
          .sort((a, b) => b.ms - a.ms);
      }
    };
    return gl;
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

// Warm GPU clocks for 25 frames!
await page.evaluate(() => {
  const sp = window.__silverPalace;
  sp.setLoopPaused(true);
  sp.setView('arcade');
  for (let i = 0; i < 25; i++) sp.stepBenchmarkFrame(0.016, { forwardDist: 0.1 });
});

for (const v of ['arcade', 'sky_bridge', 'mirror_cloister', 'imperial_hall']) {
  const rows = await page.evaluate(async (vid) => {
    const sp = window.__silverPalace;
    sp.setView(vid);
    for (let i = 0; i < 8; i++) sp.stepBenchmarkFrame(0.016, { forwardDist: 0.25 });
    window.__c75MatProf.start();
    sp.stepBenchmarkFrame(0.016, { forwardDist: 0.25 });
    return await window.__c75MatProf.stop();
  }, v);
  const tot = rows.reduce((s, r) => s + r.ms, 0);
  console.log(`\n=== [${v}] BOOSTED GPU=${tot.toFixed(3)}ms ===`);
  for (const r of rows.slice(0, 14)) {
    console.log(`  ${r.tag.padEnd(34)} draws=${String(r.draws).padStart(3)} tris=${String(r.trisM).padStart(6)}M  ms=${r.ms.toFixed(3)} (${((r.ms / Math.max(tot, 0.001)) * 100).toFixed(1)}%)`);
  }
}

await browser.close();
srv.close();
