import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';
import http from 'http';
import fs from 'fs';
import path from 'path';

const distDir = 'D:/Projects/SilverPalace_Celestial_c67_20261220/_baselines/c66_dist';
const PORT = 5388;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json'
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const HOOK_SCRIPT = `
(() => {
  const origGetContext = HTMLCanvasElement.prototype.getContext;
  const stats = {
    buffers: new Map(),
    rbs: new Map(),
    texs: new Map(),
    frameDraws: 0,
    frameTris: 0,
    frameFbo: 0,
    gl: null,
    tq: null
  };
  const bppOf = (internalFormat) => {
    switch (internalFormat) {
      case 0x881A: return 8; // RGBA16F
      case 0x8814: return 16; // RGBA32F
      case 0x8058: case 0x8C43: case 0x1908: return 4; // RGBA8 / SRGB8_ALPHA8 / RGBA
      case 0x8229: case 0x822D: return 1; // R8 / R16F approx
      case 0x822E: return 4; // R32F
      case 0x822B: return 2; // RG8
      case 0x822F: return 4; // RG16F
      case 0x81A6: case 0x88F0: case 0x8CAC: return 4; // DEPTH_COMPONENT24 / DEPTH24_STENCIL8 / DEPTH_COMPONENT32F
      case 0x81A5: return 2; // DEPTH_COMPONENT16
      case 0x8CAD: return 5; // DEPTH32F_STENCIL8
      default: return 4;
    }
  };
  HTMLCanvasElement.prototype.getContext = function(type, opts) {
    const gl = origGetContext.call(this, type, opts);
    if (!gl || (type !== 'webgl2' && type !== 'webgl')) return gl;
    if (gl.__hooked) return gl;
    gl.__hooked = true;
    stats.gl = gl;
    stats.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');

    const origCreateBuf = gl.createBuffer.bind(gl);
    const origDelBuf = gl.deleteBuffer.bind(gl);
    const origBufData = gl.bufferData.bind(gl);
    let curBufs = {};
    const origBindBuf = gl.bindBuffer.bind(gl);
    gl.bindBuffer = (t, b) => { curBufs[t] = b; return origBindBuf(t, b); };
    gl.deleteBuffer = (b) => { stats.buffers.delete(b); return origDelBuf(b); };
    gl.bufferData = (t, data, u, ...rest) => {
      const b = curBufs[t];
      if (b) {
        const bytes = typeof data === 'number' ? data : (data?.byteLength || 0);
        stats.buffers.set(b, bytes);
      }
      return origBufData(t, data, u, ...rest);
    };

    let curRb = null;
    const origBindRb = gl.bindRenderbuffer.bind(gl);
    const origDelRb = gl.deleteRenderbuffer.bind(gl);
    const origRbStore = gl.renderbufferStorage.bind(gl);
    const origRbStoreMS = gl.renderbufferStorageMultisample?.bind(gl);
    gl.bindRenderbuffer = (t, rb) => { curRb = rb; return origBindRb(t, rb); };
    gl.deleteRenderbuffer = (rb) => { stats.rbs.delete(rb); return origDelRb(rb); };
    gl.renderbufferStorage = (t, ifmt, w, h) => {
      if (curRb) stats.rbs.set(curRb, { w, h, samples: 1, ifmt, bytes: w * h * bppOf(ifmt) });
      return origRbStore(t, ifmt, w, h);
    };
    if (origRbStoreMS) {
      gl.renderbufferStorageMultisample = (t, samples, ifmt, w, h) => {
        if (curRb) stats.rbs.set(curRb, { w, h, samples: Math.max(1, samples), ifmt, bytes: w * h * Math.max(1, samples) * bppOf(ifmt) });
        return origRbStoreMS(t, samples, ifmt, w, h);
      };
    }

    let curTex = {};
    const origBindTex = gl.bindTexture.bind(gl);
    const origDelTex = gl.deleteTexture.bind(gl);
    const origTexImg2D = gl.texImage2D.bind(gl);
    const origTexStore2D = gl.texStorage2D?.bind(gl);
    const origTexImg3D = gl.texImage3D?.bind(gl);
    const origTexStore3D = gl.texStorage3D?.bind(gl);
    const origGenMip = gl.generateMipmap.bind(gl);
    gl.bindTexture = (t, tex) => { curTex[t] = tex; return origBindTex(t, tex); };
    gl.deleteTexture = (tex) => { stats.texs.delete(tex); return origDelTex(tex); };
    gl.texImage2D = (...args) => {
      const t = args[0];
      const tex = curTex[t];
      if (tex && args.length >= 6 && typeof args[3] === 'number' && typeof args[4] === 'number') {
        const level = args[1];
        const ifmt = args[2];
        const w = args[3], h = args[4];
        if (level === 0) {
          stats.texs.set(tex, { w, h, d: 1, ifmt, mips: false, bytes: w * h * bppOf(ifmt) });
        }
      }
      return origTexImg2D(...args);
    };
    if (origTexStore2D) {
      gl.texStorage2D = (t, levels, ifmt, w, h) => {
        const tex = curTex[t];
        if (tex) {
          const factor = levels > 1 ? 1.333 : 1.0;
          stats.texs.set(tex, { w, h, d: 1, ifmt, mips: levels > 1, bytes: Math.round(w * h * bppOf(ifmt) * factor) });
        }
        return origTexStore2D(t, levels, ifmt, w, h);
      };
    }
    if (origTexImg3D) {
      gl.texImage3D = (t, level, ifmt, w, h, d, ...rest) => {
        const tex = curTex[t];
        if (tex && level === 0) stats.texs.set(tex, { w, h, d, ifmt, mips: false, bytes: w * h * d * bppOf(ifmt) });
        return origTexImg3D(t, level, ifmt, w, h, d, ...rest);
      };
    }
    if (origTexStore3D) {
      gl.texStorage3D = (t, levels, ifmt, w, h, d) => {
        const tex = curTex[t];
        if (tex) stats.texs.set(tex, { w, h, d, ifmt, mips: levels > 1, bytes: w * h * d * bppOf(ifmt) });
        return origTexStore3D(t, levels, ifmt, w, h, d);
      };
    }
    gl.generateMipmap = (t) => {
      const tex = curTex[t];
      const e = tex && stats.texs.get(tex);
      if (e && !e.mips) { e.mips = true; e.bytes = Math.round(e.bytes * 1.333); }
      return origGenMip(t);
    };

    const origBindFbo = gl.bindFramebuffer.bind(gl);
    gl.bindFramebuffer = (t, f) => { stats.frameFbo++; return origBindFbo(t, f); };
    const origDrawArrays = gl.drawArrays.bind(gl);
    const origDrawElems = gl.drawElements.bind(gl);
    const origDrawElemsInst = gl.drawElementsInstanced?.bind(gl);
    const origDrawArraysInst = gl.drawArraysInstanced?.bind(gl);
    gl.drawArrays = (m, f, c) => { stats.frameDraws++; if (m === 4) stats.frameTris += c / 3; return origDrawArrays(m, f, c); };
    gl.drawElements = (m, c, t, o) => { stats.frameDraws++; if (m === 4) stats.frameTris += c / 3; return origDrawElems(m, c, t, o); };
    if (origDrawElemsInst) gl.drawElementsInstanced = (m, c, t, o, ic) => { stats.frameDraws++; if (m === 4) stats.frameTris += (c / 3) * ic; return origDrawElemsInst(m, c, t, o, ic); };
    if (origDrawArraysInst) gl.drawArraysInstanced = (m, f, c, ic) => { stats.frameDraws++; if (m === 4) stats.frameTris += (c / 3) * ic; return origDrawArraysInst(m, f, c, ic); };

    const origGetExt = gl.getExtension.bind(gl);
    gl.getExtension = (name) => {
      const ext = origGetExt(name);
      if (name === 'WEBGL_multi_draw' && ext && !ext.__hooked) {
        ext.__hooked = true;
        const origMDE = ext.multiDrawElementsWEBGL.bind(ext);
        ext.multiDrawElementsWEBGL = (m, counts, co, t, offs, oo, dc) => {
          stats.frameDraws++;
          if (m === 4) {
            let sum = 0;
            for (let i = 0; i < dc; i++) sum += counts[co + i];
            stats.frameTris += sum / 3;
          }
          return origMDE(m, counts, co, t, offs, oo, dc);
        };
      }
      return ext;
    };

    return gl;
  };
  window.__prof = {
    stats,
    vramBreakdown() {
      const rbGroups = new Map();
      let rbTot = 0;
      for (const r of stats.rbs.values()) {
        rbTot += r.bytes;
        const k = r.w + 'x' + r.h + ' s' + r.samples + ' fmt0x' + r.ifmt.toString(16);
        const prev = rbGroups.get(k) || { count: 0, mb: 0 };
        prev.count++;
        prev.mb += r.bytes / 1048576;
        rbGroups.set(k, prev);
      }
      const texGroups = new Map();
      let texTot = 0;
      for (const t of stats.texs.values()) {
        texTot += t.bytes;
        const k = t.w + 'x' + t.h + (t.d > 1 ? 'x' + t.d : '') + ' fmt0x' + t.ifmt.toString(16) + (t.mips ? ' mip' : '');
        const prev = texGroups.get(k) || { count: 0, mb: 0 };
        prev.count++;
        prev.mb += t.bytes / 1048576;
        texGroups.set(k, prev);
      }
      let bufTot = 0;
      const topBufs = [];
      for (const b of stats.buffers.values()) {
        bufTot += b;
        topBufs.push(b / 1048576);
      }
      topBufs.sort((a, b) => b - a);
      return {
        totalMB: +((rbTot + texTot + bufTot) / 1048576).toFixed(1),
        bufMB: +(bufTot / 1048576).toFixed(1),
        bufCount: stats.buffers.size,
        top10BufsMB: topBufs.slice(0, 10).map((x) => +x.toFixed(2)),
        rbMB: +(rbTot / 1048576).toFixed(1),
        rbs: [...rbGroups.entries()].sort((a, b) => b[1].mb - a[1].mb).map(([k, v]) => [k, v.count, +v.mb.toFixed(1)]),
        texMB: +(texTot / 1048576).toFixed(1),
        topTexs: [...texGroups.entries()].sort((a, b) => b[1].mb - a[1].mb).slice(0, 18).map(([k, v]) => [k, v.count, +v.mb.toFixed(1)])
      };
    },
    async measureGpuMs(fn, runs = 6) {
      const gl = stats.gl;
      const tq = stats.tq;
      const times = [];
      for (let i = 0; i < runs; i++) {
        const q = tq ? gl.createQuery() : null;
        stats.frameDraws = 0;
        stats.frameTris = 0;
        stats.frameFbo = 0;
        if (q) gl.beginQuery(tq.TIME_ELAPSED_EXT, q);
        const t0 = performance.now();
        fn();
        const cpuMs = performance.now() - t0;
        if (q) gl.endQuery(tq.TIME_ELAPSED_EXT);
        gl.flush();
        let gpuMs = null;
        if (q) {
          for (let tries = 0; tries < 200; tries++) {
            if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
              gpuMs = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
              break;
            }
            await new Promise((r) => setTimeout(r, 2));
          }
          gl.deleteQuery(q);
        }
        times.push({ gpuMs, cpuMs, draws: stats.frameDraws, trisM: +(stats.frameTris / 1e6).toFixed(2), fbo: stats.frameFbo });
      }
      times.sort((a, b) => (a.gpuMs ?? 0) - (b.gpuMs ?? 0));
      const med = times[Math.floor(times.length / 2)];
      return med;
    }
  };
})();
`;

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
});

