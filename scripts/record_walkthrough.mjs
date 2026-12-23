import { fileURLToPath } from 'node:url';
import { chromium } from './_resolve_playwright.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outName = process.argv[2] || 'silver_palace_celestial_walkthrough_1080p.mp4';
const outVideo = path.isAbsolute(outName) ? outName : path.join(projectDir, outName);
if (fs.existsSync(outVideo)) {
  throw new Error(`Refusing to overwrite existing video file: ${outVideo}`);
}
const fps = 30;
const durationSec = Number(process.argv[3] || 54);
const totalFrames = fps * durationSec;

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

const ffmpeg = spawn(
  'ffmpeg',
  [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(fps),
    '-i', '-',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '18',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    outVideo
  ],
  { stdio: ['pipe', 'ignore', 'pipe'] }
);

let ffmpegErr = '';
ffmpeg.stderr.on('data', (d) => {
  ffmpegErr += d.toString();
});

let fatal = null;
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
  const cdp = await page.context().newCDPSession(page);

  await page.goto('http://127.0.0.1:5318/?ui=0', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => window.__silverPalace && window.__silverPalace.ready, { timeout: 30000 });
  await page.waitForTimeout(800);

  const tStart = Date.now();
  for (let i = 0; i < totalFrames; i++) {
    const u = i / (totalFrames - 1);
    // Smooth ease-in-out ends so start and finish glide serenely
    const eased = u < 0.04 ? (u / 0.04) * (u / 0.04) * 0.04 : u > 0.96 ? 1 - Math.pow((1 - u) / 0.04, 2) * 0.04 : u;
    const simTime = i / fps;

    await page.evaluate(
      ([t, st]) => {
        window.__silverPalace.setTourAt(t, st);
      },
      [eased, simTime]
    );

    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
    const buf = Buffer.from(data, 'base64');
    if (!ffmpeg.stdin.write(buf)) {
      await new Promise((res) => ffmpeg.stdin.once('drain', res));
    }

    if ((i + 1) % 180 === 0 || i === totalFrames - 1) {
      const elapsed = ((Date.now() - tStart) / 1000).toFixed(1);
      console.log(`Recorded frame ${i + 1}/${totalFrames} (${Math.round(((i + 1) / totalFrames) * 100)}%) in ${elapsed}s`);
    }
  }

  ffmpeg.stdin.end();
  await new Promise((resolve, reject) => {
    ffmpeg.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}\n${ffmpegErr.slice(-600)}`))));
  });

  const stat = fs.statSync(outVideo);
  console.log(`VIDEO READY: ${outVideo} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
  await browser.close();
} catch (err) {
  fatal = err;
  console.error('RECORD ERROR:', err);
} finally {
  server.kill('SIGTERM');
  process.exit(fatal ? 1 : 0);
}
