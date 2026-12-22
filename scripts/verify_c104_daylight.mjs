import http from 'http';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const OUT = path.join(ROOT, '_captures', 'c104_verify');
const FRAMES_DIR = path.join(OUT, 'walkthrough_frames');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(FRAMES_DIR, { recursive: true });

function serve(dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let u = (req.url || '/').split('?')[0];
      if (u === '/') u = '/index.html';
      const fp = path.join(dir, u);
      if (!fs.existsSync(fp)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fp).toLowerCase();
      const mime =
        ext === '.html' ? 'text/html; charset=utf-8'
        : ext === '.js' ? 'application/javascript; charset=utf-8'
        : ext === '.css' ? 'text/css; charset=utf-8'
        : ext === '.webp' ? 'image/webp'
        : ext === '.png' ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
        : ext === '.svg' ? 'image/svg+xml'
        : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      fs.createReadStream(fp).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

function p95(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] || 0;
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [0, 1, 2].map((i) =>
    0.5 * (
      2 * p1[i] +
      (-p0[i] + p2[i]) * t +
      (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
      (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3
    )
  );
}

function sampleSpline(knots, u) {
  const n = knots.length - 1;
  const scaled = Math.max(0, Math.min(n - 1e-6, u * n));
  const idx = Math.floor(scaled);
  const t = scaled - idx;
  const k0 = knots[Math.max(0, idx - 1)];
  const k1 = knots[idx];
  const k2 = knots[Math.min(n, idx + 1)];
  const k3 = knots[Math.min(n, idx + 2)];
  return {
    pos: catmullRom(k0.pos, k1.pos, k2.pos, k3.pos, t),
    look: catmullRom(k0.look, k1.look, k2.look, k3.look, t)
  };
}

async function benchProfile(browser, url, opts) {
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
  await page.waitForTimeout(300);

  const info = await page.evaluate(async () => {
    const sp = window.__silverPalace;
    const ov = document.getElementById('loading-overlay');
    if (ov) ov.remove();

    sp.setLoopPaused(true);
    sp.setPose([0, 6.6, 193.5], [0, 18.0, 48], true);
    for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });

    const frameTimes = [];
    for (let i = 0; i < 45; i++) {
      const z = 193.5 - i * 0.45;
      sp.setPose([0, 6.6, z], [0, 18.0, 48], false);
      const t0 = performance.now();
      sp.stepBenchmarkFrame(0.016);
      frameTimes.push(performance.now() - t0);
    }
    const telemetry = sp.getMirrorTelemetry ? sp.getMirrorTelemetry() : {};
    const stats = sp.getRenderStats ? sp.getRenderStats() : {};
    const hud = {
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      hudVisible: !document.body.classList.contains('ui-collapsed')
    };
    return {
      version: sp.version,
      perfProfile: sp.perfProfile,
      frameTimes,
      telemetry,
      stats,
      hud
    };
  });

  if (opts.capturePath) {
    await page.evaluate(() => {
      const sp = window.__silverPalace;
      sp.setPose([0, 6.6, 193.5], [0, 18.0, 48], true);
      for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 || i === 5 });
    });
    await page.waitForTimeout(60);
    await page.screenshot({ path: opts.capturePath });
  }

  let controlsCheck = null;
  if (opts.testControls) {
    await page.evaluate(() => window.__silverPalace.setLoopPaused(false));
    await page.waitForTimeout(100);
    // Test V (UI hide/restore)
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(80);
    const hiddenAfterV = await page.evaluate(() => document.body.classList.contains('ui-collapsed'));
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(80);
    const restoredAfterV = await page.evaluate(() => !document.body.classList.contains('ui-collapsed'));

    // Test G (lighting Ultra/Standard toggle)
    const beforeG = await page.evaluate(() => document.getElementById('btn-quality')?.textContent?.trim() || '');
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(120);
    const afterG = await page.evaluate(() => document.getElementById('btn-quality')?.textContent?.trim() || '');
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(120);

    // Test double-Space (fly mode)
    const beforeSpace = await page.evaluate(() => document.getElementById('btn-mode')?.textContent?.trim() || '');
    await page.keyboard.press('Space');
    await page.waitForTimeout(90);
    await page.keyboard.press('Space');
    await page.waitForTimeout(120);
    const afterDoubleSpace = await page.evaluate(() => document.getElementById('btn-mode')?.textContent?.trim() || '');

    // Test About modal + concept reference image load
    await page.click('#btn-readme');
    await page.waitForTimeout(150);
    const aboutCheck = await page.evaluate(() => {
      const panel = document.getElementById('readme-panel');
      const imgs = Array.from(panel ? panel.querySelectorAll('img') : []);
      return {
        open: Boolean(panel && !panel.hidden),
        imgCount: imgs.length,
        allLoaded: imgs.every((im) => im.complete && im.naturalWidth > 0)
      };
    });
    await page.click('#btn-readme-close');

    controlsCheck = {
      hiddenAfterV,
      restoredAfterV,
      beforeG,
      afterG,
      beforeSpace,
      afterDoubleSpace,
      aboutCheck
    };
  }

  await context.close();
  const avgMs = info.frameTimes.reduce((a, b) => a + b, 0) / Math.max(1, info.frameTimes.length);
  return {
    version: info.version,
    perfProfile: info.perfProfile,
    avgFrameMs: Number(avgMs.toFixed(2)),
    p95FrameMs: Number(p95(info.frameTimes).toFixed(2)),
    telemetry: info.telemetry,
    stats: info.stats,
    hud: info.hud,
    controlsCheck,
    consoleErrors,
    pageErrors
  };
}

