import os
import json
import numpy as np
from PIL import Image, ImageDraw

OUT = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c93_eval'
STATIC_VIEWS = ['arcade', 'hero_pavilion', 'mirror_cloister', 'imperial_hall', 'imperial_interior', 'sky_bridge', 'aerial_realm', 'eave_closeup', 'tour_mid', 'tour_north']
DYNAMIC_VIEWS = ['dyn_walk_hero_f12', 'dyn_strafe_mirror_f10', 'dyn_walk_bridge_f12']
ALL_VIEWS = STATIC_VIEWS + DYNAMIC_VIEWS

CROPS = {
    'hero_pavilion': (0.10, 0.05, 0.90, 0.85),
    'sky_bridge': (0.12, 0.15, 0.88, 0.92),
    'arcade': (0.12, 0.25, 0.88, 0.98),
    'mirror_cloister': (0.08, 0.25, 0.92, 0.98),
    'eave_closeup': (0.08, 0.05, 0.92, 0.88),
    'imperial_hall': (0.12, 0.20, 0.88, 0.95),
    'aerial_realm': (0.10, 0.15, 0.90, 0.85),
    'dyn_walk_hero_f12': (0.10, 0.05, 0.90, 0.88),
    'dyn_strafe_mirror_f10': (0.08, 0.20, 0.92, 0.95),
    'dyn_walk_bridge_f12': (0.10, 0.10, 0.90, 0.90),
}

def luma(arr):
    return arr[:, :, 0] * 0.299 + arr[:, :, 1] * 0.587 + arr[:, :, 2] * 0.114

def metrics(p_ref, p_cmp):
    a = np.asarray(Image.open(p_ref).convert('RGB'), dtype=np.float32)
    b = np.asarray(Image.open(p_cmp).convert('RGB'), dtype=np.float32)
    diff = np.abs(a - b)
    mae = float(diff.mean())
    p99 = float(np.percentile(diff.mean(axis=2), 99))
    mse = float(np.mean((a - b) ** 2))
    psnr = 99.0 if mse < 1e-8 else float(10.0 * np.log10((255.0 ** 2) / mse))
    dluma = float((luma(b) - luma(a)).mean())
    hi_mask = luma(a) > 200.0
    hi_dluma = float((luma(b)[hi_mask] - luma(a)[hi_mask]).mean()) if np.any(hi_mask) else 0.0
    return {
        'mae': round(mae, 2),
        'p99': round(p99, 2),
        'psnr': round(psnr, 2),
        'dLuma': round(dluma, 2),
        'hiDLuma': round(hi_dluma, 2),
    }

report = {}
for dev in ['mobile', 'retina']:
    report[dev] = {'c93_vs_c90': {}, 'c93_vs_c92': {}}
    print(f'\n=== Visual & Bloom Luminance Parity ({dev}) ===')
    for v in ALL_VIEWS:
        p90 = os.path.join(OUT, dev, 'c90_default', f'{v}.png')
        p92 = os.path.join(OUT, dev, 'c92_default', f'{v}.png')
        p93 = os.path.join(OUT, dev, 'c93_default', f'{v}.png')
        m93_90 = metrics(p90, p93)
        m93_92 = metrics(p92, p93)
        report[dev]['c93_vs_c90'][v] = m93_90
        report[dev]['c93_vs_c92'][v] = m93_92
        print(
            f'  {v:22s} | c93 vs c90: dL={m93_90["dLuma"]:+6.2f} hi={m93_90["hiDLuma"]:+6.2f} MAE={m93_90["mae"]:5.2f} p99={m93_90["p99"]:5.2f} PSNR={m93_90["psnr"]:5.2f}dB'
            f' | vs c92: dL={m93_92["dLuma"]:+6.2f} MAE={m93_92["mae"]:5.2f} p99={m93_92["p99"]:5.2f}'
        )
    for k in ['c93_vs_c90', 'c93_vs_c92']:
        maes = [report[dev][k][v]['mae'] for v in STATIC_VIEWS[:7]]
        dls = [report[dev][k][v]['dLuma'] for v in STATIC_VIEWS[:7]]
        psnrs = [report[dev][k][v]['psnr'] for v in STATIC_VIEWS[:7]]
        print(f'  --> 7-view AVG {k}: mean dLuma={np.mean(dls):+.2f}/255, MAE={np.mean(maes):.2f}, PSNR={np.mean(psnrs):.2f} dB')

crop_dir = os.path.join(OUT, 'shadow_crops_retina')
os.makedirs(crop_dir, exist_ok=True)
for v, (fx0, fy0, fx1, fy1) in CROPS.items():
    im90 = Image.open(os.path.join(OUT, 'retina', 'c90_default', f'{v}.png')).convert('RGB')
    im92 = Image.open(os.path.join(OUT, 'retina', 'c92_default', f'{v}.png')).convert('RGB')
    im93 = Image.open(os.path.join(OUT, 'retina', 'c93_default', f'{v}.png')).convert('RGB')
    W, H = im90.size
    box = (int(W * fx0), int(H * fy0), int(W * fx1), int(H * fy1))
    c90, c92, c93 = im90.crop(box), im92.crop(box), im93.crop(box)
    a90, a92, a93 = np.asarray(c90, dtype=np.float32), np.asarray(c92, dtype=np.float32), np.asarray(c93, dtype=np.float32)
    diff93_90 = Image.fromarray(np.clip(np.abs(a93 - a90) * 8.0, 0, 255).astype(np.uint8))
    cw, ch = 640, int(640 * c90.size[1] / max(1, c90.size[0]))
    out = Image.new('RGB', (cw * 4 + 24, ch + 36), (20, 22, 26))
    draw = ImageDraw.Draw(out)
    m93 = float(np.abs(a93 - a90).mean())
    dl92 = float((luma(a92) - luma(a90)).mean())
    dl93 = float((luma(a93) - luma(a90)).mean())
    p99_93 = float(np.percentile(np.abs(a93 - a90).mean(axis=2), 99))
    for idx, (im, lbl) in enumerate([
        (c90, f'c90 ref ({v})'),
        (c92, f'c92 (dL={dl92:+.2f}/255)'),
        (c93, f'c93 (dL={dl93:+.2f}/255)'),
        (diff93_90, f'|c93 - c90| x8 (MAE={m93:.2f}, p99={p99_93:.2f})')
    ]):
        out.paste(im.resize((cw, ch), Image.Resampling.LANCZOS), (idx * (cw + 8), 36))
        draw.text((idx * (cw + 8) + 10, 10), lbl, fill=(240, 244, 248))
    out.save(os.path.join(crop_dir, f'shadow_crop_{v}.png'))

with open(os.path.join(OUT, 'visual_parity_c93.json'), 'w') as f:
    json.dump(report, f, indent=2)
print(f'\nSaved c93 shadow/bloom crops to {crop_dir}')
