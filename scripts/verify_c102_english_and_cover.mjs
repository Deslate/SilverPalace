import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TARGET_DIR = path.resolve(ROOT, process.argv[2] || 'dist');
const RUN_LABEL = process.argv[3] || 'c102_verify';
const OUT_DIR = path.join(ROOT, '_captures', RUN_LABEL);
fs.mkdirSync(OUT_DIR, { recursive: true });

function serveStatic(rootDir) {
  const requests = [];
  const server = http.createServer((req, res) => {
    let urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/') urlPath = '/index.html';
    const filePath = path.join(rootDir, urlPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      requests.push({ url: urlPath, status: 404 });
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime =
      ext === '.html'
        ? 'text/html; charset=utf-8'
        : ext === '.js'
        ? 'application/javascript; charset=utf-8'
        : ext === '.css'
        ? 'text/css; charset=utf-8'
        : ext === '.webp'
        ? 'image/webp'
        : 'application/octet-stream';
    const stat = fs.statSync(filePath);
    requests.push({ url: urlPath, status: 200, mime, bytes: stat.size });
    res.writeHead(200, { 'Content-Type': mime, 'Content-Length': stat.size });
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}`, requests }));
  });
}

function rectsOverlap(a, b, pad = 1) {
  if (!a || !b || a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) return false;
  return !(a.right <= b.left + pad || a.left >= b.right - pad || a.bottom <= b.top + pad || a.top >= b.bottom - pad);
}

async function waitReady(page) {
  await page.waitForFunction(() => Boolean(window.__silverPalace && window.__silverPalace.ready), { timeout: 60000 });
  await page.waitForTimeout(900);
}

async function auditNoCjkAndBounds(page) {
  return page.evaluate(() => {
    const cjkRe = /[\u4e00-\u9fff]/;
    const cjkHits = [];
    const text = document.body.innerText || '';
    if (cjkRe.test(text)) cjkHits.push({ source: 'body.innerText', sample: text.match(/[\u4e00-\u9fff]+/g)?.slice(0, 5) });
    document.querySelectorAll('button, [title], [aria-label], img[alt]').forEach((el) => {
      for (const attr of ['title', 'aria-label', 'alt']) {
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
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      cjkHits,
      rects: {
        topLeft: getRect('.hud-top-left'),
        topRight: getRect('.hud-top-right'),
        lockHint: getRect('#pointer-lock-hint'),
        bottomBar: getRect('#hud-bottom .help-line'),
        joystick: getRect('#mobile-joystick')
      }
    };
  });
}

class VideoRecorder {
  constructor(cdp, outPath, fps = 20) {
    this.cdp = cdp;
    this.outPath = outPath;
    this.frames = 0;
    this.err = '';
    this.proc = spawn(
      'ffmpeg',
      [
        '-y', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-framerate', String(fps), '-i', '-',
        '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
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
      if (!this.proc.stdin.write(buf)) await new Promise((res) => this.proc.stdin.once('drain', res));
      this.frames++;
      if (gapMs > 0 && i < count - 1) await new Promise((r) => setTimeout(r, gapMs));
    }
  }
  async finish() {
    this.proc.stdin.end();
    await new Promise((resolve, reject) => {
      this.proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}: ${this.err.slice(-400)}`))));
    });
    const stat = fs.statSync(this.outPath);
    return { path: this.outPath, frames: this.frames, bytes: stat.size, mb: +(stat.size / (1024 * 1024)).toFixed(2) };
  }
}