async function main() {
  const sBase = await serve(path.join(ROOT, '_baselines', 'c103_dist'));
  const sCand = await serve(path.join(ROOT, 'dist'));

  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
  });

  const views = [
    ['01_arcade', [0, 6.6, 193.5], [0, 18.0, 48]],
    ['02_hero_silver', [-13.2, 11.4, 34.8], [0.6, 14.5, 15.2]],
    ['03_mirror_wall', [24.8, 14.2, -57.5], [36.5, 14.4, -66.0]],
    ['04_cloud_chasm', [-18, 25.0, -84.0], [2.0, 24.0, -215.0]],
    ['05_imperial_sky', [0.0, 22.8, -194.0], [0.0, 34.5, -245.0]]
  ];

  const report = {
    generatedAt: new Date().toISOString(),
    views: {},
    desktop: {},
    mobile: {},
    walkthrough: {}
  };

  try {
    // 1. Capture 5 exact matching views for c103 vs c104
    for (const [tag, url] of [['c103', `${sBase.url}/?ui=0`], ['c104', `${sCand.url}/?ui=0`]]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
      await page.evaluate(() => {
        const ov = document.getElementById('loading-overlay');
        if (ov) ov.remove();
        window.__silverPalace.setLoopPaused(true);
      });
      for (const [vname, pos, look] of views) {
        const tele = await page.evaluate(
          ([p, l]) => {
            const sp = window.__silverPalace;
            sp.setPose(p, l, true);
            for (let i = 0; i < 8; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 || i === 7 });
            return sp.getMirrorTelemetry ? sp.getMirrorTelemetry() : {};
          },
          [pos, look]
        );
        await page.waitForTimeout(40);
        const outPng = path.join(OUT, `${vname}_${tag}.png`);
        await page.screenshot({ path: outPng });
        if (!report.views[vname]) report.views[vname] = {};
        report.views[vname][tag] = { path: outPng, mirrorTelemetry: tele };
      }
      await page.close();
      console.log('VIEWS DONE:', tag);
    }

    // 2. Desktop functional + perf benchmark (c103 vs c104)
    report.desktop.c103 = await benchProfile(browser, `${sBase.url}/`, {
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      capturePath: path.join(OUT, 'desktop_hud_c103.png')
    });
    report.desktop.c104 = await benchProfile(browser, `${sCand.url}/`, {
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      capturePath: path.join(OUT, 'desktop_hud_c104.png'),
      testControls: true
    });
    console.log('DESKTOP BENCH DONE');

    // 3. Mobile portrait simulation + perf benchmark (c103 vs c104)
    report.mobile.c103 = await benchProfile(browser, `${sBase.url}/`, {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      capturePath: path.join(OUT, 'mobile_c103.png')
    });
    report.mobile.c104 = await benchProfile(browser, `${sCand.url}/`, {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      capturePath: path.join(OUT, 'mobile_c104.png')
    });
    console.log('MOBILE BENCH DONE');

    // 4. Continuous real-webpage walkthrough video (18s @ 24fps = 432 frames, real dist/ with live HUD)
    const vidPage = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await vidPage.goto(`${sCand.url}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await vidPage.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
    await vidPage.evaluate(() => {
      const ov = document.getElementById('loading-overlay');
      if (ov) ov.remove();
      window.__silverPalace.setLoopPaused(true);
    });

    const knots = [
      // Start at South Arcade reflecting avenue (real webpage initial scene)
      { pos: [0.0, 6.6, 193.5], look: [0.0, 17.5, 48.0] },
      { pos: [0.0, 7.4, 152.0], look: [0.0, 17.0, 32.0] },
      // Glide toward Hero Pavilion sunlit & shadowed silver courtyard
      { pos: [-11.5, 11.0, 56.0], look: [0.5, 14.8, 16.0] },
      { pos: [-14.0, 11.4, 33.5], look: [1.5, 14.2, 13.5] },
      // Sweep past Mirror Cloister live planar reflections
      { pos: [21.5, 14.0, -48.0], look: [36.5, 14.4, -66.0] },
      { pos: [25.5, 14.2, -59.0], look: [36.5, 14.4, -67.0] },
      // Rise over the Sky-Bridge Cloud Chasm (white clouds & layered depth)
      { pos: [-14.0, 24.5, -86.0], look: [2.0, 23.0, -210.0] },
      { pos: [-10.0, 26.5, -135.0], look: [0.0, 28.0, -238.0] },
      // Grand finale reveal of Imperial Celestial Hall against open pale-blue sky
      { pos: [0.0, 22.8, -194.0], look: [0.0, 34.5, -245.0] }
    ];

    const fps = 24;
    const totalFrames = 360; // 15.0s crisp continuous real-webpage walkthrough
    // Clean old frames
    for (const f of fs.readdirSync(FRAMES_DIR)) {
      if (f.endsWith('.jpg') || f.endsWith('.png')) fs.unlinkSync(path.join(FRAMES_DIR, f));
    }

    for (let i = 0; i < totalFrames; i++) {
      const rawU = i / (totalFrames - 1);
      // Smooth ease-in-out ends
      const u = rawU < 0.05 ? rawU : rawU > 0.95 ? rawU : rawU;
      const { pos, look } = sampleSpline(knots, u);
      // Hide UI cleanly at t=3.0s (frame 72) via real V key to showcase immersive view, restore at frame 312!
      if (i === 72) await vidPage.keyboard.press('KeyV');
      if (i === 312) await vidPage.keyboard.press('KeyV');

      await vidPage.evaluate(
        ([p, l, idx]) => {
          const sp = window.__silverPalace;
          sp.setPose(p, l, idx === 0);
          sp.stepBenchmarkFrame(1 / 24, { forceAllMirrors: idx === 0 || idx % 6 === 0 });
        },
        [pos, look, i]
      );
      const framePath = path.join(FRAMES_DIR, `frame_${String(i).padStart(4, '0')}.jpg`);
      await vidPage.screenshot({ path: framePath, type: 'jpeg', quality: 92 });
      if (i % 60 === 0) console.log(`VIDEO FRAME ${i}/${totalFrames}`);
    }
    await vidPage.close();

    const mp4Path = path.join(OUT, 'c104_walkthrough_demo.mp4');
    execFileSync('ffmpeg', [
      '-y',
      '-framerate', String(fps),
      '-i', path.join(FRAMES_DIR, 'frame_%04d.jpg'),
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-crf', '18',
      '-preset', 'medium',
      '-movflags', '+faststart',
      mp4Path
    ], { stdio: 'inherit' });

    // Remove temporary jpeg frames to keep workspace tidy
    fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
    report.walkthrough = {
      path: mp4Path,
      fps,
      frames: totalFrames,
      durationSec: Number((totalFrames / fps).toFixed(2)),
      sizeBytes: fs.statSync(mp4Path).size
    };

    const reportPath = path.join(OUT, 'report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log('ALL VERIFICATION & VIDEO COMPLETE:', reportPath);
  } finally {
    await browser.close();
    sBase.server.close();
    sCand.server.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
