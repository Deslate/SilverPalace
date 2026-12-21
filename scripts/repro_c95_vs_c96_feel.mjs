import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const TARGET_DIR = path.resolve(ROOT, process.argv[2] || '_baselines/c95_dist');
const LABEL = process.argv[3] || 'c95';
const OUT_DIR = path.join(ROOT, '_captures', `flight_feel_${LABEL}`);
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
        fov: ms.currentFov,
        baseFov: ms.baseFov,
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
        edgeBlocked: ms.edgeBlocked,
        obstaclePushed: ms.obstaclePushed,
        sheenAge: mt.sheenAge,
        r0Age: mt.rank0Age,
        groundSyncPasses: mt.groundSyncPassesThisFrame
      };
    }, dt);
    out.push({ phase, i, ...rec });
    await page.waitForTimeout(14);
  }
}

function summarizeKinematics(samples, dt) {
  let maxAccelMps2 = 0;
  let maxJerkFovDegPerSec = 0;
  for (let k = 1; k < samples.length; k++) {
    const a = Math.abs(samples[k].speed - samples[k - 1].speed) / dt;
    if (a > maxAccelMps2) maxAccelMps2 = a;
    const df = Math.abs(samples[k].fov - samples[k - 1].fov) / dt;
    if (df > maxJerkFovDegPerSec) maxJerkFovDegPerSec = df;
  }
  const byP = (p) => samples.filter((s) => s.phase === p);
  const rng = (arr, fn) => {
    const v = arr.map(fn).filter((x) => x !== null && x !== undefined);
    return v.length ? [+(Math.min(...v)).toFixed(3), +(Math.max(...v)).toFixed(3)] : null;
  };
  const stopSeg = byP('stop_from_cruise');
  const stopShiftSeg = byP('stop_from_shift');
  const calcStopStats = (seg) => {
    if (!seg.length) return null;
    const p0 = seg[0].physPos;
    const pEnd = seg[seg.length - 1].physPos;
    const driftDistM = Math.hypot(pEnd[0] - p0[0], pEnd[2] - p0[2]);
    let framesToZero = seg.length;
    for (let i = 0; i < seg.length; i++) {
      if (seg[i].speed < 0.15) { framesToZero = i; break; }
    }
    return {
      startSpeedMps: seg[0].speed,
      endSpeedMps: seg[seg.length - 1].speed,
      framesToStop: framesToZero,
      timeToStopSec: +(framesToZero * dt).toFixed(3),
      stoppingDistM: +driftDistM.toFixed(3),
      endVisY: seg[seg.length - 1].visY,
      endVisPitchDeg: seg[seg.length - 1].visPitchDeg,
      endVisRollDeg: seg[seg.length - 1].visRollDeg,
      endFov: seg[seg.length - 1].fov,
      endTurnDegPerSec: seg[seg.length - 1].turnDeg
    };
  };

  const pStart = byP('accel_cruise');
  const pShift = byP('shift_surge_stairs');
  const pCarveR = byP('carve_right');
  const pCarveL = byP('carve_left');
  const pRelTurn = byP('release_turn_stop');
  const pMouse = byP('mouse_override');
  const sheenMoving = samples.filter((s) => s.sheenAge !== null && s.speed > 0.25);

  return {
    maxFrameStepAccelMps2: +maxAccelMps2.toFixed(1),
    maxFovRateDegPerSec: +maxJerkFovDegPerSec.toFixed(2),
    accelFirst5FramesSpeed: pStart.slice(0, 6).map((s) => +s.speed.toFixed(2)),
    shiftFirst6FramesSpeed: pShift.slice(0, 6).map((s) => +s.speed.toFixed(2)),
    cruiseSpeedRange: rng(pStart, (s) => s.speed),
    cruiseFovRange: rng(pStart, (s) => s.fov),
    cruiseVisYRange: rng(pStart, (s) => s.visY),
    cruiseVisXRange: rng(pStart, (s) => s.visX),
    cruisePitchRange: rng(pStart, (s) => s.visPitchDeg),
    cruiseRollRange: rng(pStart, (s) => s.visRollDeg),
    shiftSpeedRange: rng(pShift, (s) => s.speed),
    shiftFovRange: rng(pShift, (s) => s.fov),
    shiftVisYRange: rng(pShift, (s) => s.visY),
    shiftVisXRange: rng(pShift, (s) => s.visX),
    shiftPitchRange: rng(pShift, (s) => s.visPitchDeg),
    shiftRollRange: rng(pShift, (s) => s.visRollDeg),
    shiftAltAboveFloorRange: rng(pShift, (s) => s.altFloor),
    carveRightYawDeltaDeg: pCarveR.length ? +((pCarveR[pCarveR.length - 1].yaw - pCarveR[0].yaw) * 180 / Math.PI).toFixed(2) : 0,
    carveRightRollRange: rng(pCarveR, (s) => s.visRollDeg),
    carveLeftYawDeltaDeg: pCarveL.length ? +((pCarveL[pCarveL.length - 1].yaw - pCarveL[0].yaw) * 180 / Math.PI).toFixed(2) : 0,
    carveLeftRollRange: rng(pCarveL, (s) => s.visRollDeg),
    afterTurnReleaseEndTurnDegPerSec: pRelTurn.length ? pRelTurn[pRelTurn.length - 1].turnDeg : null,
    mouseOverrideYawDeltaDeg: pMouse.length ? +((pMouse[pMouse.length - 1].yaw - pMouse[0].yaw) * 180 / Math.PI).toFixed(2) : 0,
    stopFromCruise: calcStopStats(stopSeg),
    stopFromShift: calcStopStats(stopShiftSeg),
    movingSheenSync: `${sheenMoving.filter((s) => s.sheenAge === 0).length}/${sheenMoving.length}`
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
    // 1. Desktop rich continuous route: Accel -> Cruise -> Stop -> Shift Surge up Danbi Stairs -> S-curve Carve R/L -> Release Stop -> Mouse Override -> Full Stop
    const dVidDir = path.join(OUT_DIR, 'vid_desktop');
    fs.mkdirSync(dVidDir, { recursive: true });
    const dCtx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
      recordVideo: { dir: dVidDir, size: { width: 1280, height: 720 } }
    });
    const dPage = await dCtx.newPage();
    dPage.on('console', (m) => { if (m.type() === 'error') report.errors.push('D_CONSOLE: ' + m.text()); });
    dPage.on('pageerror', (e) => report.errors.push('D_PAGE: ' + e.message));

    await dPage.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded' });
    await waitReady(dPage);
    await dPage.evaluate(() => {
      window.__silverPalace.setLoopPaused(true);
      window.__silverPalace.setView('arcade');
      window.__silverPalace.stepControllerFrame(0.016, true);
    });

    const dSamples = [];
    // Phase 1: Start from standstill -> cruise forward (80f = 1.33s)
    await dPage.keyboard.down('KeyW');
    await stepSeries(dPage, 80, dt, 'accel_cruise', dSamples);

    // Phase 2: Sudden release W -> crisp stop (no prolonged drift!) (45f = 0.75s)
    await dPage.keyboard.up('KeyW');
    await stepSeries(dPage, 45, dt, 'stop_from_cruise', dSamples);

    // Phase 3: Press W + Shift -> buoyant ocean-current surge along South Avenue & up the Danbi Grand Staircase! (175f = 2.92s)
    await dPage.keyboard.down('KeyW');
    await dPage.keyboard.down('ShiftLeft');
    await stepSeries(dPage, 175, dt, 'shift_surge_stairs', dSamples);
    await dPage.screenshot({ path: path.join(OUT_DIR, `${LABEL}_shift_surge.png`) });

    // Phase 4: Release both W + Shift at full speed -> verify crisp braking (no sliding!) & smooth FOV recovery (65f = 1.08s)
    await dPage.keyboard.up('ShiftLeft');
    await dPage.keyboard.up('KeyW');
    await stepSeries(dPage, 65, dt, 'stop_from_shift', dSamples);

    // Phase 5: S-curve carve right (W+D, 65f) -> switch directly to carve left (W+A, 75f) -> release all (45f)
    await dPage.keyboard.down('KeyW');
    await dPage.keyboard.down('KeyD');
    await stepSeries(dPage, 65, dt, 'carve_right', dSamples);
    await dPage.screenshot({ path: path.join(OUT_DIR, `${LABEL}_carve_right.png`) });
    await dPage.keyboard.up('KeyD');
    await dPage.keyboard.down('KeyA');
    await stepSeries(dPage, 75, dt, 'carve_left', dSamples);
    await dPage.keyboard.up('KeyA');
    await dPage.keyboard.up('KeyW');
    await stepSeries(dPage, 45, dt, 'release_turn_stop', dSamples);

    // Phase 6: Hold D (right auto-turn) while actively dragging mouse LEFT -> manual look immediately wins!
    await dPage.keyboard.down('KeyD');
    await dPage.mouse.move(640, 360);
    await dPage.mouse.down();
    for (let k = 0; k < 20; k++) {
      await dPage.mouse.move(640 - (k + 1) * 8, 360 - (k + 1) * 1.2);
      await stepSeries(dPage, 1, dt, 'mouse_override', dSamples);
    }
    await dPage.mouse.up();
    await dPage.keyboard.up('KeyD');
    await stepSeries(dPage, 45, dt, 'final_settle', dSamples);

    const dVidPath = await dPage.video().path();
    await dCtx.close();
    const dVidDest = path.join(OUT_DIR, `flight_feel_${LABEL}_desktop.webm`);
    fs.copyFileSync(dVidPath, dVidDest);
    report.desktop = {
      video: dVidDest,
      videoKB: +(fs.statSync(dVidDest).size / 1024).toFixed(1),
      ...summarizeKinematics(dSamples, dt)
    };

    // 2. Mobile Portrait Joystick Route (390x844 DPR2, no Shift)
    const mVidDir = path.join(OUT_DIR, 'vid_mobile');
    fs.mkdirSync(mVidDir, { recursive: true });
    const mCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
      recordVideo: { dir: mVidDir, size: { width: 390, height: 844 } }
    });
    const mPage = await mCtx.newPage();
    mPage.on('console', (m) => { if (m.type() === 'error') report.errors.push('M_CONSOLE: ' + m.text()); });
    mPage.on('pageerror', (e) => report.errors.push('M_PAGE: ' + e.message));

    await mPage.goto(`${url}/?mobile=1`, { waitUntil: 'domcontentloaded' });
    await waitReady(mPage);
    await mPage.evaluate(() => {
      window.__silverPalace.setLoopPaused(true);
      window.__silverPalace.setView('arcade');
      window.__silverPalace.stepControllerFrame(0.016, true);
    });

    const cdp = await mCtx.newCDPSession(mPage);
    const joyRect = await mPage.evaluate(() => {
      const r = document.getElementById('mobile-joystick').getBoundingClientRect();
      return { cx: Math.round(r.left + r.width * 0.5), cy: Math.round(r.top + r.height * 0.5) };
    });

    const mSamples = [];
    // Analog gentle push -> full forward -> carve right -> carve left -> release crisp stop -> dual-touch look override
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: joyRect.cx, y: joyRect.cy, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyRect.cx, y: joyRect.cy - 22, id: 1 }] });
    await stepSeries(mPage, 40, dt, 'mob_gentle', mSamples);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyRect.cx, y: joyRect.cy - 42, id: 1 }] });
    await stepSeries(mPage, 55, dt, 'mob_full_fwd', mSamples);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyRect.cx + 38, y: joyRect.cy - 22, id: 1 }] });
    await stepSeries(mPage, 55, dt, 'mob_carve_right', mSamples);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyRect.cx - 38, y: joyRect.cy - 22, id: 1 }] });
    await stepSeries(mPage, 55, dt, 'mob_carve_left', mSamples);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await stepSeries(mPage, 45, dt, 'mob_stop', mSamples);

    const mVidPath = await mPage.video().path();
    await mCtx.close();
    const mVidDest = path.join(OUT_DIR, `flight_feel_${LABEL}_mobile.webm`);
    fs.copyFileSync(mVidPath, mVidDest);

    const mStop = mSamples.filter((s) => s.phase === 'mob_stop');
    const mP0 = mStop[0].physPos;
    const mPend = mStop[mStop.length - 1].physPos;
    let mFramesToZero = mStop.length;
    for (let i = 0; i < mStop.length; i++) if (mStop[i].speed < 0.15) { mFramesToZero = i; break; }
    const mMovingSheen = mSamples.filter((s) => s.sheenAge !== null && s.speed > 0.25);

    report.mobile = {
      video: mVidDest,
      videoKB: +(fs.statSync(mVidDest).size / 1024).toFixed(1),
      fovRange: [+(Math.min(...mSamples.map((s) => s.fov))).toFixed(2), +(Math.max(...mSamples.map((s) => s.fov))).toFixed(2)],
      gentleAvgSpeedMps: +(mSamples.filter((s) => s.phase === 'mob_gentle').reduce((a, b) => a + b.speed, 0) / 40).toFixed(2),
      fullFwdMaxSpeedMps: +Math.max(...mSamples.filter((s) => s.phase === 'mob_full_fwd').map((s) => s.speed)).toFixed(2),
      carveRightYawDeg: +((mSamples.filter((s) => s.phase === 'mob_carve_right').at(-1).yaw - mSamples.filter((s) => s.phase === 'mob_carve_right')[0].yaw) * 180 / Math.PI).toFixed(2),
      carveLeftYawDeg: +((mSamples.filter((s) => s.phase === 'mob_carve_left').at(-1).yaw - mSamples.filter((s) => s.phase === 'mob_carve_left')[0].yaw) * 180 / Math.PI).toFixed(2),
      stopTimeSec: +(mFramesToZero * dt).toFixed(3),
      stopDistM: +Math.hypot(mPend[0] - mP0[0], mPend[2] - mP0[2]).toFixed(3),
      endTurnDegPerSec: mStop.at(-1).turnDeg,
      movingSheenSync: `${mMovingSheen.filter((s) => s.sheenAge === 0).length}/${mMovingSheen.length}`,
      mobFullFwdRollRange: [
        +(Math.min(...mSamples.filter((s) => s.phase === 'mob_full_fwd').map((s) => s.visRollDeg))).toFixed(3),
        +(Math.max(...mSamples.filter((s) => s.phase === 'mob_full_fwd').map((s) => s.visRollDeg))).toFixed(3)
      ],
      mobFullFwdVisXRange: [
        +(Math.min(...mSamples.filter((s) => s.phase === 'mob_full_fwd').map((s) => s.visX))).toFixed(3),
        +(Math.max(...mSamples.filter((s) => s.phase === 'mob_full_fwd').map((s) => s.visX))).toFixed(3)
      ],
      mobCarveRightRollRange: [
        +(Math.min(...mSamples.filter((s) => s.phase === 'mob_carve_right').map((s) => s.visRollDeg))).toFixed(3),
        +(Math.max(...mSamples.filter((s) => s.phase === 'mob_carve_right').map((s) => s.visRollDeg))).toFixed(3)
      ],
      mobCarveLeftRollRange: [
        +(Math.min(...mSamples.filter((s) => s.phase === 'mob_carve_left').map((s) => s.visRollDeg))).toFixed(3),
        +(Math.max(...mSamples.filter((s) => s.phase === 'mob_carve_left').map((s) => s.visRollDeg))).toFixed(3)
      ]
    };

    // 3. Dedicated Verification Suite: ArrowLeft/ArrowRight Roll & Auto-Turn, Pure Forward Zero-Roll,
    //    Pure Mouse-Look Zero-Roll, 30/60/120 FPS Independence, & Wall/Floor Collision Guards
    const tCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const tPage = await tCtx.newPage();
    tPage.on('console', (m) => { if (m.type() === 'error') report.errors.push('T_CONSOLE: ' + m.text()); });
    tPage.on('pageerror', (e) => report.errors.push('T_PAGE: ' + e.message));
    await tPage.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded' });
    await waitReady(tPage);
    await tPage.evaluate(() => { window.__silverPalace.setLoopPaused(true); });

    // 3a. Pure ArrowRight -> Release -> ArrowLeft -> Release
    await tPage.evaluate(() => { window.__silverPalace.setView('arcade'); window.__silverPalace.stepControllerFrame(0.016, true); });
    const arrSamples = [];
    await tPage.keyboard.down('ArrowRight');
    await stepSeries(tPage, 50, dt, 'arrow_right', arrSamples);
    await tPage.keyboard.up('ArrowRight');
    await stepSeries(tPage, 45, dt, 'arrow_right_rel', arrSamples);
    await tPage.keyboard.down('ArrowLeft');
    await stepSeries(tPage, 50, dt, 'arrow_left', arrSamples);
    await tPage.keyboard.up('ArrowLeft');
    await stepSeries(tPage, 45, dt, 'arrow_left_rel', arrSamples);

    const aR = arrSamples.filter((s) => s.phase === 'arrow_right');
    const aRr = arrSamples.filter((s) => s.phase === 'arrow_right_rel');
    const aL = arrSamples.filter((s) => s.phase === 'arrow_left');
    const aLr = arrSamples.filter((s) => s.phase === 'arrow_left_rel');

    // 3b. Pure Mouse Drag Look (Stationary + Pure Forward W): MUST produce exact 0.000 deg roll!
    await tPage.evaluate(() => { window.__silverPalace.setView('arcade'); window.__silverPalace.stepControllerFrame(0.016, true); });
    const mLookSamples = [];
    await tPage.mouse.move(640, 360);
    await tPage.mouse.down();
    for (let k = 0; k < 25; k++) {
      await tPage.mouse.move(640 + (k + 1) * 10, 360 - (k + 1) * 1.5);
      await stepSeries(tPage, 1, dt, 'mouse_only_idle', mLookSamples);
    }
    await tPage.keyboard.down('KeyW');
    for (let k = 0; k < 25; k++) {
      await tPage.mouse.move(890 - (k + 1) * 10, 322 + (k + 1) * 1.5);
      await stepSeries(tPage, 1, dt, 'mouse_only_fwd', mLookSamples);
    }
    await tPage.keyboard.up('KeyW');
    await tPage.mouse.up();

    // 3c. Framerate Independence: 30 / 60 / 120 FPS identical 1.5s W+Shift & 1.0s ArrowRight
    const fpsResults = {};
    for (const fps of [30, 60, 120]) {
      const fdt = 1 / fps;
      await tPage.evaluate(() => { window.__silverPalace.setView('arcade'); window.__silverPalace.stepControllerFrame(0.016, true); });
      await tPage.keyboard.down('KeyW');
      await tPage.keyboard.down('ShiftLeft');
      for (let i = 0; i < Math.round(1.5 * fps); i++) {
        await tPage.evaluate((d) => window.__silverPalace.stepControllerFrame(d, false), fdt);
      }
      const ms1 = await tPage.evaluate(() => window.__silverPalace.getMotionState());
      await tPage.keyboard.up('ShiftLeft');
      await tPage.keyboard.up('KeyW');

      await tPage.evaluate(() => { window.__silverPalace.setView('arcade'); window.__silverPalace.stepControllerFrame(0.016, true); });
      await tPage.keyboard.down('ArrowRight');
      for (let i = 0; i < Math.round(1.0 * fps); i++) {
        await tPage.evaluate((d) => window.__silverPalace.stepControllerFrame(d, false), fdt);
      }
      const ms2 = await tPage.evaluate(() => window.__silverPalace.getMotionState());
      await tPage.keyboard.up('ArrowRight');
      fpsResults[`fps_${fps}`] = {
        shift15sZ: ms1.physPos[2],
        shift15sFov: ms1.currentFov,
        shift15sRollDeg: ms1.visRollDeg,
        arrowR10sYawDeg: +(ms2.yaw * 180 / Math.PI).toFixed(2),
        arrowR10sRollDeg: ms2.visRollDeg
      };
    }

    // 3d. Wall/Column Collision Safety & Free-Flight Descend Floor Guard
    await tPage.evaluate(() => { window.__silverPalace.setView('mirror_cloister'); window.__silverPalace.stepControllerFrame(0.016, true); });
    await tPage.keyboard.down('KeyW');
    await tPage.keyboard.down('ShiftLeft');
    let maxObsPush = 0;
    let edgeBlockedCount = 0;
    let minAltCloister = 999;
    for (let i = 0; i < 90; i++) {
      const ms = await tPage.evaluate((d) => { window.__silverPalace.stepControllerFrame(d, false); return window.__silverPalace.getMotionState(); }, dt);
      if (ms.obstaclePushed > maxObsPush) maxObsPush = ms.obstaclePushed;
      if (ms.edgeBlocked) edgeBlockedCount++;
      if (ms.altitudeAboveFloor !== null && ms.altitudeAboveFloor < minAltCloister) minAltCloister = ms.altitudeAboveFloor;
    }
    await tPage.keyboard.up('ShiftLeft');
    await tPage.keyboard.up('KeyW');

    // Free-flight KeyQ descend test -> floor guard MUST keep >= 1.65m above floor!
    await tPage.evaluate(() => { window.__silverPalace.setView('arcade'); window.__silverPalace.stepControllerFrame(0.016, true); });
    await tPage.keyboard.down('KeyQ');
    let minFreeFlyAlt = 999;
    for (let i = 0; i < 60; i++) {
      const ms = await tPage.evaluate((d) => { window.__silverPalace.stepControllerFrame(d, false); return window.__silverPalace.getMotionState(); }, dt);
      if (ms.altitudeAboveFloor !== null && ms.altitudeAboveFloor < minFreeFlyAlt) minFreeFlyAlt = ms.altitudeAboveFloor;
    }
    await tPage.keyboard.up('KeyQ');
    await tCtx.close();

    report.strictChecks = {
      arrowRight: {
        yawDeltaDeg: +((aR.at(-1).yaw - aR[0].yaw) * 180 / Math.PI).toFixed(2),
        peakRollDeg: +Math.min(...aR.map((s) => s.visRollDeg)).toFixed(3),
        releaseEndRollDeg: aRr.at(-1).visRollDeg,
        releaseEndTurnDegPerSec: aRr.at(-1).turnDeg,
        releaseEndSpeed: aRr.at(-1).speed
      },
      arrowLeft: {
        yawDeltaDeg: +((aL.at(-1).yaw - aL[0].yaw) * 180 / Math.PI).toFixed(2),
        peakRollDeg: +Math.max(...aL.map((s) => s.visRollDeg)).toFixed(3),
        releaseEndRollDeg: aLr.at(-1).visRollDeg,
        releaseEndTurnDegPerSec: aLr.at(-1).turnDeg,
        releaseEndSpeed: aLr.at(-1).speed
      },
      pureMouseLookMaxAbsRollDeg: +Math.max(...mLookSamples.map((s) => Math.abs(s.visRollDeg))).toFixed(4),
      pureMouseLookYawSpanDeg: +((Math.max(...mLookSamples.map((s) => s.yaw)) - Math.min(...mLookSamples.map((s) => s.yaw))) * 180 / Math.PI).toFixed(2),
      fpsIndependence: fpsResults,
      collisionSafety: {
        mirrorCloisterMaxObstaclePushM: +maxObsPush.toFixed(4),
        mirrorCloisterEdgeBlockedFrames: edgeBlockedCount,
        mirrorCloisterMinAltAboveFloorM: +minAltCloister.toFixed(3),
        freeFlightDescendMinAltAboveFloorM: +minFreeFlyAlt.toFixed(3)
      }
    };

    fs.writeFileSync(path.join(OUT_DIR, `flight_feel_${LABEL}_report.json`), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
