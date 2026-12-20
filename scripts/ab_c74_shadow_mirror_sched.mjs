import { createServer } from 'http';
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'fs';
import { extname, join, resolve } from 'path';
import { execSync } from 'child_process';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
const OUT_DIR = join(ROOT, '_captures', 'c74_ab_sched');
mkdirSync(OUT_DIR, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css' };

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

const GL_FRAME_HOOK = () => {
  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const gl = origGetContext.call(this, type, attrs);
    if (!gl || (type !== 'webgl2' && type !== 'webgl') || gl.__abHooked) return gl;
    gl.__abHooked = true;
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    let curVp = [0, 0, 0, 0];
    let frameShadowTris = 0;
    let frameMirrorTris = 0;
    let frameTotalTris = 0;
    let frameDraws = 0;
    const pendingQ = [];
    const origVp = gl.viewport.bind(gl);
    gl.viewport = (x, y, w, h) => { curVp = [x, y, w, h]; return origVp(x, y, w, h); };
    const countDraw = (tris) => {
      frameDraws++;
      frameTotalTris += tris;
      if (curVp[2] === curVp[3] && curVp[2] >= 1536) frameShadowTris += tris;
      else if (curVp[2] === curVp[3] && (curVp[2] === 768 || curVp[2] === 512 || curVp[2] === 384)) frameMirrorTris += tris;
    };
    const origEl = gl.drawElements.bind(gl);
    gl.drawElements = (m, c, t, o) => { countDraw(c / 3); return origEl(m, c, t, o); };
    const origInst = gl.drawElementsInstanced.bind(gl);
    gl.drawElementsInstanced = (m, c, t, o, ic) => { countDraw((c / 3) * ic); return origInst(m, c, t, o, ic); };

    window.__abGL = {
      begin: () => {
        frameShadowTris = 0; frameMirrorTris = 0; frameTotalTris = 0; frameDraws = 0;
        if (ext) {
          const q = gl.createQuery();
          gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
          return q;
        }
        return null;
      },
      end: (q, meta) => {
        if (ext && q) {
          gl.endQuery(ext.TIME_ELAPSED_EXT);
          pendingQ.push({ q, meta, shadowTris: frameShadowTris, mirrorTris: frameMirrorTris, totalTris: frameTotalTris, draws: frameDraws });
        } else {
          pendingQ.push({ q: null, meta, shadowTris: frameShadowTris, mirrorTris: frameMirrorTris, totalTris: frameTotalTris, draws: frameDraws });
        }
      },
      flush: async () => {
        gl.finish();
        const out = [];
        for (const item of pendingQ) {
          let gpuMs = null;
          if (ext && item.q) {
            for (let t = 0; t < 20; t++) {
              if (gl.getQueryParameter(item.q, gl.QUERY_RESULT_AVAILABLE)) break;
              await new Promise((r) => setTimeout(r, 2));
            }
            if (gl.getQueryParameter(item.q, gl.QUERY_RESULT_AVAILABLE)) {
              gpuMs = +(gl.getQueryParameter(item.q, gl.QUERY_RESULT) / 1e6).toFixed(3);
            }
            gl.deleteQuery(item.q);
          }
          out.push({ ...item.meta, gpuMs, shadowTris: Math.round(item.shadowTris), mirrorTris: Math.round(item.mirrorTris), totalTris: Math.round(item.totalTris), draws: item.draws });
        }
        pendingQ.length = 0;
        return out;
      }
    };
    return gl;
  };
};

function pctStats(arr) {
  if (!arr.length) return { n: 0, med: null, p95: null, max: null, avg: null };
  const a = [...arr].sort((x, y) => x - y);
  return {
    n: a.length,
    avg: +(a.reduce((s, v) => s + v, 0) / a.length).toFixed(3),
    med: a[Math.floor(a.length * 0.5)],
    p95: a[Math.min(a.length - 1, Math.floor(a.length * 0.95))],
    max: a[a.length - 1]
  };
}

const { srv, port } = await serve(join(ROOT, 'dist'));
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist']
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
await ctx.addInitScript(GL_FRAME_HOOK);
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${port}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction(() => window.__silverPalace?.ready, { timeout: 60000 });

const abResults = {};

