import { fileURLToPath } from 'node:url';
import { chromium } from './_resolve_playwright.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tag = process.argv[2] || 'pass1';
const outDir = path.join(projectDir, 'captures', tag);
fs.mkdirSync(outDir, { recursive: true });

// Start Vite preview server on port 5318
const server = spawn('cmd.exe', ['/c', 'npx vite preview --config vite.config.mjs --host 127.0.0.1 --port 5318 --strictPort'], {
  cwd: projectDir,
  stdio: ['ignore', 'pipe', 'pipe']
});

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Preview server did not start in time');
}

const errors = [];
let fatalErr = null;
server.stderr.on('data', (d) => process.stderr.write('[VITE] ' + d));
try {
  await waitForServer('http://127.0.0.1:5318/');
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: [
      '--use-gl=angle',
      '--use-angle=d3d11',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--window-size=1920,1080'
    ]
  });

  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      console.log(`[BROWSER ${msg.type()}] ${msg.text()}`);
    }
    if (msg.type() === 'error') errors.push(`CONSOLE_ERROR: ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    console.error('[PAGE_ERROR]', err);
    errors.push(`PAGE_ERROR: ${err.message}`);
  });

  await page.goto('http://127.0.0.1:5318/?ui=0', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => window.__silverPalace && window.__silverPalace.ready, { timeout: 30000 });
  await page.waitForTimeout(900);

  const info = await page.evaluate(() => ({
    stats: window.__silverPalace.stats,
    render: window.__silverPalace.getRenderInfo(),
    presets: window.__silverPalace.presets.map((p) => p.id)
  }));
  console.log('WORLD STATS:', JSON.stringify(info.stats));
  console.log('RENDER INFO:', JSON.stringify(info.render));

  for (const id of info.presets) {
    await page.evaluate((viewId) => {
      window.__silverPalace.setView(viewId);
    }, id);
    await page.waitForTimeout(160);
    const outPath = path.join(outDir, `${id}.png`);
    await page.screenshot({ path: outPath });
    const rInfo = await page.evaluate(() => window.__silverPalace.getRenderInfo());
    console.log(`Captured ${id}.png | calls=${rInfo.calls} tris=${rInfo.triangles}`);
  }

  // Test 1: Real keyboard walking up Hero Pavilion Danbi staircase (y=6.05 -> y=11.05)
  await page.evaluate(() => window.__silverPalace.setPose([0, 6.05, 45], [0, 9.5, 16], false));
  await page.waitForTimeout(120);
  const posStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2600);
  await page.keyboard.up('KeyW');
  const posEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK STAIR TEST:', { start: posStart.map((v) => +v.toFixed(2)), end: posEnd.map((v) => +v.toFixed(2)) });

  // Test 2: Real keyboard walking WEST across the arched Sky-Bridge into the new West Mirror-Garden!
  await page.evaluate(() => window.__silverPalace.setPose([-36, 14.05, -44], [-106, 14.05, -44], false));
  await page.waitForTimeout(120);
  const bStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2100);
  const bMid = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.waitForTimeout(2200);
  await page.keyboard.up('KeyW');
  const bEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK WEST BRIDGE TEST:', {
    start: bStart.map((v) => +v.toFixed(2)),
    archPeak: bMid.map((v) => +v.toFixed(2)),
    westGarden: bEnd.map((v) => +v.toFixed(2))
  });

  // Test 3: Real keyboard walking UP the 2nd-story switchback stair onto y = 15m Upper Viewing Gallery!
  await page.evaluate(() => window.__silverPalace.setPose([-30.5, 14.05, 13.5], [-30.5, 17.05, 1.0], false));
  await page.waitForTimeout(120);
  const uStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1700);
  await page.keyboard.up('KeyW');
  const uEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK UPPER GALLERY TEST:', {
    start: uStart.map((v) => +v.toFixed(2)),
    upperBalcony: uEnd.map((v) => +v.toFixed(2))
  });

  // Test 4: Real keyboard walking FAR EAST across the East Cliff Extension Sky-Bridge (x=132 -> 170)!
  await page.evaluate(() => window.__silverPalace.setPose([132, 20.05, -124], [190, 20.05, -124], false));
  await page.waitForTimeout(120);
  const eStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2100);
  const ePeak = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.waitForTimeout(2000);
  await page.keyboard.up('KeyW');
  const eEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK FAR-EAST BRIDGE TEST:', {
    start: eStart.map((v) => +v.toFixed(2)),
    archPeak: ePeak.map((v) => +v.toFixed(2)),
    eastLanding: eEnd.map((v) => +v.toFixed(2))
  });

  // Test 5: Real keyboard walking FAR NORTH beyond Summit across y=54m Cloud Bridge & climbing Danbi stair to y=66m!
  await page.evaluate(() => window.__silverPalace.setPose([0, 56.05, -576], [0, 68.05, -630], false));
  await page.waitForTimeout(120);
  const nStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(4200);
  await page.keyboard.up('KeyW');
  const nEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK NORTH CITADEL STAIR TEST:', {
    start: nStart.map((v) => +v.toFixed(2)),
    northSummit: nEnd.map((v) => +v.toFixed(2))
  });

  // Test 6: Real keyboard walking EAST from South Arcade open crosswalk (z=112) straight into East Arrival Side Courtyard!
  await page.evaluate(() => window.__silverPalace.setPose([0, 6.05, 112], [26, 6.05, 112], false));
  await page.waitForTimeout(120);
  const aStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2200);
  await page.keyboard.up('KeyW');
  const aEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK ARCADE CROSSWALK TEST:', {
    start: aStart.map((v) => +v.toFixed(2)),
    sideCourtyard: aEnd.map((v) => +v.toFixed(2))
  });

  // Test 7: Real keyboard walking NORTH from Far-East Citadel across new NE Outer Loop Sky-Bridge (z=-154 -> -194)!
  await page.evaluate(() => window.__silverPalace.setPose([258, 26.05, -154], [258, 26.05, -206], false));
  await page.waitForTimeout(120);
  const neStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2000);
  const nePeak = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.waitForTimeout(2200);
  await page.keyboard.up('KeyW');
  const neEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK NE OUTER LOOP BRIDGE TEST:', {
    start: neStart.map((v) => +v.toFixed(2)),
    archPeak: nePeak.map((v) => +v.toFixed(2)),
    neTerrace: neEnd.map((v) => +v.toFixed(2))
  });

  // Test 8: Real keyboard walking WEST from NE Terrace down stair & across bridge back into Main Citadel East Wing!
  await page.evaluate(() => window.__silverPalace.setPose([198, 26.05, -220], [110, 22.05, -220], false));
  await page.waitForTimeout(120);
  const retStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2600);
  const retMid = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.waitForTimeout(4800);
  await page.keyboard.up('KeyW');
  const retEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK NE LOOP RETURN TO CITADEL TEST:', {
    start: retStart.map((v) => +v.toFixed(2)),
    stairLanding: retMid.map((v) => +v.toFixed(2)),
    citadelWing: retEnd.map((v) => +v.toFixed(2))
  });

  // Test 9 (NEW IN v8): Real keyboard walking NORTH up East Arrival Side Stairway onto Hero Pavilion Side Terrace!
  await page.evaluate(() => window.__silverPalace.setPose([24, 6.05, 51], [24, 11.05, 16], false));
  await page.waitForTimeout(120);
  const sStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(3200);
  await page.keyboard.up('KeyW');
  const sEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK ARRIVAL SIDE STAIR TEST:', {
    start: sStart.map((v) => +v.toFixed(2)),
    heroSideTerrace: sEnd.map((v) => +v.toFixed(2))
  });

  // Test 10 (NEW IN v8): Real keyboard walking EAST across new Mid-Chasm Horizontal Arched Cross-Bridge (x=9 -> 24)!
  await page.evaluate(() => window.__silverPalace.setPose([9, 14.05, -134], [30, 14.05, -134], false));
  await page.waitForTimeout(120);
  const cStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(750);
  const cPeak = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.waitForTimeout(1000);
  await page.keyboard.up('KeyW');
  const cEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK MID-CHASM CROSS-BRIDGE TEST:', {
    start: cStart.map((v) => +v.toFixed(2)),
    archPeak: cPeak.map((v) => +v.toFixed(2)),
    eastPagodaIsland: cEnd.map((v) => +v.toFixed(2))
  });

  // Test 11 (NEW IN v9): Real keyboard walking NORTH across new South-East Garden Connector Sky-Bridge into East Courtyard!
  await page.evaluate(() => window.__silverPalace.setPose([84, 14.05, 25], [84, 14.05, -20], false));
  await page.waitForTimeout(120);
  const seStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1900);
  const sePeak = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.waitForTimeout(2100);
  await page.keyboard.up('KeyW');
  const seEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK SE GARDEN CONNECTOR BRIDGE TEST:', {
    start: seStart.map((v) => +v.toFixed(2)),
    archPeak: sePeak.map((v) => +v.toFixed(2)),
    eastCourtyard: seEnd.map((v) => +v.toFixed(2))
  });

  // Test 12 (NEW IN v12): Real keyboard walking UP the new East Summit Flanking Cliff Stair (y=27m -> y=34m Summit Forecourt!)
  await page.evaluate(() => window.__silverPalace.setPose([72, 29.05, -354], [30, 36.05, -354], false));
  await page.waitForTimeout(120);
  const scStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(3000);
  await page.keyboard.up('KeyW');
  const scEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK SUMMIT CLIFF STAIR TEST:', {
    start: scStart.map((v) => +v.toFixed(2)),
    summitForecourt: scEnd.map((v) => +v.toFixed(2))
  });

  // Test 13 (NEW IN v14): Real keyboard walking EAST from Mid-Chasm Island (x=36, y=12m) up Cliff Stair & across Aerial Sky-Bridge to East Pagoda Terrace (x=92, y=18m)!
  await page.evaluate(() => window.__silverPalace.setPose([36, 14.05, -134], [96, 20.05, -134], false));
  await page.waitForTimeout(120);
  const ewStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2600);
  const ewMid = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.waitForTimeout(2600);
  await page.keyboard.up('KeyW');
  const ewEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK MID-CHASM TO EAST PAGODA BRIDGE TEST:', {
    start: ewStart.map((v) => +v.toFixed(2)),
    midLandingOrBridge: ewMid.map((v) => +v.toFixed(2)),
    eastPagodaTerrace: ewEnd.map((v) => +v.toFixed(2))
  });

  // Test 14 (NEW IN v15): Real keyboard walking NORTH down West 2nd-Story Viewing Gallery Sky-Stair (y=15m -> y=12m Central Courtyard!)
  await page.evaluate(() => window.__silverPalace.setPose([-30.0, 17.05, -9.0], [-30.0, 14.05, -34.0], false));
  await page.waitForTimeout(120);
  const ovStart = await page.evaluate(() => window.__silverPalace.getPosition());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2200);
  await page.keyboard.up('KeyW');
  const ovEnd = await page.evaluate(() => window.__silverPalace.getPosition());
  console.log('WALK 2ND-STORY OVERPASS STAIR DOWN TEST:', {
    start: ovStart.map((v) => +v.toFixed(2)),
    centralCourtyard: ovEnd.map((v) => +v.toFixed(2))
  });

  // EXHAUSTIVE END-TO-END CONTINUOUS WALK-GRAPH CIRCUIT AUDIT (0.35m step resolution, ZERO air-walking allowed!)
  const fullCircuitAudits = await page.evaluate(() => {
    const fn = window.__silverPalace.auditWalkPath;
    return {
      // 1. Full 820m Axial Journey: South Arcade (z=160, y=4) -> Hero Pavilion -> Courtyard -> Chasm Bridges -> Imperial Hall -> Summit -> North Cloud Bridge -> 北溟天阙 (z=-660, y=66)!
      axialFull820m: fn(
        [
          [0, 160], [0, 44], [0, 28], [0, 16], [0, 2], [0, -8], [0, -34], [6, -38], [6, -50], [0, -56],
          [0, -92], [0, -134], [0, -145], [0, -182], [0, -206], [0, -222], [11, -228], [11, -256], [0, -264],
          [0, -296], [0, -352], [0, -376], [8, -382], [8, -402], [0, -408], [0, -424], [6.5, -424.8], [8, -430], [8, -472],
          [0, -476], [0, -519], [0, -578], [0, -614], [0, -638]
        ],
        4.0
      ),
      // 2. Full East Closed Outer Loop: Courtyard -> East Sky-Bridge -> East Nine-Turn -> East Pagoda -> Far-East Citadel (x=+276) -> NE Bridge -> NE Loop Terrace (x=+224, z=-220) -> Return Bridge -> Imperial Citadel!
      eastClosedOuterLoop: fn(
        [
          [0, -44], [76, -44], [106, -44], [106, -124], [176, -124], [210, -124], [258, -124],
          [258, -206], [224, -220], [170, -220], [102, -220], [32, -220], [0, -220]
        ],
        12.0
      ),
      // 3. Full West Closed Outer Loop: Courtyard -> West Sky-Bridge -> West Mirror Garden -> West Pagoda -> Far-West Labyrinth (x=-276) -> NW Bridge -> NW Loop Terrace (x=-224, z=-220) -> Return Bridge -> Imperial Citadel!
      westClosedOuterLoop: fn(
        [
          [0, -44], [-76, -44], [-106, -44], [-106, -124], [-176, -124], [-210, -124], [-258, -124],
          [-258, -206], [-224, -220], [-170, -220], [-102, -220], [-32, -220], [0, -220]
        ],
        12.0
      ),
      // 4. Full South-East Arrival-to-Garden Closed Loop: Arcade (z=112) -> East Side Courtyard -> SE Hall Terrace -> SE Connector Sky-Bridge -> East Courtyard -> Central Courtyard!
      southEastArrivalLoop: fn(
        [
          [0, 112], [24, 112], [24, 88], [68, 88], [82, 88], [82, 28], [84, 24], [84, -16], [84, -44], [0, -44]
        ],
        4.0
      ),
      // 5. Full South-West Arrival-to-Garden Closed Loop: Arcade (z=112) -> West Side Courtyard -> SW Hall Terrace -> SW Connector Sky-Bridge -> West Mirror Garden -> Central Courtyard!
      southWestArrivalLoop: fn(
        [
          [0, 112], [-24, 112], [-24, 88], [-68, 88], [-82, 88], [-82, 28], [-84, 24], [-84, -16], [-84, -44], [0, -44]
        ],
        4.0
      ),
      // 6. Mid-Chasm Horizontal Island Lattice!
      chasmLatticeAnd2ndFloor: fn(
        [
          [-30, -134], [0, -134], [30, -134]
        ],
        12.0
      ),
      // 7. NEW IN v12: Upper-Altitude East Summit Cliff Circuit (Citadel Wing y=20m -> Mid-Cliff y=27m -> Cliff Bridge -> Cliff Veranda -> Summit Forecourt y=34m -> Central Axis!)
      eastSummitCliffLoop: fn(
        [
          [102, -220], [82, -220], [82, -264], [76, -279], [76, -342], [76, -354], [48, -354], [0, -354]
        ],
        20.0
      ),
      // 8. NEW IN v12: Upper-Altitude West Summit Cliff Circuit!
      westSummitCliffLoop: fn(
        [
          [-102, -220], [-82, -220], [-82, -264], [-76, -279], [-76, -342], [-76, -354], [-48, -354], [0, -354]
        ],
        20.0
      ),
      // 9. NEW IN v14: Unbroken 552m East-West Aerial Sky-Bridge Cross-Axis (Far-West Labyrinth x=-276 -> West Pagoda -> Chasm Islands -> East Pagoda -> Far-East Citadel x=+276!)
      eastWestAerialCrossAxis552m: fn(
        [
          [-258, -124], [-210, -124], [-176, -124], [-116, -124], [-88, -134], [-56, -134], [-30, -134],
          [0, -134], [30, -134], [56, -134], [88, -134], [116, -124], [176, -124], [210, -124], [258, -124]
        ],
        24.0
      ),
      // 10. NEW IN v15: West 2nd-Story Viewing Gallery Complete Overpass Loop (Hero Side y=9m -> Switchback y=12m -> Upper Gallery y=15m -> North Sky-Stair -> Central Courtyard y=12m!)
      west2ndFloorOverpassLoop: fn(
        [
          [-19.5, 17.5], [-30.5, 17.5], [-30.5, 6.0], [-30.0, -11.5], [-30.0, -22.0], [-14.0, -22.0]
        ],
        9.0
      ),
      // 11. NEW IN v15: East 2nd-Story Viewing Gallery Complete Overpass Loop!
      east2ndFloorOverpassLoop: fn(
        [
          [19.5, 17.5], [30.5, 17.5], [30.5, 6.0], [30.0, -11.5], [30.0, -22.0], [14.0, -22.0]
        ],
        9.0
      ),
      // 12. NEW IN v16: East Summit Triple-Stair Flank Ascent (y=34m Forecourt -> x=+14m Flanking Stair -> y=44m Terrace -> Central Axis!)
      eastSummitFlankTo44m: fn(
        [
          [48, -354], [14, -354], [14, -350], [14, -376], [14, -392], [14, -404], [0, -404]
        ],
        34.0
      ),
      // 13. NEW IN v16: West Summit Triple-Stair Flank Ascent!
      westSummitFlankTo44m: fn(
        [
          [-48, -354], [-14, -354], [-14, -350], [-14, -376], [-14, -392], [-14, -404], [0, -404]
        ],
        34.0
      ),
      // 14. NEW IN v18: North Citadel High-Altitude East Flanking Cliff Sky-Loop (y=54m Bridge -> East Cliff Bastion -> Cliff Stair y=54->66m -> Pool Bridge -> y=66m Sanctuary!)
      northCitadelEastSkyLoop: fn(
        [
          [0, -576], [20, -576], [42.5, -576], [42.5, -622], [32, -622], [32, -636], [10, -636], [0, -636]
        ],
        54.0
      ),
      // 15. NEW IN v18: North Citadel High-Altitude West Flanking Cliff Sky-Loop!
      northCitadelWestSkyLoop: fn(
        [
          [0, -576], [-20, -576], [-42.5, -576], [-42.5, -622], [-32, -622], [-32, -636], [-10, -636], [0, -636]
        ],
        54.0
      )
    };
  });
  console.log('FULL CONTINUOUS WALK-GRAPH AUDIT:', JSON.stringify(fullCircuitAudits, null, 2));

  // Automated 290-point spline clearance audit + real-time interactive FPS benchmark!
  const splineAudit = await page.evaluate(() => window.__silverPalace.auditTourSpline(290));
  console.log('TOUR SPLINE AUDIT:', JSON.stringify(splineAudit));

  const fpsBench = await page.evaluate(async () => {
    const measure = async (viewId) => {
      window.__silverPalace.setView(viewId);
      const info = window.__silverPalace.getRenderInfo();
      const t0 = performance.now();
      for (let i = 0; i < 24; i++) {
        await new Promise((r) => requestAnimationFrame(r));
      }
      const elapsed = performance.now() - t0;
      return { viewId, avgFps: +(24000 / Math.max(elapsed, 1)).toFixed(1), ...info };
    };
    return [await measure('arcade'), await measure('west_garden'), await measure('summit_panorama')];
  });
  console.log('REAL-TIME PERF BENCHMARK:', JSON.stringify(fpsBench));

  if (errors.length) {
    console.error('ERRORS DETECTED:\n' + errors.join('\n'));
  } else {
    console.log('ZERO CONSOLE/PAGE ERRORS');
  }

  await browser.close();
} catch (err) {
  fatalErr = err;
  console.error('FATAL:', err);
} finally {
  server.kill('SIGTERM');
  process.exit(fatalErr || errors.length ? 1 : 0);
}
