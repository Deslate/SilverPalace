import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const TARGET_DIR = path.resolve(ROOT, process.argv[2] || 'dist');
const LABEL = process.argv[3] || 'c97';
const OUT_DIR = path.join(ROOT, '_captures', `locomotion_${LABEL}`);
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
  await page.evaluate(() => {
    const ov = document.getElementById('loading-overlay');
    if (ov) ov.remove();
  });
}

async function stepSeries(page, nFrames, dt, phase, out) {
  for (let i = 0; i < nFrames; i++) {
    const rec = await page.evaluate((stepDt) => {
      const sp = window.__silverPalace;
      sp.stepControllerFrame(stepDt, false);
      const ms = sp.getMotionState();
      const mt = sp.getMirrorTelemetry();
      return {
        mode: ms.locomotionMode,
        shiftHeld: ms.shiftHeld,
        stepPhase: ms.walkStepPhase,
        fov: ms.currentFov,
        fovBoost: ms.fovBoost,
        speed: ms.actualSpeed,
        moveBlend: ms.moveBlend,
        sprintBlend: ms.sprintBlend,
        turnDeg: ms.strafeTurnVelDeg,
        visY: ms.visOffsetY,
        visX: ms.visOffsetX,
        visPitchDeg: ms.visPitchDeg,
        visRollDeg: ms.visRollDeg,
        yaw: ms.yaw,
        pitch: ms.pitch,
        altFloor: ms.altitudeAboveFloor,
        physPos: ms.physPos,
        camPos: ms.camPos,
        flyMode: ms.flyMode,
        edgeBlocked: ms.edgeBlocked,
        obstaclePushed: ms.obstaclePushed,
        sheenAge: mt.sheenAge
      };
    }, dt);
    out.push({ phase, i, ...rec });
    await page.waitForTimeout(14);
  }
}

function rng(arr, fn) {
  const v = arr.map(fn).filter((x) => x !== null && x !== undefined);
  return v.length ? [+(Math.min(...v)).toFixed(4), +(Math.max(...v)).toFixed(4)] : null;
}

function countLocalMinima(arr, fn, minProminence = 0.025) {
  const vals = arr.map(fn);
  let count = 0;
  for (let i = 2; i < vals.length - 2; i++) {
    if (vals[i] <= vals[i - 1] && vals[i] < vals[i + 1] && vals[i] < vals[i - 2] - minProminence * 0.4) {
      count++;
    }
  }
  return count;
}

