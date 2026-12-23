import { fileURLToPath, pathToFileURL } from 'node:url';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
const { chromium } = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH).href : 'playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_captures', 'c111_verify');
const TMP_FRAMES = path.join(OUT, 'tmp_frames');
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

function encodeMp4(framesDir, outMp4, fps = 24) {
  execFileSync('ffmpeg', [
    '-y', '-framerate', String(fps),
    '-i', path.join(framesDir, 'f_%04d.jpg'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart',
    outMp4
  ], { stdio: 'ignore' });
  fs.rmSync(framesDir, { recursive: true, force: true });
}

async function measureLiveMirrorScenario(page, name, startPos, startLook, steps = 30, yawPerStep = 0.012, fwdPerStep = 0.14) {
  const rows = await page.evaluate(([p, l, n, yd, fd]) => {
    const sp = window.__silverPalace;
    sp.setPose(p, l, true);
    for (let i = 0; i < 4; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
    const out = [];
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      // STRICT LIVE MODE: forceAllMirrors = false! Measures genuine interactive mirror cadence!
      sp.stepBenchmarkFrame(0.016, { forceAllMirrors: false, yawDelta: yd, forwardDist: fd });
      const ms = performance.now() - t0;
      const tele = sp.getMirrorTelemetry();
      const walls = (tele.rankAges || []).filter((r) => !r.isHorizontal && !r.isSheen && r.mVis);
      const grounds = (tele.rankAges || []).filter((r) => (r.isHorizontal || r.isSheen) && r.mVis);
      out.push({
        f: i,
        ms: +ms.toFixed(2),
        rendered: tele.renderedPassesThisFrame,
        gndSync: tele.groundSyncPassesThisFrame,
        wallSync: tele.wallSyncPassesThisFrame || 0,
        wallPasses: tele.wallPassesThisFrame,
        primaryWallAge: walls.find((w) => w.isPrimaryWall)?.ageFrames ?? walls[0]?.ageFrames ?? null,
        wall0Age: walls[0]?.ageFrames ?? null,
        wall1Age: walls[1]?.ageFrames ?? null,
        wall2Age: walls[2]?.ageFrames ?? null,
        visibleWallCount: walls.length,
        primaryGroundAge: grounds.find((g) => g.isPrimaryGround || g.isSheen)?.ageFrames ?? null
      });
    }
    return out;
  }, [startPos, startLook, steps, yawPerStep, fwdPerStep]);

  const msArr = rows.map((r) => r.ms);
  const maxOf = (k) => {
    const vals = rows.map((r) => r[k]).filter((v) => v !== null && v !== undefined);
    return vals.length ? Math.max(...vals) : null;
  };
  const avgOf = (k) => {
    const vals = rows.map((r) => r[k]).filter((v) => v !== null && v !== undefined);
    return vals.length ? +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2) : null;
  };
  return {
    name,
    frames: rows.length,
    avgFrameMs: +(msArr.reduce((a, b) => a + b, 0) / msArr.length).toFixed(2),
    p95FrameMs: +p95(msArr).toFixed(2),
    avgRenderedPasses: avgOf('rendered'),
    maxRenderedPasses: maxOf('rendered'),
    avgVisibleWalls: avgOf('visibleWallCount'),
    primaryWallAgeMax: maxOf('primaryWallAge'),
    primaryWallAgeAvg: avgOf('primaryWallAge'),
    wall0AgeMax: maxOf('wall0Age'),
    wall1AgeMax: maxOf('wall1Age'),
    wall1AgeAvg: avgOf('wall1Age'),
    wall2AgeMax: maxOf('wall2Age'),
    primaryGroundAgeMax: maxOf('primaryGroundAge')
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
  await page.evaluate(() => {
    const ov = document.getElementById('loading-overlay');
    if (ov) ov.remove();
    window.__silverPalace.setLoopPaused(true);
  });

  // 3 live interactive mirror scenarios (strict forceAllMirrors=false!)
  const scArcade = await measureLiveMirrorScenario(page, 'arcade_wet_ground', [0, 6.6, 193.5], [0, 18.0, 48], 36, 0.004, 0.35);
  const scSingleWall = await measureLiveMirrorScenario(page, 'single_close_wall_mirror', [24.0, 14.1, -22.0], [36.7, 14.3, -20.0], 36, 0.014, 0.14);
  const scMultiWall = await measureLiveMirrorScenario(page, 'multi_wall_mirrors_summit', [-10.0, 57.5, -436.0], [-26.0, 57.5, -456.0], 36, 0.012, 0.12);
  const scGroundAndWall = await measureLiveMirrorScenario(page, 'ground_pool_plus_wall', [22.0, 14.1, -54.0], [34.0, 14.2, -62.0], 36, 0.012, 0.15);

  const meta = await page.evaluate(() => {
    const sp = window.__silverPalace;
    const ui = sp.getUiState ? sp.getUiState() : {};
    return {
      version: sp.version,
      perfProfile: sp.perfProfile,
      ultraActive: Boolean(ui.ultraQuality && ui.gtaoEnabled && ui.taaEnabled && ui.bloomEnabled),
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      renderInfo: sp.getRenderInfo ? sp.getRenderInfo() : {}
    };
  });

  if (opts.capturePath) {
    await page.evaluate(() => {
      const sp = window.__silverPalace;
      sp.setPose([0, 6.6, 193.5], [0, 18.0, 48], true);
      for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 || i === 5 });
    });
    await page.screenshot({ path: opts.capturePath });
  }

  let controlsCheck = null;
  if (opts.testControls) {
    await page.evaluate(() => window.__silverPalace.setLoopPaused(false));
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
    await page.evaluate(() => { const ov = document.getElementById('loading-overlay'); if (ov) ov.remove(); });
    const beforeG = await page.evaluate(() => window.__silverPalace.getUiState());
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(100);
    const afterG = await page.evaluate(() => window.__silverPalace.getUiState());
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(80);
    const hiddenAfterV = await page.evaluate(() => document.body.classList.contains('ui-collapsed'));
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(80);
    const restoredAfterV = await page.evaluate(() => !document.body.classList.contains('ui-collapsed'));
    controlsCheck = {
      alwaysUltraAfterReloadAndG: Boolean(beforeG.ultraQuality && afterG.ultraQuality && afterG.gtaoEnabled && afterG.taaEnabled && afterG.bloomEnabled),
      hasBtnQuality: await page.evaluate(() => Boolean(document.getElementById('btn-quality'))),
      hiddenAfterV,
      restoredAfterV
    };
  }

  await context.close();
  return {
    ...meta,
    scenarios: { scArcade, scSingleWall, scMultiWall, scGroundAndWall },
    controlsCheck,
    consoleErrors,
    pageErrors
  };
}

