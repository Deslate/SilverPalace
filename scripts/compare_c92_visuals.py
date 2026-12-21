import os
import json
import numpy as np
from PIL import Image, ImageDraw

PREV66 = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c69_5way'
PREV74 = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c74_eval'
OUT = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c92_eval'
STATIC_VIEWS = ['arcade', 'hero_pavilion', 'mirror_cloister', 'imperial_hall', 'imperial_interior', 'sky_bridge', 'aerial_realm', 'eave_closeup', 'tour_mid', 'tour_north']
DYNAMIC_VIEWS = ['dyn_walk_hero_f12', 'dyn_strafe_mirror_f10', 'dyn_walk_bridge_f12']
ALL_VIEWS = STATIC_VIEWS + DYNAMIC_VIEWS
STRIPS = ['hero_pavilion', 'sky_bridge', 'arcade', 'mirror_cloister', 'imperial_hall', 'aerial_realm', 'eave_closeup', 'dyn_walk_hero_f12', 'dyn_strafe_mirror_f10', 'dyn_walk_bridge_f12']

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
    # High-key bloom halo region (ref luma > 200) signed delta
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
    report[dev] = {'c92_vs_c90': {}, 'c91_vs_c90': {}, 'c92_vs_c91': {}, 'c92_vs_c74': {}}
    print(f'\n=== Visual & Bloom Luminance Parity ({dev}) ===')
    for v in ALL_VIEWS:
        p90 = os.path.join(OUT, dev, 'c90_default', f'{v}.png')
        p91 = os.path.join(OUT, dev, 'c91_default', f'{v}.png')
        p92 = os.path.join(OUT, dev, 'c92_default', f'{v}.png')
        m92_90 = metrics(p90, p92)
        m91_90 = metrics(p90, p91)
        m92_91 = metrics(p91, p92)
        report[dev]['c92_vs_c90'][v] = m92_90
        report[dev]['c91_vs_c90'][v] = m91_90
        report[dev]['c92_vs_c91'][v] = m92_91
        p74 = os.path.join(PREV74, dev, 'c74_default', f'{v}.png')
        m74 = metrics(p74, p92) if os.path.exists(p74) else None
        if m74:
            report[dev]['c92_vs_c74'][v] = m74
        print(
            f'  {v:22s} | c91 vs c90: dL={m91_90["dLuma"]:+6.2f} hi={m91_90["hiDLuma"]:+6.2f} MAE={m91_90["mae"]:5.2f} '
            f'| c92 vs c90: dL={m92_90["dLuma"]:+6.2f} hi={m92_90["hiDLuma"]:+6.2f} MAE={m92_90["mae"]:5.2f} p99={m92_90["p99"]:5.2f} PSNR={m92_90["psnr"]:5.2f}dB'
        )
    for k in ['c91_vs_c90', 'c92_vs_c90', 'c92_vs_c91']:
        maes = [report[dev][k][v]['mae'] for v in STATIC_VIEWS[:7]]
        dls = [report[dev][k][v]['dLuma'] for v in STATIC_VIEWS[:7]]
        psnrs = [report[dev][k][v]['psnr'] for v in STATIC_VIEWS[:7]]
        print(f'  --> 7-view AVG {k}: mean dLuma={np.mean(dls):+.2f}/255, MAE={np.mean(maes):.2f}, PSNR={np.mean(psnrs):.2f} dB')

strip_dir = os.path.join(OUT, 'strips_retina')
os.makedirs(strip_dir, exist_ok=True)
for v in STRIPS:
    paths = [
        os.path.join(OUT, 'retina', 'c90_default', f'{v}.png'),
        os.path.join(OUT, 'retina', 'c91_default', f'{v}.png'),
        os.path.join(OUT, 'retina', 'c92_default', f'{v}.png')
    ]
    imgs = [Image.open(p).convert('RGB') for p in paths]
    tw, th = 960, 573
    out = Image.new('RGB', (tw * 3 + 16, th + 36), (24, 26, 30))
    draw = ImageDraw.Draw(out)
    r91 = report['retina']['c91_vs_c90'][v]
    r92 = report['retina']['c92_vs_c90'][v]
    labels = [
        f'c90 reference ({v})',
        f'c91 (vs c90 dL={r91["dLuma"]:+.2f}/255 MAE={r91["mae"]})',
        f'c92 (vs c90 dL={r92["dLuma"]:+.2f}/255 MAE={r92["mae"]} p99={r92["p99"]})'
    ]
    for idx, im in enumerate(imgs):
        out.paste(im.resize((tw, th), Image.Resampling.LANCZOS), (idx * (tw + 8), 36))
        draw.text((idx * (tw + 8) + 12, 10), labels[idx], fill=(235, 240, 245))
    out.save(os.path.join(strip_dir, f'compare_{v}.png'))

crop_dir = os.path.join(OUT, 'shadow_crops_retina')
os.makedirs(crop_dir, exist_ok=True)
for v, (fx0, fy0, fx1, fy1) in CROPS.items():
    im90 = Image.open(os.path.join(OUT, 'retina', 'c90_default', f'{v}.png')).convert('RGB')
    im91 = Image.open(os.path.join(OUT, 'retina', 'c91_default', f'{v}.png')).convert('RGB')
    im92 = Image.open(os.path.join(OUT, 'retina', 'c92_default', f'{v}.png')).convert('RGB')
    W, H = im90.size
    box = (int(W * fx0), int(H * fy0), int(W * fx1), int(H * fy1))
    c90, c91, c92 = im90.crop(box), im91.crop(box), im92.crop(box)
    a90, a91, a92 = np.asarray(c90, dtype=np.float32), np.asarray(c91, dtype=np.float32), np.asarray(c92, dtype=np.float32)
    diff92_90 = Image.fromarray(np.clip(np.abs(a92 - a90) * 8.0, 0, 255).astype(np.uint8))
    cw, ch = 640, int(640 * c90.size[1] / max(1, c90.size[0]))
    out = Image.new('RGB', (cw * 4 + 24, ch + 36), (20, 22, 26))
    draw = ImageDraw.Draw(out)
    m92 = float(np.abs(a92 - a90).mean())
    dl91 = float((luma(a91) - luma(a90)).mean())
    dl92 = float((luma(a92) - luma(a90)).mean())
    p99_92 = float(np.percentile(np.abs(a92 - a90).mean(axis=2), 99))
    for idx, (im, lbl) in enumerate([
        (c90, f'c90 ref ({v})'),
        (c91, f'c91 (dL={dl91:+.2f}/255)'),
        (c92, f'c92 (dL={dl92:+.2f}/255)'),
        (diff92_90, f'|c92 - c90| x8 (MAE={m92:.2f}, p99={p99_92:.2f})')
    ]):
        out.paste(im.resize((cw, ch), Image.Resampling.LANCZOS), (idx * (cw + 8), 36))
        draw.text((idx * (cw + 8) + 10, 10), lbl, fill=(240, 244, 248))
    out.save(os.path.join(crop_dir, f'shadow_crop_{v}.png'))

with open(os.path.join(OUT, 'visual_parity_c92.json'), 'w') as f:
    json.dump(report, f, indent=2)
print(f'\nSaved c92 triptychs to {strip_dir} and shadow/bloom crops to {crop_dir}')
