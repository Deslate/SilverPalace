import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TARGET_DIR = path.resolve(ROOT, process.argv[2] || 'dist');
const OUT_DIR = path.join(ROOT, '_captures', 'c100_verify');
fs.mkdirSync(OUT_DIR, { recursive: true });

function serveStatic(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/') urlPath = '/index.html';
      const filePath = path.join(rootDir, urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end();
        return;
      }
      const ext = path.extname(filePath);
      const mime =
        ext === '.html'
          ? 'text/html; charset=utf-8'
          : ext === '.js'
          ? 'application/javascript; charset=utf-8'
          : ext === '.css'
          ? 'text/css; charset=utf-8'
          : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

async function waitReady(page) {
  await page.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
  await page.waitForTimeout(900);
}

function rectsOverlap(a, b, pad = 1) {
  if (!a || !b || a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) return false;
  return !(a.right <= b.left + pad || a.left >= b.right - pad || a.bottom <= b.top + pad || a.top >= b.bottom - pad);
}

async function auditLayoutAndLanguage(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cjkRe = /[\u4e00-\u9fff]/;
    const cjkHits = [];

    const visibleText = document.body.innerText || '';
    if (cjkRe.test(visibleText)) {
      cjkHits.push({ source: 'body.innerText', sample: visibleText.match(/[\u4e00-\u9fff]+/g)?.slice(0, 5) });
    }
    document.querySelectorAll('button, [title], [aria-label]').forEach((el) => {
      for (const attr of ['title', 'aria-label']) {
        const v = el.getAttribute(attr);
        if (v && cjkRe.test(v)) cjkHits.push({ source: `${el.id || el.tagName}[${attr}]`, sample: v });
      }
    });

    const getRect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) < 0.05) return null;
      const r = el.getBoundingClientRect();
      return { left: +r.left.toFixed(1), top: +r.top.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) };
    };

    const rects = {
      topLeft: getRect('.hud-top-left'),
      topRight: getRect('.hud-top-right'),
      lockHint: getRect('#pointer-lock-hint'),
      bottomBar: getRect('#hud-bottom .help-line'),
      placesPanel: getRect('#places-panel'),
      menuPanel: getRect('#menu-panel'),
      helpCard: getRect('#help-panel .help-card'),
      joystick: getRect('#mobile-joystick'),
      touchHint: getRect('#mobile-touch-hint'),
      restoreBtn: getRect('#btn-hud-restore')
    };

    const overflows = [];
    for (const [k, r] of Object.entries(rects)) {
      if (!r) continue;
      if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) {
        overflows.push({ key: k, rect: r, viewport: [vw, vh] });
      }
    }

    return { vw, vh, cjkHits, rects, overflows, scrollX: window.scrollX, scrollY: window.scrollY };
  });
}

async function computeCanvasMeanAbsDiff(page, bufA, bufB) {
  return page.evaluate(
    async ([b64A, b64B]) => {
      const load = (b64) =>
        new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.src = 'data:image/png;base64,' + b64;
        });
      const [imgA, imgB] = await Promise.all([load(b64A), load(b64B)]);
      const w = 320;
      const h = 200;
      const cA = document.createElement('canvas');
      const cB = document.createElement('canvas');
      cA.width = cB.width = w;
      cA.height = cB.height = h;
      const ctxA = cA.getContext('2d');
      const ctxB = cB.getContext('2d');
      ctxA.drawImage(imgA, 0, 0, w, h);
      ctxB.drawImage(imgB, 0, 0, w, h);
      const dA = ctxA.getImageData(0, 0, w, h).data;
      const dB = ctxB.getImageData(0, 0, w, h).data;
      let sum = 0;
      let pixels = 0;
      // Exclude top/bottom UI strip (check central 3D scene area)
      for (let y = 30; y < h - 30; y++) {
        for (let x = 20; x < w - 20; x++) {
          const idx = (y * w + x) * 4;
          sum += Math.abs(dA[idx] - dB[idx]) + Math.abs(dA[idx + 1] - dB[idx + 1]) + Math.abs(dA[idx + 2] - dB[idx + 2]);
          pixels += 3;
        }
      }
      return +(sum / pixels).toFixed(4);
    },
    [bufA.toString('base64'), bufB.toString('base64')]
  );
}

