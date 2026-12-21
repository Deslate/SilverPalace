import os
import sys
import json
import numpy as np
from PIL import Image, ImageDraw

TAG = sys.argv[1] if len(sys.argv) > 1 else 'c92'
ROOT = rf'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\ground_jitter_{TAG}'
BURSTS = os.path.join(ROOT, 'bursts')
K_DIR = os.path.join(ROOT, 'kymographs')
os.makedirs(K_DIR, exist_ok=True)

with open(os.path.join(ROOT, 'jitter_telemetry.json')) as f:
    telem = json.load(f)

summary = {}
print(f'\n=== Ground Reflection Jitter Isolation Analysis ({TAG}) ===')
for case_id in sorted(os.listdir(BURSTS)):
    cdir = os.path.join(BURSTS, case_id)
    if not os.path.isdir(cdir):
        continue
    files = sorted([x for x in os.listdir(cdir) if x.endswith('.png')])
    frames = []
    for fn in files:
        arr = np.asarray(Image.open(os.path.join(cdir, fn)).convert('RGB'), dtype=np.float32)
        frames.append(arr)
    H, W, _ = frames[0].shape
    # Ground reflection ROI: lower-middle wet marble avenue / reflecting pool / courtyard floor
    y0, y1 = int(H * 0.62), int(H * 0.96)
    x0, x1 = int(W * 0.22), int(W * 0.78)
    rois = [fr[y0:y1, x0:x1] for fr in frames]
    lumas = [r[:, :, 0] * 0.299 + r[:, :, 1] * 0.587 + r[:, :, 2] * 0.114 for r in rois]

    # 1st derivative (frame-to-frame motion delta)
    d1 = [float(np.abs(lumas[i] - lumas[i - 1]).mean()) for i in range(1, len(lumas))]
    # 2nd temporal derivative |I[t+1] - 2*I[t] + I[t-1]| (pure temporal acceleration / step-jump / flicker / jitter!)
    d2_maps = [np.abs(lumas[i + 1] - 2.0 * lumas[i] + lumas[i - 1]) for i in range(1, len(lumas) - 1)]
    d2_mean = [float(m.mean()) for m in d2_maps]
    d2_p95 = [float(np.percentile(m, 95)) for m in d2_maps]
    # Temporal jerk (sign reversals per pixel: (I[t+1]-I[t])*(I[t]-I[t-1]) < 0 -> oscillating flicker/shimmer!)
    osc_rates = []
    osc_amps = []
    for i in range(1, len(lumas) - 1):
        a = lumas[i] - lumas[i - 1]
        b = lumas[i + 1] - lumas[i]
        rev = (a * b) < -1.0  # genuine sign reversal > 1 luma^2
        osc_rates.append(float(rev.mean() * 100.0))
        osc_amps.append(float(np.where(rev, np.minimum(np.abs(a), np.abs(b)), 0.0).mean()))

    # Spike ratio: max(d1) / median(d1) catches discrete mirror-refresh jumps!
    med_d1 = float(np.median(d1)) if d1 else 0.0
    max_d1 = float(np.max(d1)) if d1 else 0.0
    spike_ratio = max_d1 / max(med_d1, 1e-4)

    # Correlate d1 on mirror-refresh frames (sheenAge==0 or r0Age==0) vs non-refresh frames!
    t_rows = telem.get(case_id, [])
    refresh_d1, hold_d1 = [], []
    is_wg = 'westgarden' in case_id
    for idx in range(1, len(d1) + 1):
        if idx < len(t_rows):
            age = t_rows[idx].get('r0Age') if is_wg else t_rows[idx].get('sheenAge')
            if age == 0:
                refresh_d1.append(d1[idx - 1])
            elif age is not None and age > 0:
                hold_d1.append(d1[idx - 1])

    rec = {
        'd1_mean': round(float(np.mean(d1)), 2),
        'd1_med': round(med_d1, 2),
        'd1_max': round(max_d1, 2),
        'spike_ratio': round(spike_ratio, 2),
        'd2_mean': round(float(np.mean(d2_mean)), 2),
        'd2_max': round(float(np.max(d2_mean)), 2),
        'd2_p95_avg': round(float(np.mean(d2_p95)), 2),
        'osc_pct': round(float(np.mean(osc_rates)), 2),
        'osc_amp': round(float(np.mean(osc_amps)), 3),
        'refresh_d1': round(float(np.mean(refresh_d1)), 2) if refresh_d1 else None,
        'hold_d1': round(float(np.mean(hold_d1)), 2) if hold_d1 else None,
        'refresh_count': len(refresh_d1),
        'hold_count': len(hold_d1),
    }
    summary[case_id] = rec
    print(
        f'  {case_id:34s} | d1={rec["d1_mean"]:5.2f} (max={rec["d1_max"]:5.2f}, spike={rec["spike_ratio"]:4.2f}x) '
        f'| d2_flicker={rec["d2_mean"]:5.2f} (p95={rec["d2_p95_avg"]:5.2f}) | osc={rec["osc_pct"]:5.1f}% (amp={rec["osc_amp"]:.3f}) '
        f'| ref/hold d1={rec["refresh_d1"]}/{rec["hold_d1"]} ({rec["refresh_count"]}/{rec["hold_count"]})'
    )

    # Save horizontal-line kymograph (x-t slice across ground reflection at y=76%) + 6-frame strip
    ky_y = int(H * 0.76)
    row_h = 8
    kw = x1 - x0
    k_img = Image.new('RGB', (kw, len(frames) * row_h + 28), (18, 20, 24))
    draw = ImageDraw.Draw(k_img)
    draw.text((8, 6), f'{case_id} | x-t ground slice (y=76%) | d2={rec["d2_mean"]} spike={rec["spike_ratio"]}x ref/hold={rec["refresh_d1"]}/{rec["hold_d1"]}', fill=(235, 240, 245))
    for fi, fr in enumerate(frames):
        sl = np.repeat(fr[ky_y:ky_y + 1, x0:x1, :].astype(np.uint8), row_h, axis=0)
        k_img.paste(Image.fromarray(sl), (0, 28 + fi * row_h))
        # Mark refresh frames with a small green/red tick on left margin
        if fi < len(t_rows):
            age = t_rows[fi].get('r0Age') if is_wg else t_rows[fi].get('sheenAge')
            col = (60, 230, 100) if age == 0 else (240, 80, 60)
            draw.rectangle([0, 28 + fi * row_h, 6, 28 + (fi + 1) * row_h - 1], fill=col)
    k_img.save(os.path.join(K_DIR, f'kymo_{case_id}.png'))

with open(os.path.join(ROOT, 'jitter_summary.json'), 'w') as f:
    json.dump(summary, f, indent=2)
print(f'\nSaved kymographs to {K_DIR} and summary to {os.path.join(ROOT, "jitter_summary.json")}')
