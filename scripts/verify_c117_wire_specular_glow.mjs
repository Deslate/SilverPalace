import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, '_captures/c117_verify');
const FRAMES_113 = path.join(OUT_DIR, '_frames_c113');
const FRAMES_117 = path.join(OUT_DIR, '_frames_c117');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(FRAMES_113, { recursive: true });
fs.mkdirSync(FRAMES_117, { recursive: true });

const pwUrl = process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH).href : 'playwright';
const { chromium } = await import(pwUrl);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2'
};

function startStaticServer(baseDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/' || urlPath.endsWith('/')) urlPath += 'index.html';
      const fullPath = path.join(baseDir, decodeURIComponent(urlPath.replace(/^\/+/, '')));
      if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

const VIEWS = [
  { id: 'v1_avenue', pos: [-4, 6.3, 180], look: [0, 14, 15] },
  { id: 'v2_into_sun', pos: [-38, 18.5, 42], look: [38, 28, -26] },
  { id: 'v3_hero_pavilion', pos: [-13.2, 11.4, 34.8], look: [4.5, 16.5, 4.0] },
  { id: 'v4_eaves_closeup', pos: [-6.4, 12.1, 22.8], look: [2.0, 16.2, 5.5] },
  { id: 'v5_mirror_cloister', pos: [24.8, 14.2, -57.5], look: [12.0, 13.8, -68.5] },
  { id: 'v6_chasm_clouds', pos: [-12.5, 19.5, -88.0], look: [18.0, 15.0, -52.0] }
];

// 4-segment continuous 10s (240 frames @ 24fps, 60 frames/segment) real-webpage motion suite!
// Uses setPose ONLY on segment start, then stepBenchmarkFrame(0.016, { yawDelta, forwardDist }) so TAA history & live mirrors run continuously!
const MOTION_SEGMENTS = [
  { name: 'south_avenue', pos: [-4.0, 6.3, 180.0], look: [0.0, 14.0, 15.0], yawDelta: 0.0006, forwardDist: 0.55 },
  { name: 'wire_eaves_closeup', pos: [-7.2, 11.8, 24.0], look: [1.2, 15.8, 5.5], yawDelta: -0.0042, forwardDist: 0.085 },
  { name: 'mirror_cloister', pos: [25.6, 14.0, -55.0], look: [11.5, 13.8, -68.5], yawDelta: 0.0048, forwardDist: 0.14 },
  { name: 'chasm_clouds', pos: [-14.0, 19.5, -89.5], look: [17.0, 15.2, -52.0], yawDelta: -0.0028, forwardDist: 0.24 }
];

async function installGpuTimerInitScript(page) {
  await page.addInitScript(() => {
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    window.__gpuTimer = { supported: false, gl: null, ext: null, renderer: null };
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      const ctx = origGetContext.call(this, type, attrs);
      if (ctx && (type === 'webgl2' || type === 'experimental-webgl2') && !window.__gpuTimer.gl) {
        const ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
        const dbg = ctx.getExtension('WEBGL_debug_renderer_info');
        window.__gpuTimer.gl = ctx;
        window.__gpuTimer.ext = ext;
        window.__gpuTimer.supported = Boolean(ext);
        window.__gpuTimer.renderer = dbg ? ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER);
      }
      return ctx;
    };
  });
}

async function measureGpuBench(page, viewPose, frames = 50) {
  return await page.evaluate(async ({ pose, nFrames }) => {
    window.__silverPalace.setPose(pose.pos, pose.look, true);
    for (let i = 0; i < 12; i++) window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
    const gt = window.__gpuTimer;
    const gl = gt && gt.gl;
    const ext = gt && gt.ext;
    const cpuTimes = [];
    const queries = [];

    for (let i = 0; i < nFrames; i++) {
      let q = null;
      if (gl && ext) {
        q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      }
      const t0 = performance.now();
      window.__silverPalace.stepBenchmarkFrame(0.016, { yawDelta: 0.0022, forwardDist: 0.03 });
      const t1 = performance.now();
      if (gl && ext && q) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        queries.push(q);
      }
      cpuTimes.push(t1 - t0);
      await new Promise((r) => requestAnimationFrame(r));
    }

    const gpuTimes = [];
    if (gl && ext && queries.length) {
      gl.finish();
      const deadline = performance.now() + 2500;
      while (performance.now() < deadline) {
        let allReady = true;
        for (const q of queries) {
          if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
            allReady = false;
            break;
          }
        }
        if (allReady) break;
        await new Promise((r) => setTimeout(r, 10));
      }
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      for (const q of queries) {
        if (!disjoint && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
          const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
          if (typeof ns === 'number' && ns > 0) gpuTimes.push(ns / 1e6);
        }
        gl.deleteQuery(q);
      }
    }

    const stats = (arr) => {
      if (!arr.length) return null;
      const s = [...arr].sort((a, b) => a - b);
      const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
      const p50 = s[Math.floor(s.length * 0.5)];
      const p95 = s[Math.floor(s.length * 0.95)];
      return { meanMs: Number(mean.toFixed(3)), p50Ms: Number(p50.toFixed(3)), p95Ms: Number(p95.toFixed(3)), samples: arr.length };
    };
    return {
      gpuSupported: Boolean(gt && gt.supported),
      gpuRenderer: gt ? gt.renderer : null,
      cpu: stats(cpuTimes),
      gpu: stats(gpuTimes)
    };
  }, { pose: viewPose, nFrames: frames });
}

