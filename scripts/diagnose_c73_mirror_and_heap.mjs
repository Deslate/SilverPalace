import { createServer } from 'http';
import { readFileSync, existsSync, statSync } from 'fs';
import { extname, join, resolve } from 'path';
import { chromium } from 'file:///D:/Projects/SilverArcade_20261216/web/node_modules/playwright/index.mjs';

const ROOT = resolve('D:/Projects/SilverPalace_Celestial_c67_20261220');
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

async function inspectDist(label, dir) {
  const { server, port } = await startStaticServer(dir);
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: [
      '--use-gl=angle',
      '--use-angle=d3d11',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--js-flags=--expose-gc'
    ]
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);

  await page.goto(`http://127.0.0.1:${port}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace?.ready, { timeout: 60000 });
  await page.waitForTimeout(400);

  const heapBeforeGC = await page.evaluate(() => ({
    usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1),
    totalMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(1),
    boot: window.__silverPalace.bootTimings
  }));
  await cdp.send('HeapProfiler.collectGarbage');
  await page.waitForTimeout(150);
  const heapAfterGC = await page.evaluate(() => ({
    usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1),
    totalMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(1),
    prof: {
      geoms: window.__silverPalace.getRenderInfo().geometries,
      tex: window.__silverPalace.getRenderInfo().textures,
      calls: window.__silverPalace.getRenderInfo().calls,
      tris: window.__silverPalace.getRenderInfo().triangles
    }
  }));

  // Inspect how many BufferAttributes still have non-null .array in the live scene!
  const cpuAttrAudit = await page.evaluate(() => {
    const sp = window.__silverPalace;
    // Also test Shift+D rapid strafe from multiple viewpoints!
    return { version: sp.version };
  });

  // Replicate Shift+D rapid strafe on grand_arcade, mirror_cloister, imperial_hall, sky_bridge
  let strafeReport = {};
  if (label === 'c72') {
    for (const viewId of ['grand_arcade', 'mirror_cloister', 'sky_bridge', 'imperial_hall']) {
      await page.evaluate((vid) => {
        window.__silverPalace.setLoopPaused(false);
        window.__silverPalace.setView(vid);
      }, viewId);
      await page.waitForTimeout(250);
      await page.keyboard.down('Shift');
      await page.keyboard.down('KeyD');
      const samples = [];
      for (let f = 0; f < 90; f++) {
        const s = await page.evaluate(() => {
          const t = window.__silverPalace.getMirrorTelemetry();
          const dbg = window.__silverPalace.getMirrorDebug();
          const r0 = dbg[0] || null;
          const r1 = dbg[1] || null;
          const r2 = dbg[2] || null;
          return {
            pos: window.__silverPalace.getPosition().map((v) => +v.toFixed(1)),
            passes: t.renderedPassesThisFrame,
            hits: t.homographyCacheHitsThisFrame,
            sheenAge: t.sheenAge,
            r0Age: t.rank0Age,
            r1Age: t.rank1Age,
            r2Age: t.rank2Age,
            r0Info: r0 ? { id: r0.id, dist: r0.minDist, mVis: r0.mVis, fVis: r0.fVis, slot: r0.slot } : null,
            r1Info: r1 ? { id: r1.id, dist: r1.minDist, mVis: r1.mVis, fVis: r1.fVis, slot: r1.slot } : null,
            r2Info: r2 ? { id: r2.id, dist: r2.minDist, mVis: r2.mVis, fVis: r2.fVis, slot: r2.slot } : null
          };
        });
        samples.push(s);
        await page.waitForTimeout(22);
      }
      await page.keyboard.up('KeyD');
      await page.keyboard.up('Shift');

      const r1All = samples.map((s) => s.r1Age).filter((v) => typeof v === 'number');
      const r1Vis = samples.filter((s) => s.r1Info?.mVis && typeof s.r1Age === 'number').map((s) => s.r1Age);
      const r1Fallback = samples.filter((s) => s.r1Info && !s.r1Info.mVis && typeof s.r1Age === 'number').map((s) => s.r1Age);
      const pct = (arr, q) => {
        if (!arr.length) return null;
        const a = [...arr].sort((x, y) => x - y);
        return a[Math.min(a.length - 1, Math.floor(a.length * q))];
      };
      const peaks = samples
        .map((s, idx) => ({ f: idx, ...s }))
        .filter((s) => (s.r1Age ?? 0) >= 8 || (s.r0Age ?? 0) >= 8)
        .slice(0, 12);
      strafeReport[viewId] = {
        startPos: samples[0].pos,
        endPos: samples[samples.length - 1].pos,
        r1All: { n: r1All.length, med: pct(r1All, 0.5), p95: pct(r1All, 0.95), max: r1All.length ? Math.max(...r1All) : null },
        r1Vis: { n: r1Vis.length, med: pct(r1Vis, 0.5), p95: pct(r1Vis, 0.95), max: r1Vis.length ? Math.max(...r1Vis) : null },
        r1Fallback: { n: r1Fallback.length, max: r1Fallback.length ? Math.max(...r1Fallback) : null },
        peaks
      };
    }
  }

  await browser.close();
  server.close();
  return { label, heapBeforeGC, heapAfterGC, strafeReport };
}

const r71 = await inspectDist('c71', join(ROOT, '_baselines/c71_dist'));
const r72 = await inspectDist('c72', join(ROOT, '_baselines/c72_dist'));
console.log(JSON.stringify({ r71, r72 }, null, 2));