function calcStop(seg, dt) {
  if (!seg.length) return null;
  const p0 = seg[0].physPos;
  const pEnd = seg[seg.length - 1].physPos;
  let fZero = seg.length;
  for (let i = 0; i < seg.length; i++) {
    if (seg[i].speed < 0.15) { fZero = i; break; }
  }
  return {
    startSpeedMps: seg[0].speed,
    endSpeedMps: seg[seg.length - 1].speed,
    framesToStop: fZero,
    timeToStopSec: +(fZero * dt).toFixed(3),
    stoppingDistM: +Math.hypot(pEnd[0] - p0[0], pEnd[2] - p0[2]).toFixed(3),
    endVisY: seg[seg.length - 1].visY,
    endVisX: seg[seg.length - 1].visX,
    endVisRollDeg: seg[seg.length - 1].visRollDeg,
    endFov: seg[seg.length - 1].fov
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
  const report = { label: LABEL, errors: [] };

  try {
    // =========================================================================
    // VIDEO 1: Desktop Walk -> Stationary Shift Edge -> Walking -> Instant Mid-Walk Shift -> Release Shift -> Stop -> ArrowL/R -> Mouse Override
    // =========================================================================
    const v1Dir = path.join(OUT_DIR, 'vid_walk_shift');
    fs.mkdirSync(v1Dir, { recursive: true });
    const ctx1 = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
      recordVideo: { dir: v1Dir, size: { width: 1280, height: 720 } }
    });
    const p1 = await ctx1.newPage();
    p1.on('console', (m) => { if (m.type() === 'error') report.errors.push('V1_CONSOLE: ' + m.text()); });
    p1.on('pageerror', (e) => report.errors.push('V1_PAGE: ' + e.message));

    await p1.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded' });
    await waitReady(p1);
    await p1.evaluate(() => {
      window.__silverPalace.setLoopPaused(true);
      window.__silverPalace.setView('arcade');
      window.__silverPalace.stepControllerFrame(0.016, true);
    });

    const s1 = [];
    // 1a. Stationary Shift Press (NO movement key!) -> verify immediate Frame-1 FOV + hover swell & ZERO physical drift!
    await stepSeries(p1, 10, dt, 'idle_before_shift', s1);
    await p1.keyboard.down('ShiftLeft');
    await stepSeries(p1, 35, dt, 'stationary_shift_hold', s1);
    await p1.keyboard.up('ShiftLeft');
    await stepSeries(p1, 40, dt, 'stationary_shift_release', s1);

    // 1b. Normal Walking (W only, 115f = 1.92s) -> clear step-by-step cadence + L/R weight transfer + 0 deg roll!
    await p1.keyboard.down('KeyW');
    await stepSeries(p1, 115, dt, 'walk_forward', s1);
    await p1.screenshot({ path: path.join(OUT_DIR, `${LABEL}_walk_step.png`) });

    // 1c. Mid-walk Instant Shift Press (W + Shift, 145f = 2.42s) -> Frame-1 FOV & ocean-current sway jump + strong spatial X/Y + 0 deg roll!
    await p1.keyboard.down('ShiftLeft');
    await stepSeries(p1, 145, dt, 'shift_ocean_glide', s1);
    await p1.screenshot({ path: path.join(OUT_DIR, `${LABEL}_shift_glide.png`) });

    // 1d. Release Shift while continuing to walk (W only, 65f = 1.08s) -> smooth transition back to walking cadence & FOV 48!
    await p1.keyboard.up('ShiftLeft');
    await stepSeries(p1, 65, dt, 'shift_release_to_walk', s1);

    // 1e. Release W -> crisp stop & stop stepping! (45f)
    await p1.keyboard.up('KeyW');
    await stepSeries(p1, 45, dt, 'walk_stop', s1);

    // 1f. ArrowRight -> release -> ArrowLeft -> release (lateral roll & gentle auto-turn!)
    await p1.keyboard.down('ArrowRight');
    await stepSeries(p1, 50, dt, 'arrow_right', s1);
    await p1.screenshot({ path: path.join(OUT_DIR, `${LABEL}_arrow_right_roll.png`) });
    await p1.keyboard.up('ArrowRight');
    await stepSeries(p1, 45, dt, 'arrow_right_rel', s1);

    await p1.keyboard.down('ArrowLeft');
    await stepSeries(p1, 50, dt, 'arrow_left', s1);
    await p1.keyboard.up('ArrowLeft');
    await stepSeries(p1, 45, dt, 'arrow_left_rel', s1);

    // 1g. Active mouse look overrides ArrowRight/D immediately!
    await p1.keyboard.down('KeyD');
    await p1.mouse.move(640, 360);
    await p1.mouse.down();
    for (let k = 0; k < 20; k++) {
      await p1.mouse.move(640 - (k + 1) * 8, 360 - (k + 1) * 1.2);
      await stepSeries(p1, 1, dt, 'mouse_override', s1);
    }
    await p1.mouse.up();
    await p1.keyboard.up('KeyD');
    await stepSeries(p1, 35, dt, 'final_settle', s1);

    const v1Raw = await p1.video().path();
    await ctx1.close();
    const v1Dest = path.join(OUT_DIR, `${LABEL}_walk_shift_desktop.webm`);
    fs.copyFileSync(v1Raw, v1Dest);

    const by1 = (ph) => s1.filter((x) => x.phase === ph);
    const stHold = by1('stationary_shift_hold');
    const stRel = by1('stationary_shift_release');
    const wk = by1('walk_forward');
    const sh = by1('shift_ocean_glide');
    const shToWk = by1('shift_release_to_walk');
    const wkStop = by1('walk_stop');
    const aR = by1('arrow_right');
    const aRr = by1('arrow_right_rel');
    const aL = by1('arrow_left');
    const aLr = by1('arrow_left_rel');
    const mOv = by1('mouse_override');
    const movSheen1 = s1.filter((x) => x.sheenAge !== null && x.speed > 0.25);

    const stP0 = stHold[0].physPos;
    const stMaxDrift = Math.max(...stHold.map((x) => Math.hypot(x.physPos[0] - stP0[0], x.physPos[2] - stP0[2])));

    report.walkAndShiftDesktop = {
      video: v1Dest,
      videoKB: +(fs.statSync(v1Dest).size / 1024).toFixed(1),
      stationaryShift: {
        frame1FovDeltaDeg: +(stHold[0].fov - 48.0).toFixed(3),
        frame1SprintBlend: stHold[0].sprintBlend,
        frame1VisY: stHold[0].visY,
        first5FramesFov: stHold.slice(0, 5).map((x) => +x.fov.toFixed(2)),
        peakFov: +Math.max(...stHold.map((x) => x.fov)).toFixed(2),
        visXRange: rng(stHold, (x) => x.visX),
        visYRange: rng(stHold, (x) => x.visY),
        rollRange: rng(stHold, (x) => x.visRollDeg),
        maxPhysicalDriftM: +stMaxDrift.toFixed(5),
        releaseEndFov: stRel.at(-1).fov,
        releaseEndVisY: stRel.at(-1).visY,
        releaseEndVisX: stRel.at(-1).visX
      },
      walkMode: {
        speedRange: rng(wk, (x) => x.speed),
        fovRange: rng(wk, (x) => x.fov),
        visYRange: rng(wk, (x) => x.visY),
        visXRange: rng(wk, (x) => x.visX),
        visYPeakToPeakM: +(Math.max(...wk.map((x) => x.visY)) - Math.min(...wk.map((x) => x.visY))).toFixed(4),
        visXPeakToPeakM: +(Math.max(...wk.map((x) => x.visX)) - Math.min(...wk.map((x) => x.visX))).toFixed(4),
        visPitchRangeDeg: rng(wk, (x) => x.visPitchDeg),
        rollRangeDeg: rng(wk, (x) => x.visRollDeg),
        detectedStepStrikesIn192s: countLocalMinima(wk, (x) => x.visY, 0.02),
        altAboveFloorRange: rng(wk, (x) => x.altFloor)
      },
      midWalkShiftEdge: {
        frame1FovDeltaDeg: +(sh[0].fov - wk.at(-1).fov).toFixed(3),
        frame1SprintBlend: sh[0].sprintBlend,
        frame1VisYDeltaM: +(sh[0].visY - wk.at(-1).visY).toFixed(4),
        first6FramesFov: sh.slice(0, 6).map((x) => +x.fov.toFixed(2)),
        first6FramesSpeed: sh.slice(0, 6).map((x) => +x.speed.toFixed(2)),
        shiftFovRange: rng(sh, (x) => x.fov),
        shiftVisYRange: rng(sh, (x) => x.visY),
        shiftVisXRange: rng(sh, (x) => x.visX),
        shiftVisYPeakToPeakM: +(Math.max(...sh.map((x) => x.visY)) - Math.min(...sh.map((x) => x.visY))).toFixed(4),
        shiftVisXPeakToPeakM: +(Math.max(...sh.map((x) => x.visX)) - Math.min(...sh.map((x) => x.visX))).toFixed(4),
        shiftRollRangeDeg: rng(sh, (x) => x.visRollDeg),
        shiftAltAboveFloorRange: rng(sh, (x) => x.altFloor),
        releaseShiftBackToWalkEndFov: shToWk.at(-1).fov,
        releaseShiftBackToWalkEndSprintBlend: shToWk.at(-1).sprintBlend
      },
      walkStop: calcStop(wkStop, dt),
      arrowRight: {
        yawDeltaDeg: +((aR.at(-1).yaw - aR[0].yaw) * 180 / Math.PI).toFixed(2),
        peakRollDeg: +Math.min(...aR.map((x) => x.visRollDeg)).toFixed(3),
        releaseEndRollDeg: aRr.at(-1).visRollDeg,
        releaseEndSpeed: aRr.at(-1).speed
      },
      arrowLeft: {
        yawDeltaDeg: +((aL.at(-1).yaw - aL[0].yaw) * 180 / Math.PI).toFixed(2),
        peakRollDeg: +Math.max(...aL.map((x) => x.visRollDeg)).toFixed(3),
        releaseEndRollDeg: aLr.at(-1).visRollDeg,
        releaseEndSpeed: aLr.at(-1).speed
      },
      mouseOverrideYawDeltaDeg: +((mOv.at(-1).yaw - mOv[0].yaw) * 180 / Math.PI).toFixed(2),
      movingSheenSync: `${movSheen1.filter((x) => x.sheenAge === 0).length}/${movSheen1.length}`
    };

    // =========================================================================
    // VIDEO 2: Free 3D Flight Mode (KeyF -> Airy Buoyant Forward Flight -> Instant Shift Surge -> Release -> ArrowR/L Bank -> KeyQ Floor Guard -> Stop)
    // =========================================================================
    const v2Dir = path.join(OUT_DIR, 'vid_free_fly');
    fs.mkdirSync(v2Dir, { recursive: true });
    const ctx2 = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
      recordVideo: { dir: v2Dir, size: { width: 1280, height: 720 } }
    });
    const p2 = await ctx2.newPage();
    p2.on('console', (m) => { if (m.type() === 'error') report.errors.push('V2_CONSOLE: ' + m.text()); });
    p2.on('pageerror', (e) => report.errors.push('V2_PAGE: ' + e.message));

    await p2.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded' });
    await waitReady(p2);
    await p2.evaluate(() => {
      window.__silverPalace.setLoopPaused(true);
      window.__silverPalace.setView('arcade');
      window.__silverPalace.stepControllerFrame(0.016, true);
    });

    const s2 = [];
    // Toggle Free Flight via KeyF & ascend slightly via KeyE
    await p2.keyboard.press('KeyF');
    await p2.keyboard.down('KeyE');
    await stepSeries(p2, 22, dt, 'free_ascend', s2);
    await p2.keyboard.up('KeyE');

    // Pure Free Flight forward (NO footsteps! Light airy spatial X/Y weave + 0 deg roll!)
    await p2.keyboard.down('KeyW');
    await stepSeries(p2, 110, dt, 'free_fly_fwd', s2);
    await p2.screenshot({ path: path.join(OUT_DIR, `${LABEL}_free_fly.png`) });

    // Mid-flight Shift press -> immediate Frame-1 FOV + expanded ocean-current surge!
    await p2.keyboard.down('ShiftLeft');
    await stepSeries(p2, 95, dt, 'free_fly_shift', s2);
    await p2.keyboard.up('ShiftLeft');
    await stepSeries(p2, 45, dt, 'free_fly_shift_rel', s2);
    await p2.keyboard.up('KeyW');
    await stepSeries(p2, 40, dt, 'free_fly_stop', s2);

    // Lateral bank in Free Flight (ArrowRight & ArrowLeft)
    await p2.keyboard.down('ArrowRight');
    await stepSeries(p2, 45, dt, 'free_fly_arrow_r', s2);
    await p2.keyboard.up('ArrowRight');
    await stepSeries(p2, 35, dt, 'free_fly_arrow_r_rel', s2);
    await p2.keyboard.down('ArrowLeft');
    await stepSeries(p2, 45, dt, 'free_fly_arrow_l', s2);
    await p2.keyboard.up('ArrowLeft');
    await stepSeries(p2, 35, dt, 'free_fly_arrow_l_rel', s2);

    const v2Raw = await p2.video().path();
    await ctx2.close();
    const v2Dest = path.join(OUT_DIR, `${LABEL}_free_fly_desktop.webm`);
    fs.copyFileSync(v2Raw, v2Dest);

    const by2 = (ph) => s2.filter((x) => x.phase === ph);
    const ffFwd = by2('free_fly_fwd');
    const ffSh = by2('free_fly_shift');
    const ffStop = by2('free_fly_stop');
    const ffAr = by2('free_fly_arrow_r');
    const ffAl = by2('free_fly_arrow_l');

    report.freeFlightDesktop = {
      video: v2Dest,
      videoKB: +(fs.statSync(v2Dest).size / 1024).toFixed(1),
      flyModeConfirmed: ffFwd.every((x) => x.flyMode === true),
      walkStepPhaseUnchanged: new Set(ffFwd.map((x) => x.stepPhase)).size === 1,
      fwdSpeedRange: rng(ffFwd, (x) => x.speed),
      fwdFovRange: rng(ffFwd, (x) => x.fov),
      fwdVisXRange: rng(ffFwd, (x) => x.visX),
      fwdVisYRange: rng(ffFwd, (x) => x.visY),
      fwdVisXPeakToPeakM: +(Math.max(...ffFwd.map((x) => x.visX)) - Math.min(...ffFwd.map((x) => x.visX))).toFixed(4),
      fwdVisYPeakToPeakM: +(Math.max(...ffFwd.map((x) => x.visY)) - Math.min(...ffFwd.map((x) => x.visY))).toFixed(4),
      fwdRollRangeDeg: rng(ffFwd, (x) => x.visRollDeg),
      shiftFrame1FovDeltaDeg: +(ffSh[0].fov - ffFwd.at(-1).fov).toFixed(3),
      shiftFovRange: rng(ffSh, (x) => x.fov),
      shiftVisXRange: rng(ffSh, (x) => x.visX),
      shiftVisYRange: rng(ffSh, (x) => x.visY),
      shiftRollRangeDeg: rng(ffSh, (x) => x.visRollDeg),
      arrowRightPeakRollDeg: +Math.min(...ffAr.map((x) => x.visRollDeg)).toFixed(3),
      arrowLeftPeakRollDeg: +Math.max(...ffAl.map((x) => x.visRollDeg)).toFixed(3),
      stopStats: calcStop(ffStop, dt)
    };

    // =========================================================================
    // VIDEO 3: Mobile Portrait Walk + Analog Speed Cadence + Lateral Roll + Stop
    // =========================================================================
    const v3Dir = path.join(OUT_DIR, 'vid_mobile');
    fs.mkdirSync(v3Dir, { recursive: true });
    const ctx3 = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
      recordVideo: { dir: v3Dir, size: { width: 390, height: 844 } }
    });
    const p3 = await ctx3.newPage();
    p3.on('console', (m) => { if (m.type() === 'error') report.errors.push('V3_CONSOLE: ' + m.text()); });
    p3.on('pageerror', (e) => report.errors.push('V3_PAGE: ' + e.message));

    await p3.goto(`${url}/?mobile=1`, { waitUntil: 'domcontentloaded' });
    await waitReady(p3);
    await p3.evaluate(() => {
      window.__silverPalace.setLoopPaused(true);
      window.__silverPalace.setView('arcade');
      window.__silverPalace.stepControllerFrame(0.016, true);
    });

    const cdp = await ctx3.newCDPSession(p3);
    const joyRect = await p3.evaluate(() => {
      const r = document.getElementById('mobile-joystick').getBoundingClientRect();
      return { cx: Math.round(r.left + r.width * 0.5), cy: Math.round(r.top + r.height * 0.5) };
    });

    const s3 = [];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: joyRect.cx, y: joyRect.cy, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyRect.cx, y: joyRect.cy - 22, id: 1 }] });
    await stepSeries(p3, 45, dt, 'mob_gentle', s3);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyRect.cx, y: joyRect.cy - 42, id: 1 }] });
    await stepSeries(p3, 75, dt, 'mob_full_walk', s3);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyRect.cx + 38, y: joyRect.cy - 22, id: 1 }] });
    await stepSeries(p3, 55, dt, 'mob_carve_r', s3);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyRect.cx - 38, y: joyRect.cy - 22, id: 1 }] });
    await stepSeries(p3, 55, dt, 'mob_carve_l', s3);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await stepSeries(p3, 45, dt, 'mob_stop', s3);

    const v3Raw = await p3.video().path();
    await ctx3.close();
    const v3Dest = path.join(OUT_DIR, `${LABEL}_walk_mobile.webm`);
    fs.copyFileSync(v3Raw, v3Dest);

    const by3 = (ph) => s3.filter((x) => x.phase === ph);
    const mFwd = by3('mob_full_walk');
    const mCr = by3('mob_carve_r');
    const mCl = by3('mob_carve_l');
    const mSt = by3('mob_stop');
    const movSheen3 = s3.filter((x) => x.sheenAge !== null && x.speed > 0.25);

    report.mobileWalk = {
      video: v3Dest,
      videoKB: +(fs.statSync(v3Dest).size / 1024).toFixed(1),
      fovRange: rng(s3, (x) => x.fov),
      gentleAvgSpeedMps: +(by3('mob_gentle').reduce((a, b) => a + b.speed, 0) / 45).toFixed(2),
      fullWalkMaxSpeedMps: +Math.max(...mFwd.map((x) => x.speed)).toFixed(2),
      fullWalkVisYRange: rng(mFwd, (x) => x.visY),
      fullWalkVisXRange: rng(mFwd, (x) => x.visX),
      fullWalkRollRangeDeg: rng(mFwd, (x) => x.visRollDeg),
      carveRightYawDeg: +((mCr.at(-1).yaw - mCr[0].yaw) * 180 / Math.PI).toFixed(2),
      carveRightRollRangeDeg: rng(mCr, (x) => x.visRollDeg),
      carveLeftYawDeg: +((mCl.at(-1).yaw - mCl[0].yaw) * 180 / Math.PI).toFixed(2),
      carveLeftRollRangeDeg: rng(mCl, (x) => x.visRollDeg),
      stopStats: calcStop(mSt, dt),
      movingSheenSync: `${movSheen3.filter((x) => x.sheenAge === 0).length}/${movSheen3.length}`
    };

    // =========================================================================
    // STRICT CHECKS: Pure Mouse Look Zero-Roll, 30/60/120 FPS Independence, Tight Corridor & Floor Collision Safety
    // =========================================================================
    const tCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const tPage = await tCtx.newPage();
    tPage.on('console', (m) => { if (m.type() === 'error') report.errors.push('T_CONSOLE: ' + m.text()); });
    tPage.on('pageerror', (e) => report.errors.push('T_PAGE: ' + e.message));
    await tPage.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded' });
    await waitReady(tPage);
    await tPage.evaluate(() => { window.__silverPalace.setLoopPaused(true); });

    // Pure mouse drag (stationary + walking + free-flying): MUST have 0.000 deg roll!
    await tPage.evaluate(() => { window.__silverPalace.setView('arcade'); window.__silverPalace.stepControllerFrame(0.016, true); });
    const ml = [];
    await tPage.mouse.move(640, 360);
    await tPage.mouse.down();
    for (let k = 0; k < 20; k++) {
      await tPage.mouse.move(640 + (k + 1) * 10, 360 - (k + 1) * 1.5);
      await stepSeries(tPage, 1, dt, 'ml_idle', ml);
    }
    await tPage.keyboard.down('KeyW');
    for (let k = 0; k < 20; k++) {
      await tPage.mouse.move(840 - (k + 1) * 10, 330 + (k + 1) * 1.5);
      await stepSeries(tPage, 1, dt, 'ml_walk', ml);
    }
    await tPage.keyboard.press('KeyF');
    for (let k = 0; k < 20; k++) {
      await tPage.mouse.move(640 + (k + 1) * 10, 360 - (k + 1) * 1.5);
      await stepSeries(tPage, 1, dt, 'ml_fly', ml);
    }
    await tPage.keyboard.up('KeyW');
    await tPage.mouse.up();

    // 30 / 60 / 120 FPS Independence
    const fpsResults = {};
    for (const fps of [30, 60, 120]) {
      const fdt = 1 / fps;
      await tPage.evaluate(() => { window.__silverPalace.setView('arcade'); window.__silverPalace.stepControllerFrame(0.016, true); });
      await tPage.keyboard.down('KeyW');
      await tPage.keyboard.down('ShiftLeft');
      for (let i = 0; i < Math.round(1.0 * fps); i++) {
        await tPage.evaluate((d) => window.__silverPalace.stepControllerFrame(d, false), fdt);
      }
      const ms1 = await tPage.evaluate(() => window.__silverPalace.getMotionState());
      await tPage.keyboard.up('ShiftLeft');
      await tPage.keyboard.up('KeyW');

      await tPage.evaluate(() => { window.__silverPalace.setView('arcade'); window.__silverPalace.stepControllerFrame(0.016, true); });
      await tPage.keyboard.down('ShiftLeft');
      await tPage.keyboard.down('ArrowRight');
      for (let i = 0; i < Math.round(1.0 * fps); i++) {
        await tPage.evaluate((d) => window.__silverPalace.stepControllerFrame(d, false), fdt);
      }
      const ms2 = await tPage.evaluate(() => window.__silverPalace.getMotionState());
      await tPage.keyboard.up('ArrowRight');
      await tPage.keyboard.up('ShiftLeft');

      fpsResults[`fps_${fps}`] = {
        shift1sZ: ms1.physPos[2],
        shift1sFov: ms1.currentFov,
        shift1sRollDeg: ms1.visRollDeg,
        shiftArrowR1sYawDeg: +(ms2.yaw * 180 / Math.PI).toFixed(2),
        shiftArrowR1sRollDeg: ms2.visRollDeg
      };
    }

    // Tight Corridor Collision Safety (mirror_cloister W+Shift with full ±42cm weave + stationary Shift near wall + KeyQ floor guard)
    await tPage.evaluate(() => { window.__silverPalace.setView('mirror_cloister'); window.__silverPalace.stepControllerFrame(0.016, true); });
    await tPage.keyboard.down('KeyW');
    await tPage.keyboard.down('ShiftLeft');
    let maxObsPush = 0;
    let minAltCloister = 999;
    let maxVisXCloister = 0;
    for (let i = 0; i < 95; i++) {
      const ms = await tPage.evaluate((d) => { window.__silverPalace.stepControllerFrame(d, false); return window.__silverPalace.getMotionState(); }, dt);
      if (ms.obstaclePushed > maxObsPush) maxObsPush = ms.obstaclePushed;
      if (ms.altitudeAboveFloor !== null && ms.altitudeAboveFloor < minAltCloister) minAltCloister = ms.altitudeAboveFloor;
      if (Math.abs(ms.visOffsetX) > maxVisXCloister) maxVisXCloister = Math.abs(ms.visOffsetX);
    }
    await tPage.keyboard.up('ShiftLeft');
    await tPage.keyboard.up('KeyW');
    // Wait for crisp braking to reach standstill (speed === 0) before measuring pure stationary Shift drift!
    for (let i = 0; i < 20; i++) {
      await tPage.evaluate((d) => window.__silverPalace.stepControllerFrame(d, false), dt);
    }

    // Stationary Shift inside mirror_cloister -> ZERO drift & safe altitude
    const beforeStCloister = await tPage.evaluate(() => window.__silverPalace.getMotionState().physPos);
    await tPage.keyboard.down('ShiftLeft');
    let stCloisterMaxDrift = 0;
    for (let i = 0; i < 45; i++) {
      const ms = await tPage.evaluate((d) => { window.__silverPalace.stepControllerFrame(d, false); return window.__silverPalace.getMotionState(); }, dt);
      const dr = Math.hypot(ms.physPos[0] - beforeStCloister[0], ms.physPos[2] - beforeStCloister[2]);
      if (dr > stCloisterMaxDrift) stCloisterMaxDrift = dr;
    }
    await tPage.keyboard.up('ShiftLeft');

    // Free-flight KeyQ descend floor guard
    await tPage.evaluate(() => { window.__silverPalace.setView('arcade'); window.__silverPalace.stepControllerFrame(0.016, true); });
    await tPage.keyboard.down('KeyQ');
    let minFreeAlt = 999;
    for (let i = 0; i < 65; i++) {
      const ms = await tPage.evaluate((d) => { window.__silverPalace.stepControllerFrame(d, false); return window.__silverPalace.getMotionState(); }, dt);
      if (ms.altitudeAboveFloor !== null && ms.altitudeAboveFloor < minFreeAlt) minFreeAlt = ms.altitudeAboveFloor;
    }
    await tPage.keyboard.up('KeyQ');
    await tCtx.close();

    report.strictChecks = {
      pureMouseLookMaxAbsRollDeg: +Math.max(...ml.map((x) => Math.abs(x.visRollDeg))).toFixed(4),
      pureMouseLookYawSpanDeg: +((Math.max(...ml.map((x) => x.yaw)) - Math.min(...ml.map((x) => x.yaw))) * 180 / Math.PI).toFixed(2),
      fpsIndependence: fpsResults,
      collisionSafety: {
        mirrorCloisterMaxObstaclePushM: +maxObsPush.toFixed(4),
        mirrorCloisterMaxVisXM: +maxVisXCloister.toFixed(4),
        mirrorCloisterMinAltAboveFloorM: +minAltCloister.toFixed(3),
        mirrorCloisterStationaryShiftMaxDriftM: +stCloisterMaxDrift.toFixed(5),
        freeFlightDescendMinAltAboveFloorM: +minFreeAlt.toFixed(3)
      }
    };

    fs.writeFileSync(path.join(OUT_DIR, `locomotion_${LABEL}_report.json`), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
