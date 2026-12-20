import { createServer } from 'http';
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'fs';
import { extname, join, resolve } from 'path';
import { execSync } from 'child_process';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const OUT_DIR = join(ROOT, '_captures', 'c73_mirror_audit');
mkdirSync(OUT_DIR, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function serve(dir) {
  return new Promise((res) => {
    const srv = createServer((req, resp) => {
      const u = (req.url || '/').split('?')[0];
      let fp = join(dir, u === '/' ? 'index.html' : u);
      if (!existsSync(fp) || statSync(fp).isDirectory()) fp = join(dir, 'index.html');
      resp.writeHead(200, { 'Content-Type': MIME[extname(fp)] || 'application/octet-stream' });
      resp.end(readFileSync(fp));
    });
    srv.listen(0, '127.0.0.1', () => res({ srv, port: srv.address().port }));
  });
}

function stats(arr) {
  if (!arr.length) return { n: 0, med: null, p95: null, max: null };
  const a = [...arr].sort((x, y) => x - y);
  return { n: a.length, med: a[Math.floor(a.length * 0.5)], p95: a[Math.min(a.length - 1, Math.floor(a.length * 0.95))], max: a[a.length - 1] };
}

function summarize(samples, rankIdx) {
  const allLive = [];
  const movingDirty = [];
  const movingDirtyRaw = [];
  const optCache = [];
  let fallbackWait = 0;
  let movingF = 0;
  let statF = 0;
  for (const s of samples) {
    if (s.moved) movingF++; else statF++;
    const e = (s.rankAges || []).find((x) => !x.isSheen && x.rank === rankIdx);
    if (!e) continue;
    if (e.mVis === false) { fallbackWait++; continue; }
    if (typeof e.ageFrames === 'number') {
      allLive.push(e.ageFrames);
      if (e.opticalValid) optCache.push(e.ageFrames);
      else if (s.moved) {
        if (typeof e.dirtyFrames === 'number') movingDirty.push(e.dirtyFrames);
        movingDirtyRaw.push(e.ageFrames);
      }
    }
  }
  return { movingF, statF, fallbackWait, allLive: stats(allLive), movingDirty: stats(movingDirty), movingDirtyRaw: stats(movingDirtyRaw), optCache: stats(optCache) };
}

const { srv, port } = await serve(join(ROOT, 'dist'));
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist']
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await page.goto(`http://127.0.0.1:${port}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction(() => window.__silverPalace?.ready, { timeout: 60000 });

// 1. Deterministic 30Hz Close Lateral Strafe right along the Mirror Cloister wall (60 frames, 0.38m/frame = 11.4 m/s!)
const cloisterFrames = join(OUT_DIR, 'det_mirror_cloister');
mkdirSync(cloisterFrames, { recursive: true });
await page.evaluate(() => {
  const sp = window.__silverPalace;
  sp.setLoopPaused(true);
  sp.setPose([24.8, 14.1, -56.0], [36.7, 14.5, -36.0], true);
});
const cloisterSamples = [];
for (let f = 0; f < 60; f++) {
  const s = await page.evaluate((idx) => {
    const sp = window.__silverPalace;
    const z = -56.0 + idx * 0.38;
    // Step camera laterally parallel to mirror wall WITHOUT forceAllMirrors so live scheduler runs identically to user Shift+D!
    sp.setPose([24.8, 14.1, z], [36.7, 14.5, z + 18.0], true);
    // Note: setPose calls renderFrame(..., true); instead step via stepBenchmarkFrame!
    return null;
  }, f);
  break;
}
// Use pure stepBenchmarkFrame (NEVER forceAllMirrors!) starting from clean mirror_cloister preset for upright 100% authentic live scheduler measurement:
await page.evaluate(() => {
  const sp = window.__silverPalace;
  sp.setLoopPaused(true);
  sp.setView('mirror_cloister');
  sp.stepBenchmarkFrame(0.033, { forceAllMirrors: false, forwardDist: 0.0 });
});
for (let f = 0; f < 60; f++) {
  const s = await page.evaluate((idx) => {
    const sp = window.__silverPalace;
    sp.stepBenchmarkFrame(0.033, { forceAllMirrors: false, forwardDist: 0.24, yawDelta: idx < 30 ? -0.005 : 0.005 });
    const t = sp.getMirrorTelemetry();
    return { moved: true, pos: sp.getPosition().map((v) => +v.toFixed(1)), passes: t.renderedPassesThisFrame, hits: t.homographyCacheHitsThisFrame, rankAges: t.rankAges };
  }, f);
  cloisterSamples.push(s);
  await page.screenshot({ path: join(cloisterFrames, `f_${String(f).padStart(3, '0')}.png`) });
}
execSync(`ffmpeg -y -framerate 30 -i "${join(cloisterFrames, 'f_%03d.png')}" -c:v libx264 -pix_fmt yuv420p -crf 19 "${join(OUT_DIR, 'c73_mirror_cloister_30fps_strafe.mp4')}"`, { stdio: 'ignore' });

// 2. Deterministic 30Hz Grand Arcade Rapid Lateral Strafe (x = -10.5 -> +10.5 across full 21m avenue width -> 0 wall blocking!)
const arcadeFrames = join(OUT_DIR, 'det_grand_arcade');
mkdirSync(arcadeFrames, { recursive: true });
await page.evaluate(() => {
  const sp = window.__silverPalace;
  sp.setLoopPaused(true);
  // Start near West balustrade facing East-Northeast so forwardDist strafes cleanly across the entire open avenue!
  sp.setPose([-10.5, 6.0, 184.0], [10.5, 6.0, 178.0], true);
});
const arcadeSamples = [];
for (let f = 0; f < 60; f++) {
  const s = await page.evaluate(() => {
    const sp = window.__silverPalace;
    sp.stepBenchmarkFrame(0.033, { forceAllMirrors: false, forwardDist: 0.35, yawDelta: 0.006 });
    const t = sp.getMirrorTelemetry();
    return { moved: true, pos: sp.getPosition().map((v) => +v.toFixed(1)), passes: t.renderedPassesThisFrame, hits: t.homographyCacheHitsThisFrame, rankAges: t.rankAges };
  });
  arcadeSamples.push(s);
  await page.screenshot({ path: join(arcadeFrames, `f_${String(f).padStart(3, '0')}.png`) });
}
execSync(`ffmpeg -y -framerate 30 -i "${join(arcadeFrames, 'f_%03d.png')}" -c:v libx264 -pix_fmt yuv420p -crf 19 "${join(OUT_DIR, 'c73_grand_arcade_30fps_strafe.mp4')}"`, { stdio: 'ignore' });

// 3. Deterministic 90-frame Continuous Auto-Tour
await page.evaluate(() => {
  const sp = window.__silverPalace;
  sp.setLoopPaused(false);
  sp.setView('arcade');
  document.getElementById('btn-tour')?.click();
});
await page.waitForTimeout(200);
const tourSamples = [];
for (let f = 0; f < 90; f++) {
  const s = await page.evaluate(() => {
    const t = window.__silverPalace.getMirrorTelemetry();
    return { moved: true, passes: t.renderedPassesThisFrame, hits: t.homographyCacheHitsThisFrame, rankAges: t.rankAges };
  });
  tourSamples.push(s);
  await page.waitForTimeout(28);
}

const out = {
  mirror_cloister_30fps: {
    startPos: cloisterSamples[0].pos,
    endPos: cloisterSamples[cloisterSamples.length - 1].pos,
    rank0: summarize(cloisterSamples, 0),
    rank1: summarize(cloisterSamples, 1),
    rank2: summarize(cloisterSamples, 2),
    video: join(OUT_DIR, 'c73_mirror_cloister_30fps_strafe.mp4')
  },
  grand_arcade_30fps: {
    startPos: arcadeSamples[0].pos,
    endPos: arcadeSamples[arcadeSamples.length - 1].pos,
    rank0: summarize(arcadeSamples, 0),
    rank1: summarize(arcadeSamples, 1),
    rank2: summarize(arcadeSamples, 2),
    video: join(OUT_DIR, 'c73_grand_arcade_30fps_strafe.mp4')
  },
  live_tour_90f: {
    rank0: summarize(tourSamples, 0),
    rank1: summarize(tourSamples, 1),
    rank2: summarize(tourSamples, 2)
  }
};
writeFileSync(join(OUT_DIR, 'audit_c73_strafe_deterministic.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
await browser.close();
srv.close();
