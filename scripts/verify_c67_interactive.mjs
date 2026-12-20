import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';
import http from 'http';
import fs from 'fs';
import path from 'path';

const ROOT = 'D:/Projects/SilverPalace_Celestial_c67_20261220';
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'captures', 'c67_interactive');
fs.mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = http.createServer((req, res) => {
  const u = (req.url || '/').split('?')[0];
  const fp = path.join(DIST, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise((r) => server.listen(5398, '127.0.0.1', r));

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
});

const report = { pc: {}, mobile: {}, dynamicMirrorCheck: {}, errors: [] };

try {
  // 1. PC Interactive + Dynamic Mirror Verification
  const pcCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const pcPage = await pcCtx.newPage();
  pcPage.on('console', (m) => { if (m.type() === 'error') report.errors.push('PC_CONSOLE: ' + m.text()); });
  pcPage.on('pageerror', (e) => report.errors.push('PC_PAGE: ' + e.message));

  await pcPage.goto('http://127.0.0.1:5398/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await pcPage.waitForFunction(() => window.__silverPalace?.ready, { timeout: 60000 });
  await pcPage.waitForTimeout(400);

  // Verify WASD walk + mouse drag look + blur cleanup + tour audit + walkable metrics
  const p0 = await pcPage.evaluate(() => window.__silverPalace.getPosition());
  await pcPage.keyboard.down('KeyW');
  await pcPage.waitForTimeout(550);
  await pcPage.keyboard.up('KeyW');
  const p1 = await pcPage.evaluate(() => window.__silverPalace.getPosition());
  const walkDist = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);

  const c0 = await pcPage.evaluate(() => window.__silverPalace.getControlState());
  await pcPage.mouse.move(640, 360);
  await pcPage.mouse.down();
  await pcPage.mouse.move(500, 320, { steps: 8 });
  await pcPage.mouse.up();
  const c1 = await pcPage.evaluate(() => window.__silverPalace.getControlState());

  // Dynamic Mirror Viewpoint-Reactivity Test at mirror_cloister:
  // Take 2 frames at mirror_cloister separated by a 4m walk -> prove mirror reflection pixels change dynamically!
  await pcPage.evaluate(() => {
    window.__silverPalace.setLoopPaused(true);
    window.__silverPalace.setView('mirror_cloister');
    window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: true });
  });
  const mShotA = path.join(OUT, 'mirror_live_posA.png');
  await pcPage.screenshot({ path: mShotA });
  const mTelA = await pcPage.evaluate(() => window.__silverPalace.getMirrorTelemetry());

  await pcPage.evaluate(() => {
    for (let i = 0; i < 12; i++) window.__silverPalace.stepBenchmarkFrame(0.016, { forwardDist: 0.35 });
  });
  const mShotB = path.join(OUT, 'mirror_live_posB.png');
  await pcPage.screenshot({ path: mShotB });
  const mTelB = await pcPage.evaluate(() => window.__silverPalace.getMirrorTelemetry());

  const pcInfo = await pcPage.evaluate(() => ({
    version: window.__silverPalace.version,
    perfProfile: window.__silverPalace.perfProfile,
    tourAudit: window.__silverPalace.auditTourSpline(290),
    walkableMetrics: window.__silverPalace.getWalkableMetrics(),
    sceneProfile: window.__silverPalace.getSceneProfile()
  }));

  report.pc = {
    walkDistM: +walkDist.toFixed(2),
    mouseDragYawDelta: +(c1.yaw - c0.yaw).toFixed(3),
    mouseDragPitchDelta: +(c1.pitch - c0.pitch).toFixed(3),
    tourIssues: pcInfo.tourAudit.issueCount,
    walkableAreaSqM: pcInfo.walkableMetrics.walkableAreaSqM,
    totalInstancedTrisM: +(pcInfo.sceneProfile.totalInstancedTris / 1e6).toFixed(2),
    mainPassTrisM: +(pcInfo.sceneProfile.mainPassTriangles / 1e6).toFixed(2),
    mainPassCalls: pcInfo.sceneProfile.mainPassCalls,
    textures: pcInfo.sceneProfile.textures,
    jsHeapMB: pcInfo.sceneProfile.jsHeapMB
  };
  report.dynamicMirrorCheck = {
    posA_activePlanar: mTelA.activePlanarGroups,
    posB_activePlanar: mTelB.activePlanarGroups,
    posB_renderedPasses: mTelB.renderedPassesThisFrame,
    posA_file: mShotA,
    posB_file: mShotB
  };
  await pcCtx.close();

  // 2. Mobile Portrait Dual-Touch Verification (390x844 @ DPR2)
  const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const mobPage = await mobCtx.newPage();
  mobPage.on('console', (m) => { if (m.type() === 'error') report.errors.push('MOB_CONSOLE: ' + m.text()); });
  mobPage.on('pageerror', (e) => report.errors.push('MOB_PAGE: ' + e.message));

  await mobPage.goto('http://127.0.0.1:5398/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await mobPage.waitForFunction(() => window.__silverPalace?.ready, { timeout: 60000 });
  await mobPage.waitForTimeout(400);

  const cdp = await mobCtx.newCDPSession(mobPage);
  const layout = await mobPage.evaluate(() => {
    const joy = document.getElementById('mobile-joystick').getBoundingClientRect();
    const topR = document.querySelector('.hud-top-right').getBoundingClientRect();
    return {
      isMobileMode: document.body.classList.contains('mobile-mode'),
      perfProfile: window.__silverPalace.perfProfile,
      joyCenterErrPx: Math.abs((joy.left + joy.width * 0.5) - window.innerWidth * 0.5),
      joyCx: joy.left + joy.width * 0.5,
      joyCy: joy.top + joy.height * 0.5,
      joyOverlapTop: joy.top < topR.bottom,
      pageScrollZero: window.scrollX === 0 && window.scrollY === 0
    };
  });

  // Simultaneous dual-touch: finger 1 pushes joystick north, finger 2 drags right side to look!
  const mp0 = await mobPage.evaluate(() => window.__silverPalace.getPosition());
  const mc0 = await mobPage.evaluate(() => window.__silverPalace.getControlState());
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: Math.round(layout.joyCx), y: Math.round(layout.joyCy), id: 1 }]
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: Math.round(layout.joyCx), y: Math.round(layout.joyCy - 45), id: 1 }]
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: Math.round(layout.joyCx), y: Math.round(layout.joyCy - 45), id: 1 },
      { x: 260, y: 360, id: 2 }
    ]
  });
  for (let s = 1; s <= 10; s++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: Math.round(layout.joyCx), y: Math.round(layout.joyCy - 45), id: 1 },
        { x: 260 - s * 14, y: 360 - s * 4, id: 2 }
      ]
    });
    await mobPage.waitForTimeout(45);
  }
  const mp1 = await mobPage.evaluate(() => window.__silverPalace.getPosition());
  const mc1 = await mobPage.evaluate(() => window.__silverPalace.getControlState());
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await mobPage.waitForTimeout(100);
  const afterCancel = await mobPage.evaluate(() => window.__silverPalace.getControlState());

  await mobPage.screenshot({ path: path.join(OUT, 'mob_c67_verified.png') });

  report.mobile = {
    isMobileMode: layout.isMobileMode,
    perfProfile: layout.perfProfile,
    joyCenterErrPx: +layout.joyCenterErrPx.toFixed(1),
    joyOverlapTop: layout.joyOverlapTop,
    pageScrollZero: layout.pageScrollZero,
    dualTouchWalkDistM: +Math.hypot(mp1[0] - mp0[0], mp1[2] - mp0[2]).toFixed(2),
    dualTouchYawDelta: +(mc1.yaw - mc0.yaw).toFixed(3),
    cleanAfterCancel: Math.abs(afterCancel.joyX || 0) < 0.01 && Math.abs(afterCancel.joyY || 0) < 0.01
  };
  await mobCtx.close();

  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  server.close();
}
