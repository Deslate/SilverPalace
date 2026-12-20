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
  const bppMap = {
    0x1908: 4, 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16,
    0x1907: 3, 0x8051: 3, 0x881B: 6, 0x8815: 12,
    0x8229: 1, 0x822D: 2, 0x822E: 4, 0x822B: 2, 0x822F: 4,
    0x81A6: 3, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 5, 0x1902: 3
  };
  const st = { gl: null, ext: null, texInfo: new Map(), rbInfo: new Map(), bufInfo: new Map(), boundTex: null, boundRb: null, boundBuf: {} };
  window.__d71 = st;
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, a) {
    const gl = orig.call(this, t, a);
    if (!gl || (t !== 'webgl2' && t !== 'webgl') || st.gl) return gl;
    st.gl = gl;
    st.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const wrap = (n, fn) => { const o = gl[n]; if (o) gl[n] = function (...args) { return fn.call(this, o, args); }; };
    wrap('bindTexture', (o, args) => { st.boundTex = args[1]; return o.apply(gl, args); });
    wrap('bindRenderbuffer', (o, args) => { st.boundRb = args[1]; return o.apply(gl, args); });
    wrap('bindBuffer', (o, args) => { st.boundBuf[args[0]] = args[1]; return o.apply(gl, args); });
    wrap('deleteTexture', (o, args) => { st.texInfo.delete(args[0]); return o.apply(gl, args); });
    wrap('deleteRenderbuffer', (o, args) => { st.rbInfo.delete(args[0]); return o.apply(gl, args); });
    wrap('deleteBuffer', (o, args) => { st.bufInfo.delete(args[0]); return o.apply(gl, args); });
    wrap('texStorage2D', (o, args) => {
      if (st.boundTex) {
        const bpp = bppMap[args[2]] || 4;
        const bytes = Math.round(args[3] * args[4] * bpp * (args[1] > 1 ? 1.333 : 1.0));
        st.texInfo.set(st.boundTex, { op: 'storage', fmt: '0x' + args[2].toString(16), w: args[3], h: args[4], lvls: args[1], bytes });
      }
      return o.apply(gl, args);
    });
    wrap('texImage2D', (o, args) => {
      if (st.boundTex && args[1] === 0) {
        const bpp = bppMap[args[2]] || 4;
        let w = 0, h = 0;
        if (typeof args[3] === 'number') { w = args[3]; h = args[4]; } else if (args[5]?.width) { w = args[5].width; h = args[5].height; }
        if (w > 0 && h > 0) st.texInfo.set(st.boundTex, { op: 'image', fmt: '0x' + args[2].toString(16), w, h, lvls: 1, bytes: w * h * bpp });
      }
      return o.apply(gl, args);
    });
    wrap('generateMipmap', (o, args) => {
      if (st.boundTex && st.texInfo.has(st.boundTex)) {
        const info = st.texInfo.get(st.boundTex);
        info.bytes = Math.round(info.bytes * 1.333);
        info.lvls = 99;
      }
      return o.apply(gl, args);
    });
    wrap('renderbufferStorage', (o, args) => {
      if (st.boundRb) st.rbInfo.set(st.boundRb, { fmt: '0x' + args[1].toString(16), w: args[2], h: args[3], s: 1, bytes: args[2] * args[3] * (bppMap[args[1]] || 4) });
      return o.apply(gl, args);
    });
    wrap('renderbufferStorageMultisample', (o, args) => {
      if (st.boundRb) st.rbInfo.set(st.boundRb, { fmt: '0x' + args[2].toString(16), w: args[3], h: args[4], s: args[1], bytes: args[3] * args[4] * Math.max(1, args[1]) * (bppMap[args[2]] || 4) });
      return o.apply(gl, args);
    });
    wrap('bufferData', (o, args) => {
      const b = st.boundBuf[args[0]];
      if (b) st.bufInfo.set(b, typeof args[1] === 'number' ? args[1] : (args[1]?.byteLength || 0));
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
  for (const cfg of [
    { name: 'mobile', vp: { width: 390, height: 844 }, dpr: 2, q: '?ui=0&mobile=1' },
    { name: 'retina', vp: { width: 1440, height: 860 }, dpr: 2, q: '?ui=0' }
  ]) {
    const ctx = await browser.newContext({ viewport: cfg.vp, deviceScaleFactor: cfg.dpr });
    await ctx.addInitScript(HOOK);
    const page = await ctx.newPage();
    await page.goto(`${url}/${cfg.q}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.__silverPalace?.ready === true, { timeout: 60000 });

    const data = await page.evaluate(() => {
      const sp = window.__silverPalace;
      sp.setLoopPaused(true);
      for (const v of ['arcade', 'mirror_cloister', 'sky_bridge', 'imperial_hall', 'aerial_realm']) {
        sp.setView(v);
        sp.stepBenchmarkFrame(0.016);
      }
      const texGroups = {};
      let texSum = 0;
      for (const info of window.__d71.texInfo.values()) {
        texSum += info.bytes;
        const k = `${info.w}x${info.h} ${info.fmt} mips=${info.lvls > 1 ? 1 : 0}`;
        if (!texGroups[k]) texGroups[k] = { count: 0, mb: 0 };
        texGroups[k].count++;
        texGroups[k].mb += info.bytes / 1048576;
      }
      const rbList = [];
      let rbSum = 0;
      for (const info of window.__d71.rbInfo.values()) {
        rbSum += info.bytes;
        rbList.push({ ...info, mb: +(info.bytes / 1048576).toFixed(2) });
      }
      rbList.sort((a, b) => b.mb - a.mb);

      const spProf = sp.getSceneProfile();
      // Group sceneProfile items by bucket & name
      const byBucket = {};
      for (const it of spProf.items || []) {
        const k = `${it.bucket}:${it.name || 'unnamed'}`;
        if (!byBucket[k]) byBucket[k] = { count: 0, baseTris: 0, instTris: 0 };
        byBucket[k].count++;
        byBucket[k].baseTris += it.baseTris || 0;
        byBucket[k].instTris += it.tris || 0;
      }
      const topScene = Object.entries(byBucket).sort((a, b) => b[1].instTris - a[1].instTris).slice(0, 18);
      const topBase = Object.entries(byBucket).sort((a, b) => b[1].baseTris - a[1].baseTris).slice(0, 15);
      return {
        texTotalMB: +(texSum / 1048576).toFixed(1),
        texCount: window.__d71.texInfo.size,
        texGroups: Object.entries(texGroups).map(([k, v]) => [k, v.count, +v.mb.toFixed(2)]).sort((a, b) => b[2] - a[2]),
        rbTotalMB: +(rbSum / 1048576).toFixed(1),
        rbTop: rbList.slice(0, 12),
        bufTotalMB: +([...window.__d71.bufInfo.values()].reduce((s, v) => s + v, 0) / 1048576).toFixed(1),
        topScene,
        topBase
      };
    });

    console.log(`\n================ ${cfg.name.toUpperCase()} VRAM & SCENE ANATOMY ================`);
    console.log(`Textures: count=${data.texCount}, total=${data.texTotalMB} MB`);
    for (const [k, c, mb] of data.texGroups.slice(0, 14)) {
      console.log(`  ${k.padEnd(32)} x${String(c).padStart(2)} = ${mb.toFixed(2).padStart(6)} MB`);
    }
    console.log(`Renderbuffers: total=${data.rbTotalMB} MB`);
    for (const r of data.rbTop.slice(0, 8)) {
      console.log(`  ${(r.w + 'x' + r.h + ' ' + r.s + 'x ' + r.fmt).padEnd(32)} = ${r.mb.toFixed(2).padStart(6)} MB`);
    }
    console.log(`Buffers: total=${data.bufTotalMB} MB`);
    if (cfg.name === 'mobile') {
      console.log(`\nTop Geometry Buckets by INSTANCED Tris:`);
      for (const [k, v] of data.topScene) {
        console.log(`  ${k.padEnd(34)} meshes=${String(v.count).padStart(3)} base=${(v.baseTris/1e6).toFixed(3)}M inst=${(v.instTris/1e6).toFixed(3)}M`);
      }
      console.log(`\nTop Geometry Buckets by UNIQUE BASE Tris (VBO VRAM drivers!):`);
      for (const [k, v] of data.topBase) {
        console.log(`  ${k.padEnd(34)} meshes=${String(v.count).padStart(3)} base=${(v.baseTris/1e6).toFixed(3)}M inst=${(v.instTris/1e6).toFixed(3)}M`);
      }
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
