import { fileURLToPath, pathToFileURL } from 'node:url';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const { chromium } = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH).href : 'playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_captures/c113_verify');
const F112 = path.join(OUT, '_frames_112');
const F113 = path.join(OUT, '_frames_113');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(F112, { recursive: true });
fs.mkdirSync(F113, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json'
};

function serveDir(dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      let filePath = path.join(dir, cleanUrl === '/' ? 'index.html' : cleanUrl);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(dir, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

const VIEWS = [
  { id: 'v1_avenue', pos: [-4, 6.3, 180], look: [-3, 16, 40], fly: true, label: 'South Avenue (-4,6.3,180) · Silver, Wire Eaves & c112 Fog' },
  { id: 'v2_plinth_user', pos: [-26.5, 13.8, 42.0], look: [-56.0, 21.0, 16.0], fly: false, label: 'Hero Bastion Plinth · Carved Ashlar Stonework Restored' },
  { id: 'v3_eaves_filigree', pos: [-6.4, 12.1, 22.8], look: [-2.8, 14.5, 18.2], fly: true, label: 'Eave Brackets & Filigree · Multi-Alloy Specular & Crevices' },
  { id: 'v4_mirror_cloister', pos: [24.8, 14.2, -57.5], look: [36.5, 14.4, -66.0], fly: false, label: 'Mirror Cloister · Live Vertical Mirror, Columns & Stone' },
  { id: 'v5_hero_pavilion', pos: [-13.2, 11.4, 34.8], look: [0.6, 14.5, 15.2], fly: true, label: 'Hero Pavilion · Raking Daylight & Wire-Lace Roof' },
  { id: 'v6_chasm_clouds', pos: [-12.5, 19.5, -88.0], look: [2.0, 21.0, -195.0], fly: true, label: 'Sky-Bridge · Volumetric Clouds, Wire Occlusion & Bastions' },
  { id: 'v7_west_mirror', pos: [-82.5, 14.4, -30.5], look: [-110.0, 14.8, -44.2], fly: false, label: 'West Mirror Garden · Pool & Vertical Wall Consistency' },
  { id: 'v8_aerial_vista', pos: [120, 118, 45], look: [-220, 48, -420], fly: true, label: 'High Aerial Panorama · Far Light Plinths & c112 Shanshui Fog' }
];

// 10s (240 frames @ 24fps) continuous walkthrough highlighting all 3 c113 visual upgrades:
// 0.00-0.30: South Avenue -> Paifang filigree & sunlit wire eaves
// 0.30-0.60: Approach Hero Bastion Plinth & Pavilion (ashlar masonry + sculpted silver)
// 0.60-0.82: Mirror Cloister live vertical mirror lateral glide
// 0.82-1.00: Sky-Bridge chasm clouds & layered distant skyline
function sampleWalkPose(t) {
  const lerp = (a, b, u) => a + (b - a) * u;
  const smooth = (u) => u * u * (3 - 2 * u);
  if (t < 0.30) {
    const u = smooth(t / 0.30);
    return {
      pos: [lerp(-4, -2, u), lerp(6.3, 9.8, u), lerp(180, 92, u)],
      look: [lerp(-3, -4, u), lerp(16, 17, u), lerp(40, 8, u)]
    };
  } else if (t < 0.60) {
    const u = smooth((t - 0.30) / 0.30);
    return {
      pos: [lerp(-18, -28, u), lerp(12.2, 14.5, u), lerp(46, 36, u)],
      look: [lerp(-44, -56, u), lerp(18, 21, u), lerp(18, 16, u)]
    };
  } else if (t < 0.82) {
    const u = smooth((t - 0.60) / 0.22);
    return {
      pos: [lerp(24.2, 26.8, u), lerp(14.2, 14.3, u), lerp(-54.0, -64.0, u)],
      look: [lerp(36.0, 38.0, u), lerp(14.5, 14.8, u), lerp(-62.0, -76.0, u)]
    };
  } else {
    const u = smooth((t - 0.82) / 0.18);
    return {
      pos: [lerp(-14, -6, u), lerp(19.5, 28.0, u), lerp(-86, -108, u)],
      look: [lerp(2, -18, u), lerp(20.5, 24.0, u), lerp(-195, -245, u)]
    };
  }
}

async function launchBrowser() {
  return chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=d3d11',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--disable-gpu-sandbox',
      '--window-size=1280,720'
    ]
  });
}

