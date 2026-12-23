import { fileURLToPath, pathToFileURL } from 'node:url';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
const { chromium } = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH).href : 'playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_captures', 'c110_verify');
const FRAMES_DIR = path.join(OUT, 'tmp_frames');
fs.mkdirSync(OUT, { recursive: true });

function serve(dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let u = (req.url || '/').split('?')[0];
      if (u === '/') u = '/index.html';
      const fp = path.join(dir, u);
      if (!fs.existsSync(fp)) { res.writeHead(404); res.end('Not found'); return; }
      const ext = path.extname(fp).toLowerCase();
      const mime = ext === '.html' ? 'text/html; charset=utf-8' : ext === '.js' ? 'application/javascript; charset=utf-8' : ext === '.css' ? 'text/css; charset=utf-8' : ext === '.webp' ? 'image/webp' : ext === '.png' ? 'image/png' : 'application/octet-stream';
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

function encodeMp4(framesDir, outMp4, fps = 24) {
  execFileSync('ffmpeg', [
    '-y', '-framerate', String(fps),
    '-i', path.join(framesDir, 'f_%04d.jpg'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart',
    outMp4
  ], { stdio: 'ignore' });
  fs.rmSync(framesDir, { recursive: true, force: true });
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
    const ui = sp.getUiState ? sp.getUiState() : {};
    const sizes = sp.getPostSizes ? sp.getPostSizes() : {};
    const rinfo = sp.getRenderInfo ? sp.getRenderInfo() : {};
    return {
      version: sp.version,
      perfProfile: sp.perfProfile,
      frameTimes,
      activePlanarGroups: tele.activePlanarGroups,
      sheenAge: tele.sheenAge,
      ui,
      sizes,
      renderInfo: rinfo,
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
  if (opts.captureWireCloudPath) {
    await page.evaluate(() => {
      const sp = window.__silverPalace;
      sp.setPose([22.0, 12.6, 36.0], [-14.0, 16.5, -24.0], true);
      for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 || i === 5 });
    });
    await page.waitForTimeout(50);
    await page.screenshot({ path: opts.captureWireCloudPath });
  }

  let controlsCheck = null;
  if (opts.testControls) {
    await page.evaluate(() => window.__silverPalace.setLoopPaused(false));
    await page.waitForTimeout(100);

    // Reload test & verify G does NOTHING and Ultra stays always-on!
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
    await page.waitForTimeout(200);
    await page.evaluate(() => { const ov = document.getElementById('loading-overlay'); if (ov) ov.remove(); });

    const beforeG = await page.evaluate(() => window.__silverPalace.getUiState());
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(120);
    const afterG = await page.evaluate(() => window.__silverPalace.getUiState());

    const domGCheck = await page.evaluate(() => ({
      hasBtnQuality: Boolean(document.getElementById('btn-quality')),
      hudBottomText: document.getElementById('hud-bottom')?.textContent?.replace(/\s+/g, ' ').trim() || '',
      menuText: document.getElementById('menu-panel')?.textContent?.replace(/\s+/g, ' ').trim() || '',
      helpText: document.getElementById('help-panel')?.textContent?.replace(/\s+/g, ' ').trim() || ''
    }));

    await page.keyboard.press('KeyV');
    await page.waitForTimeout(80);
    const hiddenAfterV = await page.evaluate(() => document.body.classList.contains('ui-collapsed'));
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(80);
    const restoredAfterV = await page.evaluate(() => !document.body.classList.contains('ui-collapsed'));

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

    controlsCheck = {
      alwaysUltraBeforeG: Boolean(beforeG.ultraQuality && beforeG.gtaoEnabled && beforeG.taaEnabled && beforeG.bloomEnabled),
      alwaysUltraAfterG: Boolean(afterG.ultraQuality && afterG.gtaoEnabled && afterG.taaEnabled && afterG.bloomEnabled),
      gRemovedCleanly: !domGCheck.hasBtnQuality && !domGCheck.hudBottomText.includes('Lighting') && !domGCheck.menuText.includes('Lighting') && !domGCheck.helpText.includes('Lighting'),
      domGCheck,
      hiddenAfterV,
      restoredAfterV,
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
    estFps: Number((1000 / Math.max(avgMs, 0.1)).toFixed(1)),
    activePlanarGroups: info.activePlanarGroups,
    sheenAge: info.sheenAge,
    ultraActive: Boolean(info.ui.ultraQuality && info.ui.gtaoEnabled && info.ui.taaEnabled && info.ui.bloomEnabled),
    postSizes: info.sizes,
    renderInfo: info.renderInfo,
    overflowX: info.overflowX,
    controlsCheck,
    consoleErrors,
    pageErrors
  };
}

async function main() {
  const s104 = await serve(path.join(ROOT, '_baselines', 'c104_v1.1_dist'));
  const s108 = await serve(path.join(ROOT, '_baselines', 'c108_dist'));
  const s109 = await serve(path.join(ROOT, '_baselines', 'c109_dist'));
  const s110 = await serve(path.join(ROOT, 'dist'));

  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
  });

  // 8 material/shadow views + 3 wire-cloud occlusion views (2 cloud-behind-wire + 1 cloud-in-front-of-wire) + 1 high aerial distant grid view!
  const shots = [
    ['01_closeup_column_eave', [28.5, 14.4, -60.5], [36.2, 15.6, -65.5]],
    ['02_under_hero_eave', [-8.5, 12.2, 22.0], [0.0, 15.8, 15.0]],
    ['03_mirror_wall_balustrade', [24.8, 14.2, -57.5], [36.5, 14.4, -66.0]],
    ['04_inside_imperial_cols', [0.0, 29.5, -242.0], [0.0, 29.0, -195.0]],
    ['05_under_skybridge_back', [6.0, 10.0, -112.0], [-4.0, 22.0, -138.0]],
    ['06_arcade_far', [0.0, 6.6, 193.5], [0.0, 18.0, 48.0]],
    ['07_hero_courtyard', [-13.2, 11.4, 34.8], [0.6, 14.5, 15.2]],
    ['08_summit_flank_mirrors', [-12.0, 57.5, -438.0], [-26.0, 57.5, -456.0]],
    ['09_wire_cloud_behind_hero', [14.5, 11.4, 38.5], [-4.0, 15.8, -18.0]],
    ['10_wire_cloud_behind_west', [-12.0, 10.8, 36.0], [4.0, 15.6, -24.0]],
    ['11_wire_cloud_infront_aerial', [82.0, 32.0, 78.0], [-22.0, 10.0, -44.0]],
    ['12_aerial_distant_grid', [120.0, 118.0, 45.0], [-260.0, 52.0, -480.0]]
  ];

  const report = {
    generatedAt: new Date().toISOString(),
    note: 'Mobile metrics use headless Chromium portrait emulation (390x844, DPR=2, hasTouch=true) — NOT physical smartphone hardware.',
    desktop: {},
    mobileEmulated: {},
    videos: {}
  };

  try {
    for (const [tag, url] of [['c104', s104.url], ['c108', s108.url], ['c109', s109.url], ['c110', s110.url]]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      await page.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
      await page.evaluate(() => {
        const ov = document.getElementById('loading-overlay');
        if (ov) ov.remove();
        window.__silverPalace.setLoopPaused(true);
      });
      for (const [name, pos, look] of shots) {
        await page.evaluate(([p, l]) => {
          const sp = window.__silverPalace;
          sp.setPose(p, l, true);
          for (let i = 0; i < 8; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 || i === 7 });
        }, [pos, look]);
        await page.waitForTimeout(30);
        await page.screenshot({ path: path.join(OUT, `${name}_${tag}.png`) });
      }
      await page.close();
      console.log('VIEWS DONE:', tag);
    }

    // Desktop & Emulated Mobile benchmarks + controls & always-on Ultra regression
    report.desktop.c104 = await benchProfile(browser, `${s104.url}/`, { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    report.desktop.c109 = await benchProfile(browser, `${s109.url}/`, { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    report.desktop.c110 = await benchProfile(browser, `${s110.url}/`, {
      viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1,
      capturePath: path.join(OUT, 'desktop_hud_c110.png'),
      testControls: true
    });
    // Also verify ?quality=standard cannot downgrade c110 Ultra!
    const qStdPage = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    await qStdPage.goto(`${s110.url}/?quality=standard`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await qStdPage.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
    report.desktop.c110_queryStandardIgnored = await qStdPage.evaluate(() => {
      const u = window.__silverPalace.getUiState();
      return Boolean(u.ultraQuality && u.gtaoEnabled && u.taaEnabled && u.bloomEnabled);
    });
    await qStdPage.close();
    console.log('DESKTOP DONE');

    report.mobileEmulated.c104 = await benchProfile(browser, `${s104.url}/`, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    report.mobileEmulated.c109 = await benchProfile(browser, `${s109.url}/`, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    report.mobileEmulated.c110 = await benchProfile(browser, `${s110.url}/`, {
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
      capturePath: path.join(OUT, 'mobile_c110.png'),
      captureWireCloudPath: path.join(OUT, 'mobile_wire_cloud_c110.png')
    });
    console.log('MOBILE EMULATED DONE');

    // Video 1: 3s high-altitude aerial distant pan (AFTER fix, matching aerial_grid_before_ultra.mp4!)
    const vPage = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await vPage.goto(`${s110.url}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await vPage.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
    await vPage.evaluate(() => { const ov = document.getElementById('loading-overlay'); if (ov) ov.remove(); window.__silverPalace.setLoopPaused(true); });

    fs.mkdirSync(FRAMES_DIR, { recursive: true });
    for (let i = 0; i < 72; i++) {
      const t = i / 71;
      const p = [120 - t * 35, 118 + Math.sin(t * Math.PI) * 6, 45 - t * 45];
      const l = [-260 - t * 25, 52, -480 - t * 40];
      await vPage.evaluate(([pos, look, idx]) => {
        const sp = window.__silverPalace;
        sp.setPose(pos, look, idx === 0);
        sp.stepBenchmarkFrame(1 / 24, { forceAllMirrors: idx === 0 });
      }, [p, l, i]);
      await vPage.screenshot({ path: path.join(FRAMES_DIR, `f_${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
    }
    const aerialMp4 = path.join(OUT, 'c110_aerial_grid_fixed.mp4');
    encodeMp4(FRAMES_DIR, aerialMp4, 24);
    report.videos.aerialFixed = { path: aerialMp4, fps: 24, frames: 72, durationSec: 3, sizeBytes: fs.statSync(aerialMp4).size };
    console.log('VIDEO 1 AERIAL FIXED DONE');

    // Video 2: 5s dynamic wire-roof vs volumetric cloud occlusion orbit (clouds behind AND in front of wire roofs!)
    const occKnots = [
      { pos: [26.0, 12.6, 42.0], look: [-10.0, 16.5, -24.0] },
      { pos: [14.0, 12.8, 34.0], look: [-18.0, 16.0, -32.0] },
      { pos: [-16.0, 12.2, 34.0], look: [12.0, 16.0, -24.0] },
      { pos: [62.0, 26.0, 68.0], look: [-14.0, 12.0, -40.0] },
      { pos: [88.0, 34.0, 82.0], look: [-24.0, 10.0, -48.0] }
    ];
    fs.mkdirSync(FRAMES_DIR, { recursive: true });
    for (let i = 0; i < 120; i++) {
      const { pos, look } = sampleSpline(occKnots, i / 119);
      await vPage.evaluate(([p, l, idx]) => {
        const sp = window.__silverPalace;
        sp.setPose(p, l, idx === 0);
        sp.stepBenchmarkFrame(1 / 24, { forceAllMirrors: idx === 0 || idx % 6 === 0 });
      }, [pos, look, i]);
      await vPage.screenshot({ path: path.join(FRAMES_DIR, `f_${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
    }
    const occMp4 = path.join(OUT, 'c110_wire_cloud_occlusion_motion.mp4');
    encodeMp4(FRAMES_DIR, occMp4, 24);
    report.videos.wireCloudMotion = { path: occMp4, fps: 24, frames: 120, durationSec: 5, sizeBytes: fs.statSync(occMp4).size };
    await vPage.close();
    console.log('VIDEO 2 WIRE-CLOUD MOTION DONE');

    // Video 3: 18s full real-webpage walkthrough with HUD & V toggle covering arcade, hero wire-cloud, close-up silver/mirror, bridge, imperial, aerial & summit!
    const wPage = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await wPage.goto(`${s110.url}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await wPage.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
    await wPage.evaluate(() => { const ov = document.getElementById('loading-overlay'); if (ov) ov.remove(); window.__silverPalace.setLoopPaused(true); });

    const walkKnots = [
      { pos: [0.0, 6.6, 193.5], look: [0.0, 17.5, 48.0] },
      { pos: [22.0, 12.6, 36.0], look: [-14.0, 16.5, -24.0] },
      { pos: [-11.5, 11.4, 34.8], look: [0.6, 14.8, 15.2] },
      { pos: [28.5, 14.4, -60.5], look: [36.2, 15.6, -65.5] },
      { pos: [24.8, 14.2, -57.5], look: [36.5, 14.4, -66.0] },
      { pos: [6.0, 10.5, -112.0], look: [-4.0, 22.0, -138.0] },
      { pos: [115.0, 116.0, 40.0], look: [-255.0, 52.0, -480.0] },
      { pos: [0.0, 29.5, -242.0], look: [0.0, 29.0, -195.0] },
      { pos: [-12.0, 57.5, -438.0], look: [-26.0, 57.5, -456.0] }
    ];
    fs.mkdirSync(FRAMES_DIR, { recursive: true });
    for (let i = 0; i < 432; i++) {
      const { pos, look } = sampleSpline(walkKnots, i / 431);
      if (i === 60) await wPage.keyboard.press('KeyV');
      if (i === 372) await wPage.keyboard.press('KeyV');
      await wPage.evaluate(([p, l, idx]) => {
        const sp = window.__silverPalace;
        sp.setPose(p, l, idx === 0);
        sp.stepBenchmarkFrame(1 / 24, { forceAllMirrors: idx === 0 || idx % 6 === 0 });
      }, [pos, look, i]);
      await wPage.screenshot({ path: path.join(FRAMES_DIR, `f_${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
      if (i % 72 === 0) console.log(`WALKTHROUGH ${i}/432`);
    }
    const walkMp4 = path.join(OUT, 'c110_walkthrough_demo.mp4');
    encodeMp4(FRAMES_DIR, walkMp4, 24);
    report.videos.walkthrough = { path: walkMp4, fps: 24, frames: 432, durationSec: 18, sizeBytes: fs.statSync(walkMp4).size };
    await wPage.close();

    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    console.log('C110 VERIFICATION COMPLETE:', path.join(OUT, 'report.json'));
  } finally {
    await browser.close();
    s104.server.close();
    s108.server.close();
    s109.server.close();
    s110.server.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