async function runDesktopSuite(browser, url, tag, framesDir, checkControls = false) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await installGpuTimerInitScript(page);
  const errors = [];
  const warnings = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
    if (m.type() === 'warning' && /WebGL|GL_INVALID|shader|THREE/i.test(m.text())) warnings.push(m.text());
  });

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace && window.__silverPalace.ready, null, { timeout: 60000 });

  let controlsCheck = null;
  if (checkControls) {
    const initialUi = await page.evaluate(() => window.__silverPalace.getUiState());
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(120);
    const afterG = await page.evaluate(() => window.__silverPalace.getUiState());
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(120);
    const afterV1 = await page.evaluate(() => window.__silverPalace.getUiState());
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(120);
    const afterV2 = await page.evaluate(() => window.__silverPalace.getUiState());
    await page.keyboard.press('Space');
    await page.waitForTimeout(90);
    await page.keyboard.press('Space');
    await page.waitForTimeout(150);
    const afterDblSpace = await page.evaluate(() => window.__silverPalace.getUiState());
    controlsCheck = {
      initialUltra: initialUi.ultraQuality && initialUi.gtaoEnabled && initialUi.taaEnabled && initialUi.bloomEnabled,
      gKeyInert: afterG.ultraQuality === initialUi.ultraQuality && afterG.gtaoEnabled === initialUi.gtaoEnabled && afterG.bloomEnabled === initialUi.bloomEnabled,
      vTogglesUi: afterV1.uiCollapsed === true && afterV2.uiCollapsed === false,
      doubleSpaceTogglesFly: afterDblSpace.flyMode !== initialUi.flyMode,
      initialUi
    };
  }

  await page.evaluate(() => {
    window.__silverPalace.setLoopPaused(true);
    window.__silverPalace.setUiVisible(false);
    const ov = document.getElementById('loading-overlay');
    if (ov) ov.remove();
  });

  const info = await page.evaluate(() => ({
    version: window.__silverPalace.version,
    fogUniforms: window.__silverPalace.getFogUniforms ? window.__silverPalace.getFogUniforms() : null,
    c117Tuning: window.__silverPalace.getC117Tuning ? window.__silverPalace.getC117Tuning() : null,
    postSizes: window.__silverPalace.getPostSizes(),
    shaderStats: window.__silverPalace.getShaderStats()
  }));

  // 1. Capture 6 static multi-scale views
  const shotsDir = path.join(OUT_DIR, `shots_${tag}`);
  fs.mkdirSync(shotsDir, { recursive: true });
  for (const v of VIEWS) {
    await page.evaluate(({ pos, look }) => {
      window.__silverPalace.setPose(pos, look, true);
      for (let i = 0; i < 8; i++) window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
    }, v);
    await page.screenshot({ path: path.join(shotsDir, `${v.id}.png`) });
  }

  // 2. Real hardware GPU benchmark across 4 representative angles (50 moving frames each)
  const gpuBench = {};
  for (const idx of [0, 2, 3, 4]) {
    const v = VIEWS[idx];
    gpuBench[v.id] = await measureGpuBench(page, v, 50);
  }

  // 3. Record 240 continuous frames (4 segments x 60 frames) with live TAA history & mirrors
  let frameNum = 0;
  for (const seg of MOTION_SEGMENTS) {
    await page.evaluate(({ pos, look }) => {
      window.__silverPalace.setPose(pos, look, true);
      for (let i = 0; i < 6; i++) window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
    }, seg);
    for (let k = 0; k < 60; k++) {
      await page.evaluate(({ yawDelta, forwardDist }) => {
        window.__silverPalace.stepBenchmarkFrame(0.016, { yawDelta, forwardDist });
      }, seg);
      await page.screenshot({ path: path.join(framesDir, `f_${String(frameNum).padStart(4, '0')}.png`) });
      frameNum++;
    }
  }

  await ctx.close();
  return { tag, info, controlsCheck, gpuBench, errors, warnings };
}

