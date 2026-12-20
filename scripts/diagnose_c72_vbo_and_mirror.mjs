import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const DIST_DIR = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220/dist');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT_DIR = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220/_captures/c72_diag');
fs.mkdirSync(OUT_DIR, { recursive: true });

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
  executablePath: CHROME_PATH, headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-webgl']
});

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace?.ready === true, { timeout: 60000 });

  // 1. Measure EXACT moving-frame mirror parallax error on a skipped (cached) frame vs ground-truth live render!
  for (const v of ['mirror_cloister', 'arcade']) {
    await page.evaluate((viewId) => {
      const sp = window.__silverPalace;
      sp.setLoopPaused(true);
      sp.setView(viewId);
      sp.stepBenchmarkFrame(0.016, { forceAllMirrors: true });
      // Walk until we land on a cached (skipped-mirror) frame after a fresh render!
      for (let i = 0; i < 6; i++) {
        sp.stepBenchmarkFrame(0.016, { forwardDist: 0.16, yawDelta: 0.008 });
        const tel = sp.getMirrorTelemetry();
        if (i >= 1 && tel.renderedPassesThisFrame === 0) break;
      }
    }, v);
    await page.screenshot({ path: path.join(OUT_DIR, `${v}_cached_moving.png`) });

    // Now render the EXACT SAME camera pose with forceAllMirrors=true (ground truth!)
    await page.evaluate(() => {
      const sp = window.__silverPalace;
      sp.stepBenchmarkFrame(0.016, { forceAllMirrors: true });
    });
    await page.screenshot({ path: path.join(OUT_DIR, `${v}_truth_moving.png`) });
  }

  // 2. Inspect getSceneProfile().top12 (unique VBO drivers!)
  const prof = await page.evaluate(() => window.__silverPalace.getSceneProfile());
  console.log('\n=== SCENE PROFILE TOP12 ===');
  console.log(JSON.stringify(prof.top12, null, 2));
  await ctx.close();
} finally {
  await browser.close();
  server.close();
}
