import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const DIST = path.join(ROOT, 'dist');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT_DIR = path.join(ROOT, '_captures', 'c95_flight_motion');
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

async function stepSeries(page, nFrames, dt, phaseTag, samples) {
  for (let i = 0; i < nFrames; i++) {
    const s = await page.evaluate((stepDt) => {
      const sp = window.__silverPalace;
      sp.stepControllerFrame(stepDt, false);
      const ms = sp.getMotionState();
      const mt = sp.getMirrorTelemetry();
      return {
        fov: ms.currentFov,
        baseFov: ms.baseFov,
        fovBoost: ms.fovBoost,
        moveBlend: ms.moveBlend,
        sprintBlend: ms.sprintBlend,
        speed: ms.actualSpeed,
        turnDeg: ms.strafeTurnVelDeg,
        visY: ms.visOffsetY,
        visX: ms.visOffsetX,
        visPitchDeg: ms.visPitchDeg,
        visRollDeg: ms.visRollDeg,
        yaw: ms.yaw,
        pitch: ms.pitch,
        altFloor: ms.altitudeAboveFloor,
        physY: ms.physPos[1],
        camY: ms.camPos[1],
        pos: ms.physPos,
        edgeBlocked: ms.edgeBlocked,
        obstaclePushed: ms.obstaclePushed,
        sheenAge: mt.sheenAge,
        r0Age: mt.rank0Age,
        groundSyncPasses: mt.groundSyncPassesThisFrame,
        renderedPasses: mt.renderedPassesThisFrame
      };
    }, dt);
    samples.push({ phase: phaseTag, i, ...s });
    await page.waitForTimeout(14);
  }
}

