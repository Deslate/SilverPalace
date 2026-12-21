import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const TARGET_DIR = path.resolve(ROOT, process.argv[2] || '_baselines/c93_dist');
const LABEL = process.argv[3] || 'c93';
const OUT_DIR = path.join(ROOT, '_captures', `sync_tearing_${LABEL}`);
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

async function waitReady(page) {
  await page.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
  await page.evaluate(() => {
    const ov = document.getElementById('loading-overlay');
    if (ov) ov.remove();
    window.__silverPalace.setLoopPaused(true);
    // Normalize camera Euler order to YXZ before any setPose() so legacy baselines without setPose YXZ fix stay 100% pose-identical!
    window.__silverPalace.stepBenchmarkFrame(0.016, { yawDelta: 1e-6, forceAllMirrors: true });
    window.__silverPalace.stepBenchmarkFrame(0.016, { yawDelta: -1e-6, forceAllMirrors: true });
  });
}

// Run a deterministic motion path in 3 modes at the EXACT same camera poses:
// 1. default (actual shipping behavior: default mirrors + TAA ON)
// 2. default_noTaa (isolates reflection sync error WITHOUT TAA history drag!)
// 3. oracle (forceAllMirrors=true + TAA OFF = 0-lag ground-truth sync reference!)
async function runSyncScenario(browser, url, { id, viewport, dpr, query, preset, startPose, steps, settle = 4 }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  const dir = path.join(OUT_DIR, id);
  fs.mkdirSync(dir, { recursive: true });

  await page.goto(`${url}/?ui=0${query}`, { waitUntil: 'domcontentloaded' });
  await waitReady(page);

  const hasBypassApi = await page.evaluate(() => typeof window.__silverPalace.setTaaReflBypass === 'function');
  const modes = [
    { key: 'default', forceAll: false, taa: true, reflBypass: true },
    ...(hasBypassApi ? [{ key: 'default_noBypass', forceAll: false, taa: true, reflBypass: false }] : []),
    { key: 'default_noTaa', forceAll: false, taa: false, reflBypass: true },
    { key: 'oracle', forceAll: true, taa: false, reflBypass: true }
  ];

  const telemetry = { id, viewport, dpr, modes: {} };

  for (const m of modes) {
    const modeDir = path.join(dir, m.key);
    fs.mkdirSync(modeDir, { recursive: true });

    await page.evaluate(({ preset, startPose, taa, reflBypass, settle }) => {
      const sp = window.__silverPalace;
      if (typeof sp.setTaaReflBypass === 'function') sp.setTaaReflBypass(reflBypass);
      sp.setTaaEnabled(taa);
      if (preset) sp.setView(preset);
      if (startPose) sp.setPose(startPose.pos, startPose.lookAt, false);
      sp.stepBenchmarkFrame(0.016, { forceAllMirrors: true });
      for (let i = 0; i < settle; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: false });
    }, { preset, startPose, taa: m.taa, reflBypass: m.reflBypass, settle });

    const frames = [];
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      const info = await page.evaluate(({ s, forceAll }) => {
        const sp = window.__silverPalace;
        sp.stepBenchmarkFrame(0.016, {
          forceAllMirrors: forceAll,
          forwardDist: s.fwd || 0,
          yawDelta: s.yaw || 0
        });
        const mt = sp.getMirrorTelemetry();
        return {
          pos: sp.getPosition().map((v) => +v.toFixed(3)),
          sheenAge: mt.sheenAge,
          sheenDirty: mt.sheenDirtyAge,
          r0Age: mt.rank0Age,
          r1Age: mt.rank1Age,
          renderedPasses: mt.renderedPassesThisFrame,
          groundSyncPasses: mt.groundSyncPassesThisFrame ?? null,
          wallPasses: mt.wallPassesThisFrame ?? null,
          homographyHits: mt.homographyCacheHitsThisFrame,
          activePlanar: mt.activePlanarGroups,
          pool0Age: (mt.rankAges || []).find((r) => !r.isSheen && r.isHorizontal)?.ageFrames ?? null
        };
      }, { s, forceAll: m.forceAll });
      frames.push({ f: i, ...info });
      await page.screenshot({ path: path.join(modeDir, `f_${String(i).padStart(2, '0')}.png`) });
    }
    telemetry.modes[m.key] = frames;
  }

  await ctx.close();
  return telemetry;
}