for (const policy of ['A', 'B', 'C']) {
  // 1. Controlled 90-frame continuous walking+turning trajectory (deterministic!)
  const walkFrames = await page.evaluate(async (pol) => {
    const sp = window.__silverPalace;
    sp.setLoopPaused(true);
    sp.setShadowCollisionPolicy(pol);
    sp.setView('arcade');
    // Warm 4 frames
    for (let i = 0; i < 4; i++) sp.stepBenchmarkFrame(0.033);
    await window.__abGL.flush();
    for (let f = 0; f < 90; f++) {
      const q = window.__abGL.begin();
      sp.stepBenchmarkFrame(0.033, { forwardDist: 0.45, yawDelta: Math.sin(f * 0.12) * 0.008 });
      const t = sp.getMirrorTelemetry();
      const r0 = t.rankAges.find((x) => !x.isSheen && x.rank === 0);
      const r1 = t.rankAges.find((x) => !x.isSheen && x.rank === 1);
      window.__abGL.end(q, {
        f,
        passes: t.renderedPassesThisFrame,
        r0Age: r0?.ageFrames ?? null,
        r1Age: r1?.ageFrames ?? null,
        r1Dirty: r1?.dirtyFrames ?? null,
        r1Vis: r1?.visState ?? null
      });
    }
    return await window.__abGL.flush();
  }, policy);

  // 2. Controlled 60-frame Grand Arcade open lateral strafe (30fps)
  const arcadeFrames = await page.evaluate(async (pol) => {
    const sp = window.__silverPalace;
    sp.setLoopPaused(true);
    sp.setShadowCollisionPolicy(pol);
    sp.setPose([-10.5, 6.0, 184.0], [10.5, 6.0, 178.0], true);
    await window.__abGL.flush();
    for (let f = 0; f < 60; f++) {
      const q = window.__abGL.begin();
      sp.stepBenchmarkFrame(0.033, { forwardDist: 0.35, yawDelta: 0.006 });
      const t = sp.getMirrorTelemetry();
      const r0 = t.rankAges.find((x) => !x.isSheen && x.rank === 0);
      const r1 = t.rankAges.find((x) => !x.isSheen && x.rank === 1);
      window.__abGL.end(q, {
        f,
        passes: t.renderedPassesThisFrame,
        r0Age: r0?.ageFrames ?? null,
        r1Age: r1?.ageFrames ?? null,
        r1Dirty: r1?.dirtyFrames ?? null
      });
    }
    return await window.__abGL.flush();
  }, policy);

  // 3. Controlled 60-frame High-Speed Fly (sky_bridge, 2.6m/frame -> triggers back-to-back shadows!)
  const flyFrames = await page.evaluate(async (pol) => {
    const sp = window.__silverPalace;
    sp.setLoopPaused(true);
    sp.setShadowCollisionPolicy(pol);
    sp.setView('sky_bridge');
    await window.__abGL.flush();
    for (let f = 0; f < 60; f++) {
      const q = window.__abGL.begin();
      sp.stepBenchmarkFrame(0.033, { forwardDist: 2.6, yawDelta: 0.005 });
      const t = sp.getMirrorTelemetry();
      const r0 = t.rankAges.find((x) => !x.isSheen && x.rank === 0);
      const r1 = t.rankAges.find((x) => !x.isSheen && x.rank === 1);
      window.__abGL.end(q, {
        f,
        passes: t.renderedPassesThisFrame,
        r0Age: r0?.ageFrames ?? null,
        r1Age: r1?.ageFrames ?? null,
        r1Dirty: r1?.dirtyFrames ?? null
      });
    }
    return await window.__abGL.flush();
  }, policy);

  const summarizeRun = (rows) => {
    const shadowOnly = rows.filter((r) => r.shadowTris > 0 && r.mirrorTris === 0);
    const mirrorOnly = rows.filter((r) => r.shadowTris === 0 && r.mirrorTris > 0);
    const collisions = rows.filter((r) => r.shadowTris > 0 && r.mirrorTris > 0);
    const neither = rows.filter((r) => r.shadowTris === 0 && r.mirrorTris === 0);
    return {
      frames: rows.length,
      counts: { shadowOnly: shadowOnly.length, mirrorOnly: mirrorOnly.length, collisions: collisions.length, neither: neither.length },
      allGpuMs: pctStats(rows.map((r) => r.gpuMs).filter((v) => v !== null)),
      shadowOnlyGpuMs: pctStats(shadowOnly.map((r) => r.gpuMs).filter((v) => v !== null)),
      mirrorOnlyGpuMs: pctStats(mirrorOnly.map((r) => r.gpuMs).filter((v) => v !== null)),
      collisionGpuMs: pctStats(collisions.map((r) => r.gpuMs).filter((v) => v !== null)),
      peakTrisM: +(Math.max(...rows.map((r) => r.totalTris)) / 1e6).toFixed(2),
      r0Age: pctStats(rows.map((r) => r.r0Age).filter((v) => typeof v === 'number')),
      r1Age: pctStats(rows.map((r) => r.r1Age).filter((v) => typeof v === 'number')),
      r1Dirty: pctStats(rows.map((r) => r.r1Dirty).filter((v) => typeof v === 'number'))
    };
  };

  abResults[`Policy_${policy}`] = {
    walk90: summarizeRun(walkFrames),
    arcadeStrafe60: summarizeRun(arcadeFrames),
    highSpeedFly60: summarizeRun(flyFrames)
  };
}

// Record crisp 30fps Policy C MP4 videos for grand_arcade & mirror_cloister!
await page.evaluate(() => window.__silverPalace.setShadowCollisionPolicy('C'));
for (const [tag, setup] of [
  ['grand_arcade', () => window.__silverPalace.setPose([-10.5, 6.0, 184.0], [10.5, 6.0, 178.0], true)],
  ['mirror_cloister', () => window.__silverPalace.setView('mirror_cloister')]
]) {
  const fdir = join(OUT_DIR, `frames_${tag}`);
  mkdirSync(fdir, { recursive: true });
  await page.evaluate(setup);
  for (let f = 0; f < 60; f++) {
    await page.evaluate(({ t, idx }) => {
      const sp = window.__silverPalace;
      sp.stepBenchmarkFrame(0.033, t === 'grand_arcade'
        ? { forwardDist: 0.35, yawDelta: 0.006 }
        : { forwardDist: 0.24, yawDelta: idx < 30 ? -0.005 : 0.005 });
    }, { t: tag, idx: f });
    await page.screenshot({ path: join(fdir, `f_${String(f).padStart(3, '0')}.png`) });
  }
  execSync(`ffmpeg -y -framerate 30 -i "${join(fdir, 'f_%03d.png')}" -c:v libx264 -pix_fmt yuv420p -crf 19 "${join(OUT_DIR, `c74_${tag}_30fps_strafe.mp4`)}"`, { stdio: 'ignore' });
}

writeFileSync(join(OUT_DIR, 'ab_c74_shadow_mirror_sched.json'), JSON.stringify(abResults, null, 2));
console.log(JSON.stringify(abResults, null, 2));
await browser.close();
srv.close();
