import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TARGET_DIR = path.resolve(ROOT, process.argv[2] || 'dist');
const LABEL = process.argv[3] || 'c98_iter1';
const OUT_DIR = path.join(ROOT, '_captures', `walk_aesthetic_${LABEL}`);
fs.mkdirSync(OUT_DIR, { recursive: true });

function serveStatic(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/') urlPath = '/index.html';
      const filePath = path.join(rootDir, urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) { res.writeHead(404); res.end(); return; }
      const ext = path.extname(filePath);
      const mime = ext === '.html' ? 'text/html; charset=utf-8' : ext === '.js' ? 'application/javascript; charset=utf-8' : ext === '.css' ? 'text/css; charset=utf-8' : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

async function waitReady(page) {
  await page.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
  await page.evaluate(() => { const ov = document.getElementById('loading-overlay'); if (ov) ov.remove(); });
}

async function stepSeries(page, nFrames, dt, phase, out) {
  for (let i = 0; i < nFrames; i++) {
    const rec = await page.evaluate((d) => {
      const sp = window.__silverPalace;
      sp.stepControllerFrame(d, false);
      const ms = sp.getMotionState();
      const mt = sp.getMirrorTelemetry();
      return {
        speed: ms.actualSpeed,
        fov: ms.currentFov,
        visY: ms.visOffsetY,
        visX: ms.visOffsetX,
        visPitchDeg: ms.visPitchDeg,
        visRollDeg: ms.visRollDeg,
        yaw: ms.yaw,
        pitch: ms.pitch,
        altFloor: ms.altitudeAboveFloor,
        physPos: ms.physPos,
        sheenAge: mt.sheenAge
      };
    }, dt);
    out.push({ phase, i, ...rec });
    await page.waitForTimeout(14);
  }
}

function analyzeComfort(seg, dt) {
  const ys = seg.map((s) => s.visY);
  const xs = seg.map((s) => s.visX);
  const ps = seg.map((s) => s.visPitchDeg);
  const rs = seg.map((s) => s.visRollDeg);
  const ySpan = Math.max(...ys) - Math.min(...ys);
  const xSpan = Math.max(...xs) - Math.min(...xs);
  const pitchSpan = Math.max(...ps) - Math.min(...ps);
  // Horizon pixel vertical shift on a 1080p screen with 48 deg VFOV: (pitchSpan / 48) * 1080
  const horizonPitchPx1080 = (pitchSpan / 48) * 1080;
  let maxVertVel = 0;
  let maxLatVel = 0;
  for (let i = 1; i < seg.length; i++) {
    maxVertVel = Math.max(maxVertVel, Math.abs(ys[i] - ys[i - 1]) / dt);
    maxLatVel = Math.max(maxLatVel, Math.abs(xs[i] - xs[i - 1]) / dt);
  }
  return {
    visYRangeCm: [+(Math.min(...ys) * 100).toFixed(2), +(Math.max(...ys) * 100).toFixed(2)],
    visYPeakToPeakCm: +(ySpan * 100).toFixed(2),
    visXRangeCm: [+(Math.min(...xs) * 100).toFixed(2), +(Math.max(...xs) * 100).toFixed(2)],
    visXPeakToPeakCm: +(xSpan * 100).toFixed(2),
    pitchPeakToPeakDeg: +pitchSpan.toFixed(3),
    horizonPitchShiftPx1080p: +horizonPitchPx1080.toFixed(2),
    maxRollAbsDeg: +Math.max(...rs.map(Math.abs)).toFixed(4),
    maxVisVertVelMps: +maxVertVel.toFixed(3),
    maxVisLatVelMps: +maxLatVel.toFixed(3)
  };
}

async function main() {
  const { server, url } = await serveStatic(TARGET_DIR);
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
  });

  const dt = 1 / 60;
  const vidDir = path.join(OUT_DIR, 'vid');
  fs.mkdirSync(vidDir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    recordVideo: { dir: vidDir, size: { width: 1280, height: 720 } }
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));

  try {
    await page.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded' });
    await waitReady(page);
    await page.evaluate(() => {
      window.__silverPalace.setLoopPaused(true);
      window.__silverPalace.setView('arcade');
      window.__silverPalace.stepControllerFrame(0.016, true);
    });

    const samples = [];
    // 1. Calm straight walk down South Avenue through Paifang Gate (165f = 2.75s)
    await page.keyboard.down('KeyW');
    await stepSeries(page, 165, dt, 'straight_walk', samples);

    // 2. Stop cleanly -> pause -> restart (35f stop + 55f restart walk)
    await page.keyboard.up('KeyW');
    await stepSeries(page, 35, dt, 'stop_pause', samples);
    await page.keyboard.down('KeyW');
    await stepSeries(page, 55, dt, 'restart_walk', samples);

    // 3. Walk while gently admiring silver eaves left & right with mouse (70f = 1.17s)
    await page.mouse.move(640, 360);
    await page.mouse.down();
    for (let k = 0; k < 35; k++) {
      await page.mouse.move(640 + (k + 1) * 4, 360 - (k + 1) * 1.0);
      await stepSeries(page, 1, dt, 'walk_and_look', samples);
    }
    for (let k = 0; k < 35; k++) {
      await page.mouse.move(780 - (k + 1) * 4, 325 + (k + 1) * 1.0);
      await stepSeries(page, 1, dt, 'walk_and_look', samples);
    }
    await page.mouse.up();

    // 4. Gentle diagonal walk right (W+D 55f) & left (W+A 55f)
    await page.keyboard.down('KeyD');
    await stepSeries(page, 55, dt, 'walk_strafe_r', samples);
    await page.keyboard.up('KeyD');
    await page.keyboard.down('KeyA');
    await stepSeries(page, 55, dt, 'walk_strafe_l', samples);
    await page.keyboard.up('KeyA');

    // 5. Mid-walk Instant Shift into Ocean-Current Glide (110f = 1.83s) -> release Shift back to serene walk (55f) -> stop (35f)
    await page.keyboard.down('ShiftLeft');
    await stepSeries(page, 110, dt, 'shift_glide', samples);
    await page.keyboard.up('ShiftLeft');
    await stepSeries(page, 55, dt, 'return_to_walk', samples);
    await page.keyboard.up('KeyW');
    await stepSeries(page, 35, dt, 'final_stop', samples);

    const vRaw = await page.video().path();
    await ctx.close();
    const vDest = path.join(OUT_DIR, `walk_tour_${LABEL}.webm`);
    fs.copyFileSync(vRaw, vDest);

    const by = (p) => samples.filter((s) => s.phase === p);
    const movSheen = samples.filter((s) => s.sheenAge !== null && s.speed > 0.25);
    const report = {
      label: LABEL,
      video: vDest,
      videoKB: +(fs.statSync(vDest).size / 1024).toFixed(1),
      straightWalkComfort: analyzeComfort(by('straight_walk').slice(15), dt),
      walkAndLookComfort: analyzeComfort(by('walk_and_look'), dt),
      walkStrafeRMaxRollDeg: +Math.min(...by('walk_strafe_r').map((s) => s.visRollDeg)).toFixed(3),
      walkStrafeLMaxRollDeg: +Math.max(...by('walk_strafe_l').map((s) => s.visRollDeg)).toFixed(3),
      shiftGlideComfort: analyzeComfort(by('shift_glide'), dt),
      shiftFrame1FovDeltaDeg: +(by('shift_glide')[0].fov - by('walk_strafe_l').at(-1).fov).toFixed(3),
      movingSheenSync: `${movSheen.filter((s) => s.sheenAge === 0).length}/${movSheen.length}`,
      errors
    };
    fs.writeFileSync(path.join(OUT_DIR, `walk_tour_${LABEL}.json`), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