async function runMobileEmulatedSuite(browser, url, tag) {
  // NOTE: Desktop Chrome mobile emulation (390x844 DPR 2 ?mobile=1), NOT physical smartphone hardware!
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  const page = await ctx.newPage();
  await installGpuTimerInitScript(page);
  const errors = [];
  const warnings = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
    if (m.type() === 'warning' && /WebGL|GL_INVALID|shader|THREE/i.test(m.text())) warnings.push(m.text());
  });

  await page.goto(`${url}?mobile=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace && window.__silverPalace.ready, null, { timeout: 60000 });

  const uiState = await page.evaluate(() => {
    const ov = document.getElementById('loading-overlay');
    if (ov) ov.remove();
    window.__silverPalace.setLoopPaused(true);
    return {
      ui: window.__silverPalace.getUiState(),
      postSizes: window.__silverPalace.getPostSizes()
    };
  });

  const shotsDir = path.join(OUT_DIR, `mobile_emulated_${tag}`);
  fs.mkdirSync(shotsDir, { recursive: true });
  // Capture UI-visible default portrait mobile view + clean eaves/avenue views
  await page.evaluate(() => {
    window.__silverPalace.setPose([-4, 6.3, 180], [0, 14, 15], true);
    for (let i = 0; i < 8; i++) window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
  });
  await page.screenshot({ path: path.join(shotsDir, 'mobile_v1_ui.png') });

  await page.evaluate(() => {
    window.__silverPalace.setUiVisible(false);
    window.__silverPalace.setPose([-6.4, 12.1, 22.8], [2.0, 16.2, 5.5], true);
    for (let i = 0; i < 8; i++) window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
  });
  await page.screenshot({ path: path.join(shotsDir, 'mobile_v4_eaves.png') });

  const gpuBench = await measureGpuBench(page, VIEWS[0], 40);
  await ctx.close();
  return {
    tag,
    emulationDisclaimer: 'Desktop Chrome mobile emulation (390x844 DPR 2 ?mobile=1 on RTX 4090) — NOT physical smartphone hardware',
    uiState,
    gpuBench,
    errors,
    warnings
  };
}

const srv113 = await startStaticServer(path.join(ROOT, '_baselines/c113_dist'));
const srv117 = await startStaticServer(path.join(ROOT, 'dist'));

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
});

try {
  const desktop113 = await runDesktopSuite(browser, `http://127.0.0.1:${srv113.port}/`, 'c113', FRAMES_113, false);
  const desktop117 = await runDesktopSuite(browser, `http://127.0.0.1:${srv117.port}/`, 'c117', FRAMES_117, true);
  const mobile113 = await runMobileEmulatedSuite(browser, `http://127.0.0.1:${srv113.port}/`, 'c113');
  const mobile117 = await runMobileEmulatedSuite(browser, `http://127.0.0.1:${srv117.port}/`, 'c117');

  // Encode standalone c117 10s walkthrough MP4 + side-by-side c113 (Left) vs c117 (Right) comparison MP4
  const mp4Solo = path.join(OUT_DIR, 'c117_walkthrough_10s.mp4');
  const mp4Split = path.join(OUT_DIR, 'c113_vs_c117_walkthrough_10s.mp4');

  execFileSync('ffmpeg', [
    '-y', '-framerate', '24',
    '-i', path.join(FRAMES_117, 'f_%04d.png'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart',
    mp4Solo
  ], { stdio: 'inherit' });

  execFileSync('ffmpeg', [
    '-y',
    '-framerate', '24', '-i', path.join(FRAMES_113, 'f_%04d.png'),
    '-framerate', '24', '-i', path.join(FRAMES_117, 'f_%04d.png'),
    '-filter_complex',
    '[0:v]scale=640:360,drawbox=x=0:y=0:w=640:h=26:color=black@0.65:t=fill,drawtext=text=\'c113 Online Baseline\':x=10:y=6:fontsize=15:fontcolor=white[l];[1:v]scale=640:360,drawbox=x=0:y=0:w=640:h=26:color=black@0.65:t=fill,drawtext=text=\'c117 Silver-Wire Highlights & Tight Halo\':x=10:y=6:fontsize=15:fontcolor=white[r];[l][r]hstack=inputs=2',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart',
    mp4Split
  ], { stdio: 'inherit' });

  const report = {
    desktop113,
    desktop117,
    mobile113,
    mobile117,
    videos: {
      c117Solo: mp4Solo,
      c113vsC117Split: mp4Split
    }
  };
  fs.writeFileSync(path.join(OUT_DIR, 'verify_runtime_report.json'), JSON.stringify(report, null, 2));
  console.log('Verification capture + MP4 encoding completed cleanly.');
} finally {
  await browser.close();
  srv113.server.close();
  srv117.server.close();
}
