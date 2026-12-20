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
    if (!gl || (type !== 'webgl2' && type !== 'webgl') || gl.__c78Prof) return gl;
    gl.__c78Prof = true;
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
        if (src.includes('uWireScale')) name = 'WireMesh_Trans';
        else if (src.includes('vWireUv.x > -15.0')) name = 'farCompound_Lambert';
        else if (src.includes('fPat') && !src.includes('evalSilverRad')) name = 'farPlinth_Lambert';
        else if (src.includes('_frSun') && !src.includes('vWireUv.x > -15.0')) name = 'farRoof_Lambert';
        else if (src.includes('evalSilverRad')) {
          const hasAT = src.includes('#define USE_ALPHATEST');
          const hasNM = src.includes('#define USE_NORMALMAP');
          if (hasAT) name = 'Filigree_AlphaTest_PBR';
          else if (src.includes('_spIsFloor')) name = 'Stone_FloorWall_PBR';
          else if (src.includes('cliffSteep')) name = 'MountainRock_PBR';
          else if (src.includes('_mPat')) name = 'SolidSilver_Metal_PBR';
          else name = hasNM ? 'SimpleNM_PBR' : 'Lod1OrMirrorFb_PBR';
        }
        else if (src.includes('tBakedSky')) name = 'BakedSky';
        else if (src.includes('tChannelTopMap')) name = 'VolCloud_SeaRaymarch';
        else if (src.includes('tNoise3D')) name = 'VolCloud_CumulusDomes';
        else if (src.includes('tHistory')) name = 'TAA_Fused';
        else if (src.includes('silverRRTFit')) name = 'Grade_Final';
        else if (src.includes('uPaneCount')) name = 'MirrorWall_Surf';
        else if (src.includes('basinCol')) name = 'MirrorPool_Surf';
        else if (src.includes('rightForegroundSun')) name = 'AvenueSheen_Surf';
        else if (src.includes('waterRimCol')) name = 'WaterRippleVeil';
        else if (src.includes('mullion')) name = 'HorizonMirrorGlass';
        else if (src.includes('scatterBoost')) name = 'SunShafts_FX';
        else if (src.includes('vanishingGlow') || src.includes('core = exp(-r * r * 9.5)')) name = 'VanishingHalo_FX';
        else if (src.includes('luminosityThreshold')) name = 'Bloom_HighPass';
        else if (src.includes('bloomStrength')) name = 'Bloom_Composite';
        else if (src.includes('KERNEL_RADIUS')) name = 'Bloom_Blur';
        else if (src.includes('gtao') || src.includes('SAMPLES') && src.includes('tDepth') && src.includes('distanceFallOff')) name = 'GTAO_Core';
        else if (src.includes('depthPhi') || src.includes('lumaPhi')) name = 'GTAO_PoissonDenoise';
        else if (src.includes('#define DEPTH_PACKING')) name = 'ShadowDepth';
        else if (src.includes('uCloudSea') || src.includes('cloudAlpha') || src.includes('foam')) name = 'CloudSeaOrWaterfall';
        else name = 'Misc_' + src.slice(0, 60).replace(/\s+/g, ' ');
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
      const w = curVp[2], h = curVp[3];
      const vpKey = w === 2880 ? 'MAIN' : w === 2048 ? 'SHADOW' : (w === 768 || w === 512) ? `MIRROR_${w}` : `POST_${w}x${h}`;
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

    window.__c78Prof = {
      start: () => { buckets = []; activeBucket = null; rec = true; },
      stop: async () => {
        endBucket();
        rec = false;
        gl.finish();
        const agg = {};
        for (const b of buckets) {
          let ms = 0;
          if (ext && b.q) {
            for (let k = 0; k < 25; k++) {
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
        return agg;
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

// Warm GPU clocks
await page.evaluate(() => {
  const sp = window.__silverPalace;
  sp.setLoopPaused(true);
  sp.setView('arcade');
  for (let i = 0; i < 30; i++) sp.stepBenchmarkFrame(0.016, { forwardDist: 0.1 });
});

async function profileMulti(label, setupFn, stepFn, frames = 10) {
  const sum = await page.evaluate(async ({ setupCode, stepCode, frames }) => {
    const sp = window.__silverPalace;
    eval(setupCode);
    for (let i = 0; i < 6; i++) eval(stepCode);
    const total = {};
    for (let f = 0; f < frames; f++) {
      window.__c78Prof.start();
      eval(stepCode);
      const agg = await window.__c78Prof.stop();
      for (const [k, v] of Object.entries(agg)) {
        if (!total[k]) total[k] = { draws: 0, tris: 0, ms: 0 };
        total[k].draws += v.draws;
        total[k].tris += v.tris;
        total[k].ms += v.ms;
      }
    }
    return Object.entries(total).map(([tag, v]) => ({
      tag,
      draws: +(v.draws / frames).toFixed(1),
      trisM: +(v.tris / frames / 1e6).toFixed(3),
      ms: +(v.ms / frames).toFixed(3)
    })).sort((a, b) => b.ms - a.ms);
  }, { setupCode: setupFn, stepCode: stepFn, frames });

  const tot = sum.reduce((s, r) => s + r.ms, 0);
  const byStage = {};
  for (const r of sum) {
    const st = r.tag.split('::')[0];
    byStage[st] = (byStage[st] || 0) + r.ms;
  }
  console.log(`\n========== ${label} (avg ${frames}f, TOTAL GPU = ${tot.toFixed(3)}ms) ==========`);
  console.log('  STAGES:', Object.entries(byStage).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k}=${v.toFixed(3)}ms(${(v/tot*100).toFixed(1)}%)`).join(' | '));
  for (const r of sum.slice(0, 18)) {
    console.log(`  ${r.tag.padEnd(42)} d=${String(r.draws).padStart(5)} tris=${String(r.trisM).padStart(6)}M  ms=${r.ms.toFixed(3)} (${(r.ms/tot*100).toFixed(1)}%)`);
  }
}

await profileMulti('WALK_ARCADE', `sp.setView('arcade')`, `sp.stepBenchmarkFrame(0.016, { forwardDist: 0.35 })`, 12);
await profileMulti('WALK_SKY_BRIDGE', `sp.setView('sky_bridge')`, `sp.stepBenchmarkFrame(0.016, { forwardDist: 0.35 })`, 12);
await profileMulti('WALK_MIRROR_CLOISTER', `sp.setView('mirror_cloister')`, `sp.stepBenchmarkFrame(0.016, { forwardDist: 0.35 })`, 12);
await profileMulti('TOUR_15_SPOTS', `window.__ti = 0;`, `sp.setTourAt((window.__ti++ * 0.06) % 0.96); sp.stepBenchmarkFrame(0.016, { forwardDist: 0.3 });`, 15);

await browser.close();
srv.close();