async function main() {
  const { server, url } = await serveStatic(DIST);
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
  });

  const report = { errors: [], desktop: {}, mobile: {}, fpsIndependence: {}, collisionSafety: {} };

  try {
    // =========================================================================
    // 1. DESKTOP FULL FLIGHT MOTION VIDEO + TELEMETRY (1280x720 DPR1 for crisp WebM)
    // =========================================================================
    const dVidDir = path.join(OUT_DIR, 'vid_desktop');
    fs.mkdirSync(dVidDir, { recursive: true });
    const dCtx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
      recordVideo: { dir: dVidDir, size: { width: 1280, height: 720 } }
    });
    const dPage = await dCtx.newPage();
    dPage.on('console', (m) => { if (m.type() === 'error') report.errors.push('DESKTOP_CONSOLE: ' + m.text()); });
    dPage.on('pageerror', (e) => report.errors.push('DESKTOP_PAGE: ' + e.message));

    await dPage.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded' });
    await waitReady(dPage);
    await dPage.evaluate(() => {
      window.__silverPalace.setLoopPaused(true);
      window.__silverPalace.setView('arcade');
      window.__silverPalace.stepControllerFrame(0.016, true);
    });

    const dSamples = [];
    const dt60 = 1 / 60;

    // 1a. Low-altitude cruise forward (KeyW, 90 frames = 1.5s)
    await dPage.keyboard.down('KeyW');
    await stepSeries(dPage, 90, dt60, 'cruise_walk', dSamples);
    await dPage.screenshot({ path: path.join(OUT_DIR, 'desktop_01_cruise.png') });

    // 1b. Hold Shift for airy ocean-current glide + smooth FOV boost (KeyW + ShiftLeft, 130 frames = 2.17s)
    await dPage.keyboard.down('ShiftLeft');
    await stepSeries(dPage, 130, dt60, 'shift_glide', dSamples);
    await dPage.screenshot({ path: path.join(OUT_DIR, 'desktop_02_shift_glide.png') });

    // 1c. Release Shift -> smooth FOV recovery back to base 48 deg while still cruising (KeyW, 95 frames = 1.58s)
    await dPage.keyboard.up('ShiftLeft');
    await stepSeries(dPage, 95, dt60, 'shift_release', dSamples);
    await dPage.screenshot({ path: path.join(OUT_DIR, 'desktop_03_shift_released.png') });

    // 1d. Release W -> Strafe Right (KeyD, 75 frames = 1.25s) -> smooth gradual right turn!
    await dPage.keyboard.up('KeyW');
    await dPage.keyboard.down('KeyD');
    await stepSeries(dPage, 75, dt60, 'strafe_right', dSamples);
    await dPage.screenshot({ path: path.join(OUT_DIR, 'desktop_04_strafe_right.png') });

    // 1e. Release KeyD -> auto-turn stops cleanly! (45 frames = 0.75s)
    await dPage.keyboard.up('KeyD');
    await stepSeries(dPage, 45, dt60, 'strafe_right_stop', dSamples);

    // 1f. Strafe Left (KeyA, 75 frames = 1.25s) -> smooth gradual left turn!
    await dPage.keyboard.down('KeyA');
    await stepSeries(dPage, 75, dt60, 'strafe_left', dSamples);
    await dPage.screenshot({ path: path.join(OUT_DIR, 'desktop_05_strafe_left.png') });

    // 1g. Active mouse drag overrides auto-turn while KeyA is STILL held!
    await dPage.mouse.move(640, 360);
    await dPage.mouse.down();
    for (let k = 0; k < 20; k++) {
      await dPage.mouse.move(640 + (k + 1) * 8, 360 - (k + 1) * 1.5);
      await stepSeries(dPage, 1, dt60, 'manual_mouse_override', dSamples);
    }
    await dPage.mouse.up();

    // 1h. Release KeyA -> full stop & natural neutral settle (80 frames = 1.33s)
    await dPage.keyboard.up('KeyA');
    await stepSeries(dPage, 80, dt60, 'stop_settle', dSamples);
    await dPage.screenshot({ path: path.join(OUT_DIR, 'desktop_06_settled.png') });

    const dConfig = await dPage.evaluate(() => window.__silverPalace.getMotionState().config);
    const dVidPath = await dPage.video().path();
    await dCtx.close();
    const dVidDest = path.join(OUT_DIR, 'flight_motion_c95_desktop.webm');
    fs.copyFileSync(dVidPath, dVidDest);

    const byPhase = (arr, p) => arr.filter((x) => x.phase === p);
    const rangeOf = (arr, fn) => {
      const vals = arr.map(fn).filter((v) => v !== null && v !== undefined);
      return vals.length ? [+(Math.min(...vals)).toFixed(4), +(Math.max(...vals)).toFixed(4)] : null;
    };

    const pCruise = byPhase(dSamples, 'cruise_walk');
    const pGlide = byPhase(dSamples, 'shift_glide');
    const pRel = byPhase(dSamples, 'shift_release');
    const pRight = byPhase(dSamples, 'strafe_right');
    const pRightStop = byPhase(dSamples, 'strafe_right_stop');
    const pLeft = byPhase(dSamples, 'strafe_left');
    const pMouse = byPhase(dSamples, 'manual_mouse_override');
    const pStop = byPhase(dSamples, 'stop_settle');

    const sheenAll = dSamples.filter((x) => x.sheenAge !== null && x.phase !== 'stop_settle');
    const sheenSynced = sheenAll.filter((x) => x.sheenAge === 0).length;

    report.desktop = {
      video: dVidDest,
      videoKB: +(fs.statSync(dVidDest).size / 1024).toFixed(1),
      config: dConfig,
      cruise: {
        fovRange: rangeOf(pCruise, (x) => x.fov),
        visYRangeM: rangeOf(pCruise, (x) => x.visY),
        visPitchDegRange: rangeOf(pCruise, (x) => x.visPitchDeg),
        visRollDegRange: rangeOf(pCruise, (x) => x.visRollDeg),
        altAboveFloorM: rangeOf(pCruise, (x) => x.altFloor),
        avgSpeedMps: +(pCruise.reduce((a, b) => a + b.speed, 0) / pCruise.length).toFixed(2)
      },
      shiftGlide: {
        fovRange: rangeOf(pGlide, (x) => x.fov),
        visYRangeM: rangeOf(pGlide, (x) => x.visY),
        visXRangeM: rangeOf(pGlide, (x) => x.visX),
        visPitchDegRange: rangeOf(pGlide, (x) => x.visPitchDeg),
        visRollDegRange: rangeOf(pGlide, (x) => x.visRollDeg),
        altAboveFloorM: rangeOf(pGlide, (x) => x.altFloor),
        maxSpeedMps: +Math.max(...pGlide.map((x) => x.speed)).toFixed(2)
      },
      shiftRelease: {
        startFov: pRel[0].fov,
        endFov: pRel[pRel.length - 1].fov
      },
      strafeRight: {
        yawDeltaDeg: +((pRight[pRight.length - 1].yaw - pRight[0].yaw) * 180 / Math.PI).toFixed(2),
        peakTurnDegPerSec: +Math.min(...pRight.map((x) => x.turnDeg)).toFixed(2),
        afterReleaseTurnDegPerSec: pRightStop[pRightStop.length - 1].turnDeg,
        afterReleaseYawDriftLast20fDeg: +((pRightStop[pRightStop.length - 1].yaw - pRightStop[pRightStop.length - 21].yaw) * 180 / Math.PI).toFixed(4)
      },
      strafeLeft: {
        yawDeltaDeg: +((pLeft[pLeft.length - 1].yaw - pLeft[0].yaw) * 180 / Math.PI).toFixed(2),
        peakTurnDegPerSec: +Math.max(...pLeft.map((x) => x.turnDeg)).toFixed(2)
      },
      manualMouseOverrideWhileKeyAHeld: {
        yawDeltaDeg: +((pMouse[pMouse.length - 1].yaw - pMouse[0].yaw) * 180 / Math.PI).toFixed(2),
        pitchDeltaDeg: +((pMouse[pMouse.length - 1].pitch - pMouse[0].pitch) * 180 / Math.PI).toFixed(2),
        endAutoTurnDegPerSec: pMouse[pMouse.length - 1].turnDeg
      },
      settled: {
        endFov: pStop[pStop.length - 1].fov,
        endVisY: pStop[pStop.length - 1].visY,
        endVisX: pStop[pStop.length - 1].visX,
        endVisPitchDeg: pStop[pStop.length - 1].visPitchDeg,
        endVisRollDeg: pStop[pStop.length - 1].visRollDeg,
        endTurnDegPerSec: pStop[pStop.length - 1].turnDeg
      },
      sheenSyncDuringFlight: `${sheenSynced}/${sheenAll.length}`
    };

    // =========================================================================
    // 2. MOBILE PORTRAIT VIDEO + JOYSTICK STRAFE-TURN + NO-SHIFT + DUAL-TOUCH
    // =========================================================================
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
    mPage.on('console', (m) => { if (m.type() === 'error') report.errors.push('MOBILE_CONSOLE: ' + m.text()); });
    mPage.on('pageerror', (e) => report.errors.push('MOBILE_PAGE: ' + e.message));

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
    // 2a. Joystick forward (no Shift!) -> calm low-altitude skim, constant portrait FOV
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: joyRect.cx, y: joyRect.cy, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyRect.cx, y: joyRect.cy - 42, id: 1 }] });
    await stepSeries(mPage, 70, dt60, 'mob_forward', mSamples);

    // 2b. Joystick right -> gradual right auto-turn
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyRect.cx + 42, y: joyRect.cy - 10, id: 1 }] });
    await stepSeries(mPage, 65, dt60, 'mob_joy_right', mSamples);

    // 2c. Release joystick -> auto-turn stops cleanly
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await stepSeries(mPage, 35, dt60, 'mob_joy_release', mSamples);

    // 2d. Joystick left -> gradual left auto-turn
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: joyRect.cx, y: joyRect.cy, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joyRect.cx - 42, y: joyRect.cy - 10, id: 1 }] });
    await stepSeries(mPage, 65, dt60, 'mob_joy_left', mSamples);

    // 2e. Dual-touch: finger 2 drags right while joystick still left -> look finger overrides!
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: joyRect.cx - 42, y: joyRect.cy - 10, id: 1 },
        { x: 160, y: 320, id: 2 }
      ]
    });
    for (let k = 0; k < 18; k++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: joyRect.cx - 42, y: joyRect.cy - 10, id: 1 },
          { x: 160 + (k + 1) * 7, y: 320, id: 2 }
        ]
      });
      await stepSeries(mPage, 1, dt60, 'mob_dual_override', mSamples);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await stepSeries(mPage, 60, dt60, 'mob_settle', mSamples);

    const mVidPath = await mPage.video().path();
    await mCtx.close();
    const mVidDest = path.join(OUT_DIR, 'flight_motion_c95_mobile.webm');
    fs.copyFileSync(mVidPath, mVidDest);

    const mFwd = byPhase(mSamples, 'mob_forward');
    const mRight = byPhase(mSamples, 'mob_joy_right');
    const mRel = byPhase(mSamples, 'mob_joy_release');
    const mLeft = byPhase(mSamples, 'mob_joy_left');
    const mDual = byPhase(mSamples, 'mob_dual_override');
    const mSettle = byPhase(mSamples, 'mob_settle');
    const mSheen = mSamples.filter((x) => x.sheenAge !== null && x.phase !== 'mob_settle');

    report.mobile = {
      video: mVidDest,
      videoKB: +(fs.statSync(mVidDest).size / 1024).toFixed(1),
      fovRangeAllPhases: rangeOf(mSamples, (x) => x.fov),
      fovBoostMax: +Math.max(...mSamples.map((x) => x.fovBoost)).toFixed(4),
      forwardVisYRangeM: rangeOf(mFwd, (x) => x.visY),
      joyRightYawDeltaDeg: +((mRight[mRight.length - 1].yaw - mRight[0].yaw) * 180 / Math.PI).toFixed(2),
      afterReleaseTurnDegPerSec: mRel[mRel.length - 1].turnDeg,
      joyLeftYawDeltaDeg: +((mLeft[mLeft.length - 1].yaw - mLeft[0].yaw) * 180 / Math.PI).toFixed(2),
      dualTouchOverrideYawDeltaDeg: +((mDual[mDual.length - 1].yaw - mDual[0].yaw) * 180 / Math.PI).toFixed(2),
      dualTouchEndAutoTurnDegPerSec: mDual[mDual.length - 1].turnDeg,
      settledVisY: mSettle[mSettle.length - 1].visY,
      settledTurnDegPerSec: mSettle[mSettle.length - 1].turnDeg,
      sheenSyncDuringFlight: `${mSheen.filter((x) => x.sheenAge === 0).length}/${mSheen.length}`
    };

    // =========================================================================
    // 3. FRAMERATE-INDEPENDENCE (30 / 60 / 120 FPS) & COLLISION/FLOOR SAFETY AUDIT
    // =========================================================================
    const tCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const tPage = await tCtx.newPage();
    await tPage.goto(`${url}/?ui=0`, { waitUntil: 'domcontentloaded' });
    await waitReady(tPage);
    await tPage.evaluate(() => window.__silverPalace.setLoopPaused(true));

    for (const fps of [30, 60, 120]) {
      const dt = 1 / fps;
      await tPage.evaluate(() => {
        window.__silverPalace.setView('arcade');
        window.__silverPalace.stepControllerFrame(0.016, true);
      });
      await tPage.keyboard.down('KeyW');
      await tPage.keyboard.down('ShiftLeft');
      const sSprint = await tPage.evaluate(({ n, dt }) => {
        for (let i = 0; i < n; i++) window.__silverPalace.stepControllerFrame(dt, false);
        return window.__silverPalace.getMotionState();
      }, { n: Math.round(1.5 * fps), dt });
      await tPage.keyboard.up('ShiftLeft');
      await tPage.keyboard.up('KeyW');

      await tPage.keyboard.down('KeyD');
      const sTurn = await tPage.evaluate(({ n, dt }) => {
        const y0 = window.__silverPalace.getMotionState().yaw;
        for (let i = 0; i < n; i++) window.__silverPalace.stepControllerFrame(dt, false);
        const ms = window.__silverPalace.getMotionState();
        return { yawDeltaDeg: +((ms.yaw - y0) * 180 / Math.PI).toFixed(2), turnDeg: ms.strafeTurnVelDeg, fovAfter1s: ms.currentFov };
      }, { n: Math.round(1.0 * fps), dt });
      await tPage.keyboard.up('KeyD');

      report.fpsIndependence[`fps_${fps}`] = {
        after1_5sShiftFov: sSprint.currentFov,
        after1_5sSprintBlend: sSprint.sprintBlend,
        after1_5sZ: sSprint.physPos[2],
        after1_0sStrafeDYawDeg: sTurn.yawDeltaDeg,
        after1_0sStrafeDTurnDegPerSec: sTurn.turnDeg
      };
    }

    // Collision & wall-blocked bob/FOV safety + Free-Flight floor safety
    await tPage.evaluate(() => {
      window.__silverPalace.setView('mirror_cloister');
      window.__silverPalace.stepControllerFrame(0.016, true);
    });
    // Fly directly into the mirror wall (+X/+Z) with W+Shift -> verify collision pushes back, zero NaN, minFloor clearance!
    await tPage.keyboard.down('KeyW');
    await tPage.keyboard.down('ShiftLeft');
    const colRes = await tPage.evaluate(() => {
      let maxPush = 0, minAlt = 999, anyEdge = false;
      for (let i = 0; i < 90; i++) {
        window.__silverPalace.stepControllerFrame(1 / 60, false);
        const ms = window.__silverPalace.getMotionState();
        if (ms.obstaclePushed > maxPush) maxPush = ms.obstaclePushed;
        if (ms.altAboveFloor !== null && ms.altAboveFloor < minAlt) minAlt = ms.altAboveFloor;
        if (ms.edgeBlocked) anyEdge = true;
      }
      const end = window.__silverPalace.getMotionState();
      return { maxObstaclePushM: +maxPush.toFixed(4), anyEdgeBlocked: anyEdge, endAltAboveFloorM: end.altitudeAboveFloor, endSpeedMps: end.actualSpeed, endFov: end.currentFov, endVisY: end.visOffsetY };
    });
    await tPage.keyboard.up('ShiftLeft');
    await tPage.keyboard.up('KeyW');

    // Free flight descend test (Q) over South Avenue -> verify never clips below floorY + 1.65!
    await tPage.evaluate(() => {
      window.__silverPalace.setView('arcade');
      window.__silverPalace.stepControllerFrame(0.016, true);
    });
    await tPage.keyboard.down('KeyQ');
    const flyFloorRes = await tPage.evaluate(() => {
      let minCamY = 999;
      for (let i = 0; i < 90; i++) {
        window.__silverPalace.stepControllerFrame(1 / 60, false);
        const ms = window.__silverPalace.getMotionState();
        if (ms.camPos[1] < minCamY) minCamY = ms.camPos[1];
      }
      const end = window.__silverPalace.getMotionState();
      return { flyModeEntered: end.flyMode, minCamY: +minCamY.toFixed(3), endAltAboveFloorM: end.altitudeAboveFloor };
    });
    await tPage.keyboard.up('KeyQ');

    report.collisionSafety = { mirrorWallCollisionTest: colRes, freeFlightDescendFloorGuard: flyFloorRes };

    await tCtx.close();

    fs.writeFileSync(path.join(OUT_DIR, 'c95_flight_report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
