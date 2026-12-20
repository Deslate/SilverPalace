import { createServer } from 'http';
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'fs';
import { extname, join, resolve } from 'path';
import { execSync } from 'child_process';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const OUT_DIR = join(ROOT, '_captures', 'c73_mirror_audit');
mkdirSync(OUT_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json'
};

function startStaticServer(dir) {
  return new Promise((res) => {
    const srv = createServer((req, resp) => {
      const urlPath = (req.url || '/').split('?')[0];
      let fp = join(dir, urlPath === '/' ? 'index.html' : urlPath);
      if (!existsSync(fp) || statSync(fp).isDirectory()) fp = join(dir, 'index.html');
      resp.writeHead(200, { 'Content-Type': MIME[extname(fp)] || 'application/octet-stream' });
      resp.end(readFileSync(fp));
    });
    srv.listen(0, '127.0.0.1', () => res({ server: srv, port: srv.address().port }));
  });
}

function stats(arr) {
  if (!arr.length) return { n: 0, med: null, p95: null, max: null };
  const a = [...arr].sort((x, y) => x - y);
  return {
    n: a.length,
    med: a[Math.floor(a.length * 0.5)],
    p95: a[Math.min(a.length - 1, Math.floor(a.length * 0.95))],
    max: a[a.length - 1]
  };
}