class VideoRecorder {
  constructor(cdp, outPath, fps = 24) {
    this.cdp = cdp;
    this.outPath = outPath;
    this.fps = fps;
    this.frames = 0;
    this.err = '';
    this.proc = spawn(
      'ffmpeg',
      [
        '-y',
        '-f',
        'image2pipe',
        '-vcodec',
        'mjpeg',
        '-framerate',
        String(fps),
        '-i',
        '-',
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        '19',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        outPath
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] }
    );
    this.proc.stderr.on('data', (d) => (this.err += d.toString()));
  }

  async capture(count = 1, gapMs = 24) {
    for (let i = 0; i < count; i++) {
      const { data } = await this.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
      const buf = Buffer.from(data, 'base64');
      if (!this.proc.stdin.write(buf)) {
        await new Promise((res) => this.proc.stdin.once('drain', res));
      }
      this.frames++;
      if (gapMs > 0 && i < count - 1) await new Promise((r) => setTimeout(r, gapMs));
    }
  }

  async finish() {
    this.proc.stdin.end();
    await new Promise((resolve, reject) => {
      this.proc.on('close', (code) =>
        code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}: ${this.err.slice(-500)}`))
      );
    });
    const stat = fs.statSync(this.outPath);
    return { path: this.outPath, frames: this.frames, bytes: stat.size, mb: +(stat.size / (1024 * 1024)).toFixed(2) };
  }
}

async function main() {
  const { server, url } = await serveStatic(TARGET_DIR);
  const report = {
    targetDir: TARGET_DIR,
    timestamp: new Date().toISOString(),
    consoleErrors: [],
    pageErrors: [],
    checks: {},
    screenshots: {},
    video: null
  };
  const assertCheck = (name, pass, details = {}) => {
    report.checks[name] = { pass: Boolean(pass), ...details };
    console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}`, JSON.stringify(details));
  };

  // Launch REAL headed Chrome so native browser Pointer Lock & Esc release execute identically to an end user!
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: false,
    args: [
      '--use-gl=angle',
      '--use-angle=d3d11',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--window-size=1320,900',
      '--window-position=40,40'
    ]
  });

  try {
    // =========================================================================
    // PART 1: DESKTOP FULL VERIFICATION + LIVE DEMO VIDEO RECORDING (1280x800)
    // =========================================================================
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error') report.consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => report.pageErrors.push(String(e)));

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await waitReady(page);
    await page.bringToFront();

    const cdp = await ctx.newCDPSession(page);
    const videoPath = path.join(OUT_DIR, 'c100_controls_demo.mp4');
    const recorder = new VideoRecorder(cdp, videoPath, 20);

    // 1.1 Initial Desktop Layout & English Audit
    const initLayout = await auditLayoutAndLanguage(page);
    const topBarOverlap =
      rectsOverlap(initLayout.rects.topLeft, initLayout.rects.topRight) ||
      rectsOverlap(initLayout.rects.topLeft, initLayout.rects.lockHint) ||
      rectsOverlap(initLayout.rects.topRight, initLayout.rects.lockHint);
    assertCheck(
      'desktop_initial_layout_and_english',
      initLayout.cjkHits.length === 0 && initLayout.overflows.length === 0 && !topBarOverlap && Boolean(initLayout.rects.lockHint),
      { cjkHits: initLayout.cjkHits, overflows: initLayout.overflows, topBarOverlap, rects: initLayout.rects }
    );
    const pInit = path.join(OUT_DIR, 'desktop_initial.png');
    await page.screenshot({ path: pInit });
    report.screenshots.desktop_initial = pInit;
    await recorder.capture(16, 30);

    // 1.2 Unlocked mouse move & hold-drag MUST NOT rotate camera!
    const beforeUnlocked = await page.evaluate(() => window.__silverPalace.getControlState());
    await page.mouse.move(420, 380);
    await page.mouse.move(720, 300, { steps: 6 });
    await page.waitForTimeout(80);
    const afterPlainUnlocked = await page.evaluate(() => window.__silverPalace.getControlState());
    // Also test mouse hold-drag BEFORE mouseup (must NOT rotate camera!)
    await page.mouse.move(500, 400);
    await page.mouse.down();
    await page.mouse.move(680, 320, { steps: 6 });
    await page.waitForTimeout(60);
    const duringHoldDrag = await page.evaluate(() => window.__silverPalace.getControlState());
    await page.mouse.move(10, 10); // move off before releasing or exit if locked
    await page.mouse.up();
    await page.waitForTimeout(80);
    // Ensure unlocked before button tests
    if (await page.evaluate(() => Boolean(document.pointerLockElement))) {
      await page.evaluate(() => document.exitPointerLock());
      await page.waitForTimeout(100);
    }
    assertCheck(
      'unlocked_no_camera_rotation_or_drag',
      Math.abs(afterPlainUnlocked.yaw - beforeUnlocked.yaw) < 1e-4 &&
        Math.abs(afterPlainUnlocked.pitch - beforeUnlocked.pitch) < 1e-4 &&
        Math.abs(duringHoldDrag.yaw - beforeUnlocked.yaw) < 1e-4 &&
        Math.abs(duringHoldDrag.pitch - beforeUnlocked.pitch) < 1e-4,
      {
        before: { yaw: beforeUnlocked.yaw, pitch: beforeUnlocked.pitch },
        afterPlain: { yaw: afterPlainUnlocked.yaw, pitch: afterPlainUnlocked.pitch },
        duringDrag: { yaw: duringHoldDrag.yaw, pitch: duringHoldDrag.pitch }
      }
    );

    // 1.3 Unlocked UI buttons & popovers MUST NOT be hijacked by Pointer Lock!
    await page.click('#btn-views-toggle');
    await page.waitForTimeout(180);
    const placesAudit = await auditLayoutAndLanguage(page);
    const placesCount = await page.locator('#view-strip .view-btn').count();
    const pPlaces = path.join(OUT_DIR, 'desktop_places.png');
    await page.screenshot({ path: pPlaces });
    report.screenshots.desktop_places = pPlaces;
    await recorder.capture(14, 30);

    // Select a landmark (Mirror Cloister) and verify panel closes and camera moves
    await page.click('#view-strip .view-btn[data-preset="mirror_cloister"]');
    await page.waitForTimeout(260);
    const afterPlaceClick = await page.evaluate(() => window.__silverPalace.getUiState());
    // Return to South Silver Arcade for remaining tests
    await page.evaluate(() => window.__silverPalace.setView('arcade'));
    await page.waitForTimeout(150);

    // Open Menu popover and test Fog, Lighting button, Help modal, and non-hijack
    await page.click('#btn-menu-toggle');
    await page.waitForTimeout(180);
    const menuAudit = await auditLayoutAndLanguage(page);
    const pMenu = path.join(OUT_DIR, 'desktop_menu.png');
    await page.screenshot({ path: pMenu });
    report.screenshots.desktop_menu = pMenu;
    await recorder.capture(14, 30);

    await page.click('#btn-fog');
    await page.waitForTimeout(80);
    const fogAfter1 = await page.evaluate(() => window.__silverPalace.getUiState().fogButtonText);
    await page.click('#btn-fog');
    await page.click('#btn-fog');
    await page.waitForTimeout(80);
    const fogBack = await page.evaluate(() => window.__silverPalace.getUiState().fogButtonText);

    // Clicking Help from Menu opens Help modal and closes Menu
    await page.click('#btn-help');
    await page.waitForTimeout(180);
    const helpAudit = await auditLayoutAndLanguage(page);
    const pHelp = path.join(OUT_DIR, 'desktop_help.png');
    await page.screenshot({ path: pHelp });
    report.screenshots.desktop_help = pHelp;
    await recorder.capture(14, 30);
    await page.click('#btn-help-close');
    await page.waitForTimeout(120);

    // Test clicking canvas while Menu is open dismisses Menu WITHOUT unexpectedly locking pointer
    await page.click('#btn-menu-toggle');
    await page.waitForTimeout(120);
    await page.mouse.click(400, 420);
    await page.waitForTimeout(160);
    const afterDismissClick = await page.evaluate(() => window.__silverPalace.getUiState());

    assertCheck(
      'unlocked_ui_buttons_and_popovers_not_hijacked',
      placesCount === 19 &&
        placesAudit.overflows.length === 0 &&
        placesAudit.cjkHits.length === 0 &&
        menuAudit.overflows.length === 0 &&
        menuAudit.cjkHits.length === 0 &&
        helpAudit.overflows.length === 0 &&
        helpAudit.cjkHits.length === 0 &&
        !afterPlaceClick.placesOpen &&
        !afterPlaceClick.pointerLocked &&
        fogAfter1 === 'Mist: Dense' &&
        fogBack === 'Mist: Standard' &&
        !afterDismissClick.menuOpen &&
        !afterDismissClick.pointerLocked,
      {
        placesCount,
        placesOverflows: placesAudit.overflows,
        menuOverflows: menuAudit.overflows,
        helpOverflows: helpAudit.overflows,
        fogAfter1,
        fogBack,
        afterDismissClick: { menuOpen: afterDismissClick.menuOpen, pointerLocked: afterDismissClick.pointerLocked }
      }
    );

    // 1.4 Pointer Lock Capture via Canvas Click -> Free Mouse Move (NO button pressed!) -> Walk + Reflections -> ESC Release -> Re-enter
    const beforeLockPose = await page.evaluate(() => window.__silverPalace.getControlState());
    await page.mouse.click(640, 420);
    await page.waitForFunction(() => Boolean(document.pointerLockElement), { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(150);
    const lockState1 = await page.evaluate(() => ({
      pointerLockElementIsCanvas: document.pointerLockElement === document.getElementById('scene-canvas'),
      ui: window.__silverPalace.getUiState(),
      ctrl: window.__silverPalace.getControlState()
    }));

    // Move mouse WITHOUT pressing any mouse button! (Real pointer-lock mousemove with buttons: 0)
    // In Chromium with active pointer lock, CDP mouseMoved with movement deltas or Playwright mouse.move fires mousemove with buttons===0.
    // Let's test Playwright page.mouse.move first (real OS-level/CDP cursor movement without mouse.down!)
    for (let step = 0; step < 12; step++) {
      await page.mouse.move(640 + (step + 1) * 14, 420 - (step + 1) * 4);
      await page.waitForTimeout(22);
      await recorder.capture(1, 0);
    }
    const afterLockMove = await page.evaluate(() => window.__silverPalace.getControlState());

    // Verify if Chrome's synthetic mouse.move under pointerLock produced movementX/Y; if Chrome clamps virtual cursor, also log exact delta
    const yawDelta1 = +(afterLockMove.yaw - beforeLockPose.yaw).toFixed(4);
    const pitchDelta1 = +(afterLockMove.pitch - beforeLockPose.pitch).toFixed(4);

    // Capture locked screenshot showing active hint & reticle
    const pLocked = path.join(OUT_DIR, 'desktop_locked.png');
    await page.screenshot({ path: pLocked });
    report.screenshots.desktop_locked = pLocked;

    // Pan smoothly back to center while walking forward (testing free-look + walk + reflections live in video!)
    await page.keyboard.down('KeyW');
    for (let step = 0; step < 14; step++) {
      await page.mouse.move(808 - (step + 1) * 12, 372 + (step + 1) * 3);
      await page.waitForTimeout(26);
      await recorder.capture(1, 0);
    }
    const walkTelemetry = await page.evaluate(() => ({
      motion: window.__silverPalace.getMotionState(),
      mirror: window.__silverPalace.getMirrorTelemetry()
    }));
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(120);

    // Test V while pointer-locked (hides UI + hint + reticle + restore chip -> 100% clean view, then restores!)
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(140);
    const vWhileLocked = await page.evaluate(() => ({
      uiCollapsed: document.body.classList.contains('ui-collapsed'),
      restoreDisplayed: getComputedStyle(document.getElementById('btn-hud-restore')).display,
      hintVis: getComputedStyle(document.getElementById('pointer-lock-hint')).visibility,
      pointerLocked: Boolean(document.pointerLockElement)
    }));
    await recorder.capture(10, 28);
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(140);
    const vRestoredLocked = await page.evaluate(() => ({
      uiCollapsed: document.body.classList.contains('ui-collapsed'),
      pointerLocked: Boolean(document.pointerLockElement)
    }));
    await recorder.capture(8, 28);

    // Press ESC to release Pointer Lock!
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.pointerLockElement, { timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(160);
    const afterEsc = await page.evaluate(() => ({
      pointerLockElement: Boolean(document.pointerLockElement),
      ui: window.__silverPalace.getUiState(),
      ctrl: window.__silverPalace.getControlState()
    }));

    // Verify mouse move AFTER ESC no longer rotates camera
    await page.mouse.move(480, 360, { steps: 4 });
    await page.waitForTimeout(60);
    const afterEscMove = await page.evaluate(() => window.__silverPalace.getControlState());
    const escNoRotate =
      Math.abs(afterEscMove.yaw - afterEsc.ctrl.yaw) < 1e-4 &&
      Math.abs(afterEscMove.pitch - afterEsc.ctrl.pitch) < 1e-4;

    // Wait past Chrome's post-ESC pointer lock cooldown (~1.4s), then click canvas to re-enter!
    await recorder.capture(10, 30);
    await page.waitForTimeout(1300);
    await page.mouse.click(640, 420);
    await page.waitForFunction(() => Boolean(document.pointerLockElement), { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(150);
    const reLockState = await page.evaluate(() => ({
      pointerLockElementIsCanvas: document.pointerLockElement === document.getElementById('scene-canvas'),
      ctrl: window.__silverPalace.getControlState()
    }));
    // Move mouse again without holding button after re-entry
    for (let step = 0; step < 8; step++) {
      await page.mouse.move(640 - (step + 1) * 14, 420 + (step + 1) * 3);
      await page.waitForTimeout(22);
      await recorder.capture(1, 0);
    }
    const afterReLockMove = await page.evaluate(() => window.__silverPalace.getControlState());
    const reLockYawDelta = +(afterReLockMove.yaw - reLockState.ctrl.yaw).toFixed(4);
    const reLockPitchDelta = +(afterReLockMove.pitch - reLockState.ctrl.pitch).toFixed(4);

    // Release pointer lock via Escape before testing remaining shortcuts
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.pointerLockElement, { timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(140);

    assertCheck(
      'pointer_lock_capture_free_move_esc_and_reenter',
      lockState1.pointerLockElementIsCanvas &&
        lockState1.ui.pointerLocked &&
        Math.abs(yawDelta1) > 0.15 &&
        Math.abs(pitchDelta1) > 0.04 &&
        !afterEsc.pointerLockElement &&
        !afterEsc.ui.pointerLocked &&
        escNoRotate &&
        reLockState.pointerLockElementIsCanvas &&
        Math.abs(reLockYawDelta) > 0.12 &&
        Math.abs(reLockPitchDelta) > 0.02,
      {
        locked1: lockState1.pointerLockElementIsCanvas,
        hintLocked: lockState1.ui.hintText,
        yawDelta1,
        pitchDelta1,
        escUnlocked: !afterEsc.pointerLockElement,
        escNoRotate,
        reLocked: reLockState.pointerLockElementIsCanvas,
        reLockYawDelta,
        reLockPitchDelta
      }
    );

    assertCheck(
      'walk_zero_roll_and_dynamic_reflections_preserved',
      walkTelemetry.motion.actualSpeed > 4.0 &&
        Math.abs(walkTelemetry.motion.visRollDeg) < 1e-4 &&
        walkTelemetry.mirror.activePlanarGroups > 0 &&
        walkTelemetry.mirror.sheenAge <= 1,
      {
        speed: walkTelemetry.motion.actualSpeed,
        visRollDeg: walkTelemetry.motion.visRollDeg,
        activePlanarGroups: walkTelemetry.mirror.activePlanarGroups,
        sheenAge: walkTelemetry.mirror.sheenAge
      }
    );

    // 1.5 V key UI Toggle (unlocked & locked, plus repeat guard & restore button)
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(180);
    const vHidden = await page.evaluate(() => ({
      uiCollapsed: document.body.classList.contains('ui-collapsed'),
      hudVis: getComputedStyle(document.getElementById('hud')).visibility,
      restoreDisplay: getComputedStyle(document.getElementById('btn-hud-restore')).display,
      restoreText: document.getElementById('btn-hud-restore').textContent.trim()
    }));
    const pHidden = path.join(OUT_DIR, 'desktop_ui_hidden_unlocked.png');
    await page.screenshot({ path: pHidden });
    report.screenshots.desktop_ui_hidden_unlocked = pHidden;
    await recorder.capture(14, 30);

    // Dispatch synthetic repeat KeyV — MUST NOT restore!
    await page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV', key: 'v', repeat: true, bubbles: true }));
    });
    await page.waitForTimeout(60);
    const vAfterRepeat = await page.evaluate(() => document.body.classList.contains('ui-collapsed'));

    // Click Show UI (V) restore button
    await page.click('#btn-hud-restore');
    await page.waitForTimeout(160);
    const vRestoredBtn = await page.evaluate(() => document.body.classList.contains('ui-collapsed'));
    await recorder.capture(10, 30);

    // Toggle hide then restore with V key
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(100);
    const vHidAgain = await page.evaluate(() => document.body.classList.contains('ui-collapsed'));
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(120);
    const vRestoredKey = await page.evaluate(() => document.body.classList.contains('ui-collapsed'));

    assertCheck(
      'key_v_ui_toggle_and_restore',
      vHidden.uiCollapsed &&
        vHidden.hudVis === 'hidden' &&
        vHidden.restoreDisplay === 'block' &&
        vHidden.restoreText === 'Show UI (V)' &&
        vAfterRepeat === true &&
        vRestoredBtn === false &&
        vHidAgain === true &&
        vRestoredKey === false &&
        vWhileLocked.uiCollapsed &&
        vWhileLocked.restoreDisplayed === 'none' &&
        vWhileLocked.hintVis === 'hidden' &&
        vRestoredLocked.uiCollapsed === false,
      { vHidden, vAfterRepeat, vRestoredBtn, vHidAgain, vRestoredKey, vWhileLocked, vRestoredLocked }
    );

    // 1.6 G key Lighting Toggle (reuses existing btn-quality / post.setQuality + visual pixel diff!)
    await page.evaluate(() => window.__silverPalace.setView('hero_pavilion'));
    await page.waitForTimeout(260);
    const lightBefore = await page.evaluate(() => window.__silverPalace.getUiState());
    const bufUltra = await page.screenshot({ path: path.join(OUT_DIR, 'desktop_lighting_ultra.png') });
    report.screenshots.desktop_lighting_ultra = path.join(OUT_DIR, 'desktop_lighting_ultra.png');
    await recorder.capture(12, 30);

    await page.keyboard.press('KeyG');
    await page.waitForTimeout(260);
    const lightStandard = await page.evaluate(() => window.__silverPalace.getUiState());
    const bufStd = await page.screenshot({ path: path.join(OUT_DIR, 'desktop_lighting_standard.png') });
    report.screenshots.desktop_lighting_standard = path.join(OUT_DIR, 'desktop_lighting_standard.png');
    await recorder.capture(14, 30);

    // Repeat KeyG MUST NOT strobe!
    await page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', repeat: true, bubbles: true }));
    });
    await page.waitForTimeout(60);
    const lightAfterRepeat = await page.evaluate(() => window.__silverPalace.getUiState().ultraQuality);

    await page.keyboard.press('KeyG');
    await page.waitForTimeout(220);
    const lightRestored = await page.evaluate(() => window.__silverPalace.getUiState());
    await recorder.capture(12, 30);

    const lightingMad = await computeCanvasMeanAbsDiff(page, bufUltra, bufStd);
    assertCheck(
      'key_g_reuses_lighting_toggle',
      lightBefore.ultraQuality === true &&
        lightBefore.gtaoEnabled === true &&
        lightBefore.bloomEnabled === true &&
        lightBefore.qualityButtonText === 'Lighting: Ultra' &&
        lightStandard.ultraQuality === false &&
        lightStandard.gtaoEnabled === false &&
        lightStandard.bloomEnabled === false &&
        lightStandard.taaEnabled === false &&
        lightStandard.qualityButtonText === 'Lighting: Standard' &&
        lightAfterRepeat === false &&
        lightRestored.ultraQuality === true &&
        lightRestored.qualityButtonText === 'Lighting: Ultra' &&
        lightingMad > 0.25,
      {
        before: lightBefore.qualityButtonText,
        standard: lightStandard.qualityButtonText,
        restored: lightRestored.qualityButtonText,
        gtaoOff: !lightStandard.gtaoEnabled,
        bloomOff: !lightStandard.bloomEnabled,
        lightingPixelMad: lightingMad
      }
    );

    // 1.7 Double-tap / Long-press / Single-tap / Triple-tap Space + Ascend & Shift Glide
    await page.evaluate(() => window.__silverPalace.setView('arcade'));
    await page.waitForTimeout(200);

    // (a) Single-tap Space in Walk -> stays Walk, no scroll
    await page.keyboard.down('Space');
    await page.waitForTimeout(70);
    await page.keyboard.up('Space');
    await page.waitForTimeout(380);
    const spSingleWalk = await page.evaluate(() => ({
      fly: window.__silverPalace.getControlState().flyMode,
      scrollY: window.scrollY
    }));

    // (b) Long-press Space in Walk (500ms + repeats) + quick follow-up tap (120ms) -> MUST stay Walk!
    await page.keyboard.down('Space');
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      for (let i = 0; i < 4; i++) {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', repeat: true, bubbles: true }));
      }
    });
    await page.waitForTimeout(280);
    await page.keyboard.up('Space');
    await page.waitForTimeout(120);
    await page.keyboard.down('Space');
    await page.waitForTimeout(70);
    await page.keyboard.up('Space');
    await page.waitForTimeout(380);
    const spLongWalk = await page.evaluate(() => window.__silverPalace.getControlState().flyMode);

    // (c) Double-tap Space in Walk -> enters Flight! Hold tap 2 for 260ms -> MUST NOT ascend during tap-2 hold!
    const yBeforeDoubleWalk = await page.evaluate(() => window.__silverPalace.getPosition()[1]);
    await page.keyboard.down('Space');
    await page.waitForTimeout(65);
    await page.keyboard.up('Space');
    await page.waitForTimeout(110);
    await page.keyboard.down('Space');
    await page.waitForTimeout(260);
    const afterDoubleTap2Hold = await page.evaluate(() => ({
      fly: window.__silverPalace.getControlState().flyMode,
      ascendBlocked: window.__silverPalace.getControlState().spaceAscendBlocked,
      y: window.__silverPalace.getPosition()[1]
    }));
    await page.keyboard.up('Space');
    await page.waitForTimeout(100);
    await recorder.capture(10, 28);

    // (d) Single-tap Space in Flight (70ms) -> stays in Flight & no unwanted upward hop!
    const yBeforeSingleFly = await page.evaluate(() => window.__silverPalace.getPosition()[1]);
    await page.keyboard.down('Space');
    await page.waitForTimeout(70);
    await page.keyboard.up('Space');
    await page.waitForTimeout(380);
    const afterSingleFly = await page.evaluate(() => ({
      fly: window.__silverPalace.getControlState().flyMode,
      y: window.__silverPalace.getPosition()[1]
    }));

    // (e) Long-press Space in Flight (550ms) -> ascends smoothly AND stays in Flight; quick tap 120ms later MUST NOT exit flight!
    const yBeforeAscend = await page.evaluate(() => window.__silverPalace.getPosition()[1]);
    await page.keyboard.down('Space');
    for (let i = 0; i < 16; i++) {
      await page.waitForTimeout(35);
      await recorder.capture(1, 0);
    }
    await page.keyboard.up('Space');
    const yAfterAscend = await page.evaluate(() => window.__silverPalace.getPosition()[1]);
    await page.waitForTimeout(120);
    await page.keyboard.down('Space');
    await page.waitForTimeout(65);
    await page.keyboard.up('Space');
    await page.waitForTimeout(380);
    const flyAfterLongAscendFollowup = await page.evaluate(() => window.__silverPalace.getControlState().flyMode);

    // (f) Double-tap Space in Flight -> lands back to Walk!
    await page.keyboard.down('Space');
    await page.waitForTimeout(65);
    await page.keyboard.up('Space');
    await page.waitForTimeout(110);
    await page.keyboard.down('Space');
    await page.waitForTimeout(65);
    await page.keyboard.up('Space');
    await page.waitForTimeout(160);
    const afterDoubleLand = await page.evaluate(() => window.__silverPalace.getControlState().flyMode);
    await recorder.capture(12, 28);

    // (g) Triple-tap Space from Walk -> toggles ONCE to Flight (does NOT bounce back to Walk!)
    for (let t = 0; t < 3; t++) {
      await page.keyboard.down('Space');
      await page.waitForTimeout(55);
      await page.keyboard.up('Space');
      if (t < 2) await page.waitForTimeout(95);
    }
    await page.waitForTimeout(120);
    const afterTripleTap = await page.evaluate(() => window.__silverPalace.getControlState().flyMode);
    // Return to Walk mode via F button check
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(100);

    // (h) Shift Glide FOV boost preserved
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 14; i++) {
      await page.waitForTimeout(30);
      await recorder.capture(1, 0);
    }
    const shiftGlide = await page.evaluate(() => window.__silverPalace.getMotionState());
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    await page.waitForTimeout(120);

    assertCheck(
      'space_double_single_long_triple_and_ascend',
      spSingleWalk.fly === false &&
        spSingleWalk.scrollY === 0 &&
        spLongWalk === false &&
        afterDoubleTap2Hold.fly === true &&
        afterDoubleTap2Hold.ascendBlocked === true &&
        Math.abs(afterDoubleTap2Hold.y - yBeforeDoubleWalk) < 0.08 &&
        afterSingleFly.fly === true &&
        Math.abs(afterSingleFly.y - yBeforeSingleFly) < 0.08 &&
        yAfterAscend - yBeforeAscend > 2.5 &&
        flyAfterLongAscendFollowup === true &&
        afterDoubleLand === false &&
        afterTripleTap === true &&
        shiftGlide.currentFov > 51.0 &&
        shiftGlide.actualSpeed > 12.0,
      {
        spSingleWalk,
        spLongWalk,
        doubleWalkEnter: { fly: afterDoubleTap2Hold.fly, deltaY: +(afterDoubleTap2Hold.y - yBeforeDoubleWalk).toFixed(3), blocked: afterDoubleTap2Hold.ascendBlocked },
        singleFly: { fly: afterSingleFly.fly, deltaY: +(afterSingleFly.y - yBeforeSingleFly).toFixed(3) },
        longAscendDeltaY: +(yAfterAscend - yBeforeAscend).toFixed(2),
        flyAfterLongAscendFollowup,
        afterDoubleLand,
        afterTripleTap,
        shiftFov: shiftGlide.currentFov,
        shiftSpeed: shiftGlide.actualSpeed
      }
    );

    // 1.8 Text Input, Modifier Combos, and Focused Button Space Guards
    const guardResult = await page.evaluate(() => {
      const sp = window.__silverPalace;
      const before = sp.getUiState();
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.style.position = 'fixed';
      inp.style.left = '10px';
      inp.style.top = '10px';
      inp.style.zIndex = '999';
      document.body.appendChild(inp);
      inp.focus();

      const fireKey = (target, type, opts) => {
        target.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, ...opts }));
      };

      // Typing V, G, F, double-Space inside <input>
      fireKey(inp, 'keydown', { code: 'KeyV', key: 'v' });
      fireKey(inp, 'keydown', { code: 'KeyG', key: 'g' });
      fireKey(inp, 'keydown', { code: 'KeyF', key: 'f' });
      fireKey(inp, 'keydown', { code: 'Space', key: ' ' });
      fireKey(inp, 'keyup', { code: 'Space', key: ' ' });
      fireKey(inp, 'keydown', { code: 'Space', key: ' ' });
      fireKey(inp, 'keyup', { code: 'Space', key: ' ' });
      const afterInput = sp.getUiState();

      // ContentEditable guard
      const ce = document.createElement('div');
      ce.contentEditable = 'true';
      document.body.appendChild(ce);
      ce.focus();
      fireKey(ce, 'keydown', { code: 'KeyV', key: 'v' });
      fireKey(ce, 'keydown', { code: 'KeyG', key: 'g' });
      const afterCe = sp.getUiState();

      inp.remove();
      ce.remove();

      // Modifier combos on window: Ctrl+V, Ctrl+G, Alt+V, Meta+G, Shift+V, Shift+G, Ctrl+Space x2
      fireKey(window, 'keydown', { code: 'KeyV', key: 'v', ctrlKey: true });
      fireKey(window, 'keydown', { code: 'KeyG', key: 'g', ctrlKey: true });
      fireKey(window, 'keydown', { code: 'KeyV', key: 'v', altKey: true });
      fireKey(window, 'keydown', { code: 'KeyG', key: 'g', metaKey: true });
      fireKey(window, 'keydown', { code: 'KeyV', key: 'V', shiftKey: true });
      fireKey(window, 'keydown', { code: 'KeyG', key: 'G', shiftKey: true });
      fireKey(window, 'keydown', { code: 'Space', key: ' ', ctrlKey: true });
      fireKey(window, 'keyup', { code: 'Space', key: ' ', ctrlKey: true });
      fireKey(window, 'keydown', { code: 'Space', key: ' ', ctrlKey: true });
      fireKey(window, 'keyup', { code: 'Space', key: ' ', ctrlKey: true });
      const afterCombos = sp.getUiState();

      return {
        unchangedInput:
          before.uiCollapsed === afterInput.uiCollapsed &&
          before.ultraQuality === afterInput.ultraQuality &&
          before.flyMode === afterInput.flyMode,
        unchangedCe:
          before.uiCollapsed === afterCe.uiCollapsed &&
          before.ultraQuality === afterCe.ultraQuality,
        unchangedCombos:
          before.uiCollapsed === afterCombos.uiCollapsed &&
          before.ultraQuality === afterCombos.ultraQuality &&
          before.flyMode === afterCombos.flyMode
      };
    });

    // Focused button + single Space must NOT re-click the button
    await page.focus('#btn-mode');
    const flyBeforeFocusedSpace = await page.evaluate(() => window.__silverPalace.getUiState().flyMode);
    await page.keyboard.press('Space');
    await page.waitForTimeout(120);
    const flyAfterFocusedSpace = await page.evaluate(() => window.__silverPalace.getUiState().flyMode);

    assertCheck(
      'input_combo_and_focused_button_guards',
      guardResult.unchangedInput &&
        guardResult.unchangedCe &&
        guardResult.unchangedCombos &&
        flyBeforeFocusedSpace === flyAfterFocusedSpace,
      { ...guardResult, flyBeforeFocusedSpace, flyAfterFocusedSpace }
    );

    // 1.9 Narrow Desktop Layout Check (1024x768)
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(200);
    const narrowAudit = await auditLayoutAndLanguage(page);
    const narrowOverlap =
      rectsOverlap(narrowAudit.rects.topLeft, narrowAudit.rects.topRight) ||
      rectsOverlap(narrowAudit.rects.topLeft, narrowAudit.rects.lockHint) ||
      rectsOverlap(narrowAudit.rects.topRight, narrowAudit.rects.lockHint);
    const pNarrow = path.join(OUT_DIR, 'desktop_narrow_1024.png');
    await page.screenshot({ path: pNarrow });
    report.screenshots.desktop_narrow_1024 = pNarrow;
    assertCheck(
      'desktop_narrow_1024_no_overlap',
      narrowAudit.overflows.length === 0 && !narrowOverlap,
      { overflows: narrowAudit.overflows, narrowOverlap, rects: narrowAudit.rects }
    );

    report.video = await recorder.finish();
    console.log('VIDEO RECORDED:', JSON.stringify(report.video));
    await ctx.close();

    // =========================================================================
    // PART 2: MOBILE PORTRAIT TOUCH SIMULATION (390x844, hasTouch: true)
    // =========================================================================
    const mCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2
    });
    const mPage = await mCtx.newPage();
    mPage.on('console', (m) => {
      if (m.type() === 'error') report.consoleErrors.push(`[mobile] ${m.text()}`);
    });
    mPage.on('pageerror', (e) => report.pageErrors.push(`[mobile] ${String(e)}`));

    await mPage.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await waitReady(mPage);

    const mInitAudit = await auditLayoutAndLanguage(mPage);
    const mTopOverlap = rectsOverlap(mInitAudit.rects.topLeft, mInitAudit.rects.topRight);
    const pMobInit = path.join(OUT_DIR, 'mobile_initial.png');
    await mPage.screenshot({ path: pMobInit });
    report.screenshots.mobile_initial = pMobInit;

    // Test Mobile Places Drawer above joystick (no overlap with joystick or top bar!)
    await mPage.tap('#btn-views-toggle');
    await mPage.waitForTimeout(200);
    const mPlacesAudit = await auditLayoutAndLanguage(mPage);
    const mPlacesJoyOverlap = rectsOverlap(mPlacesAudit.rects.placesPanel, mPlacesAudit.rects.joystick);
    const pMobPlaces = path.join(OUT_DIR, 'mobile_places.png');
    await mPage.screenshot({ path: pMobPlaces });
    report.screenshots.mobile_places = pMobPlaces;

    // Tap a landmark inside Places drawer
    await mPage.tap('#view-strip .view-btn[data-preset="dragon_caisson"]');
    await mPage.waitForTimeout(220);
    const mAfterPlace = await mPage.evaluate(() => window.__silverPalace.getUiState());
    await mPage.evaluate(() => window.__silverPalace.setView('arcade'));
    await mPage.waitForTimeout(160);

    // Test Mobile Menu Popover & Lighting button
    await mPage.tap('#btn-menu-toggle');
    await mPage.waitForTimeout(200);
    const mMenuAudit = await auditLayoutAndLanguage(mPage);
    const pMobMenu = path.join(OUT_DIR, 'mobile_menu.png');
    await mPage.screenshot({ path: pMobMenu });
    report.screenshots.mobile_menu = pMobMenu;

    await mPage.tap('#btn-quality');
    await mPage.waitForTimeout(150);
    const mQualStd = await mPage.evaluate(() => window.__silverPalace.getUiState().ultraQuality);
    await mPage.tap('#btn-quality');
    await mPage.waitForTimeout(150);
    const mQualUltra = await mPage.evaluate(() => window.__silverPalace.getUiState().ultraQuality);

    // Mobile Help Modal
    await mPage.tap('#btn-help');
    await mPage.waitForTimeout(200);
    const mHelpAudit = await auditLayoutAndLanguage(mPage);
    const pMobHelp = path.join(OUT_DIR, 'mobile_help.png');
    await mPage.screenshot({ path: pMobHelp });
    report.screenshots.mobile_help = pMobHelp;
    await mPage.tap('#btn-help-close');
    await mPage.waitForTimeout(150);

    // Real Dual-Touch Simulation: Finger 1 pushes joystick UP while Finger 2 drags outside joystick to rotate camera!
    const mTouchResult = await mPage.evaluate(async () => {
      const sp = window.__silverPalace;
      const canvas = document.getElementById('scene-canvas');
      const joy = document.getElementById('mobile-joystick');
      const r = joy.getBoundingClientRect();
      const jx = r.left + r.width * 0.5;
      const jy = r.top + r.height * 0.5;

      const makeTouch = (id, target, x, y) => new Touch({ identifier: id, target, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y });
      const beforePos = sp.getPosition();
      const beforeCtrl = sp.getControlState();

      // Finger 1 starts on joystick, Finger 2 starts in upper-mid canvas
      const t1Start = makeTouch(1, joy, jx, jy);
      const t2Start = makeTouch(2, canvas, 200, 320);
      window.dispatchEvent(new TouchEvent('touchstart', { touches: [t1Start], targetTouches: [t1Start], changedTouches: [t1Start], bubbles: true, cancelable: true }));
      window.dispatchEvent(new TouchEvent('touchstart', { touches: [t1Start, t2Start], targetTouches: [t2Start], changedTouches: [t2Start], bubbles: true, cancelable: true }));

      let peakJoyY = 0;
      for (let i = 1; i <= 16; i++) {
        const t1Move = makeTouch(1, joy, jx, jy - Math.min(44, i * 6));
        const t2Move = makeTouch(2, canvas, 200 - i * 8, 320 - i * 3);
        window.dispatchEvent(new TouchEvent('touchmove', { touches: [t1Move, t2Move], targetTouches: [t1Move, t2Move], changedTouches: [t1Move, t2Move], bubbles: true, cancelable: true }));
        await new Promise((res) => setTimeout(res, 22));
        peakJoyY = Math.max(peakJoyY, sp.getControlState().joyY);
      }
      const midCtrl = sp.getControlState();
      const afterPos = sp.getPosition();

      const t1End = makeTouch(1, joy, jx, jy - 44);
      const t2End = makeTouch(2, canvas, 72, 272);
      window.dispatchEvent(new TouchEvent('touchend', { touches: [], targetTouches: [], changedTouches: [t1End, t2End], bubbles: true, cancelable: true }));
      await new Promise((res) => setTimeout(res, 60));
      const endCtrl = sp.getControlState();

      const movedDist = Math.hypot(afterPos[0] - beforePos[0], afterPos[2] - beforePos[2]);
      return {
        peakJoyY: +peakJoyY.toFixed(3),
        movedDist: +movedDist.toFixed(3),
        yawDelta: +(midCtrl.yaw - beforeCtrl.yaw).toFixed(4),
        pitchDelta: +(midCtrl.pitch - beforeCtrl.pitch).toFixed(4),
        dualActiveDuringMove: midCtrl.joyTouchActive && midCtrl.lookTouchActive,
        releasedCleanly: !endCtrl.joyTouchActive && !endCtrl.lookTouchActive && endCtrl.joyX === 0 && endCtrl.joyY === 0,
        pointerLocked: endCtrl.pointerLocked
      };
    });

    assertCheck(
      'mobile_portrait_layout_english_and_dual_touch',
      mInitAudit.cjkHits.length === 0 &&
        mInitAudit.overflows.length === 0 &&
        !mTopOverlap &&
        mPlacesAudit.cjkHits.length === 0 &&
        mPlacesAudit.overflows.length === 0 &&
        !mPlacesJoyOverlap &&
        !mAfterPlace.placesOpen &&
        mMenuAudit.cjkHits.length === 0 &&
        mMenuAudit.overflows.length === 0 &&
        mHelpAudit.cjkHits.length === 0 &&
        mHelpAudit.overflows.length === 0 &&
        mQualStd === false &&
        mQualUltra === true &&
        mTouchResult.peakJoyY > 0.7 &&
        mTouchResult.movedDist > 1.0 &&
        Math.abs(mTouchResult.yawDelta) > 0.25 &&
        Math.abs(mTouchResult.pitchDelta) > 0.08 &&
        mTouchResult.dualActiveDuringMove &&
        mTouchResult.releasedCleanly &&
        mTouchResult.pointerLocked === false,
      {
        mInitOverflows: mInitAudit.overflows,
        mTopOverlap,
        mPlacesJoyOverlap,
        mPlacesOverflows: mPlacesAudit.overflows,
        mMenuOverflows: mMenuAudit.overflows,
        mHelpOverflows: mHelpAudit.overflows,
        mQualStd,
        mQualUltra,
        mTouchResult
      }
    );

    await mCtx.close();
  } finally {
    await browser.close();
    server.close();
  }

  const allPassed = Object.values(report.checks).every((c) => c.pass) && report.consoleErrors.length === 0 && report.pageErrors.length === 0;
  report.allPassed = allPassed;
  const reportPath = path.join(OUT_DIR, 'report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\nSUMMARY: ${allPassed ? 'ALL CHECKS PASSED' : 'SOME CHECKS FAILED'} -> ${reportPath}`);
  if (!allPassed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
