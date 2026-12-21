import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = path.resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TARGET_DIR = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, '_baselines', 'c92_dist');
const TAG = process.argv[3] || 'c92';
const OUT_DIR = path.join(ROOT, '_captures', `walk_popin_${TAG}`);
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

// Continuous real walking path crossing multiple district boundaries (south_arcade -> central_hub -> imperial_chasm -> west_wing)
// Records continuous video + frame-by-frame LOD/object visibility transitions & exact pop-in frame pairs!
const { server, url } = await serveStatic(TARGET_DIR);
const browser = await chromium.launch({
  executablePath: CHROME_PATH, headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-webgl']
});

const results = {};
try {
  for (const dev of [
    { id: 'mobile', viewport: { width: 390, height: 844 }, dpr: 2, query: '?ui=0&mobile=1', vidSize: { width: 390, height: 844 } },
    { id: 'retina', viewport: { width: 1440, height: 860 }, dpr: 2, query: '?ui=0', vidSize: { width: 1280, height: 764 } }
  ]) {
    const vidDir = path.join(OUT_DIR, `video_${dev.id}`);
    const frameDir = path.join(OUT_DIR, `frames_${dev.id}`);
    fs.mkdirSync(vidDir, { recursive: true });
    fs.mkdirSync(frameDir, { recursive: true });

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
      window.__silverPalace.setLoopPaused(true);
    });

    // Walk continuously North along the main axial avenue & bridges from z=160 -> z=-180 (crossing south_arcade -> central_hub -> imperial_chasm -> summit_north!)
    // At 1.4m/step (~140 steps = ~200m real walking distance), inspect visible groups & detect EVERY discrete LOD0/LOD1 or mirror pop-in!
    const framesLog = [];
    const popEvents = [];
    await page.evaluate(() => {
      const sp = window.__silverPalace;
      sp.setPose([0, 6.4, 155], [0, 12.0, 20], false);
      for (let i = 0; i < 6; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
    });

    let prevKeys = null;
    for (let step = 0; step < 120; step++) {
      // Smoothly walk North along axial path; gently follow terrace elevation via setPose along real walkable centerline
      const info = await page.evaluate((s) => {
        const sp = window.__silverPalace;
        // Real continuous walk along axial corridor z = 155 -> -195 (crossing 3 district boundaries!)
        const z = 155 - s * 2.9;
        // Approximate walkable deck y along axial centerline so camera stays naturally at eye height
        const y = z > 58 ? 6.4 : z > 32 ? 6.4 + ((58 - z) / 26) * 5.6 : z > -108 ? 14.05 : z > -188 ? 17.5 : 22.05;
        const lookZ = z - 85;
        const lookY = y + 3.8;
        sp.setPose([0, y, z], [0, lookY, lookZ], true);
        sp.stepBenchmarkFrame(0.033);
        const vis = sp.getVisibleBreakdown();
        const ri = sp.getRenderInfo();
        const mt = sp.getMirrorTelemetry();
        const activeLod0 = Object.keys(vis).filter((k) => k.startsWith('lod0_') || k.startsWith('detailShadow_')).sort();
        const activeLod1 = Object.keys(vis).filter((k) => k.startsWith('lod1_')).sort();
        return {
          step: s, z: +z.toFixed(1), y: +y.toFixed(1),
          calls: ri.calls, trisK: +(ri.triangles / 1000).toFixed(1),
          activeLod0, activeLod1,
          sheenAge: mt.sheenAge, r0Age: mt.rank0Age, fallbackWait: mt.fallbackWaitingCount
        };
      }, step);

      const curSig = info.activeLod0.join('|') + '||' + info.activeLod1.join('|');
      const changed = prevKeys !== null && curSig !== prevKeys;
      framesLog.push({ ...info, lodTransition: changed });
      if (changed) {
        popEvents.push({ step, z: info.z, y: info.y, prevSig: prevKeys, curSig, trisK: info.trisK });
      }
      prevKeys = curSig;
      // Save key frames around every transition + every 4th frame for visual pop-in audit
      if (changed || step % 4 === 0 || (popEvents.length > 0 && step - popEvents[popEvents.length - 1].step <= 2)) {
        await page.screenshot({ path: path.join(frameDir, `s_${String(step).padStart(3, '0')}_z${Math.round(info.z)}.png`) });
      }
      // Also capture the frame IMMEDIATELY BEFORE a transition by saving rolling buffer? Better: capture every step between z=110..-160!
    }

    // Re-capture exact (before, after) frame pairs for every detected LOD transition!
    for (const ev of popEvents) {
      for (const sIdx of [Math.max(0, ev.step - 1), ev.step]) {
        await page.evaluate((s) => {
          const sp = window.__silverPalace;
          const z = 155 - s * 2.9;
          const y = z > 58 ? 6.4 : z > 32 ? 6.4 + ((58 - z) / 26) * 5.6 : z > -108 ? 14.05 : z > -188 ? 17.5 : 22.05;
          sp.setPose([0, y, z], [0, y + 3.8, z - 85], true);
          for (let i = 0; i < 4; i++) sp.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
        }, sIdx);
        await page.screenshot({ path: path.join(frameDir, `pop_ev_s${String(ev.step).padStart(3, '0')}_${sIdx === ev.step ? 'AFTER' : 'BEFORE'}.png`) });
      }
    }

    const vidPath = await page.video().path();
    await ctx.close();
    const dstVid = path.join(OUT_DIR, `walk_popin_${TAG}_${dev.id}.webm`);
    fs.copyFileSync(vidPath, dstVid);
    results[dev.id] = { video: dstVid, popEvents, framesCount: framesLog.length, framesLog };
    console.log(`\n[${dev.id}] Saved walk pop-in video: ${dstVid} (${(fs.statSync(dstVid).size / 1024).toFixed(1)} KB)`);
    console.log(`[${dev.id}] Detected ${popEvents.length} abrupt district LOD/detailShadow transitions:`);
    for (const ev of popEvents) {
      console.log(`  step=${ev.step} z=${ev.z} y=${ev.y} tris=${ev.trisK}k | ${ev.prevSig}  --->  ${ev.curSig}`);
    }
  }
} finally {
  await browser.close();
  server.close();
}

fs.writeFileSync(path.join(OUT_DIR, 'popin_report.json'), JSON.stringify(results, null, 2));
console.log(`\nSaved pop-in report to ${path.join(OUT_DIR, 'popin_report.json')}`);