async function auditHeap(label, dir, isMobile) {
  const { server, port } = await startStaticServer(dir);
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--js-flags=--expose-gc']
  });
  const ctx = await browser.newContext({
    viewport: isMobile ? { width: 390, height: 844 } : { width: 1440, height: 860 },
    deviceScaleFactor: 2
  });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await page.goto(`http://127.0.0.1:${port}/?ui=0${isMobile ? '&mobile=1' : ''}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace?.ready, { timeout: 60000 });
  await page.waitForTimeout(350);
  const beforeGC = await page.evaluate(() => ({
    usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1),
    totalMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(1),
    bootMs: window.__silverPalace.bootTimings.totalBootMs,
    envAndSkyMs: window.__silverPalace.bootTimings.envAndSkyMs
  }));
  await cdp.send('HeapProfiler.collectGarbage');
  await page.waitForTimeout(150);
  const afterGC = await page.evaluate(() => ({
    usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1),
    totalMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(1)
  }));
  await browser.close();
  server.close();
  return { label, device: isMobile ? 'mobile' : 'retina', beforeGC, afterGC };
}

async function auditMirrors(label, dir, recordVideos = false) {
  const { server, port } = await startStaticServer(dir);
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist']
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${port}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace?.ready, { timeout: 60000 });
  await page.waitForTimeout(300);

  const summarizeRank = (samples, rankIdx) => {
    const allLiveAge = [];
    const movingLiveAge = [];
    const movingDirtyFrames = [];
    const movingDirtyRawAge = [];
    const opticalCacheAge = [];
    let fallbackWaiting = 0;
    let stationaryFrames = 0;
    let movingFrames = 0;
    for (const s of samples) {
      if (s.moved) movingFrames++; else stationaryFrames++;
      const entry = (s.rankAges || []).find((e) => !e.isSheen && e.rank === rankIdx);
      if (!entry) continue;
      if (entry.mVis === false) {
        fallbackWaiting++;
        continue;
      }
      if (typeof entry.ageFrames === 'number') {
        allLiveAge.push(entry.ageFrames);
        if (s.moved) movingLiveAge.push(entry.ageFrames);
        if (entry.opticalValid) {
          opticalCacheAge.push(entry.ageFrames);
        } else if (s.moved) {
          if (typeof entry.dirtyFrames === 'number') movingDirtyFrames.push(entry.dirtyFrames);
          movingDirtyRawAge.push(entry.ageFrames);
        }
      }
    }
    return {
      movingFrames,
      stationaryFrames,
      fallbackWaiting,
      allLiveAge: stats(allLiveAge),
      movingLiveAge: stats(movingLiveAge),
      movingDirtyFrames: stats(movingDirtyFrames),
      movingDirtyRawAge: stats(movingDirtyRawAge),
      opticalCacheAge: stats(opticalCacheAge)
    };
  };

  // 1. 90-frame Continuous Auto-Tour
  await page.evaluate(() => {
    window.__silverPalace.setLoopPaused(true);
    window.__silverPalace.setTourAt(0.05, 0);
  });
  const tourSamples = [];
  let prevPos = null;
  for (let f = 0; f < 90; f++) {
    const s = await page.evaluate((idx) => {
      const sp = window.__silverPalace;
      sp.setTourAt(0.05 + idx * 0.0085, idx * 0.033);
      // Step 1 non-forced live frame after advancing along tour!
      return null;
    }, f);
    // Note: setTourAt forces all mirrors; use real continuous tour button instead!
    break;
  }

  // Real continuous live tour (non-forced mirrors, 90 frames @ 30Hz step)
  await page.evaluate(() => {
    window.__silverPalace.setLoopPaused(false);
    window.__silverPalace.setView('arcade');
    document.getElementById('btn-tour')?.click();
  });
  await page.waitForTimeout(200);
  prevPos = null;
  for (let f = 0; f < 90; f++) {
    const s = await page.evaluate(() => {
      const t = window.__silverPalace.getMirrorTelemetry();
      const pos = window.__silverPalace.getPosition();
      return { pos, passes: t.renderedPassesThisFrame, hits: t.homographyCacheHitsThisFrame, camMoving: t.camMoving, rankAges: t.rankAges };
    });
    const moved = prevPos ? Math.hypot(s.pos[0] - prevPos[0], s.pos[1] - prevPos[1], s.pos[2] - prevPos[2]) > 0.02 : true;
    prevPos = s.pos;
    tourSamples.push({ ...s, moved });
    await page.waitForTimeout(28);
  }
  await page.evaluate(() => document.getElementById('btn-tour')?.click());

  const report = {
    label,
    tour: {
      rank0: summarizeRank(tourSamples, 0),
      rank1: summarizeRank(tourSamples, 1),
      rank2: summarizeRank(tourSamples, 2)
    },
    shiftD: {}
  };

  // 2. Shift+D Rapid Lateral Strafe across 4 locations (+ frame-by-frame video on c73!)
  const strafeViews = [
    { id: 'arcade', vid: true },
    { id: 'mirror_cloister', vid: true },
    { id: 'sky_bridge', vid: true },
    { id: 'imperial_hall', vid: false }
  ];
  for (const sv of strafeViews) {
    await page.evaluate((vid) => {
      window.__silverPalace.setLoopPaused(false);
      window.__silverPalace.setView(vid);
    }, sv.id);
    await page.waitForTimeout(250);

    const frameDir = join(OUT_DIR, `frames_${label}_${sv.id}`);
    if (recordVideos && sv.vid) mkdirSync(frameDir, { recursive: true });

    await page.keyboard.down('Shift');
    await page.keyboard.down('KeyD');
    const samples = [];
    let lastP = null;
    for (let f = 0; f < 75; f++) {
      const s = await page.evaluate(() => {
        const t = window.__silverPalace.getMirrorTelemetry();
        const pos = window.__silverPalace.getPosition();
        return { pos, passes: t.renderedPassesThisFrame, hits: t.homographyCacheHitsThisFrame, camMoving: t.camMoving, rankAges: t.rankAges };
      });
      const stepDist = lastP ? Math.hypot(s.pos[0] - lastP[0], s.pos[1] - lastP[1], s.pos[2] - lastP[2]) : 0.1;
      const moved = stepDist > 0.02;
      lastP = s.pos;
      samples.push({ ...s, moved, stepDist: +stepDist.toFixed(2) });
      if (recordVideos && sv.vid) {
        await page.screenshot({ path: join(frameDir, `f_${String(f).padStart(3, '0')}.png`) });
      } else {
        await page.waitForTimeout(24);
      }
    }
    await page.keyboard.up('KeyD');
    await page.keyboard.up('Shift');

    if (recordVideos && sv.vid) {
      const mp4 = join(OUT_DIR, `${label}_${sv.id}_shiftD_strafe.mp4`);
      execSync(
        `ffmpeg -y -framerate 30 -i "${join(frameDir, 'f_%03d.png')}" -c:v libx264 -pix_fmt yuv420p -crf 20 "${mp4}"`,
        { stdio: 'ignore' }
      );
    }

    report.shiftD[sv.id] = {
      startPos: samples[0].pos.map((v) => +v.toFixed(1)),
      endPos: samples[samples.length - 1].pos.map((v) => +v.toFixed(1)),
      rank0: summarizeRank(samples, 0),
      rank1: summarizeRank(samples, 1),
      rank2: summarizeRank(samples, 2)
    };
  }

  await browser.close();
  server.close();
  return report;
}

const heaps = [
  await auditHeap('c71', join(ROOT, '_baselines/c71_dist'), false),
  await auditHeap('c72', join(ROOT, '_baselines/c72_dist'), false),
  await auditHeap('c73', join(ROOT, 'dist'), false),
  await auditHeap('c72', join(ROOT, '_baselines/c72_dist'), true),
  await auditHeap('c73', join(ROOT, 'dist'), true)
];
const m72 = await auditMirrors('c72', join(ROOT, '_baselines/c72_dist'), false);
const m73 = await auditMirrors('c73', join(ROOT, 'dist'), true);

const out = { heaps, mirrors: { c72: m72, c73: m73 } };
writeFileSync(join(OUT_DIR, 'audit_c73_mirror_visibility.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
