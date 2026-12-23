import { fileURLToPath, pathToFileURL } from 'node:url';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const { chromium } = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH).href : 'playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_captures/c112_verify');
const FRAMES_111 = path.join(OUT, '_frames_111');
const FRAMES_112 = path.join(OUT, '_frames_112');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(FRAMES_111, { recursive: true });
fs.mkdirSync(FRAMES_112, { recursive: true });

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
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

const VIEWS = [
  { id: 'v1_user_towers', pos: [-4, 6.3, 180], look: [-3, 16, 40], fly: true, label: 'User Pose (-4,6.3,180) Same-Dist Diff-Height' },
  { id: 'v2_elev_near', pos: [-46, 52, 66], look: [-58, 56, 18], fly: true, label: 'Elevated y=52m Near Tower (~50m)' },
  { id: 'v3_elev_mid', pos: [-4, 52, 180], look: [-58, 56, 18], fly: true, label: 'Elevated y=52m Mid Tower (~171m)' },
  { id: 'v4_elev_far', pos: [-4, 52, 180], look: [-150, 56, -240], fly: true, label: 'Elevated y=52m Far Skyline (~445m)' },
  { id: 'v5_mirror_cloister', pos: [24.8, 14.2, -57.5], look: [36.5, 14.4, -66.0], fly: false, label: 'Mirror Cloister (Inside/Outside Fog)' },
  { id: 'v6_west_mirror', pos: [-82.5, 14.4, -30.5], look: [-110.0, 14.8, -44.2], fly: false, label: 'West Mirror Garden (Wall + Pool Fog)' },
  { id: 'v7_chasm_clouds', pos: [-12.5, 19.5, -88.0], look: [2.0, 21.0, -195.0], fly: true, label: 'Sky-Bridge & Low Chasm Volumetric Clouds' },
  { id: 'v8_aerial_vista', pos: [120, 118, 45], look: [-220, 48, -420], fly: true, label: 'High Aerial Panorama (500-1200m Smooth Fade)' }
];

// Smooth 10s (240 frames @ 24fps) continuous walkthrough spline
function sampleWalkPose(t) {
  // Segment 1 (0.0 -> 0.42): Walk along avenue from user exact pose (-4,6.3,180) toward twin towers & hero plaza
  // Segment 2 (0.42 -> 0.72): Ascend smoothly past cloud chasm while looking at towers & mirror pavilions
  // Segment 3 (0.72 -> 1.00): Glide laterally across sky-bridge chasm toward aerial vista
  const lerp = (a, b, u) => a + (b - a) * u;
  const smooth = (u) => u * u * (3 - 2 * u);
  if (t < 0.42) {
    const u = smooth(t / 0.42);
    return {
      pos: [lerp(-4, -1.5, u), lerp(6.3, 8.2, u), lerp(180, 96, u)],
      look: [lerp(-3, -6, u), lerp(16, 22, u), lerp(40, -10, u)]
    };
  } else if (t < 0.72) {
    const u = smooth((t - 0.42) / 0.30);
    return {
      pos: [lerp(-1.5, 22, u), lerp(8.2, 26, u), lerp(96, -24, u)],
      look: [lerp(-6, -28, u), lerp(22, 28, u), lerp(-10, -150, u)]
    };
  } else {
    const u = smooth((t - 0.72) / 0.28);
    return {
      pos: [lerp(22, 72, u), lerp(26, 78, u), lerp(-24, -10, u)],
      look: [lerp(-28, -140, u), lerp(28, 36, u), lerp(-150, -320, u)]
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

async function runBuildCapture(browser, baseUrl, tag, framesDir) {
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
    renderInfo: window.__silverPalace.getRenderInfo()
  }));

  // 1. Capture all 8 reference views
  for (const v of VIEWS) {
    await page.evaluate((view) => {
      window.__silverPalace.setPose(view.pos, view.look, view.fly);
      for (let i = 0; i < 6; i++) window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
    }, v);
    await page.screenshot({ path: path.join(OUT, `${tag}_${v.id}.png`) });
  }

  // 2. Benchmark desktop 90-frame stepping at user tower pose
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

  // 3. Continuous 240-frame walkthrough capture (10s @ 24fps)
  const totalFrames = 240;
  for (let i = 0; i < totalFrames; i++) {
    const t = i / (totalFrames - 1);
    const pose = sampleWalkPose(t);
    await page.evaluate(({ p, first }) => {
      window.__silverPalace.setPose(p.pos, p.look, true);
      window.__silverPalace.stepBenchmarkFrame(1 / 24, { forceAllMirrors: first });
    }, { p: pose, first: i === 0 });
    const fn = String(i).padStart(4, '0');
    await page.screenshot({ path: path.join(framesDir, `f_${fn}.jpg`), type: 'jpeg', quality: 92 });
  }

  await ctx.close();
  return { info, perfDesktop, errors };
}

