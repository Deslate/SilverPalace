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
  const bpp = {
    0x1908: 4, 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x8C3A: 4,
    0x1907: 3, 0x8051: 3, 0x881B: 6, 0x8815: 12,
    0x8229: 1, 0x822D: 2, 0x822E: 4, 0x822B: 2, 0x822F: 4,
    0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 8, 0x1902: 4, 0x84F9: 4
  };
  const fmtName = {
    0x1908: 'RGBA', 0x8058: 'RGBA8', 0x8C43: 'SRGB8_A8', 0x881A: 'RGBA16F', 0x8814: 'RGBA32F', 0x8C3A: 'R11F_G11F_B10F',
    0x8229: 'R8', 0x822D: 'R16F', 0x822E: 'R32F', 0x822B: 'RG8', 0x822F: 'RG16F',
    0x81A6: 'DEPTH24', 0x8CAC: 'DEPTH32F', 0x88F0: 'DEPTH24_STENCIL8'
  };
  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const gl = origGetContext.call(this, type, attrs);
    if (!gl || (type !== 'webgl2' && type !== 'webgl') || gl.__c74Hooked) return gl;
    gl.__c74Hooked = true;
    const texMap = new Map();
    const bufMap = new Map();
    const rbMap = new Map();
    let boundTex = null;
    let boundBuf = { 0x8892: null, 0x8893: null };
    let boundRb = null;
    let boundFbo = null;
    const fboIds = new Map();
    let nextFbo = 1;
    let recordingShadow = false;
    let shadowDraws = [];

    const origBindTex = gl.bindTexture.bind(gl);
    gl.bindTexture = (t, obj) => { boundTex = obj; return origBindTex(t, obj); };
    const origTexImg = gl.texImage2D.bind(gl);
    gl.texImage2D = (...a) => {
      if (boundTex) {
        const level = a[1];
        const inf = a[2];
        const w = a.length >= 9 ? a[3] : (a[5]?.width || 0);
        const h = a.length >= 9 ? a[4] : (a[5]?.height || 0);
        if (level === 0 && w && h) {
          texMap.set(boundTex, { w, h, inf, fmt: fmtName[inf] || ('0x' + inf.toString(16)), bytes: w * h * (bpp[inf] || 4), mip: false });
        }
      }
      return origTexImg(...a);
    };
    const origTexStor = gl.texStorage2D?.bind(gl);
    if (origTexStor) {
      gl.texStorage2D = (t, levels, inf, w, h) => {
        if (boundTex) {
          let bytes = w * h * (bpp[inf] || 4);
          if (levels > 1) bytes = Math.round(bytes * 1.333);
          texMap.set(boundTex, { w, h, inf, fmt: fmtName[inf] || ('0x' + inf.toString(16)), bytes, mip: levels > 1 });
        }
        return origTexStor(t, levels, inf, w, h);
      };
    }
    const origGenMip = gl.generateMipmap.bind(gl);
    gl.generateMipmap = (t) => {
      if (boundTex && texMap.has(boundTex)) {
        const rec = texMap.get(boundTex);
        if (!rec.mip) { rec.mip = true; rec.bytes = Math.round(rec.bytes * 1.333); }
      }
      return origGenMip(t);
    };
    const origDelTex = gl.deleteTexture.bind(gl);
    gl.deleteTexture = (o) => { texMap.delete(o); return origDelTex(o); };

    const origBindBuf = gl.bindBuffer.bind(gl);
    gl.bindBuffer = (t, obj) => { boundBuf[t] = obj; return origBindBuf(t, obj); };
    const origBufData = gl.bufferData.bind(gl);
    gl.bufferData = (t, src, usage) => {
      const obj = boundBuf[t];
      if (obj) {
        const bytes = typeof src === 'number' ? src : (src?.byteLength || 0);
        bufMap.set(obj, { target: t === 0x8893 ? 'IBO' : 'VBO', bytes });
      }
      return origBufData(t, src, usage);
    };
    const origDelBuf = gl.deleteBuffer.bind(gl);
    gl.deleteBuffer = (o) => { bufMap.delete(o); return origDelBuf(o); };

    const origBindRb = gl.bindRenderbuffer.bind(gl);
    gl.bindRenderbuffer = (t, obj) => { boundRb = obj; return origBindRb(t, obj); };
    const origRbStor = gl.renderbufferStorage.bind(gl);
    gl.renderbufferStorage = (t, inf, w, h) => {
      if (boundRb) rbMap.set(boundRb, { w, h, samples: 1, fmt: fmtName[inf] || ('0x' + inf.toString(16)), bytes: w * h * (bpp[inf] || 4) });
      return origRbStor(t, inf, w, h);
    };
    const origRbMS = gl.renderbufferStorageMultisample?.bind(gl);
    if (origRbMS) {
      gl.renderbufferStorageMultisample = (t, samples, inf, w, h) => {
        if (boundRb) rbMap.set(boundRb, { w, h, samples, fmt: fmtName[inf] || ('0x' + inf.toString(16)), bytes: w * h * Math.max(1, samples) * (bpp[inf] || 4) });
        return origRbMS(t, samples, inf, w, h);
      };
    }
    const origDelRb = gl.deleteRenderbuffer.bind(gl);
    gl.deleteRenderbuffer = (o) => { rbMap.delete(o); return origDelRb(o); };

    const origBindFbo = gl.bindFramebuffer.bind(gl);
    gl.bindFramebuffer = (t, obj) => {
      if (t === 0x8D40 || t === 0x8CA9) {
        boundFbo = obj;
        if (obj && !fboIds.has(obj)) fboIds.set(obj, nextFbo++);
      }
      return origBindFbo(t, obj);
    };

    let curVp = [0, 0, 0, 0];
    const origVp = gl.viewport.bind(gl);
    gl.viewport = (x, y, w, h) => { curVp = [x, y, w, h]; return origVp(x, y, w, h); };

    const origDrawEl = gl.drawElements.bind(gl);
    gl.drawElements = (m, c, ty, off) => {
      if (recordingShadow && curVp[2] === curVp[3] && curVp[2] >= 1536) {
        shadowDraws.push({ kind: 'el', tris: c / 3, inst: 1, vp: curVp[2] });
      }
      return origDrawEl(m, c, ty, off);
    };
    const origDrawInst = gl.drawElementsInstanced.bind(gl);
    gl.drawElementsInstanced = (m, c, ty, off, ic) => {
      if (recordingShadow && curVp[2] === curVp[3] && curVp[2] >= 1536) {
        shadowDraws.push({ kind: 'inst', tris: (c / 3) * ic, baseTris: c / 3, inst: ic, vp: curVp[2] });
      }
      return origDrawInst(m, c, ty, off, ic);
    };

    window.__c74Prof = {
      dumpMem: () => {
        const texs = [...texMap.values()].sort((a, b) => b.bytes - a.bytes);
        const bufs = [...bufMap.values()].sort((a, b) => b.bytes - a.bytes);
        const rbs = [...rbMap.values()].sort((a, b) => b.bytes - a.bytes);
        const sum = (arr) => +(arr.reduce((s, x) => s + x.bytes, 0) / 1048576).toFixed(2);
        // Group textures by size+fmt
        const texGroups = {};
        for (const t of texs) {
          const k = `${t.w}x${t.h}_${t.fmt}${t.mip ? '_mip' : ''}`;
          if (!texGroups[k]) texGroups[k] = { count: 0, mb: 0 };
          texGroups[k].count++;
          texGroups[k].mb += t.bytes / 1048576;
        }
        const texSummary = Object.entries(texGroups)
          .map(([k, v]) => ({ k, count: v.count, mb: +v.mb.toFixed(2) }))
          .sort((a, b) => b.mb - a.mb);
        const vboMB = sum(bufs.filter((b) => b.target === 'VBO'));
        const iboMB = sum(bufs.filter((b) => b.target === 'IBO'));
        return {
          totalMB: +(sum(texs) + sum(bufs) + sum(rbs)).toFixed(2),
          texMB: sum(texs), texCount: texs.length, texSummary: texSummary.slice(0, 15),
          rbMB: sum(rbs), rbList: rbs.map((r) => `${r.w}x${r.h}x${r.samples}_${r.fmt}=${(r.bytes / 1048576).toFixed(2)}MB`),
          bufMB: sum(bufs), vboMB, iboMB, bufCount: bufs.length,
          topBufs: bufs.slice(0, 15).map((b) => `${b.target}:${(b.bytes / 1048576).toFixed(2)}MB`)
        };
      },
      startShadow: () => { recordingShadow = true; shadowDraws = []; },
      stopShadow: () => {
        recordingShadow = false;
        const totTris = shadowDraws.reduce((s, d) => s + d.tris, 0);
        const top = [...shadowDraws].sort((a, b) => b.tris - a.tris).slice(0, 10);
        return { draws: shadowDraws.length, trisM: +(totTris / 1e6).toFixed(3), top };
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

for (const isMob of [true, false]) {
  const ctx = await browser.newContext({
    viewport: isMob ? { width: 390, height: 844 } : { width: 1440, height: 860 },
    deviceScaleFactor: 2
  });
  await ctx.addInitScript(HOOK);
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${port}/?ui=0${isMob ? '&mobile=1' : ''}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace?.ready, { timeout: 60000 });
  await page.evaluate(() => {
    const sp = window.__silverPalace;
    sp.setLoopPaused(true);
    sp.setView('arcade');
    sp.stepBenchmarkFrame(0.016, { forceAllMirrors: true });
  });
  const mem = await page.evaluate(() => window.__c74Prof.dumpMem());
  console.log(`\n========== ${isMob ? 'MOBILE' : 'RETINA'} VRAM BREAKDOWN ==========`);
  console.log(JSON.stringify(mem, null, 2));

  if (!isMob) {
    // Profile shadow pass across 4 viewpoints & inspect grand_arcade_30fps per-frame mirror trace!
    const shadowAudit = {};
    for (const v of ['arcade', 'mirror_cloister', 'sky_bridge', 'imperial_hall']) {
      shadowAudit[v] = await page.evaluate((vid) => {
        const sp = window.__silverPalace;
        window.__c74Prof.startShadow();
        sp.setView(vid);
        return window.__c74Prof.stopShadow();
      }, v);
    }
    console.log('\n========== RETINA SHADOW PASS BREAKDOWN ==========');
    console.log(JSON.stringify(shadowAudit, null, 2));

    // Also inspect top geometries in scene (using getSceneProfile)
    const sceneProf = await page.evaluate(() => window.__silverPalace.getSceneProfile());
    console.log('\n========== SCENE TOP 12 GEOMETRIES ==========');
    console.log(JSON.stringify({
      worldTris: sceneProf.totalWorldTris,
      midTris: sceneProf.totalMidTris,
      distantTris: sceneProf.totalDistantTris,
      horizonTris: sceneProf.totalHorizonTris,
      top12: sceneProf.top12
    }, null, 2));

    // Trace grand_arcade_30fps frames where rank1 age > 6 to see EXACT cause of max=31!
    const trace = await page.evaluate(() => {
      const sp = window.__silverPalace;
      sp.setPose([-10.5, 6.0, 184.0], [10.5, 6.0, 178.0], true);
      const rows = [];
      for (let f = 0; f < 60; f++) {
        sp.stepBenchmarkFrame(0.033, { forceAllMirrors: false, forwardDist: 0.35, yawDelta: 0.006 });
        const t = sp.getMirrorTelemetry();
        const r0 = t.rankAges.find((x) => !x.isSheen && x.rank === 0);
        const r1 = t.rankAges.find((x) => !x.isSheen && x.rank === 1);
        const r2 = t.rankAges.find((x) => !x.isSheen && x.rank === 2);
        const sh = t.rankAges.find((x) => x.isSheen);
        if ((r1?.ageFrames ?? 0) >= 6 || f < 10) {
          rows.push({ f, passes: t.renderedPassesThisFrame, sh: sh ? `${sh.ageFrames}(d${sh.dirtyFrames})` : null, r0: r0 ? `id${r0.id}:a${r0.ageFrames}/d${r0.dirtyFrames}/${r0.visState}` : null, r1: r1 ? `id${r1.id}:a${r1.ageFrames}/d${r1.dirtyFrames}/dist${r1.minDist}/${r1.visState}` : null, r2: r2 ? `id${r2.id}:a${r2.ageFrames}/d${r2.dirtyFrames}` : null });
        }
      }
      return rows;
    });
    console.log('\n========== GRAND ARCADE 30FPS RANK1 TRACE ==========');
    console.log(JSON.stringify(trace, null, 2));
  }
  await ctx.close();
}

await browser.close();
srv.close();
