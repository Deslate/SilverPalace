import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT_DIR = path.join(ROOT, '_captures', 'c68_3way');
const VIEWS = ['arcade', 'hero_pavilion', 'mirror_cloister', 'imperial_hall', 'imperial_interior', 'sky_bridge', 'aerial_realm'];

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

const { server, url } = await serveStatic(path.join(ROOT, 'dist'));
const browser = await chromium.launch({
  executablePath: CHROME_PATH,
  headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-webgl']
});

try {
  for (const dev of [
    { id: 'mobile', viewport: { width: 390, height: 844 }, dpr: 2, q: '?ui=0&mobile=1' },
    { id: 'retina', viewport: { width: 1440, height: 860 }, dpr: 2, q: '?ui=0' }
  ]) {
    const capDir = path.join(OUT_DIR, dev.id, 'c68_default');
    const ctx = await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: dev.dpr });
    const page = await ctx.newPage();
    await page.goto(`${url}/${dev.q}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.__silverPalace?.ready === true, { timeout: 60000 });
    await page.evaluate(() => {
      const ov = document.getElementById('loading-overlay');
      if (ov) { ov.style.transition = 'none'; ov.style.opacity = '0'; ov.style.display = 'none'; }
    });
    await page.evaluate(() => {
      const sp = window.__silverPalace;
      sp.setLoopPaused(true);
      sp.setView('arcade');
      for (let i = 0; i < 10; i++) sp.stepBenchmarkFrame(0.016);
    });
    for (const v of VIEWS) {
      await page.evaluate((viewId) => {
        const sp = window.__silverPalace;
        sp.setView(viewId);
        for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
      }, v);
      await page.screenshot({ path: path.join(capDir, `${v}.png`) });
    }
    await page.evaluate(() => {
      const sp = window.__silverPalace;
      sp.setPose([-7.2, 6.2, 134.5], [-4.2, 9.2, 128.0], true);
      for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
    });
    await page.screenshot({ path: path.join(capDir, 'eave_closeup.png') });
    for (const [label, tVal] of [['tour_mid', 0.35], ['tour_north', 0.72]]) {
      await page.evaluate((t) => {
        const sp = window.__silverPalace;
        sp.setTourAt(t, 12.0);
        for (let i = 0; i < 4; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
      }, tVal);
      await page.screenshot({ path: path.join(capDir, `${label}.png`) });
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