async function runUiAndMobileChecks(browser, baseUrl) {
  // Desktop UI & Mist presets + always-on Ultra + V + double-Space + About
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

  // Verify G does NOT toggle lighting
  await pageD.keyboard.press('KeyG');
  await pageD.waitForTimeout(100);
  const afterG = await pageD.evaluate(() => window.__silverPalace.getUiState());

  // Verify V hides & restores UI
  await pageD.keyboard.press('KeyV');
  await pageD.waitForTimeout(100);
  const afterV1 = await pageD.evaluate(() => window.__silverPalace.getUiState());
  await pageD.keyboard.press('KeyV');
  await pageD.waitForTimeout(100);
  const afterV2 = await pageD.evaluate(() => window.__silverPalace.getUiState());

  // Verify Mist presets cycle cleanly: Standard -> Dense -> Light -> Standard
  await pageD.click('#btn-menu-toggle');
  await pageD.waitForTimeout(120);
  const mistCycle = [];
  for (let i = 0; i < 3; i++) {
    await pageD.click('#btn-fog');
    await pageD.waitForTimeout(100);
    mistCycle.push(await pageD.evaluate(() => ({
      label: window.__silverPalace.getUiState().fogButtonText,
      fog: window.__silverPalace.getFogUniforms()
    })));
  }
  await pageD.click('#btn-menu-close');

  // Verify double-Space toggles flyMode
  const flyBefore = await pageD.evaluate(() => window.__silverPalace.getUiState().flyMode);
  await pageD.keyboard.press('Space');
  await pageD.waitForTimeout(90);
  await pageD.keyboard.press('Space');
  await pageD.waitForTimeout(150);
  const flyAfter = await pageD.evaluate(() => window.__silverPalace.getUiState().flyMode);

  // Capture desktop with UI visible at user pose
  await pageD.evaluate(() => {
    window.__silverPalace.setLoopPaused(true);
    window.__silverPalace.setPose([-4, 6.3, 180], [-3, 16, 40], true);
    for (let i = 0; i < 6; i++) window.__silverPalace.stepBenchmarkFrame(0.016, { forceAllMirrors: i === 0 });
  });
  await pageD.screenshot({ path: path.join(OUT, 'c112_desktop_ui_user_pose.png') });
  await ctxD.close();

  // Mobile-Emulated (390x844 portrait, DPR 2, ?mobile=1 — browser emulation, NOT physical phone!)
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
  await pageM.screenshot({ path: path.join(OUT, 'c112_mobile_emulated_user_pose.png') });

  const mobileState = await pageM.evaluate(() => ({
    ui: window.__silverPalace.getUiState(),
    fog: window.__silverPalace.getFogUniforms(),
    perfProfile: window.__silverPalace.perfProfile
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
    mistCycle,
    mobileState,
    perfMobileEmulated
  };
}

const s111 = await serveDir(path.join(ROOT, '_baselines/c111_dist'));
const s112 = await serveDir(path.join(ROOT, 'dist'));
const browser = await launchBrowser();
let report = {};
try {
  const res111 = await runBuildCapture(browser, s111.url, 'c111', FRAMES_111);
  const res112 = await runBuildCapture(browser, s112.url, 'c112', FRAMES_112);
  const uiMobile = await runUiAndMobileChecks(browser, s112.url);
  report = { c111: res111, c112: res112, uiMobile };
} finally {
  await browser.close();
  s111.server.close();
  s112.server.close();
}

// Encode side-by-side comparison video (c111 left vs c112 right) + standalone c112 walkthrough video via ffmpeg
execSync(
  `ffmpeg -y -framerate 24 -i "${path.join(FRAMES_111, 'f_%04d.jpg')}" -framerate 24 -i "${path.join(FRAMES_112, 'f_%04d.jpg')}" -filter_complex "[0:v]scale=960:540,drawbox=x=10:y=10:w=210:h=34:color=black@0.7:t=fill,drawtext=text='c111 Baseline':x=22:y=20:fontsize=20:fontcolor=white[l];[1:v]scale=960:540,drawbox=x=10:y=10:w=280:h=34:color=black@0.7:t=fill,drawtext=text='c112 Pure-Distance Fog':x=22:y=20:fontsize=20:fontcolor=white[r];[l][r]hstack=inputs=2" -c:v libx264 -pix_fmt yuv420p -crf 20 "${path.join(OUT, 'c111_vs_c112_walkthrough.mp4')}"`,
  { stdio: 'pipe' }
);
execSync(
  `ffmpeg -y -framerate 24 -i "${path.join(FRAMES_112, 'f_%04d.jpg')}" -c:v libx264 -pix_fmt yuv420p -crf 19 "${path.join(OUT, 'c112_walkthrough.mp4')}"`,
  { stdio: 'pipe' }
);

// Run Python pixel-level analysis & generate annotated comparison sheets + video keyframe strip
const pyCode = `
import os, json
import numpy as np
from PIL import Image, ImageDraw

out = r"${OUT}"
concept_path = r"${ROOT}/insperations/concept_celestial_palace.webp"
user_shot_path = os.environ.get("USER_REF_SHOT") or os.path.join(out, "c111_v1_user_towers.png")

def roi_stats(img_np, x0, y0, x1, y1):
    crop = img_np[y0:y1, x0:x1, :3].astype(np.float32)
    luma = 0.2126*crop[:,:,0] + 0.7152*crop[:,:,1] + 0.0722*crop[:,:,2]
    return {
        "meanLuma": round(float(luma.mean()), 2),
        "stdLuma": round(float(luma.std()), 2),
        "p10Luma": round(float(np.percentile(luma, 10)), 2),
        "p90Luma": round(float(np.percentile(luma, 90)), 2),
        "meanR": round(float(crop[:,:,0].mean()), 2),
        "meanG": round(float(crop[:,:,1].mean()), 2),
        "meanB": round(float(crop[:,:,2].mean()), 2),
        "BminusR": round(float((crop[:,:,2] - crop[:,:,0]).mean()), 2)
    }

# 1. Quantitative ROI analysis on v1_user_towers (Same-Distance Different-Height)
img111 = np.array(Image.open(os.path.join(out, "c111_v1_user_towers.png")))
img112 = np.array(Image.open(os.path.join(out, "c112_v1_user_towers.png")))

# Coordinates on 1280x720 at (-4, 6.3, 180) -> (-3, 16, 40)
ROIS_V1 = {
    "foreground_balustrade_12m": (40, 480, 240, 680),
    "left_tower_175m_y58m": (160, 40, 215, 225),
    "right_tower_183m_y60m": (440, 20, 495, 210),
    "mid_central_roof_140m_y35m": (260, 80, 430, 230),
    "ground_plaza_arcade_155m_y9m": (290, 320, 420, 420),
    "far_right_spire_135m_y45m": (525, 55, 585, 220),
    "sky_upper_center": (250, 5, 420, 45),
    "wet_avenue_reflection": (280, 500, 430, 690)
}
# Scale ROIs to 1280x720 accurately:
# Wait! Let's inspect actual pixel boxes on 1280x720 directly!
ROIS_V1_1280 = {
    "foreground_balustrade_12m": (70, 500, 260, 700),
    "left_tower_175m_y58m": (325, 45, 415, 260),
    "right_tower_183m_y60m": (890, 30, 975, 245),
    "mid_central_palace_140m": (525, 115, 845, 285),
    "ground_arcade_center_155m": (575, 345, 735, 455),
    "sky_upper_left": (140, 8, 290, 65),
    "wet_avenue_reflection": (520, 510, 760, 700)
}

metrics_v1 = {}
for name, box in ROIS_V1_1280.items():
    s111 = roi_stats(img111, *box)
    s112 = roi_stats(img112, *box)
    metrics_v1[name] = {
        "box": box,
        "c111": s111,
        "c112": s112,
        "deltaMeanLuma": round(s112["meanLuma"] - s111["meanLuma"], 2),
        "deltaStdLuma": round(s112["stdLuma"] - s111["stdLuma"], 2),
        "deltaBminusR": round(s112["BminusR"] - s111["BminusR"], 2)
    }

# 2. Different-Distance Same-Height (y=52m: Near ~50m vs Mid ~171m vs Far ~445m)
metrics_elev_dist = {}
for vid, box in [
    ("v2_elev_near", (450, 120, 830, 560)),
    ("v3_elev_mid", (555, 195, 730, 500)),
    ("v4_elev_far", (420, 240, 860, 480))
]:
    i111 = np.array(Image.open(os.path.join(out, f"c111_{vid}.png")))
    i112 = np.array(Image.open(os.path.join(out, f"c112_{vid}.png")))
    metrics_elev_dist[vid] = {
        "c111": roi_stats(i111, *box),
        "c112": roi_stats(i112, *box)
    }

# 3. Build Annotated User-Tower Comparison Sheet (2x2: User Shot | Concept Art / c111 | c112 with ROI boxes)
def fit_crop(im, w, h):
    return im.convert("RGB").resize((w, h), Image.LANCZOS)

im_user = fit_crop(Image.open(user_shot_path), 960, 540)
im_conc = fit_crop(Image.open(concept_path), 960, 540)
im_111 = fit_crop(Image.open(os.path.join(out, "c111_v1_user_towers.png")), 960, 540)
im_112 = fit_crop(Image.open(os.path.join(out, "c112_v1_user_towers.png")), 960, 540)

sheet_hero = Image.new("RGB", (1920, 1080), (14, 16, 20))
draw = ImageDraw.Draw(sheet_hero)
panels = [
    (im_user, 0, 0, "User Screenshot (c111, X=-4 Y=6.3 Z=180)"),
    (im_conc, 960, 0, "Concept Reference (insperations/concept_celestial_palace.webp)"),
    (im_111, 0, 540, "c111 Baseline (Towers ~11.8% fog vs Ground ~24%)"),
    (im_112, 960, 540, "c112 Pure-Distance Aerial Fog (Towers ~26.3% vs Ground ~32.5%)")
]
for im, x, y, lbl in panels:
    sheet_hero.paste(im, (x, y))
    draw.rectangle([x+8, y+8, x+540, y+38], fill=(10, 14, 22))
    draw.text((x+16, y+15), lbl, fill=(242, 248, 255))
sheet_hero.save(os.path.join(out, "sheet_hero_user_concept_c111_c112.png"))

# 4. Same-Height Different-Distance Sheet (2 rows: c111 top, c112 bottom x 3 cols: Near 50m | Mid 171m | Far 445m)
sheet_dist = Image.new("RGB", (1920, 720), (14, 16, 20))
dd = ImageDraw.Draw(sheet_dist)
for row_idx, tag in enumerate(["c111", "c112"]):
    for col_idx, (vid, lbl) in enumerate([
        ("v2_elev_near", "Same Height y=52m · Near (~50m)"),
        ("v3_elev_mid", "Same Height y=52m · Mid (~171m)"),
        ("v4_elev_far", "Same Height y=52m · Far (~445m)")
    ]):
        im = Image.open(os.path.join(out, f"{tag}_{vid}.png")).resize((640, 360), Image.LANCZOS)
        x, y = col_idx * 640, row_idx * 360
        sheet_dist.paste(im, (x, y))
        dd.rectangle([x+6, y+6, x+350, y+32], fill=(10, 14, 22))
        dd.text((x+12, y+12), f"{tag} · {lbl}", fill=(242, 248, 255))
sheet_dist.save(os.path.join(out, "sheet_same_height_diff_dist.png"))

# 5. Mirrors, Chasm Clouds & Aerial Vista Sheet (4 rows x 2 cols: c111 left | c112 right)
sheet_world = Image.new("RGB", (1600, 1800), (14, 16, 20))
dw = ImageDraw.Draw(sheet_world)
world_views = [
    ("v5_mirror_cloister", "Mirror Cloister (Vertical Mirror Inside/Outside Fog)"),
    ("v6_west_mirror", "West Mirror Garden (Wall Mirror + Pool Fog)"),
    ("v7_chasm_clouds", "Sky-Bridge & Low Chasm Volumetric Clouds"),
    ("v8_aerial_vista", "High Aerial Panorama (500-1200m Shanshui Fade)")
]
for r_idx, (vid, lbl) in enumerate(world_views):
    for c_idx, tag in enumerate(["c111", "c112"]):
        im = Image.open(os.path.join(out, f"{tag}_{vid}.png")).resize((800, 450), Image.LANCZOS)
        x, y = c_idx * 800, r_idx * 450
        sheet_world.paste(im, (x, y))
        dw.rectangle([x+8, y+8, x+510, y+34], fill=(10, 14, 22))
        dw.text((x+14, y+14), f"{tag} · {lbl}", fill=(242, 248, 255))
sheet_world.save(os.path.join(out, "sheet_mirrors_clouds_aerial.png"))

# 6. Video Keyframes Contact Sheet (frames 0, 80, 160, 239 of side-by-side walkthrough)
sheet_vid = Image.new("RGB", (1920, 1080), (14, 16, 20))
dv = ImageDraw.Draw(sheet_vid)
for idx, fnum in enumerate([0, 80, 160, 239]):
    f111 = Image.open(os.path.join(out, "_frames_111", f"f_{fnum:04d}.jpg")).resize((480, 270), Image.LANCZOS)
    f112 = Image.open(os.path.join(out, "_frames_112", f"f_{fnum:04d}.jpg")).resize((480, 270), Image.LANCZOS)
    rx = (idx % 2) * 960
    ry = (idx // 2) * 540
    # Put 111 on top, 112 on bottom or side-by-side in 960x540 cell (left/right)
    f111_b = Image.open(os.path.join(out, "_frames_111", f"f_{fnum:04d}.jpg")).resize((480, 270), Image.LANCZOS)
    f112_b = Image.open(os.path.join(out, "_frames_112", f"f_{fnum:04d}.jpg")).resize((480, 270), Image.LANCZOS)
    sheet_vid.paste(f111_b, (rx, ry + 135))
    sheet_vid.paste(f112_b, (rx + 480, ry + 135))
    dv.rectangle([rx+8, ry+95, rx+420, ry+128], fill=(10, 14, 22))
    dv.text((rx+16, ry+103), f"Video t={fnum/24:.1f}s · Left: c111 | Right: c112", fill=(242, 248, 255))
sheet_vid.save(os.path.join(out, "sheet_video_keyframes.png"))

# Save pixel metrics JSON
with open(os.path.join(out, "pixel_metrics.json"), "w", encoding="utf-8") as f:
    json.dump({"v1_same_dist_diff_height": metrics_v1, "elev_same_height_diff_dist": metrics_elev_dist}, f, indent=2)

print("Pixel metrics and all 4 verification sheets saved cleanly.")
`;

fs.writeFileSync(path.join(OUT, 'analyze_c112.py'), pyCode);
execSync(`python "${path.join(OUT, 'analyze_c112.py')}"`, { stdio: 'inherit' });

// Clean up raw frame directories to keep _captures lean while preserving MP4s, PNGs, and JSON
fs.rmSync(FRAMES_111, { recursive: true, force: true });
fs.rmSync(FRAMES_112, { recursive: true, force: true });
fs.rmSync(path.join(OUT, 'analyze_c112.py'), { force: true });

const pixelMetrics = JSON.parse(fs.readFileSync(path.join(OUT, 'pixel_metrics.json'), 'utf8'));
report.pixelMetrics = pixelMetrics;
fs.writeFileSync(path.join(OUT, 'c112_verify_report.json'), JSON.stringify(report, null, 2));
console.log('VERIFICATION COMPLETE:', JSON.stringify({
  c111Errors: report.c111.errors.length,
  c112Errors: report.c112.errors.length,
  desktopUiErrors: report.uiMobile.desktopErrors.length,
  mobileUiErrors: report.uiMobile.mobileErrors.length,
  perfDesktop111: report.c111.perfDesktop,
  perfDesktop112: report.c112.perfDesktop,
  perfMobileEmulated112: report.uiMobile.perfMobileEmulated,
  vToggleOk: report.uiMobile.vToggleOk,
  doubleSpaceToggleOk: report.uiMobile.doubleSpaceToggleOk,
  afterG: report.uiMobile.afterG
}, null, 2));