async function main() {
  const { server, url, requests } = await serveStatic(TARGET_DIR);
  const report = {
    targetDir: TARGET_DIR,
    timestamp: new Date().toISOString(),
    consoleErrors: [],
    pageErrors: [],
    failedNetwork: [],
    checks: {},
    screenshots: {},
    video: null
  };
  const assertCheck = (name, pass, details = {}) => {
    report.checks[name] = { pass: Boolean(pass), ...details };
    console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}`, JSON.stringify(details));
  };

  // 1. Static English docs, MIT license, cover + 6 insperations WebP audit
  const cjkRe = /[\u4e00-\u9fff]/;
  const docFiles = ['README.md', 'LICENSES.md', 'insperations/README.md', 'index.html'];
  const docCjk = docFiles.filter((f) => cjkRe.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  const readmeMd = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const mdImgs = [...readmeMd.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1]);
  const mdMissing = mdImgs.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
  const distHtml = fs.readFileSync(path.join(TARGET_DIR, 'index.html'), 'utf8');
  const distWebps = [...distHtml.matchAll(/src="([^"]+\.webp)"/g)].map((m) => m[1]);
  const distMissing = distWebps.filter((p) => !fs.existsSync(path.join(TARGET_DIR, p.replace(/^\//, ''))));
  const distWebpTotalBytes = distWebps.reduce((acc, p) => {
    const fp = path.join(TARGET_DIR, p.replace(/^\//, ''));
    return acc + (fs.existsSync(fp) ? fs.statSync(fp).size : 0);
  }, 0);
  const probe404 = await fetch(`${url}/assets/nonexistent.webp`).then((r) => r.status);
  requests.length = 0;

  assertCheck(
    'english_docs_mit_cover_and_insperations_assets',
    docCjk.length === 0 &&
      mdImgs.length === 7 &&
      mdImgs[0] === 'assets/cover_silver_palace.webp' &&
      mdMissing.length === 0 &&
      readmeMd.includes('https://hqtime.huanqiu.com/article/4PXT9qisYwS') &&
      readmeMd.includes('Wansui Mountain Martial Arts City') &&
      distWebps.length === 7 &&
      distMissing.length === 0 &&
      fs.existsSync(path.join(ROOT, 'LICENSE')) &&
      JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).license === 'MIT' &&
      probe404 === 404,
    { docCjk, mdImgsCount: mdImgs.length, distWebpsCount: distWebps.length, distWebpTotalKB: +(distWebpTotalBytes / 1024).toFixed(1), probe404 }
  );

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: false,
    args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist', '--window-size=1320,900', '--window-position=40,40']
  });

  try {
    // =========================================================================
    // DESKTOP (1280x800 + 1024x768) + LIVE VIDEO RECORDING
    // =========================================================================
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => report.pageErrors.push(String(e)));
    page.on('response', (res) => { if (res.status() >= 400) report.failedNetwork.push({ url: res.url(), status: res.status() }); });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await waitReady(page);
    await page.bringToFront();

    const cdp = await ctx.newCDPSession(page);
    const recorder = new VideoRecorder(cdp, path.join(OUT_DIR, 'c102_english_demo.mp4'), 20);

    const deskInit = await auditNoCjkAndBounds(page);
    const deskTopOverlap =
      rectsOverlap(deskInit.rects.topLeft, deskInit.rects.topRight) ||
      rectsOverlap(deskInit.rects.topLeft, deskInit.rects.lockHint) ||
      rectsOverlap(deskInit.rects.topRight, deskInit.rects.lockHint);
    const pDeskInit = path.join(OUT_DIR, 'desktop_initial.png');
    await page.screenshot({ path: pDeskInit });
    report.screenshots.desktop_initial = pDeskInit;
    await recorder.capture(14, 28);

    // Open About modal -> verify In-Engine Cover + Story + 6 Inspirations + zero CJK
    await page.click('#btn-readme');
    await page.waitForFunction(
      () => {
        const imgs = [...document.querySelectorAll('#readme-panel img')];
        return imgs.length === 7 && imgs[0].complete && imgs[0].naturalWidth > 0;
      },
      { timeout: 10000 }
    );
    await page.waitForTimeout(220);
    const pDeskAboutTop = path.join(OUT_DIR, 'desktop_about_top.png');
    await page.screenshot({ path: pDeskAboutTop });
    report.screenshots.desktop_about_top = pDeskAboutTop;
    await recorder.capture(18, 28);

    await page.evaluate(() => {
      const card = document.querySelector('#readme-panel .readme-card');
      if (card) card.scrollTop = card.scrollHeight;
    });
    await page.waitForFunction(
      () => {
        const imgs = [...document.querySelectorAll('#readme-panel img')];
        return imgs.length === 7 && imgs.every((i) => i.complete && i.naturalWidth > 0);
      },
      { timeout: 10000 }
    );
    await page.waitForTimeout(220);
    const pDeskAboutGallery = path.join(OUT_DIR, 'desktop_about_gallery.png');
    await page.screenshot({ path: pDeskAboutGallery });
    report.screenshots.desktop_about_gallery = pDeskAboutGallery;
    await recorder.capture(16, 28);

    const deskAboutAudit = await page.evaluate(() => {
      const cjkRe = /[\u4e00-\u9fff]/;
      const card = document.querySelector('#readme-panel .readme-card');
      const r = card.getBoundingClientRect();
      const imgs = [...card.querySelectorAll('img')].map((i) => ({ ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth, h: i.naturalHeight }));
      const txt = card.innerText;
      const link = card.querySelector('a.readme-link');
      return {
        cjkPresent: cjkRe.test(txt),
        inViewport: r.left >= -1 && r.right <= window.innerWidth + 1 && r.top >= -1 && r.bottom <= window.innerHeight + 1,
        horizOverflow: card.scrollWidth > card.clientWidth + 2,
        hintHidden: parseFloat(getComputedStyle(document.getElementById('pointer-lock-hint')).opacity) < 0.05,
        hasInEngineCoverLabel: txt.includes('IN-ENGINE RENDER') || txt.includes('In-Engine Render'),
        hasStoryAndSharing: txt.includes('Wansui Mountain Martial Arts City') && txt.includes('vibe coding') && txt.includes('dream scenes'),
        hasAcknowledgmentAndLink:
          txt.includes('Acknowledgments') &&
          Boolean(link) &&
          link.href === 'https://hqtime.huanqiu.com/article/4PXT9qisYwS' &&
          link.target === '_blank' &&
          link.rel.includes('noopener') &&
          link.rel.includes('noreferrer'),
        hasImageDisclaimer: txt.includes('solely for visual inspiration display') && txt.includes('excluded from the project\'s MIT code license'),
        imgsOk: imgs.filter((i) => i.ok).length,
        coverSize: [imgs[0]?.w, imgs[0]?.h]
      };
    });

    await page.keyboard.press('Escape');
    await page.waitForTimeout(140);

    // Check Places & Menu & Help zero CJK + dynamic status transitions
    await page.click('#btn-views-toggle');
    await page.waitForTimeout(140);
    const placesCjk = (await auditNoCjkAndBounds(page)).cjkHits;
    await page.click('#btn-menu-toggle');
    await page.waitForTimeout(140);
    const menuCjk = (await auditNoCjkAndBounds(page)).cjkHits;
    await page.click('#btn-help');
    await page.waitForTimeout(140);
    const helpCjk = (await auditNoCjkAndBounds(page)).cjkHits;
    await page.click('#btn-help-close');
    await page.waitForTimeout(120);

    // Full Controls Regression + Live Video Demo: Pointer Lock -> Free Mouse Move -> Walk -> ESC -> Re-lock -> G -> V -> Double-Space Flight
    const beforeCtrl = await page.evaluate(() => window.__silverPalace.getControlState());
    await page.mouse.click(640, 420);
    await page.waitForFunction(() => Boolean(document.pointerLockElement), { timeout: 5000 });
    await page.waitForTimeout(100);
    await page.keyboard.down('KeyW');
    for (let i = 1; i <= 12; i++) {
      await page.mouse.move(640 + i * 13, 420 - i * 3);
      await page.waitForTimeout(22);
      await recorder.capture(1, 0);
    }
    const lockedMove = await page.evaluate(() => ({
      ctrl: window.__silverPalace.getControlState(),
      ui: window.__silverPalace.getUiState(),
      motion: window.__silverPalace.getMotionState(),
      mirror: window.__silverPalace.getMirrorTelemetry()
    }));
    await page.keyboard.up('KeyW');

    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.pointerLockElement, { timeout: 3000 });
    await page.waitForTimeout(120);
    const unlockedAfterEsc = await page.evaluate(() => !document.pointerLockElement && !window.__silverPalace.getUiState().pointerLocked);

    // G lighting toggle
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(180);
    const gStd = await page.evaluate(() => window.__silverPalace.getUiState());
    await recorder.capture(10, 28);
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(180);
    const gUltra = await page.evaluate(() => window.__silverPalace.getUiState());
    await recorder.capture(10, 28);

    // V UI toggle
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(160);
    const vHidden = await page.evaluate(() => ({
      collapsed: window.__silverPalace.getUiState().uiCollapsed,
      restoreText: document.getElementById('btn-hud-restore').textContent.trim()
    }));
    await recorder.capture(12, 28);
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(160);
    const vRestored = await page.evaluate(() => !window.__silverPalace.getUiState().uiCollapsed);

    // Double-Space flight -> hold Space ascend -> double-Space land
    await page.keyboard.down('Space'); await page.waitForTimeout(60); await page.keyboard.up('Space');
    await page.waitForTimeout(105);
    await page.keyboard.down('Space'); await page.waitForTimeout(60); await page.keyboard.up('Space');
    await page.waitForTimeout(100);
    const enteredFly = await page.evaluate(() => ({
      fly: window.__silverPalace.getControlState().flyMode,
      modeBtn: window.__silverPalace.getUiState().modeButtonText,
      y: window.__silverPalace.getPosition()[1]
    }));
    await page.keyboard.down('Space');
    for (let i = 0; i < 14; i++) {
      await page.waitForTimeout(32);
      await recorder.capture(1, 0);
    }
    await page.keyboard.up('Space');
    const yAfterAscend = await page.evaluate(() => window.__silverPalace.getPosition()[1]);
    await page.keyboard.down('Space'); await page.waitForTimeout(60); await page.keyboard.up('Space');
    await page.waitForTimeout(105);
    await page.keyboard.down('Space'); await page.waitForTimeout(60); await page.keyboard.up('Space');
    await page.waitForTimeout(140);
    const landed = await page.evaluate(() => !window.__silverPalace.getControlState().flyMode);
    await recorder.capture(10, 28);

    report.video = await recorder.finish();

    // Narrow desktop 1024x768 check
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(180);
    const narrow = await auditNoCjkAndBounds(page);
    const narrowOverlap =
      rectsOverlap(narrow.rects.topLeft, narrow.rects.topRight) ||
      rectsOverlap(narrow.rects.topLeft, narrow.rects.lockHint) ||
      rectsOverlap(narrow.rects.topRight, narrow.rects.lockHint);

    assertCheck(
      'desktop_english_ui_about_cover_and_full_controls',
      deskInit.cjkHits.length === 0 &&
        placesCjk.length === 0 &&
        menuCjk.length === 0 &&
        helpCjk.length === 0 &&
        !deskTopOverlap &&
        !narrowOverlap &&
        !deskAboutAudit.cjkPresent &&
        deskAboutAudit.inViewport &&
        !deskAboutAudit.horizOverflow &&
        deskAboutAudit.hintHidden &&
        deskAboutAudit.hasInEngineCoverLabel &&
        deskAboutAudit.hasStoryAndSharing &&
        deskAboutAudit.hasAcknowledgmentAndLink &&
        deskAboutAudit.hasImageDisclaimer &&
        deskAboutAudit.imgsOk === 7 &&
        lockedMove.ctrl.pointerLocked &&
        Math.abs(lockedMove.ctrl.yaw - beforeCtrl.yaw) > 0.15 &&
        Math.abs(lockedMove.motion.visRollDeg) < 1e-4 &&
        lockedMove.mirror.activePlanarGroups > 0 &&
        unlockedAfterEsc &&
        gStd.ultraQuality === false &&
        gStd.qualityButtonText === 'Lighting: Standard' &&
        gUltra.ultraQuality === true &&
        gUltra.qualityButtonText === 'Lighting: Ultra' &&
        vHidden.collapsed &&
        vHidden.restoreText === 'Show UI (V)' &&
        vRestored &&
        enteredFly.fly &&
        enteredFly.modeBtn === 'Fly: On' &&
        yAfterAscend - enteredFly.y > 2.5 &&
        landed,
      {
        deskTopOverlap,
        narrowOverlap,
        deskAboutAudit,
        lockedYawDelta: +(lockedMove.ctrl.yaw - beforeCtrl.yaw).toFixed(3),
        walkRollDeg: lockedMove.motion.visRollDeg,
        activeMirrors: lockedMove.mirror.activePlanarGroups,
        unlockedAfterEsc,
        gLabels: [gStd.qualityButtonText, gUltra.qualityButtonText],
        vHidden,
        ascendDeltaY: +(yAfterAscend - enteredFly.y).toFixed(2),
        landed,
        video: report.video
      }
    );

    await ctx.close();

    // =========================================================================
    // MOBILE PORTRAIT (390x844, hasTouch: true)
    // =========================================================================
    const mCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2
    });
    const mPage = await mCtx.newPage();
    mPage.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(`[mobile] ${m.text()}`); });
    mPage.on('pageerror', (e) => report.pageErrors.push(`[mobile] ${String(e)}`));
    mPage.on('response', (res) => { if (res.status() >= 400) report.failedNetwork.push({ url: res.url(), status: res.status(), mobile: true }); });

    await mPage.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await waitReady(mPage);

    const mInit = await auditNoCjkAndBounds(mPage);
    const mTopOverlap = rectsOverlap(mInit.rects.topLeft, mInit.rects.topRight);
    const pMobInit = path.join(OUT_DIR, 'mobile_initial.png');
    await mPage.screenshot({ path: pMobInit });
    report.screenshots.mobile_initial = pMobInit;

    await mPage.tap('#btn-readme');
    await mPage.waitForFunction(
      () => {
        const imgs = [...document.querySelectorAll('#readme-panel img')];
        return imgs.length === 7 && imgs[0].complete && imgs[0].naturalWidth > 0;
      },
      { timeout: 10000 }
    );
    await mPage.waitForTimeout(220);
    const pMobAboutTop = path.join(OUT_DIR, 'mobile_about_top.png');
    await mPage.screenshot({ path: pMobAboutTop });
    report.screenshots.mobile_about_top = pMobAboutTop;

    const yawBeforeMobModal = await mPage.evaluate(() => window.__silverPalace.getControlState().yaw);
    await mPage.evaluate(() => {
      const card = document.querySelector('#readme-panel .readme-card');
      if (card) card.scrollTop = card.scrollHeight;
    });
    await mPage.waitForFunction(
      () => {
        const imgs = [...document.querySelectorAll('#readme-panel img')];
        return imgs.length === 7 && imgs.every((i) => i.complete && i.naturalWidth > 0);
      },
      { timeout: 10000 }
    );
    await mPage.waitForTimeout(220);
    const pMobAboutGallery = path.join(OUT_DIR, 'mobile_about_gallery.png');
    await mPage.screenshot({ path: pMobAboutGallery });
    report.screenshots.mobile_about_gallery = pMobAboutGallery;

    const mAboutAudit = await mPage.evaluate(() => {
      const cjkRe = /[\u4e00-\u9fff]/;
      const card = document.querySelector('#readme-panel .readme-card');
      const r = card.getBoundingClientRect();
      const imgs = [...card.querySelectorAll('img')].map((i) => i.complete && i.naturalWidth > 0);
      return {
        cjkPresent: cjkRe.test(card.innerText),
        inViewport: r.left >= -1 && r.right <= window.innerWidth + 1 && r.top >= -1 && r.bottom <= window.innerHeight + 1,
        horizOverflow: card.scrollWidth > card.clientWidth + 2,
        imgsOk: imgs.filter(Boolean).length,
        yawNow: window.__silverPalace.getControlState().yaw
      };
    });

    await mPage.tap('#btn-readme-close');
    await mPage.waitForTimeout(140);

    // Dual-touch joystick + outside-ring look regression
    const mTouch = await mPage.evaluate(async () => {
      const sp = window.__silverPalace;
      const canvas = document.getElementById('scene-canvas');
      const joy = document.getElementById('mobile-joystick');
      const r = joy.getBoundingClientRect();
      const jx = r.left + r.width * 0.5;
      const jy = r.top + r.height * 0.5;
      const mk = (id, t, x, y) => new Touch({ identifier: id, target: t, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y });
      const p0 = sp.getPosition();
      const c0 = sp.getControlState();
      const t1 = mk(1, joy, jx, jy);
      const t2 = mk(2, canvas, 210, 320);
      window.dispatchEvent(new TouchEvent('touchstart', { touches: [t1], targetTouches: [t1], changedTouches: [t1], bubbles: true, cancelable: true }));
      window.dispatchEvent(new TouchEvent('touchstart', { touches: [t1, t2], targetTouches: [t2], changedTouches: [t2], bubbles: true, cancelable: true }));
      for (let i = 1; i <= 14; i++) {
        const m1 = mk(1, joy, jx, jy - Math.min(44, i * 6));
        const m2 = mk(2, canvas, 210 - i * 8, 320 - i * 3);
        window.dispatchEvent(new TouchEvent('touchmove', { touches: [m1, m2], targetTouches: [m1, m2], changedTouches: [m1, m2], bubbles: true, cancelable: true }));
        await new Promise((res) => setTimeout(res, 22));
      }
      const cm = sp.getControlState();
      const p1 = sp.getPosition();
      window.dispatchEvent(new TouchEvent('touchend', { touches: [], targetTouches: [], changedTouches: [mk(1, joy, jx, jy - 44), mk(2, canvas, 98, 278)], bubbles: true, cancelable: true }));
      return {
        movedDist: +Math.hypot(p1[0] - p0[0], p1[2] - p0[2]).toFixed(3),
        yawDelta: +(cm.yaw - c0.yaw).toFixed(4),
        dualActive: cm.joyTouchActive && cm.lookTouchActive,
        pointerLocked: cm.pointerLocked
      };
    });

    const webpServed = requests.filter((r) => r.url.endsWith('.webp'));
    const badServed = requests.filter((r) => r.status >= 400);

    assertCheck(
      'mobile_english_about_cover_dual_touch_and_network',
      mInit.cjkHits.length === 0 &&
        !mTopOverlap &&
        !mAboutAudit.cjkPresent &&
        mAboutAudit.inViewport &&
        !mAboutAudit.horizOverflow &&
        mAboutAudit.imgsOk === 7 &&
        Math.abs(mAboutAudit.yawNow - yawBeforeMobModal) < 1e-4 &&
        mTouch.movedDist > 1.0 &&
        Math.abs(mTouch.yawDelta) > 0.2 &&
        mTouch.dualActive &&
        !mTouch.pointerLocked &&
        badServed.length === 0 &&
        report.failedNetwork.length === 0 &&
        webpServed.length >= 14 &&
        webpServed.every((r) => r.status === 200 && r.mime === 'image/webp'),
      { mTopOverlap, mAboutAudit, mTouch, webpServedCount: webpServed.length, badServed }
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
