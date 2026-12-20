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
  const bufStats = { vbo: new Map(), ibo: new Map(), totalVbo: 0, totalIbo: 0 };
  window.__bufAudit = bufStats;
  HTMLCanvasElement.prototype.getContext = function (t, o) {
    const gl = origGC.call(this, t, o);
    if (!gl || t !== 'webgl2' || gl.__ba) return gl;
    gl.__ba = true;
    let bound = {};
    const oB = gl.bindBuffer.bind(gl);
    gl.bindBuffer = (target, b) => { bound[target] = b; return oB(target, b); };
    const oD = gl.bufferData.bind(gl);
    gl.bufferData = (target, src, usage) => {
      const b = bound[target];
      const len = typeof src === 'number' ? src : (src?.byteLength || 0);
      const ctor = src?.constructor?.name || 'num';
      if (b) {
        if (target === 0x8893) bufStats.ibo.set(b, { len, ctor });
        else bufStats.vbo.set(b, { len, ctor });
      }
      return oD(target, src, usage);
    };
    const oDel = gl.deleteBuffer.bind(gl);
    gl.deleteBuffer = (b) => { bufStats.vbo.delete(b); bufStats.ibo.delete(b); return oDel(b); };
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

const report = await page.evaluate(() => {
  const bs = window.__bufAudit;
  const byCtor = (map) => {
    const acc = {};
    let tot = 0;
    for (const v of map.values()) {
      tot += v.len;
      if (!acc[v.ctor]) acc[v.ctor] = { count: 0, mb: 0 };
      acc[v.ctor].count++;
      acc[v.ctor].mb += v.len / 1048576;
    }
    for (const k of Object.keys(acc)) acc[k].mb = +acc[k].mb.toFixed(2);
    return { totalMB: +(tot / 1048576).toFixed(2), count: map.size, byCtor: acc };
  };
  const sp = window.__silverPalace;
  sp.setView('sky_bridge');
  const visSky = sp.getVisibleBreakdown();
  sp.setView('arcade');
  const visArc = sp.getVisibleBreakdown();
  return {
    vbo: byCtor(bs.vbo),
    ibo: byCtor(bs.ibo),
    visSky,
    visArc
  };
});

console.log('=== VBO BY TYPED ARRAY ===', JSON.stringify(report.vbo, null, 2));
console.log('=== IBO BY TYPED ARRAY ===', JSON.stringify(report.ibo, null, 2));
console.log('=== VISIBLE BREAKDOWN (sky_bridge) ===', JSON.stringify(report.visSky, null, 2));
console.log('=== VISIBLE BREAKDOWN (arcade) ===', JSON.stringify(report.visArc, null, 2));

await browser.close();
srv.close();
