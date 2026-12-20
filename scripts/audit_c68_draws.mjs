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

const { server, url } = await serveStatic(DIST_DIR);
const browser = await chromium.launch({
  executablePath: CHROME_PATH,
  headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-webgl']
});

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace?.ready === true, { timeout: 60000 });

  const res = await page.evaluate(() => {
    const sp = window.__silverPalace;
    sp.setLoopPaused(true);
    const out = {};
    for (const v of ['arcade', 'mirror_cloister', 'imperial_hall', 'sky_bridge', 'aerial_realm']) {
      sp.setView(v);
      out[v] = { renderInfo: sp.getRenderInfo(), breakdown: sp.getVisibleBreakdown() };
    }
    return out;
  });
  for (const [v, data] of Object.entries(res)) {
    console.log(`\n=== ${v} (Main: ${data.renderInfo.calls} draws, ${(data.renderInfo.triangles / 1e6).toFixed(2)}M tris) ===`);
    const rows = Object.entries(data.breakdown).sort((a, b) => b[1].tris - a[1].tris);
    for (const [k, r] of rows) {
      console.log(`  ${k.padEnd(22)}: ${String(r.draws).padStart(4)} draws, ${(r.tris / 1e6).toFixed(3)}M tris`);
    }
  }
  await ctx.close();
} finally {
  await browser.close();
  server.close();
}