async function profileViewport(label, viewport, dpr, urlSuffix = '') {
  console.log(`\n================ ${label} (${viewport.width}x${viewport.height} @dpr=${dpr}) ================`);
  const context = await browser.newContext({ viewport, deviceScaleFactor: dpr, hasTouch: label === 'MOBILE' });
  const page = await context.newPage();
  await page.addInitScript(HOOK_SCRIPT);
  await page.goto(`http://127.0.0.1:${PORT}/?ui=0${urlSuffix}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace && window.__silverPalace.ready, { timeout: 60000 });
  await page.evaluate(() => window.__silverPalace.setLoopPaused(true));

  const res = await page.evaluate(async () => {
    const sp = window.__silverPalace;
    const prof = window.__prof;
    // Warm up mirrors across a couple views so lazy slots allocate
    for (const v of ['arcade', 'mirror_cloister', 'imperial_hall', 'imperial_interior', 'sky_bridge']) {
      sp.setView(v);
    }
    const vram = prof.vramBreakdown();
    const postSizes = sp.getPostSizes();
    const sceneProf = sp.getSceneProfile();

    // Ablation on imperial_hall and arcade (idle steady state + walking)
    const ablations = {};
    for (const viewId of ['arcade', 'mirror_cloister', 'imperial_hall', 'sky_bridge']) {
      sp.setView(viewId);
      sp.stepBenchmarkFrame(0.016, {}); // settle
      const fullIdle = await prof.measureGpuMs(() => sp.stepBenchmarkFrame(0.016, {}), 5);

      // Ablate individual passes on idle frame
      const flags = ['gtao', 'bloom', 'clouds', 'mirrors', 'distant', 'mid', 'horizon'];
      const deltas = {};
      for (const fl of flags) {
        sp.setDebugFlags({ [fl]: false });
        const m = await prof.measureGpuMs(() => sp.stepBenchmarkFrame(0.016, {}), 5);
        sp.setDebugFlags({ [fl]: true });
        deltas[fl] = {
          gpuMs: +(m.gpuMs || 0).toFixed(2),
          savedMs: +((fullIdle.gpuMs || 0) - (m.gpuMs || 0)).toFixed(2),
          trisM: m.trisM,
          savedTrisM: +(fullIdle.trisM - m.trisM).toFixed(2),
          draws: m.draws,
          fbo: m.fbo
        };
      }
      // Also measure live walk step (forces mirror re-render)
      sp.setView(viewId);
      const walk = await prof.measureGpuMs(() => sp.stepBenchmarkFrame(0.016, { forwardDist: 0.25 }), 5);
      ablations[viewId] = { fullIdle, walk, without: deltas };
    }
    return { postSizes, vram, sceneProf, ablations };
  });

  console.log('POST SIZES:', JSON.stringify(res.postSizes));
  console.log('VRAM:', JSON.stringify({ totalMB: res.vram.totalMB, bufMB: res.vram.bufMB, rbMB: res.vram.rbMB, texMB: res.vram.texMB, bufCount: res.vram.bufCount }));
  console.log('TOP RENDERBUFFERS:', JSON.stringify(res.vram.rbs));
  console.log('TOP TEXTURES:', JSON.stringify(res.vram.topTexs));
  console.log('SCENE TRIS BUCKETS:', JSON.stringify({
    world: res.sceneProf.totalWorldTris,
    mid: res.sceneProf.totalMidTris,
    distant: res.sceneProf.totalDistantTris,
    horizon: res.sceneProf.totalHorizonTris
  }));
  console.log('TOP 12 SCENE MESHES:', JSON.stringify(res.sceneProf.top12));
  for (const [vid, ab] of Object.entries(res.ablations)) {
    console.log(`\n--- VIEW: ${vid} ---`);
    console.log('  IDLE:', JSON.stringify(ab.fullIdle));
    console.log('  WALK:', JSON.stringify(ab.walk));
    for (const [k, d] of Object.entries(ab.without)) {
      console.log(`  no-${k.padEnd(8)} -> gpu=${d.gpuMs}ms (saved ${d.savedMs}ms) | tris=${d.trisM}M (saved ${d.savedTrisM}M) | draws=${d.draws} | fbo=${d.fbo}`);
    }
  }
  await context.close();
}

try {
  await profileViewport('MOBILE', { width: 390, height: 844 }, 2, '&mobile=1');
  await profileViewport('MAC_RETINA', { width: 1440, height: 900 }, 2, '');
} finally {
  await browser.close();
  server.close();
}