async function captureBuild(browser, baseUrl, tag, framesDir) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });

  await page.goto(`${baseUrl}/?ui=0`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__silverPalace && window.__silverPalace.ready, { timeout: 60000 });
  await page.evaluate(() => {
    document.getElementById('loading-overlay')?.remove();
    window.__silverPalace.setLoopPaused(true);
  });

  const info = await page.evaluate(() => ({
    version: window.__silverPalace.version,
    perfProfile: window.__silverPalace.perfProfile,
    fogUniforms: window.__silverPalace.getFogUniforms ? window.__silverPalace.getFogUniforms() : null,
    renderInfo: window.__silverPalace.getRenderInfo(),
    shaderStats: window.__silverPalace.getShaderStats()
  }));

  for (const v of VIEWS) {
    await page.evaluate((view) => {
      window.__silverPalace.setPose(view.pos, view.look, view.fly);
      for (let i = 0; i < 6; i++) window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
    }, v);
    await page.screenshot({ path: path.join(OUT, `${tag}_${v.id}.png`) });
  }

  // Desktop 90-frame stepping benchmark (moving camera along South Avenue + head turn)
  const perfDesktop = await page.evaluate(() => {
    window.__silverPalace.setPose([-4, 6.3, 180], [-3, 16, 40], true);
    for (let i = 0; i < 10; i++) window.__silverPalace.stepBenchmarkFrame(0.016, { yawDelta: 0.004 });
    const times = [];
    for (let i = 0; i < 90; i++) {
      const t0 = performance.now();
      window.__silverPalace.stepBenchmarkFrame(0.016, { yawDelta: 0.006, forwardDist: 0.12 });
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    return {
      avgMs: +avg.toFixed(2),
      p50Ms: +times[Math.floor(times.length * 0.5)].toFixed(2),
      p95Ms: +times[Math.floor(times.length * 0.95)].toFixed(2),
      approxFps: +(1000 / avg).toFixed(1)
    };
  });

  // 240-frame walkthrough video capture
  const totalFrames = 240;
  for (let i = 0; i < totalFrames; i++) {
    const t = i / (totalFrames - 1);
    const pose = sampleWalkPose(t);
    await page.evaluate(({ p, force }) => {
      window.__silverPalace.setPose(p.pos, p.look, true);
      window.__silverPalace.stepBenchmarkFrame(1 / 24, { forceAllMirrors: force });
    }, { p: pose, force: i === 0 || i === 72 || i === 144 || i === 197 });
    const fn = String(i).padStart(4, '0');
    await page.screenshot({ path: path.join(framesDir, `f_${fn}.jpg`), type: 'jpeg', quality: 92 });
  }

  await ctx.close();
  return { info, perfDesktop, errors };
}

