import http from 'http';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT_DIR = path.join(ROOT, '_captures', 'c72_mirror_audit');
const FRAMES_DIR = path.join(OUT_DIR, 'strafe_frames');
fs.mkdirSync(FRAMES_DIR, { recursive: true });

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

function statsOf(arr) {
  if (!arr.length) return { count: 0, median: null, p95: null, max: null };
  const s = [...arr].sort((a, b) => a - b);
  return {
    count: s.length,
    median: s[Math.floor(s.length * 0.5)],
    p95: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))],
    max: s[s.length - 1]
  };
}

const browser = await chromium.launch({
  executablePath: CHROME_PATH, headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-webgl']
});

try {
  const { server, url } = await serveStatic(path.join(ROOT, 'dist'));
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace?.ready === true, { timeout: 60000 });
  await page.evaluate(() => {
    const ov = document.getElementById('loading-overlay');
    if (ov) { ov.style.transition = 'none'; ov.style.opacity = '0'; ov.style.display = 'none'; }
  });

  // 1. 90-Frame Continuous Auto-Tour Mirror Age Distribution
  const tourAges = await page.evaluate(() => {
    const sp = window.__silverPalace;
    sp.setLoopPaused(true);
    sp.setTourAt(0.05, 4.0);
    // Warmup 1 frame to ensure initial sync
    const sheen = [], r0 = [], r1 = [], r2 = [], r3 = [];
    let renderedTotal = 0;
    for (let i = 0; i < 90; i++) {
      // Smooth continuous walk/tour step (0.18m forward + subtle yaw)
      sp.stepBenchmarkFrame(0.016, { forwardDist: 0.18, yawDelta: Math.sin(i * 0.11) * 0.014 });
      const tel = sp.getMirrorTelemetry();
      renderedTotal += tel.renderedPassesThisFrame || 0;
      if (tel.sheenAge !== null && tel.sheenAge !== undefined) sheen.push(tel.sheenAge);
      if (tel.rank0Age !== null && tel.rank0Age !== undefined) r0.push(tel.rank0Age);
      if (tel.rank1Age !== null && tel.rank1Age !== undefined) r1.push(tel.rank1Age);
      if (tel.rank2Age !== null && tel.rank2Age !== undefined) r2.push(tel.rank2Age);
      for (const ra of tel.rankAges || []) {
        if (!ra.isSheen && ra.rank >= 3 && ra.ageFrames !== null) r3.push(ra.ageFrames);
      }
    }
    return { renderedTotal, sheen, r0, r1, r2, r3 };
  });

  // 2. 60-Frame Rapid Close Lateral Strafe at mirror_cloister (capture every frame for MP4 + measure rank0/rank1/rank2 ages!)
  await page.evaluate(() => {
    const sp = window.__silverPalace;
    sp.setLoopPaused(true);
    sp.setView('mirror_cloister');
    sp.stepBenchmarkFrame(0.016, { forceAllMirrors: true });
  });

  const strafeAges = { r0: [], r1: [], r2: [], renderedTotal: 0 };
  for (let i = 0; i < 60; i++) {
    // Rapid lateral movement along cloister + head pan looking across BOTH primary & secondary mirrors!
    const tel = await page.evaluate((idx) => {
      const sp = window.__silverPalace;
      const yawStep = idx < 30 ? 0.012 : -0.012;
      sp.stepBenchmarkFrame(0.016, { forwardDist: 0.22, yawDelta: yawStep });
      return sp.getMirrorTelemetry();
    }, i);
    strafeAges.renderedTotal += tel.renderedPassesThisFrame || 0;
    if (tel.rank0Age !== null && tel.rank0Age !== undefined) strafeAges.r0.push(tel.rank0Age);
    if (tel.rank1Age !== null && tel.rank1Age !== undefined) strafeAges.r1.push(tel.rank1Age);
    if (tel.rank2Age !== null && tel.rank2Age !== undefined) strafeAges.r2.push(tel.rank2Age);
    await page.screenshot({ path: path.join(FRAMES_DIR, `frame_${String(i).padStart(3, '0')}.png`) });
  }

  // Capture ground-truth vs live frame at frame 30 (mid-strafe) to quantify exact moving parallax error!
  await page.screenshot({ path: path.join(OUT_DIR, 'strafe_end_live.png') });
  await page.evaluate(() => window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: true }));
  await page.screenshot({ path: path.join(OUT_DIR, 'strafe_end_truth.png') });

  const summary = {
    version: 'c72',
    tour90: {
      renderedPasses: tourAges.renderedTotal,
      sheen: statsOf(tourAges.sheen),
      rank0: statsOf(tourAges.r0),
      rank1: statsOf(tourAges.r1),
      rank2: statsOf(tourAges.r2),
      rank3plus: statsOf(tourAges.r3)
    },
    closeRapidStrafe60: {
      renderedPasses: strafeAges.renderedTotal,
      rank0: statsOf(strafeAges.r0),
      rank1: statsOf(strafeAges.r1),
      rank2: statsOf(strafeAges.r2)
    }
  };
  fs.writeFileSync(path.join(OUT_DIR, 'mirror_age_report_c72.json'), JSON.stringify(summary, null, 2));
  console.log('\n=== c72 MIRROR CACHE AGE DISTRIBUTION ===');
  console.log(JSON.stringify(summary, null, 2));

  // Encode MP4 if ffmpeg is available
  try {
    const mp4Path = path.join(OUT_DIR, 'c72_mirror_cloister_rapid_strafe.mp4');
    execSync(`ffmpeg -y -framerate 30 -i "${path.join(FRAMES_DIR, 'frame_%03d.png')}" -c:v libx264 -pix_fmt yuv420p -crf 20 "${mp4Path}"`, { stdio: 'pipe' });
    console.log('Encoded rapid strafe video:', mp4Path);
  } catch (e) {
    console.log('ffmpeg unavailable or failed (frames saved in strafe_frames/):', e.message.slice(0, 120));
  }

  await ctx.close();
  server.close();
} finally {
  await browser.close();
}