async function main() {
  const s99 = await serve(path.join(ROOT, '_baselines', 'c99_dist'));
  const s104 = await serve(path.join(ROOT, '_baselines', 'c104_v1.1_dist'));
  const s110 = await serve(path.join(ROOT, '_baselines', 'c110_dist'));
  const s111 = await serve(path.join(ROOT, 'dist'));

  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
  });

  const shots = [
    ['01_arcade', [0.0, 6.6, 193.5], [0.0, 18.0, 48.0]],
    ['02_hero_courtyard', [-13.2, 11.4, 34.8], [0.6, 14.5, 15.2]],
    ['03_closeup_col_mirror', [28.5, 14.4, -60.5], [36.2, 15.6, -65.5]],
    ['04_mirror_corridor', [24.8, 14.2, -57.5], [36.5, 14.4, -66.0]],
    ['05_imperial_hall', [0.0, 29.5, -242.0], [0.0, 29.0, -195.0]],
    ['06_aerial_panorama', [120.0, 118.0, 45.0], [-260.0, 52.0, -480.0]],
    ['07_wire_cloud_hero', [20.0, 12.4, 24.0], [-48.0, 20.0, 20.0]],
    ['08_skywalk_zfight', [38.0, 10.6, 12.0], [26.0, 13.8, -6.0]]
  ];

  const report = {
    generatedAt: new Date().toISOString(),
    note: 'Mobile metrics use headless Chromium portrait emulation (390x844, DPR=2, hasTouch=true) — NOT physical smartphone/Mac hardware.',
    desktop: {},
    mobileEmulated: {},
    videos: {}
  };

  try {
    for (const [tag, url] of [['c99', s99.url], ['c104', s104.url], ['c110', s110.url], ['c111', s111.url]]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      await page.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
      await page.evaluate(() => {
        const ov = document.getElementById('loading-overlay');
        if (ov) ov.remove();
        if (window.__silverPalace.setLoopPaused) window.__silverPalace.setLoopPaused(true);
      });
      for (const [name, pos, look] of shots) {
        await page.evaluate(([p, l]) => {
          const sp = window.__silverPalace;
          sp.setPose(p, l, true);
          for (let i = 0; i < 8; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 || i === 7 });
        }, [pos, look]);
        await page.waitForTimeout(25);
        await page.screenshot({ path: path.join(OUT, `${name}_${tag}.png`) });
      }
      await page.close();
      console.log('VIEWS DONE:', tag);
    }

    report.desktop.c110 = await benchProfile(browser, `${s110.url}/`, { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    report.desktop.c111 = await benchProfile(browser, `${s111.url}/`, {
      viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1,
      capturePath: path.join(OUT, 'desktop_hud_c111.png'),
      testControls: true
    });
    console.log('DESKTOP BENCH DONE');

    report.mobileEmulated.c110 = await benchProfile(browser, `${s110.url}/`, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    report.mobileEmulated.c111 = await benchProfile(browser, `${s111.url}/`, {
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
      capturePath: path.join(OUT, 'mobile_c111.png')
    });
    console.log('MOBILE BENCH DONE');

    // Video 1: Real Live Interactive Mirror-Wall + Sky-Walkway Z-Fight Proof (c110 vs c111 side-by-side in 5s video, STRICT forceAllMirrors=false!)
    // Captures consecutive walking & head-turning frames past the sky-walkway underside AND right-side vertical mirror wall!
    const v110 = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const v111 = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    for (const [pg, u] of [[v110, s110.url], [v111, s111.url]]) {
      await pg.goto(`${u}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await pg.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
      await pg.evaluate(() => { const ov = document.getElementById('loading-overlay'); if (ov) ov.remove(); window.__silverPalace.setLoopPaused(true); });
    }

    // Clip A (4s = 96 frames @ 24fps): Continuous turn & walk under sky-walkway + sweeping right-side mirror wall (STRICT forceAllMirrors=false!)
    const dir110 = path.join(OUT, 'tmp_v110');
    const dir111 = path.join(OUT, 'tmp_v111');
    fs.mkdirSync(dir110, { recursive: true });
    fs.mkdirSync(dir111, { recursive: true });

    // Start at sky-walkway underside (48 frames) then smooth live mirror wall sweep (72 frames) = 120 frames (5.0s)
    for (const [pg, outDir] of [[v110, dir110], [v111, dir111]]) {
      // Part 1: 48 frames walking & looking under sky-walkway (verifying z-fighting gone in motion!)
      await pg.evaluate(() => {
        const sp = window.__silverPalace;
        sp.setPose([38.0, 10.6, 12.0], [26.0, 13.8, -6.0], true);
        for (let k = 0; k < 4; k++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: k === 0 });
      });
      for (let i = 0; i < 48; i++) {
        await pg.evaluate(() => window.__silverPalace.stepBenchmarkFrame(1 / 24, { forceAllMirrors: false, yawDelta: -0.008, forwardDist: 0.14 }));
        await pg.screenshot({ path: path.join(outDir, `f_${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
      }
      // Part 2: 72 frames live walking & turning right along the close East Mirror Wall (STRICT forceAllMirrors=false!)
      await pg.evaluate(() => {
        const sp = window.__silverPalace;
        sp.setPose([23.5, 14.1, -18.0], [36.7, 14.3, -24.0], true);
        for (let k = 0; k < 4; k++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: k === 0 });
      });
      for (let i = 0; i < 72; i++) {
        const yd = i < 36 ? 0.011 : -0.011;
        await pg.evaluate((y) => window.__silverPalace.stepBenchmarkFrame(1 / 24, { forceAllMirrors: false, yawDelta: y, forwardDist: 0.12 }), yd);
        await pg.screenshot({ path: path.join(outDir, `f_${String(48 + i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
      }
    }
    await v110.close();
    const liveWallMp4 = path.join(OUT, 'c111_live_zfight_and_wall_mirror.mp4');
    // Side-by-side c110 (left) vs c111 (right) comparison MP4 + standalone full-res c111 MP4!
    const sbsMp4 = path.join(OUT, 'c110_vs_c111_live_zfight_mirror_sbs.mp4');
    execFileSync('ffmpeg', [
      '-y',
      '-framerate', '24', '-i', path.join(dir110, 'f_%04d.jpg'),
      '-framerate', '24', '-i', path.join(dir111, 'f_%04d.jpg'),
      '-filter_complex', '[0:v]scale=640:360[l];[1:v]scale=640:360[r];[l][r]hstack=inputs=2',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart',
      sbsMp4
    ], { stdio: 'ignore' });
    encodeMp4(dir111, liveWallMp4, 24);
    fs.rmSync(dir110, { recursive: true, force: true });
    report.videos.sbsLive = { path: sbsMp4, fps: 24, frames: 120, durationSec: 5, sizeBytes: fs.statSync(sbsMp4).size };
    report.videos.c111Live = { path: liveWallMp4, fps: 24, frames: 120, durationSec: 5, sizeBytes: fs.statSync(liveWallMp4).size };
    console.log('LIVE MIRROR & ZFIGHT VIDEOS DONE');

    // Video 2: 14s Real-Webpage Cinematic Walkthrough with HUD (STRICT live mirror sync, forceAllMirrors=false on all moving frames!)
    await v111.goto(`${s111.url}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await v111.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
    await v111.evaluate(() => { const ov = document.getElementById('loading-overlay'); if (ov) ov.remove(); window.__silverPalace.setLoopPaused(true); });
    fs.mkdirSync(TMP_FRAMES, { recursive: true });
    // Segment 1 (110 frames): Smooth walk down Grand Reflection Avenue into Paifang
    await v111.evaluate(() => { window.__silverPalace.setPose([0, 6.6, 193.5], [0, 17.5, 48], true); window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: true }); });
    for (let i = 0; i < 110; i++) {
      if (i === 50) await v111.keyboard.press('KeyV');
      await v111.evaluate(() => window.__silverPalace.stepBenchmarkFrame(1 / 24, { forceAllMirrors: false, yawDelta: 0.0012, forwardDist: 0.34 }));
      await v111.screenshot({ path: path.join(TMP_FRAMES, `f_${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
    }
    // Segment 2 (110 frames): Walk past Hero Courtyard & Wire-Cloud occlusion
    await v111.evaluate(() => { window.__silverPalace.setPose([16.0, 11.4, 34.0], [-14.0, 16.0, -10.0], true); window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: true }); });
    for (let i = 0; i < 110; i++) {
      await v111.evaluate(() => window.__silverPalace.stepBenchmarkFrame(1 / 24, { forceAllMirrors: false, yawDelta: -0.0045, forwardDist: 0.18 }));
      await v111.screenshot({ path: path.join(TMP_FRAMES, `f_${String(110 + i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
    }
    // Segment 3 (116 frames): Close East Mirror Wall live sweep + restore UI
    await v111.evaluate(() => { window.__silverPalace.setPose([24.5, 14.1, -55.0], [36.5, 14.3, -64.0], true); window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: true }); });
    for (let i = 0; i < 116; i++) {
      if (i === 76) await v111.keyboard.press('KeyV');
      await v111.evaluate(() => window.__silverPalace.stepBenchmarkFrame(1 / 24, { forceAllMirrors: false, yawDelta: 0.0085, forwardDist: 0.14 }));
      await v111.screenshot({ path: path.join(TMP_FRAMES, `f_${String(220 + i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
    }
    const walkMp4 = path.join(OUT, 'c111_cinematic_walkthrough.mp4');
    encodeMp4(TMP_FRAMES, walkMp4, 24);
    report.videos.walkthrough = { path: walkMp4, fps: 24, frames: 336, durationSec: 14, sizeBytes: fs.statSync(walkMp4).size };
    await v111.close();

    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    console.log('C111 VERIFICATION COMPLETE:', path.join(OUT, 'report.json'));
  } finally {
    await browser.close();
    s99.server.close();
    s104.server.close();
    s110.server.close();
    s111.server.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