async function runUiAndMobileChecks(browser, baseUrl) {
  const ctxD = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const pageD = await ctxD.newPage();
  const desktopErrors = [];
  pageD.on('pageerror', (e) => desktopErrors.push(String(e)));
  pageD.on('console', (m) => { if (m.type() === 'error') desktopErrors.push(m.text()); });

  await pageD.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await pageD.waitForFunction(() => window.__silverPalace && window.__silverPalace.ready, { timeout: 60000 });
  await pageD.evaluate(() => document.getElementById('loading-overlay')?.remove());
  await pageD.waitForTimeout(200);

  const bootState = await pageD.evaluate(() => ({
    ui: window.__silverPalace.getUiState(),
    fog: window.__silverPalace.getFogUniforms()
  }));

  await pageD.keyboard.press('KeyG');
  await pageD.waitForTimeout(100);
  const afterG = await pageD.evaluate(() => window.__silverPalace.getUiState());

  await pageD.keyboard.press('KeyV');
  await pageD.waitForTimeout(100);
  const afterV1 = await pageD.evaluate(() => window.__silverPalace.getUiState());
  await pageD.keyboard.press('KeyV');
  await pageD.waitForTimeout(100);
  const afterV2 = await pageD.evaluate(() => window.__silverPalace.getUiState());

  const flyBefore = await pageD.evaluate(() => window.__silverPalace.getUiState().flyMode);
  await pageD.keyboard.press('Space');
  await pageD.waitForTimeout(90);
  await pageD.keyboard.press('Space');
  await pageD.waitForTimeout(150);
  const flyAfter = await pageD.evaluate(() => window.__silverPalace.getUiState().flyMode);

  // Verify About opens cleanly
  await pageD.click('#btn-readme');
  await pageD.waitForTimeout(120);
  const aboutOpened = await pageD.evaluate(() => window.__silverPalace.getUiState().readmeOpen);
  await pageD.click('#btn-readme-close');

  // Verify Mist presets still cycle cleanly around c112 defaults
  await pageD.click('#btn-menu-toggle');
  await pageD.waitForTimeout(100);
  const mistLabels = [];
  for (let i = 0; i < 3; i++) {
    await pageD.click('#btn-fog');
    await pageD.waitForTimeout(80);
    mistLabels.push(await pageD.evaluate(() => window.__silverPalace.getUiState().fogButtonText));
  }
  await pageD.click('#btn-menu-close');
  await ctxD.close();

  // Mobile-emulated check (390x844 DPR2 ?mobile=1 — desktop Chrome emulation, NOT physical phone!)
  const ctxM = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true
  });
  const pageM = await ctxM.newPage();
  const mobileErrors = [];
  pageM.on('pageerror', (e) => mobileErrors.push(String(e)));
  pageM.on('console', (m) => { if (m.type() === 'error') mobileErrors.push(m.text()); });

  await pageM.goto(`${baseUrl}/?mobile=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await pageM.waitForFunction(() => window.__silverPalace && window.__silverPalace.ready, { timeout: 60000 });
  await pageM.evaluate(() => {
    document.getElementById('loading-overlay')?.remove();
    window.__silverPalace.setLoopPaused(true);
    window.__silverPalace.setPose([-4, 6.3, 180], [-3, 16, 40], true);
    for (let i = 0; i < 6; i++) window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
  });
  await pageM.screenshot({ path: path.join(OUT, 'c113_mobile_emulated_avenue.png') });

  const mobileState = await pageM.evaluate(() => ({
    ui: window.__silverPalace.getUiState(),
    perfProfile: window.__silverPalace.perfProfile,
    renderInfo: window.__silverPalace.getRenderInfo()
  }));

  const perfMobileEmulated = await pageM.evaluate(() => {
    const times = [];
    for (let i = 0; i < 60; i++) {
      const t0 = performance.now();
      window.__silverPalace.stepBenchmarkFrame(0.016, { yawDelta: 0.006, forwardDist: 0.10 });
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    return {
      note: 'Desktop Chrome mobile emulation (390x844 DPR2 ?mobile=1), NOT physical smartphone hardware',
      avgMs: +avg.toFixed(2),
      p50Ms: +times[Math.floor(times.length * 0.5)].toFixed(2),
      p95Ms: +times[Math.floor(times.length * 0.95)].toFixed(2),
      approxFps: +(1000 / avg).toFixed(1)
    };
  });
  await ctxM.close();

  return {
    desktopErrors,
    mobileErrors,
    bootState,
    afterG: { ultraQuality: afterG.ultraQuality, gtaoEnabled: afterG.gtaoEnabled },
    vToggleOk: afterV1.uiCollapsed === true && afterV2.uiCollapsed === false,
    doubleSpaceToggleOk: flyBefore !== flyAfter,
    aboutOpened,
    mistLabels,
    mobileState,
    perfMobileEmulated
  };
}

const s112 = await serveDir(path.join(ROOT, '_baselines/c112_dist'));
const s113 = await serveDir(path.join(ROOT, 'dist'));
const browser = await launchBrowser();
let report = {};
try {
  const res112 = await captureBuild(browser, s112.url, 'c112', F112);
  const res113 = await captureBuild(browser, s113.url, 'c113', F113);
  const uiMobile = await runUiAndMobileChecks(browser, s113.url);
  report = { c112: res112, c113: res113, uiMobile };
} finally {
  await browser.close();
  s112.server.close();
  s113.server.close();
}

// Encode side-by-side comparison video (c112 left vs c113 right) + standalone c113 MP4
execSync(
  `ffmpeg -y -framerate 24 -i "${path.join(F112, 'f_%04d.jpg')}" -framerate 24 -i "${path.join(F113, 'f_%04d.jpg')}" -filter_complex "[0:v]scale=960:540,drawbox=x=10:y=10:w=210:h=34:color=black@0.7:t=fill,drawtext=text='c112 Baseline':x=22:y=20:fontsize=20:fontcolor=white[l];[1:v]scale=960:540,drawbox=x=10:y=10:w=310:h=34:color=black@0.7:t=fill,drawtext=text='c113 Material & Plinth Polish':x=22:y=20:fontsize=20:fontcolor=white[r];[l][r]hstack=inputs=2" -c:v libx264 -pix_fmt yuv420p -crf 20 "${path.join(OUT, 'c112_vs_c113_walkthrough.mp4')}"`,
  { stdio: 'pipe' }
);
execSync(
  `ffmpeg -y -framerate 24 -i "${path.join(F113, 'f_%04d.jpg')}" -c:v libx264 -pix_fmt yuv420p -crf 19 "${path.join(OUT, 'c113_walkthrough.mp4')}"`,
  { stdio: 'pipe' }
);

// Python quantitative analysis + comparison sheets
const pyCode = `
import os, json
import numpy as np
from PIL import Image, ImageDraw

out = r"${OUT}"
concept = r"${ROOT}/insperations/concept_celestial_palace.webp"
user_plinth = os.environ.get("USER_REF_SHOT") or os.path.join(out, "c112_v2_plinth_user.png")

def stats(arr, box=None):
    if box is not None:
        x0, y0, x1, y1 = box
        crop = arr[y0:y1, x0:x1, :3].astype(np.float32)
    else:
        crop = arr[:, :, :3].astype(np.float32)
    luma = 0.2126*crop[:,:,0] + 0.7152*crop[:,:,1] + 0.0722*crop[:,:,2]
    gx = np.abs(np.diff(luma, axis=1)).mean()
    gy = np.abs(np.diff(luma, axis=0)).mean()
    dark_mask = luma < 110.0
    shadow_br = float((crop[:,:,2] - crop[:,:,0])[dark_mask].mean()) if dark_mask.any() else 0.0
    return {
        "meanLuma": round(float(luma.mean()), 2),
        "stdLuma": round(float(luma.std()), 2),
        "p05Luma": round(float(np.percentile(luma, 5)), 2),
        "p95Luma": round(float(np.percentile(luma, 95)), 2),
        "p99Luma": round(float(np.percentile(luma, 99)), 2),
        "deadBlackPct": round(float((luma < 12.0).mean() * 100.0), 3),
        "edgeGrad": round(float(gx + gy), 3),
        "BminusR": round(float((crop[:,:,2] - crop[:,:,0]).mean()), 2),
        "shadowBminusR": round(shadow_br, 2)
    }

metrics = {}
# 1. Bastion Plinth Lower Tier Masonry Texture Restoration (shaded flat wall ROI on v2_plinth_user)
p112 = np.array(Image.open(os.path.join(out, "c112_v2_plinth_user.png")))
p113 = np.array(Image.open(os.path.join(out, "c113_v2_plinth_user.png")))
metrics["plinth_lower_tier_left"] = {
    "c112": stats(p112, (285, 545, 505, 695)),
    "c113": stats(p113, (285, 545, 505, 695))
}
metrics["plinth_lower_tier_lit"] = {
    "c112": stats(p112, (525, 535, 860, 625)),
    "c113": stats(p113, (525, 535, 860, 625))
}

# 2. Silver Eaves, Dougong Brackets & Filigree Dynamic Range + Shadow Neutrality
e112 = np.array(Image.open(os.path.join(out, "c112_v3_eaves_filigree.png")))
e113 = np.array(Image.open(os.path.join(out, "c113_v3_eaves_filigree.png")))
metrics["eaves_brackets_full"] = {"c112": stats(e112), "c113": stats(e113)}
metrics["eaves_dougong_core"] = {"c112": stats(e112, (390, 120, 620, 420)), "c113": stats(e113, (390, 120, 620, 420))}

# 3. Mirror Cloister (Columns, Stone, Vertical Mirror)
m112 = np.array(Image.open(os.path.join(out, "c112_v4_mirror_cloister.png")))
m113 = np.array(Image.open(os.path.join(out, "c113_v4_mirror_cloister.png")))
metrics["mirror_cloister_full"] = {"c112": stats(m112), "c113": stats(m113)}

# 4. South Avenue (Sky & c112 Tower Fog Preservation + Foreground Silver Contrast)
a112 = np.array(Image.open(os.path.join(out, "c112_v1_avenue.png")))
a113 = np.array(Image.open(os.path.join(out, "c113_v1_avenue.png")))
metrics["avenue_sky"] = {"c112": stats(a112, (140, 8, 290, 65)), "c113": stats(a113, (140, 8, 290, 65))}
metrics["avenue_left_tower_175m"] = {"c112": stats(a112, (325, 45, 415, 260)), "c113": stats(a113, (325, 45, 415, 260))}
metrics["avenue_foreground_paifang"] = {"c112": stats(a112, (410, 210, 880, 460)), "c113": stats(a113, (410, 210, 880, 460))}

# Sheet 1: Concept Art + User Plinth Reference vs c112 vs c113 Hero Sheet (2x2)
sh1 = Image.new("RGB", (1920, 1080), (14, 16, 20))
d1 = ImageDraw.Draw(sh1)
for im_p, x, y, lbl in [
    (concept, 0, 0, "Concept Reference (insperations/concept_celestial_palace.webp)"),
    (os.path.join(out, "c113_v1_avenue.png"), 960, 0, "c113 South Avenue (Multi-Alloy Silver, Wire Lace & c112 Fog)"),
    (user_plinth, 0, 540, "User Reported Flat Plinth (c111/c112 outerPlinthSlate)"),
    (os.path.join(out, "c113_v2_plinth_user.png"), 960, 540, "c113 Hero Bastion Plinth (Carved Ashlar Stonework Restored)")
]:
    im = Image.open(im_p).convert("RGB").resize((960, 540), Image.LANCZOS)
    sh1.paste(im, (x, y))
    d1.rectangle([x+8, y+8, x+570, y+38], fill=(10, 14, 22))
    d1.text((x+16, y+15), lbl, fill=(242, 248, 255))
sh1.save(os.path.join(out, "sheet_hero_concept_plinth_c113.png"))

# Sheet 2: Close-Up Material Separation & Lighting (4 rows x 2 cols: c112 | c113)
sh2 = Image.new("RGB", (1600, 1800), (14, 16, 20))
d2 = ImageDraw.Draw(sh2)
for r, (vid, lbl) in enumerate([
    ("v1_avenue", "South Avenue (Silver, Wire Eaves, Wet Floor, c112 Fog)"),
    ("v2_plinth_user", "Hero Bastion Plinth (Lower Tier Ashlar Restoration)"),
    ("v3_eaves_filigree", "Eave Brackets & Filigree (Burnished vs Brushed vs Pewter)"),
    ("v5_hero_pavilion", "Hero Pavilion (Raking Sunbeams & Wire-Lace Roof)")
]):
    for c, bid in enumerate(["c112", "c113"]):
        im = Image.open(os.path.join(out, f"{bid}_{vid}.png")).resize((800, 450), Image.LANCZOS)
        x, y = c * 800, r * 450
        sh2.paste(im, (x, y))
        d2.rectangle([x+8, y+8, x+540, y+34], fill=(10, 14, 22))
        d2.text((x+14, y+14), f"{bid} · {lbl}", fill=(242, 248, 255))
sh2.save(os.path.join(out, "sheet_materials_plinth_lighting.png"))

# Sheet 3: Mirrors, Volumetric Clouds & High Aerial Far Light Plinths (4 rows x 2 cols: c112 | c113)
sh3 = Image.new("RGB", (1600, 1800), (14, 16, 20))
d3 = ImageDraw.Draw(sh3)
for r, (vid, lbl) in enumerate([
    ("v4_mirror_cloister", "Mirror Cloister (Vertical Mirror Inside/Outside + Stone)"),
    ("v7_west_mirror", "West Mirror Garden (Wall Mirror + Calm Pool)"),
    ("v6_chasm_clouds", "Sky-Bridge (Chasm Volumetric Clouds + Wire Occlusion)"),
    ("v8_aerial_vista", "High Aerial Vista (Far Light Plinths + c112 Fog)")
]):
    for c, bid in enumerate(["c112", "c113"]):
        im = Image.open(os.path.join(out, f"{bid}_{vid}.png")).resize((800, 450), Image.LANCZOS)
        x, y = c * 800, r * 450
        sh3.paste(im, (x, y))
        d3.rectangle([x+8, y+8, x+540, y+34], fill=(10, 14, 22))
        d3.text((x+14, y+14), f"{bid} · {lbl}", fill=(242, 248, 255))
sh3.save(os.path.join(out, "sheet_mirrors_clouds_aerial.png"))

# Sheet 4: Video Keyframes Contact Sheet (t=0s, 3.5s, 7.0s, 9.8s · Left c112 | Right c113)
sh4 = Image.new("RGB", (1920, 1080), (14, 16, 20))
d4 = ImageDraw.Draw(sh4)
for idx, fnum in enumerate([0, 84, 168, 235]):
    f112 = Image.open(os.path.join(out, "_frames_112", f"f_{fnum:04d}.jpg")).resize((480, 270), Image.LANCZOS)
    f113 = Image.open(os.path.join(out, "_frames_113", f"f_{fnum:04d}.jpg")).resize((480, 270), Image.LANCZOS)
    rx = (idx % 2) * 960
    ry = (idx // 2) * 540
    sh4.paste(f112, (rx, ry + 135))
    sh4.paste(f113, (rx + 480, ry + 135))
    d4.rectangle([rx+8, ry+95, rx+430, ry+128], fill=(10, 14, 22))
    d4.text((rx+16, ry+103), f"Video t={fnum/24:.1f}s · Left: c112 | Right: c113", fill=(242, 248, 255))
sh4.save(os.path.join(out, "sheet_video_keyframes.png"))

with open(os.path.join(out, "pixel_metrics.json"), "w", encoding="utf-8") as f:
    json.dump(metrics, f, indent=2)
print("Saved c113 pixel metrics and all 4 comparison sheets.")
`;

fs.writeFileSync(path.join(OUT, 'analyze_c113.py'), pyCode);
execSync(`python "${path.join(OUT, 'analyze_c113.py')}"`, { stdio: 'inherit' });

fs.rmSync(F112, { recursive: true, force: true });
fs.rmSync(F113, { recursive: true, force: true });
fs.rmSync(path.join(OUT, 'analyze_c113.py'), { force: true });

report.pixelMetrics = JSON.parse(fs.readFileSync(path.join(OUT, 'pixel_metrics.json'), 'utf8'));
fs.writeFileSync(path.join(OUT, 'c113_verify_report.json'), JSON.stringify(report, null, 2));
console.log('C113 VERIFICATION COMPLETE:', JSON.stringify({
  c112Errors: report.c112.errors.length,
  c113Errors: report.c113.errors.length,
  desktopUiErrors: report.uiMobile.desktopErrors.length,
  mobileUiErrors: report.uiMobile.mobileErrors.length,
  renderInfo112: report.c112.info.renderInfo,
  renderInfo113: report.c113.info.renderInfo,
  perfDesktop112: report.c112.perfDesktop,
  perfDesktop113: report.c113.perfDesktop,
  perfMobileEmulated113: report.uiMobile.perfMobileEmulated,
  controls: {
    afterG: report.uiMobile.afterG,
    vToggleOk: report.uiMobile.vToggleOk,
    doubleSpaceToggleOk: report.uiMobile.doubleSpaceToggleOk,
    aboutOpened: report.uiMobile.aboutOpened,
    mistLabels: report.uiMobile.mistLabels
  }
}, null, 2));
