import { fileURLToPath, pathToFileURL } from 'node:url';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
const { chromium } = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH).href : 'playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_captures', 'c108_verify');
const FRAMES_DIR = path.join(OUT, 'walkthrough_frames');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(FRAMES_DIR, { recursive: true });

function serve(dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let u = (req.url || '/').split('?')[0];
      if (u === '/') u = '/index.html';
      const fp = path.join(dir, u);
      if (!fs.existsSync(fp)) { res.writeHead(404); res.end('Not found'); return; }
      const ext = path.extname(fp).toLowerCase();
      const mime =
        ext === '.html' ? 'text/html; charset=utf-8'
        : ext === '.js' ? 'application/javascript; charset=utf-8'
        : ext === '.css' ? 'text/css; charset=utf-8'
        : ext === '.webp' ? 'image/webp'
        : ext === '.png' ? 'image/png'
        : ext === '.jpg' ? 'image/jpeg'
        : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      fs.createReadStream(fp).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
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
  return {
    pos: catmullRom(knots[Math.max(0, idx - 1)].pos, knots[idx].pos, knots[Math.min(n, idx + 1)].pos, knots[Math.min(n, idx + 2)].pos, t),
    look: catmullRom(knots[Math.max(0, idx - 1)].look, knots[idx].look, knots[Math.min(n, idx + 1)].look, knots[Math.min(n, idx + 2)].look, t)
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
  await page.waitForTimeout(250);

  const info = await page.evaluate(() => {
    const sp = window.__silverPalace;
    const ov = document.getElementById('loading-overlay');
    if (ov) ov.remove();

    sp.setLoopPaused(true);
    sp.setPose([0, 6.6, 193.5], [0, 18.0, 48], true);
    for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });

    const frameTimes = [];
    for (let i = 0; i < 50; i++) {
      const z = 193.5 - i * 0.42;
      sp.setPose([0, 6.6, z], [0, 18.0, 48], false);
      const t0 = performance.now();
      sp.stepBenchmarkFrame(0.016);
      frameTimes.push(performance.now() - t0);
    }
    const tele = sp.getMirrorTelemetry ? sp.getMirrorTelemetry() : {};
    return {
      version: sp.version,
      perfProfile: sp.perfProfile,
      frameTimes,
      activePlanarGroups: tele.activePlanarGroups,
      fallbackPlaneGroups: tele.fallbackPlaneGroups,
      sheenAge: tele.sheenAge,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  });

  if (opts.capturePath) {
    await page.evaluate(() => {
      const sp = window.__silverPalace;
      sp.setPose([0, 6.6, 193.5], [0, 18.0, 48], true);
      for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 || i === 5 });
    });
    await page.waitForTimeout(50);
    await page.screenshot({ path: opts.capturePath });
  }

  let controlsCheck = null;
  if (opts.testControls) {
    await page.evaluate(() => window.__silverPalace.setLoopPaused(false));
    await page.waitForTimeout(100);
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(80);
    const hiddenAfterV = await page.evaluate(() => document.body.classList.contains('ui-collapsed'));
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(80);
    const restoredAfterV = await page.evaluate(() => !document.body.classList.contains('ui-collapsed'));

    const beforeG = await page.evaluate(() => document.getElementById('btn-quality')?.textContent?.trim() || '');
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(120);
    const afterG = await page.evaluate(() => document.getElementById('btn-quality')?.textContent?.trim() || '');
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(120);

    const beforeSpace = await page.evaluate(() => document.getElementById('btn-mode')?.textContent?.trim() || '');
    await page.keyboard.press('Space');
    await page.waitForTimeout(90);
    await page.keyboard.press('Space');
    await page.waitForTimeout(120);
    const afterDoubleSpace = await page.evaluate(() => document.getElementById('btn-mode')?.textContent?.trim() || '');

    await page.click('#btn-readme');
    await page.waitForTimeout(150);
    const aboutCheck = await page.evaluate(() => {
      const panel = document.getElementById('readme-panel');
      const imgs = Array.from(panel ? panel.querySelectorAll('img') : []);
      return { open: Boolean(panel && !panel.hidden), imgCount: imgs.length, allLoaded: imgs.every((im) => im.complete && im.naturalWidth > 0) };
    });
    await page.click('#btn-readme-close');

    controlsCheck = { hiddenAfterV, restoredAfterV, beforeG, afterG, beforeSpace, afterDoubleSpace, aboutCheck };
  }

  await context.close();
  const avgMs = info.frameTimes.reduce((a, b) => a + b, 0) / Math.max(1, info.frameTimes.length);
  return {
    version: info.version,
    perfProfile: info.perfProfile,
    avgFrameMs: Number(avgMs.toFixed(2)),
    p95FrameMs: Number(p95(info.frameTimes).toFixed(2)),
    activePlanarGroups: info.activePlanarGroups,
    fallbackPlaneGroups: info.fallbackPlaneGroups,
    sheenAge: info.sheenAge,
    overflowX: info.overflowX,
    controlsCheck,
    consoleErrors,
    pageErrors
  };
}

