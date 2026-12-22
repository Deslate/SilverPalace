import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TARGET_DIR = path.resolve(ROOT, process.argv[2] || 'dist');
const OUT_DIR = path.join(ROOT, '_captures', 'c101_verify');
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
        : ext === '.png'
        ? 'image/png'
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

async function main() {
  const { server, url, requests } = await serveStatic(TARGET_DIR);
  const report = {
    targetDir: TARGET_DIR,
    timestamp: new Date().toISOString(),
    consoleErrors: [],
    pageErrors: [],
    failedNetwork: [],
    checks: {},
    screenshots: {}
  };
  const assertCheck = (name, pass, details = {}) => {
    report.checks[name] = { pass: Boolean(pass), ...details };
    console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}`, JSON.stringify(details));
  };

  // 1. Static repo README.md & dist/ asset path audit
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
  const hasLicense = fs.existsSync(path.join(ROOT, 'LICENSE'));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

  // Missing-resource 404 probe against static server
  const probe404 = await fetch(`${url}/insperations/does_not_exist.webp`).then((r) => r.status);
  // Clear probe from tracked runtime requests
  requests.length = 0;

  assertCheck(
    'repo_docs_license_and_dist_webp_paths',
    mdImgs.length === 6 &&
      mdMissing.length === 0 &&
      distWebps.length === 6 &&
      distMissing.length === 0 &&
      distWebpTotalBytes < 600 * 1024 &&
      hasLicense &&
      pkg.license === 'MIT' &&
      probe404 === 404,
    {
      mdImgsCount: mdImgs.length,
      mdMissing,
      distWebpsCount: distWebps.length,
      distMissing,
      distWebpTotalKB: +(distWebpTotalBytes / 1024).toFixed(1),
      hasLicense,
      pkgLicense: pkg.license,
      probe404
    }
  );

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: false,
    args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist', '--window-size=1320,900', '--window-position=40,40']
  });

  try {
    // =========================================================================
    // DESKTOP CHECKS (1280x800 + 1024x768)
    // =========================================================================
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => report.pageErrors.push(String(e)));
    page.on('response', (res) => { if (res.status() >= 400) report.failedNetwork.push({ url: res.url(), status: res.status() }); });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await waitReady(page);
    await page.bringToFront();

    // Check desktop top bar layout & English navigation preserved
    const deskNav = await page.evaluate(() => {
      const getRect = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { left: +r.left.toFixed(1), top: +r.top.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) };
      };
      const navButtons = [...document.querySelectorAll('.hud-top-right .hud-btn')].map((b) => b.textContent.trim());
      return {
        navButtons,
        topLeft: getRect('.hud-top-left'),
        topRight: getRect('.hud-top-right'),
        lockHint: getRect('#pointer-lock-hint'),
        vw: window.innerWidth
      };
    });
    const deskTopOverlap =
      rectsOverlap(deskNav.topLeft, deskNav.topRight) ||
      rectsOverlap(deskNav.topLeft, deskNav.lockHint) ||
      rectsOverlap(deskNav.topRight, deskNav.lockHint);
    const pDeskTop = path.join(OUT_DIR, 'desktop_top_with_about.png');
    await page.screenshot({ path: pDeskTop });
    report.screenshots.desktop_top_with_about = pDeskTop;

    // Open About (Chinese README) modal
    await page.click('#btn-readme');
    await page.waitForTimeout(260);
    const pDeskReadmeTop = path.join(OUT_DIR, 'desktop_readme_top.png');
    await page.screenshot({ path: pDeskReadmeTop });
    report.screenshots.desktop_readme_top = pDeskReadmeTop;

    // Scroll modal down to gallery & force-wait all 6 WebP images to decode
    await page.evaluate(() => {
      const card = document.querySelector('#readme-panel .readme-card');
      if (card) card.scrollTop = card.scrollHeight;
    });
    await page.waitForFunction(
      () => {
        const imgs = [...document.querySelectorAll('#readme-panel img')];
        return imgs.length === 6 && imgs.every((img) => img.complete && img.naturalWidth > 0);
      },
      { timeout: 10000 }
    );
    await page.waitForTimeout(200);
    const pDeskReadmeGallery = path.join(OUT_DIR, 'desktop_readme_gallery.png');
    await page.screenshot({ path: pDeskReadmeGallery });
    report.screenshots.desktop_readme_gallery = pDeskReadmeGallery;

    const deskReadmeAudit = await page.evaluate(() => {
      const panel = document.getElementById('readme-panel');
      const card = panel.querySelector('.readme-card');
      const r = card.getBoundingClientRect();
      const hintOpacity = parseFloat(getComputedStyle(document.getElementById('pointer-lock-hint')).opacity);
      const imgs = [...panel.querySelectorAll('img')].map((i) => ({
        alt: i.alt,
        src: i.getAttribute('src'),
        w: i.naturalWidth,
        h: i.naturalHeight,
        ok: i.complete && i.naturalWidth > 0
      }));
      const text = card.innerText;
      return {
        readmeOpen: window.__silverPalace.getUiState().readmeOpen,
        pointerLocked: window.__silverPalace.getUiState().pointerLocked,
        hintHidden: hintOpacity < 0.05,
        cardInViewport: r.left >= -1 && r.right <= window.innerWidth + 1 && r.top >= -1 && r.bottom <= window.innerHeight + 1,
        horizOverflow: card.scrollWidth > card.clientWidth + 2,
        hasOriginText: text.includes('逛景点') && text.includes('vibe coding') && text.includes('dream scene'),
        hasDisclaimer: text.includes('仅用于视觉灵感展示') && text.includes('不包含在项目代码的 MIT 许可范围内'),
        imgs
      };
    });

    // ESC closes README modal cleanly
    await page.keyboard.press('Escape');
    await page.waitForTimeout(140);
    const closedByEsc = await page.evaluate(() => !window.__silverPalace.getUiState().readmeOpen);

    // Quick c100 regression check: click canvas locks pointer -> free move -> ESC -> G -> V -> double-Space
    const beforeCtrl = await page.evaluate(() => window.__silverPalace.getControlState());
    await page.mouse.click(640, 420);
    await page.waitForFunction(() => Boolean(document.pointerLockElement), { timeout: 5000 });
    await page.waitForTimeout(100);
    for (let i = 1; i <= 6; i++) {
      await page.mouse.move(640 + i * 15, 420 - i * 4);
      await page.waitForTimeout(18);
    }
    const lockedMove = await page.evaluate(() => window.__silverPalace.getControlState());
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.pointerLockElement, { timeout: 3000 });
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(100);
    const gToggled = await page.evaluate(() => window.__silverPalace.getUiState().ultraQuality === false);
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(100);
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(80);
    const vToggled = await page.evaluate(() => window.__silverPalace.getUiState().uiCollapsed === true);
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(80);
    await page.keyboard.down('Space'); await page.waitForTimeout(60); await page.keyboard.up('Space');
    await page.waitForTimeout(100);
    await page.keyboard.down('Space'); await page.waitForTimeout(60); await page.keyboard.up('Space');
    await page.waitForTimeout(100);
    const doubleSpaceFly = await page.evaluate(() => window.__silverPalace.getControlState().flyMode === true);
    await page.keyboard.press('KeyF');

    // Narrow desktop 1024x768 check
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(180);
    const narrow = await page.evaluate(() => {
      const getRect = (sel) => {
        const el = document.querySelector(sel);
        const r = el.getBoundingClientRect();
        return { left: +r.left.toFixed(1), top: +r.top.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) };
      };
      return { topLeft: getRect('.hud-top-left'), topRight: getRect('.hud-top-right'), lockHint: getRect('#pointer-lock-hint') };
    });
    const narrowOverlap =
      rectsOverlap(narrow.topLeft, narrow.topRight) ||
      rectsOverlap(narrow.topLeft, narrow.lockHint) ||
      rectsOverlap(narrow.topRight, narrow.lockHint);
    const pNarrow = path.join(OUT_DIR, 'desktop_narrow_1024.png');
    await page.screenshot({ path: pNarrow });
    report.screenshots.desktop_narrow_1024 = pNarrow;

    assertCheck(
      'desktop_readme_images_layout_and_c100_regression',
      !deskTopOverlap &&
        !narrowOverlap &&
        JSON.stringify(deskNav.navButtons) === JSON.stringify(['Free Look', 'Fly', 'Places', 'Menu', 'About']) &&
        deskReadmeAudit.readmeOpen &&
        !deskReadmeAudit.pointerLocked &&
        deskReadmeAudit.hintHidden &&
        deskReadmeAudit.cardInViewport &&
        !deskReadmeAudit.horizOverflow &&
        deskReadmeAudit.hasOriginText &&
        deskReadmeAudit.hasDisclaimer &&
        deskReadmeAudit.imgs.length === 6 &&
        deskReadmeAudit.imgs.every((i) => i.ok) &&
        closedByEsc &&
        lockedMove.pointerLocked &&
        Math.abs(lockedMove.yaw - beforeCtrl.yaw) > 0.1 &&
        gToggled &&
        vToggled &&
        doubleSpaceFly,
      {
        navButtons: deskNav.navButtons,
        deskTopOverlap,
        narrowOverlap,
        imgsLoaded: deskReadmeAudit.imgs.filter((i) => i.ok).length,
        hasOriginText: deskReadmeAudit.hasOriginText,
        hasDisclaimer: deskReadmeAudit.hasDisclaimer,
        closedByEsc,
        c100Regression: { pointerLockYawDelta: +(lockedMove.yaw - beforeCtrl.yaw).toFixed(3), gToggled, vToggled, doubleSpaceFly }
      }
    );

    await ctx.close();

    // =========================================================================
    // MOBILE PORTRAIT CHECKS (390x844, hasTouch: true)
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

    const mobNav = await mPage.evaluate(() => {
      const getRect = (sel) => {
        const el = document.querySelector(sel);
        const r = el.getBoundingClientRect();
        return { left: +r.left.toFixed(1), top: +r.top.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) };
      };
      const visibleBtns = [...document.querySelectorAll('.hud-top-right .hud-btn')]
        .filter((b) => getComputedStyle(b).display !== 'none')
        .map((b) => b.textContent.trim());
      return {
        visibleBtns,
        topLeft: getRect('.hud-top-left'),
        topRight: getRect('.hud-top-right'),
        vw: window.innerWidth
      };
    });
    const mobTopOverlap = rectsOverlap(mobNav.topLeft, mobNav.topRight);
    const mobTopOverflow = mobNav.topRight.right > mobNav.vw + 1 || mobNav.topLeft.left < -1;
    const pMobTop = path.join(OUT_DIR, 'mobile_top_with_about.png');
    await mPage.screenshot({ path: pMobTop });
    report.screenshots.mobile_top_with_about = pMobTop;

    // Open About modal on mobile
    await mPage.tap('#btn-readme');
    await mPage.waitForTimeout(260);
    const pMobReadmeTop = path.join(OUT_DIR, 'mobile_readme_top.png');
    await mPage.screenshot({ path: pMobReadmeTop });
    report.screenshots.mobile_readme_top = pMobReadmeTop;

    // Scroll down to inspiration images & verify all 6 load with zero horizontal overflow and zero camera drift
    const yawBeforeMobModal = await mPage.evaluate(() => window.__silverPalace.getControlState().yaw);
    await mPage.evaluate(() => {
      const card = document.querySelector('#readme-panel .readme-card');
      if (card) card.scrollTop = card.scrollHeight;
    });
    await mPage.waitForFunction(
      () => {
        const imgs = [...document.querySelectorAll('#readme-panel img')];
        return imgs.length === 6 && imgs.every((img) => img.complete && img.naturalWidth > 0);
      },
      { timeout: 10000 }
    );
    await mPage.waitForTimeout(200);
    const pMobReadmeGallery = path.join(OUT_DIR, 'mobile_readme_gallery.png');
    await mPage.screenshot({ path: pMobReadmeGallery });
    report.screenshots.mobile_readme_gallery = pMobReadmeGallery;

    const mobReadmeAudit = await mPage.evaluate(() => {
      const panel = document.getElementById('readme-panel');
      const card = panel.querySelector('.readme-card');
      const r = card.getBoundingClientRect();
      const imgs = [...panel.querySelectorAll('img')].map((i) => ({ ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth, h: i.naturalHeight }));
      return {
        inViewport: r.left >= -1 && r.right <= window.innerWidth + 1 && r.top >= -1 && r.bottom <= window.innerHeight + 1,
        horizOverflow: card.scrollWidth > card.clientWidth + 2,
        imgsOk: imgs.filter((i) => i.ok).length,
        yawNow: window.__silverPalace.getControlState().yaw
      };
    });

    await mPage.tap('#btn-readme-close');
    await mPage.waitForTimeout(140);
    const mobClosed = await mPage.evaluate(() => !window.__silverPalace.getUiState().readmeOpen);

    assertCheck(
      'mobile_portrait_about_modal_and_webp_gallery',
      !mobTopOverlap &&
        !mobTopOverflow &&
        JSON.stringify(mobNav.visibleBtns) === JSON.stringify(['Fly', 'Places', 'Menu', 'About']) &&
        mobReadmeAudit.inViewport &&
        !mobReadmeAudit.horizOverflow &&
        mobReadmeAudit.imgsOk === 6 &&
        Math.abs(mobReadmeAudit.yawNow - yawBeforeMobModal) < 1e-4 &&
        mobClosed,
      {
        visibleBtns: mobNav.visibleBtns,
        topLeft: mobNav.topLeft,
        topRight: mobNav.topRight,
        mobTopOverlap,
        mobTopOverflow,
        mobReadmeAudit,
        mobClosed
      }
    );

    const webpServed = requests.filter((r) => r.url.endsWith('.webp'));
    const badServed = requests.filter((r) => r.status >= 400);
    assertCheck(
      'network_zero_404_and_webp_200_ok',
      badServed.length === 0 && report.failedNetwork.length === 0 && webpServed.length >= 6 && webpServed.every((r) => r.status === 200 && r.mime === 'image/webp'),
      { webpServedCount: webpServed.length, badServed, failedNetwork: report.failedNetwork }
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
