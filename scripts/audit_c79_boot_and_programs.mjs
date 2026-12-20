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
  const progs = [];
  window.__progAudit = progs;
  HTMLCanvasElement.prototype.getContext = function (t, o) {
    const gl = origGC.call(this, t, o);
    if (!gl || t !== 'webgl2' || gl.__pa) return gl;
    gl.__pa = true;
    const shSrc = new Map();
    const pInfo = new Map();
    const oSS = gl.shaderSource.bind(gl);
    gl.shaderSource = (s, src) => { shSrc.set(s, src); return oSS(s, src); };
    const oAS = gl.attachShader.bind(gl);
    gl.attachShader = (p, s) => {
      const src = shSrc.get(s) || '';
      if (!pInfo.has(p)) pInfo.set(p, { vs: '', fs: '' });
      if (src.includes('gl_Position')) pInfo.get(p).vs = src;
      else pInfo.get(p).fs = src;
      return oAS(p, s);
    };
    const oLP = gl.linkProgram.bind(gl);
    gl.linkProgram = (p) => {
      const t0 = performance.now();
      const r = oLP(p);
      const ms = +(performance.now() - t0).toFixed(2);
      const info = pInfo.get(p) || { vs: '', fs: '' };
      const fs = info.fs;
      const vs = info.vs;
      const flags = [];
      if (vs.includes('#define USE_INSTANCING')) flags.push('INST');
      if (fs.includes('#define USE_SHADOWMAP')) flags.push('SHD');
      if (fs.includes('#define USE_NORMALMAP')) flags.push('NM');
      if (fs.includes('#define USE_MAP')) flags.push('MAP');
      if (fs.includes('#define USE_ROUGHNESSMAP')) flags.push('RM');
      if (fs.includes('#define USE_ALPHATEST')) flags.push('AT');
      if (fs.includes('#define USE_COLOR')) flags.push('VCOL');
      if (fs.includes('#define DOUBLE_SIDED')) flags.push('2S');
      let kind = 'Other';
      const nmMatch = fs.match(/#define SHADER_NAME ([^\n]+)/) || vs.match(/#define SHADER_NAME ([^\n]+)/);
      if (nmMatch) kind = nmMatch[1].trim();
      if (fs.includes('uWireScale')) kind += ':wire';
      else if (fs.includes('vWireUv.x > -15.0')) kind += ':farCompound';
      else if (fs.includes('_frSun')) kind += ':farRoof';
      else if (fs.includes('fPat') && !fs.includes('evalSilverRad')) kind += ':farPlinth';
      else if (fs.includes('_spIsFloor')) kind += ':stone';
      else if (fs.includes('cliffSteep')) kind += ':rock';
      else if (fs.includes('_mPat')) kind += ':metal';
      else if (fs.includes('evalSilverRad')) kind += ':stdSilver';
      else if (fs.includes('DEPTH_PACKING')) kind += ':depth';
      progs.push({ idx: progs.length, kind, flags: flags.join(','), fsLines: fs.split('\n').length, linkMs: ms });
      return r;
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

const res = await page.evaluate(() => ({
  hdr: window.__silverPalace.getHdrFormatInfo(),
  bootTimings: window.__silverPalace.bootTimings,
  shaderStats: window.__silverPalace.getShaderStats(),
  progs: window.__progAudit
}));

console.log('=== HDR FORMAT ===', JSON.stringify(res.hdr));
console.log('=== BOOT TIMINGS (ms) ===', JSON.stringify(res.bootTimings, null, 2));
console.log('=== SHADER STATS ===', JSON.stringify(res.shaderStats));
console.log(`=== ALL ${res.progs.length} LINKED WEBGL2 PROGRAMS ===`);
for (const p of res.progs) {
  console.log(`  #${String(p.idx).padStart(2)} ${p.kind.padEnd(42)} [${p.flags.padEnd(28)}] lines=${String(p.fsLines).padStart(4)} link=${p.linkMs}ms`);
}

await browser.close();
srv.close();