async function main() {
  const s104 = await serve(path.join(ROOT, '_baselines', 'c104_v1.1_dist'));
  const s108 = await serve(path.join(ROOT, 'dist'));

  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
  });

  const views = [
    ['01_arcade', [0, 6.6, 193.5], [0, 18.0, 48]],
    ['02_hero_silver', [-13.2, 11.4, 34.8], [0.6, 14.5, 15.2]],
    ['03_mirror_wall', [24.8, 14.2, -57.5], [36.5, 14.4, -66.0]],
    ['04_cloud_chasm', [-18, 25.0, -84.0], [2.0, 24.0, -215.0]],
    ['05_imperial_y21', [0.0, 21.4, -186.0], [0.0, 32.0, -250.0]],
    ['06_inside_imperial', [0.0, 29.5, -242.0], [0.0, 29.0, -195.0]],
    ['07_west_garden_pool', [-92, 16.5, -24], [-128, 15.0, -56]],
    ['08_summit_flank_mirrors', [-12, 57.5, -438], [-26, 57.5, -456]],
    ['09_high_85m_north', [0, 85, 160], [0, 18, -320]],
    ['10_high_85m_south', [0, 85, -360], [0, 16, 180]]
  ];

  const report = {
    generatedAt: new Date().toISOString(),
    note: 'Desktop (1280x800) and Mobile Portrait Emulation (390x844, DPR=2, hasTouch=true) are headless Chromium proxy metrics — mobile emulation is NOT physical smartphone hardware.',
    desktop: {},
    mobileEmulated: {},
    walkthrough: {}
  };

  try {
    for (const [tag, url] of [['c104', `${s104.url}/?ui=0`], ['c108', `${s108.url}/?ui=0`]]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
      await page.evaluate(() => {
        const ov = document.getElementById('loading-overlay');
        if (ov) ov.remove();
        window.__silverPalace.setLoopPaused(true);
      });
      for (const [vname, pos, look] of views) {
        await page.evaluate(([p, l]) => {
          const sp = window.__silverPalace;
          sp.setPose(p, l, true);
          for (let i = 0; i < 8; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 || i === 7 });
        }, [pos, look]);
        await page.waitForTimeout(35);
        await page.screenshot({ path: path.join(OUT, `${vname}_${tag}.png`) });
      }
      await page.close();
      console.log('VIEWS DONE:', tag);
    }

    report.desktop.c104 = await benchProfile(browser, `${s104.url}/`, {
      viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1,
      capturePath: path.join(OUT, 'desktop_hud_c104.png')
    });
    report.desktop.c108 = await benchProfile(browser, `${s108.url}/`, {
      viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1,
      capturePath: path.join(OUT, 'desktop_hud_c108.png'),
      testControls: true
    });
    console.log('DESKTOP DONE');

    report.mobileEmulated.c104 = await benchProfile(browser, `${s104.url}/`, {
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
      capturePath: path.join(OUT, 'mobile_c104.png')
    });
    report.mobileEmulated.c108 = await benchProfile(browser, `${s108.url}/`, {
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
      capturePath: path.join(OUT, 'mobile_c108.png')
    });
    console.log('MOBILE EMULATED DONE');

    // Continuous 20s real-webpage walkthrough video showcasing ALL c105..c108 upgrades!
    const vidPage = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await vidPage.goto(`${s108.url}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await vidPage.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
    await vidPage.evaluate(() => {
      const ov = document.getElementById('loading-overlay');
      if (ov) ov.remove();
      window.__silverPalace.setLoopPaused(true);
    });

    const knots = [
      { pos: [0.0, 6.6, 193.5], look: [0.0, 17.5, 48.0] },
      { pos: [0.0, 7.6, 146.0], look: [0.0, 16.5, 28.0] },
      { pos: [-13.2, 11.4, 34.8], look: [0.6, 14.5, 15.2] },
      { pos: [24.8, 14.2, -57.5], look: [36.5, 14.4, -66.0] },
      { pos: [-92.0, 16.5, -24.0], look: [-122.0, 14.5, -52.0] },
      { pos: [-16.0, 24.8, -84.0], look: [2.0, 24.0, -215.0] },
      { pos: [0.0, 19.8, -182.0], look: [0.0, 32.0, -248.0] },
      { pos: [0.0, 29.5, -242.0], look: [0.0, 28.5, -185.0] },
      { pos: [-12.0, 57.5, -438.0], look: [-26.0, 57.5, -456.0] },
      { pos: [0.0, 82.0, 150.0], look: [0.0, 22.0, -280.0] }
    ];

    const fps = 24;
    const totalFrames = 480; // 20.0s continuous tour
    for (const f of fs.readdirSync(FRAMES_DIR)) {
      if (f.endsWith('.jpg') || f.endsWith('.png')) fs.unlinkSync(path.join(FRAMES_DIR, f));
    }
    for (let i = 0; i < totalFrames; i++) {
      const u = i / (totalFrames - 1);
      const { pos, look } = sampleSpline(knots, u);
      if (i === 72) await vidPage.keyboard.press('KeyV');
      if (i === 420) await vidPage.keyboard.press('KeyV');
      await vidPage.evaluate(([p, l, idx]) => {
        const sp = window.__silverPalace;
        sp.setPose(p, l, idx === 0);
        sp.stepBenchmarkFrame(1 / 24, { forceAllMirrors: idx === 0 || idx % 6 === 0 });
      }, [pos, look, i]);
      await vidPage.screenshot({ path: path.join(FRAMES_DIR, `frame_${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
      if (i % 80 === 0) console.log(`VIDEO FRAME ${i}/${totalFrames}`);
    }
    await vidPage.close();

    const mp4Path = path.join(OUT, 'c108_walkthrough_demo.mp4');
    execFileSync('ffmpeg', [
      '-y', '-framerate', String(fps),
      '-i', path.join(FRAMES_DIR, 'frame_%04d.jpg'),
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart',
      mp4Path
    ], { stdio: 'ignore' });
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
    console.log('C108 FINAL VERIFICATION & VIDEO COMPLETE:', reportPath);
  } finally {
    await browser.close();
    s104.server.close();
    s108.server.close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
