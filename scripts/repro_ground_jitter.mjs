import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TARGET_DIR = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, '_baselines', 'c92_dist');
const TAG = process.argv[3] || 'c92';
const OUT_DIR = path.join(ROOT, '_captures', `ground_jitter_${TAG}`);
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

const { server, url } = await serveStatic(TARGET_DIR);
const browser = await chromium.launch({
  executablePath: CHROME_PATH, headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-webgl']
});

const allTelemetry = {};

try {
  // 1. Record real-time continuous walking + turning video on BOTH Desktop Retina & Mobile viewport
  for (const dev of [
    { id: 'retina', viewport: { width: 1440, height: 860 }, dpr: 2, query: '?ui=0', vidSize: { width: 1280, height: 764 } },
    { id: 'mobile', viewport: { width: 390, height: 844 }, dpr: 2, query: '?ui=0&mobile=1', vidSize: { width: 390, height: 844 } }
  ]) {
    const vidDir = path.join(OUT_DIR, `video_${dev.id}`);
    fs.mkdirSync(vidDir, { recursive: true });
    const ctx = await browser.newContext({
      viewport: dev.viewport,
      deviceScaleFactor: dev.dpr,
      recordVideo: { dir: vidDir, size: dev.vidSize }
    });
    const page = await ctx.newPage();
    await page.goto(`${url}/${dev.query}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => window.__silverPalace?.ready === true, { timeout: 90000 });
    await page.evaluate(() => {
      const ov = document.getElementById('loading-overlay');
      if (ov) { ov.style.transition = 'none'; ov.style.opacity = '0'; ov.style.display = 'none'; }
    });

    // Real continuous walk + smooth yaw sweep along South Wet Marble Avenue (arcade) + Courtyard Stone/Pool (west_garden)
    const videoLog = await page.evaluate(async () => {
      const sp = window.__silverPalace;
      sp.setLoopPaused(true);
      const log = [];
      // Segment 1: arcade wet avenue (60 frames walk + gentle yaw sway + strafe)
      sp.setView('arcade');
      for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
      for (let f = 0; f < 60; f++) {
        const yawD = f < 20 ? 0.0 : (f < 40 ? 0.0085 : -0.0085);
        sp.stepBenchmarkFrame(0.033, { forwardDist: 0.24, yawDelta: yawD });
        const mt = sp.getMirrorTelemetry();
        log.push({ seg: 'arcade', f, sheenAge: mt.sheenAge, sheenDirty: mt.sheenDirtyAge, r0Age: mt.rank0Age, r1Age: mt.rank1Age, passes: mt.renderedPassesThisFrame, hits: mt.homographyCacheHitsThisFrame });
        await new Promise((r) => setTimeout(r, 16));
      }
      // Segment 2: west_garden reflecting pool + stone courtyard (40 frames walk + turn)
      sp.setView('west_garden');
      for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
      for (let f = 0; f < 40; f++) {
        const yawD = f < 20 ? 0.009 : -0.009;
        sp.stepBenchmarkFrame(0.033, { forwardDist: 0.20, yawDelta: yawD });
        const mt = sp.getMirrorTelemetry();
        log.push({ seg: 'west_garden', f, sheenAge: mt.sheenAge, r0Age: mt.rank0Age, r1Age: mt.rank1Age, passes: mt.renderedPassesThisFrame });
        await new Promise((r) => setTimeout(r, 16));
      }
      return log;
    });
    const vidPath = await page.video().path();
    await ctx.close();
    const dstVid = path.join(OUT_DIR, `walk_turn_${TAG}_${dev.id}.webm`);
    fs.copyFileSync(vidPath, dstVid);
    allTelemetry[`video_${dev.id}`] = videoLog;
    console.log(`Saved video: ${dstVid} (${(fs.statSync(dstVid).size / 1024).toFixed(1)} KB)`);
  }

  // 2. Controlled Frame-by-Frame Factor Isolation Bursts (32 consecutive frames each!)
  //    Separates: (a) Default live throttled mirrors, (b) Unthrottled forceAllMirrors=true,
  //               (c) No shadows (shadows=false), (d) No planar mirrors (mirrors=false -> stone speculars only!)
  //               (e) Mobile viewport (?mobile=1 -> TAA OFF, samples=0, 512px sheen!)
  const CASES = [
    { id: 'retina_arcade_default', dev: 'retina', view: 'arcade', steps: 32, fwd: 0.22, yawFn: (f) => (f >= 12 && f < 24 ? 0.010 : f >= 24 ? -0.010 : 0.0), forceAll: false, debug: {} },
    { id: 'retina_arcade_forceAllMirrors', dev: 'retina', view: 'arcade', steps: 32, fwd: 0.22, yawFn: (f) => (f >= 12 && f < 24 ? 0.010 : f >= 24 ? -0.010 : 0.0), forceAll: true, debug: {} },
    { id: 'retina_arcade_noShadows', dev: 'retina', view: 'arcade', steps: 32, fwd: 0.22, yawFn: (f) => (f >= 12 && f < 24 ? 0.010 : f >= 24 ? -0.010 : 0.0), forceAll: false, debug: { shadows: false } },
    { id: 'retina_arcade_noMirrors', dev: 'retina', view: 'arcade', steps: 32, fwd: 0.22, yawFn: (f) => (f >= 12 && f < 24 ? 0.010 : f >= 24 ? -0.010 : 0.0), forceAll: false, debug: { mirrors: false } },
    { id: 'retina_arcade_turnOnly', dev: 'retina', view: 'arcade', steps: 28, fwd: 0.0, yawFn: () => 0.014, forceAll: false, debug: {} },
    { id: 'retina_arcade_turnOnly_forceAll', dev: 'retina', view: 'arcade', steps: 28, fwd: 0.0, yawFn: () => 0.014, forceAll: true, debug: {} },
    { id: 'retina_westgarden_default', dev: 'retina', view: 'west_garden', steps: 28, fwd: 0.20, yawFn: (f) => (f >= 14 ? 0.010 : 0.0), forceAll: false, debug: {} },
    { id: 'retina_westgarden_forceAll', dev: 'retina', view: 'west_garden', steps: 28, fwd: 0.20, yawFn: (f) => (f >= 14 ? 0.010 : 0.0), forceAll: true, debug: {} },
    { id: 'mobile_arcade_default', dev: 'mobile', view: 'arcade', steps: 32, fwd: 0.22, yawFn: (f) => (f >= 12 && f < 24 ? 0.010 : f >= 24 ? -0.010 : 0.0), forceAll: false, debug: {} },
    { id: 'mobile_arcade_forceAllMirrors', dev: 'mobile', view: 'arcade', steps: 32, fwd: 0.22, yawFn: (f) => (f >= 12 && f < 24 ? 0.010 : f >= 24 ? -0.010 : 0.0), forceAll: true, debug: {} }
  ];

  for (const devId of ['retina', 'mobile']) {
    const devCases = CASES.filter((c) => c.dev === devId);
    const vp = devId === 'retina' ? { width: 1440, height: 860 } : { width: 390, height: 844 };
    const query = devId === 'retina' ? '?ui=0' : '?ui=0&mobile=1';
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(`${url}/${query}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => window.__silverPalace?.ready === true, { timeout: 90000 });
    await page.evaluate(() => {
      const ov = document.getElementById('loading-overlay');
      if (ov) { ov.style.transition = 'none'; ov.style.opacity = '0'; ov.style.display = 'none'; }
      window.__silverPalace.setLoopPaused(true);
    });

    for (const c of devCases) {
      const dir = path.join(OUT_DIR, 'bursts', c.id);
      fs.mkdirSync(dir, { recursive: true });
      await page.evaluate(({ view, debug }) => {
        const sp = window.__silverPalace;
        sp.setDebugFlags({ shadows: true, mirrors: true, ...debug });
        sp.setView(view);
        for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
      }, { view: c.view, debug: c.debug });

      const framesTelemetry = [];
      for (let f = 0; f < c.steps; f++) {
        const yawD = c.yawFn(f);
        const mt = await page.evaluate(({ fwd, yawD, forceAll }) => {
          const sp = window.__silverPalace;
          sp.stepBenchmarkFrame(0.033, { forwardDist: fwd, yawDelta: yawD, forceAllMirrors: forceAll });
          const t = sp.getMirrorTelemetry();
          const st = sp.getControlState();
          return {
            pos: st.pos,
            yaw: +st.yaw.toFixed(4),
            sheenAge: t.sheenAge,
            sheenDirty: t.sheenDirtyAge,
            r0Age: t.rank0Age,
            r1Age: t.rank1Age,
            r0Dirty: t.rank0DirtyAge,
            passes: t.renderedPassesThisFrame,
            hits: t.homographyCacheHitsThisFrame
          };
        }, { fwd: c.fwd, yawD, forceAll: c.forceAll });
        framesTelemetry.push({ f, ...mt });
        await page.screenshot({ path: path.join(dir, `f_${String(f).padStart(2, '0')}.png`) });
      }
      allTelemetry[c.id] = framesTelemetry;
      const ages = framesTelemetry.map((x) => x.sheenAge).filter((x) => x !== null && x !== undefined);
      const r0Ages = framesTelemetry.map((x) => x.r0Age).filter((x) => x !== null && x !== undefined);
      console.log(`  [${c.id}] sheenAges=[${ages.slice(0, 16).join(',')}] max=${ages.length ? Math.max(...ages) : 'n/a'} | r0Ages=[${r0Ages.slice(0, 16).join(',')}]`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}

fs.writeFileSync(path.join(OUT_DIR, 'jitter_telemetry.json'), JSON.stringify(allTelemetry, null, 2));
console.log(`\nSaved telemetry to ${path.join(OUT_DIR, 'jitter_telemetry.json')}`);