// Record continuous real-time video of the exact same walk + fast-turn + West Garden pool route
async function recordSyncVideo(browser, url, { tag, viewport, dpr, query }) {
  const vidDir = path.join(OUT_DIR, `video_${tag}`);
  fs.mkdirSync(vidDir, { recursive: true });
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: dpr,
    recordVideo: { dir: vidDir, size: viewport }
  });
  const page = await ctx.newPage();
  await page.goto(`${url}/?ui=0${query}`, { waitUntil: 'domcontentloaded' });
  await waitReady(page);

  // Segment 1: South Avenue slow walk + rapid left/right head-turns
  await page.evaluate(() => {
    window.__silverPalace.setView('arcade');
    window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: true });
  });
  const seg1 = [];
  // 24 frames slow walk (0.035m/f) + 28 frames rapid turn right/left (±0.055 rad/f = ±3.15 deg/f) + 28 frames brisk walk+turn (0.18m/f)
  for (let i = 0; i < 24; i++) seg1.push({ fwd: 0.035, yaw: 0.004 });
  for (let i = 0; i < 14; i++) seg1.push({ fwd: 0.0, yaw: -0.052 });
  for (let i = 0; i < 14; i++) seg1.push({ fwd: 0.0, yaw: 0.052 });
  for (let i = 0; i < 28; i++) seg1.push({ fwd: 0.18, yaw: i < 14 ? 0.022 : -0.026 });

  for (const s of seg1) {
    await page.evaluate((st) => window.__silverPalace.stepBenchmarkFrame(0.016, { forwardDist: st.fwd, yawDelta: st.yaw }), s);
    await page.waitForTimeout(16);
  }

  // Segment 2: West Garden 32x32m reflecting pool walk + turn
  await page.evaluate(() => {
    window.__silverPalace.setPose([-92, 14.2, -26], [-108, 11.8, -46], false);
    window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: true });
  });
  for (let i = 0; i < 42; i++) {
    const yaw = i < 14 ? -0.025 : i < 28 ? 0.038 : -0.028;
    const fwd = i < 14 ? 0.14 : i < 28 ? 0.08 : 0.16;
    await page.evaluate((st) => window.__silverPalace.stepBenchmarkFrame(0.016, { forwardDist: st.fwd, yawDelta: st.yaw }), { fwd, yaw });
    await page.waitForTimeout(16);
  }

  const videoPath = await page.video().path();
  await ctx.close();
  const dest = path.join(OUT_DIR, `sync_walk_turn_${LABEL}_${tag}.webm`);
  fs.copyFileSync(videoPath, dest);
  console.log(`Saved video: ${dest} (${(fs.statSync(dest).size / 1024).toFixed(1)} KB)`);
}

async function main() {
  const { server, url } = await serveStatic(TARGET_DIR);
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
  });

  try {
    await recordSyncVideo(browser, url, { tag: 'mobile', viewport: { width: 390, height: 844 }, dpr: 2, query: '&mobile=1' });
    await recordSyncVideo(browser, url, { tag: 'retina', viewport: { width: 1440, height: 860 }, dpr: 2, query: '' });

    const scenarios = [
      // 1. Mobile portrait fast horizontal turn on South Avenue (exposes ±2.5 deg guard-band edge stretching + 8.1 deg snap!)
      {
        id: 'mobile_fast_turn',
        viewport: { width: 390, height: 844 },
        dpr: 2,
        query: '&mobile=1',
        preset: 'arcade',
        steps: Array.from({ length: 16 }, (_, i) => ({ fwd: 0, yaw: i < 10 ? -0.048 : 0.048 }))
      },
      // 2. Retina fast horizontal turn on South Avenue (exposes 10-frame skip & edge stretching)
      {
        id: 'retina_fast_turn',
        viewport: { width: 1440, height: 860 },
        dpr: 2,
        query: '',
        preset: 'arcade',
        steps: Array.from({ length: 16 }, (_, i) => ({ fwd: 0, yaw: i < 10 ? -0.042 : 0.042 }))
      },
      // 3. Mobile realistic slow joystick walk on South Avenue (<0.045m/frame dead-zone beat frequency!)
      {
        id: 'mobile_slow_walk_avenue',
        viewport: { width: 390, height: 844 },
        dpr: 2,
        query: '&mobile=1',
        preset: 'arcade',
        steps: Array.from({ length: 18 }, (_, i) => ({ fwd: 0.032, yaw: (i % 6 < 3 ? 1 : -1) * 0.008 }))
      },
      // 4. Retina brisk walk + turn across shadow anchor on South Avenue (exposes shadow skip + r0 contention + TAA drag)
      {
        id: 'retina_walk_turn_avenue',
        viewport: { width: 1440, height: 860 },
        dpr: 2,
        query: '',
        preset: 'arcade',
        steps: Array.from({ length: 20 }, (_, i) => ({ fwd: 0.22, yaw: i < 10 ? 0.018 : -0.022 }))
      },
      // 5. Retina West Garden giant 32x32m reflecting pool walk + turn (exposes pool half-rate r0Ages=[0,1,0,1] + TAA drag)
      {
        id: 'retina_westgarden_pool',
        viewport: { width: 1440, height: 860 },
        dpr: 2,
        query: '',
        startPose: { pos: [-92, 14.2, -26], lookAt: [-108, 11.8, -46] },
        steps: Array.from({ length: 18 }, (_, i) => ({ fwd: 0.16, yaw: i < 9 ? -0.024 : 0.030 }))
      }
    ];

    const all = {};
    for (const sc of scenarios) {
      const tel = await runSyncScenario(browser, url, sc);
      all[sc.id] = tel;
      const df = tel.modes.default;
      const shAges = df.map((x) => x.sheenAge);
      const r0Ages = df.map((x) => x.r0Age);
      const passes = df.map((x) => x.renderedPasses);
      console.log(`  [${sc.id}] sheenAges=[${shAges.join(',')}] | r0Ages=[${r0Ages.join(',')}] | passes=[${passes.join(',')}]`);
    }

    fs.writeFileSync(path.join(OUT_DIR, 'sync_telemetry.json'), JSON.stringify(all, null, 2));
    console.log(`Saved sync telemetry to ${path.join(OUT_DIR, 'sync_telemetry.json')}`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
