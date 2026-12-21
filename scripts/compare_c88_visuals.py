import os
import json
import numpy as np
from PIL import Image, ImageDraw

PREV66 = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c69_5way'
PREV74 = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c74_eval'
PREV87 = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c87_eval'
OUT = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c88_eval'
VIEWS = ['arcade', 'hero_pavilion', 'mirror_cloister', 'imperial_hall', 'imperial_interior', 'sky_bridge', 'aerial_realm', 'eave_closeup', 'tour_mid', 'tour_north']
STRIPS = ['arcade', 'mirror_cloister', 'sky_bridge', 'imperial_hall', 'aerial_realm', 'eave_closeup', 'tour_mid', 'tour_north']

SHADOW_CROPS = {
    'arcade': (0.12, 0.25, 0.88, 0.98),
    'mirror_cloister': (0.08, 0.25, 0.92, 0.98),
    'eave_closeup': (0.08, 0.05, 0.92, 0.88),
    'imperial_hall': (0.12, 0.20, 0.88, 0.95),
    'sky_bridge': (0.12, 0.20, 0.88, 0.92),
    'aerial_realm': (0.10, 0.15, 0.90, 0.85),
}

def metrics(p_ref, p_cmp):
    a = np.asarray(Image.open(p_ref).convert('RGB'), dtype=np.float32)
    b = np.asarray(Image.open(p_cmp).convert('RGB'), dtype=np.float32)
    diff = np.abs(a - b)
    mae = float(diff.mean())
    p99 = float(np.percentile(diff.mean(axis=2), 99))
    mse = float(np.mean((a - b) ** 2))
    psnr = 99.0 if mse < 1e-8 else float(10.0 * np.log10((255.0 ** 2) / mse))
    return round(mae, 2), round(psnr, 2), round(p99, 2)

report = {}
for dev in ['mobile', 'retina']:
    report[dev] = {'c88_vs_c87': {}, 'c88_vs_c74': {}, 'c88_vs_c66': {}}
    print(f'\n=== Visual Parity ({dev}) ===')
    for v in VIEWS:
        p66 = os.path.join(PREV66, dev, 'c66_default', f'{v}.png')
        p74 = os.path.join(PREV74, dev, 'c74_default', f'{v}.png')
        p87 = os.path.join(PREV87, dev, 'c87_default', f'{v}.png')
        p88 = os.path.join(OUT, dev, 'c88_default', f'{v}.png')
        m87 = metrics(p87, p88)
        m74 = metrics(p74, p88)
        m66 = metrics(p66, p88)
        report[dev]['c88_vs_c87'][v] = {'mae': m87[0], 'psnr': m87[1], 'p99': m87[2]}
        report[dev]['c88_vs_c74'][v] = {'mae': m74[0], 'psnr': m74[1], 'p99': m74[2]}
        report[dev]['c88_vs_c66'][v] = {'mae': m66[0], 'psnr': m66[1], 'p99': m66[2]}
        print(f'  {v:18s} | c88 vs c87: MAE={m87[0]:5.2f} p99={m87[2]:5.2f} PSNR={m87[1]:5.2f}dB | c88 vs c74: MAE={m74[0]:5.2f} p99={m74[2]:5.2f} | c88 vs c66: MAE={m66[0]:5.2f}')
    for k in ['c88_vs_c87', 'c88_vs_c74', 'c88_vs_c66']:
        maes = [report[dev][k][v]['mae'] for v in VIEWS[:7]]
        psnrs = [report[dev][k][v]['psnr'] for v in VIEWS[:7]]
        print(f'  --> 7-view AVG {k}: MAE={np.mean(maes):.2f}, PSNR={np.mean(psnrs):.2f} dB')

strip_dir = os.path.join(OUT, 'strips_retina')
os.makedirs(strip_dir, exist_ok=True)
for v in STRIPS:
    paths = [
        os.path.join(PREV74, 'retina', 'c74_default', f'{v}.png'),
        os.path.join(PREV87, 'retina', 'c87_default', f'{v}.png'),
        os.path.join(OUT, 'retina', 'c88_default', f'{v}.png')
    ]
    imgs = [Image.open(p).convert('RGB') for p in paths]
    tw, th = 960, 573
    out = Image.new('RGB', (tw * 3 + 16, th + 36), (24, 26, 30))
    draw = ImageDraw.Draw(out)
    labels = [
        f'c74 baseline ({v})',
        f'c87 ({v})',
        f'c88 (vs c87 MAE={report["retina"]["c88_vs_c87"][v]["mae"]} p99={report["retina"]["c88_vs_c87"][v]["p99"]} | vs c74 MAE={report["retina"]["c88_vs_c74"][v]["mae"]})'
    ]
    for idx, im in enumerate(imgs):
        out.paste(im.resize((tw, th), Image.Resampling.LANCZOS), (idx * (tw + 8), 36))
        draw.text((idx * (tw + 8) + 12, 10), labels[idx], fill=(235, 240, 245))
    out.save(os.path.join(strip_dir, f'compare_{v}.png'))

crop_dir = os.path.join(OUT, 'shadow_crops_retina')
os.makedirs(crop_dir, exist_ok=True)
for v, (fx0, fy0, fx1, fy1) in SHADOW_CROPS.items():
    im74 = Image.open(os.path.join(PREV74, 'retina', 'c74_default', f'{v}.png')).convert('RGB')
    im87 = Image.open(os.path.join(PREV87, 'retina', 'c87_default', f'{v}.png')).convert('RGB')
    im88 = Image.open(os.path.join(OUT, 'retina', 'c88_default', f'{v}.png')).convert('RGB')
    W, H = im74.size
    box = (int(W * fx0), int(H * fy0), int(W * fx1), int(H * fy1))
    c74, c87, c88 = im74.crop(box), im87.crop(box), im88.crop(box)
    a74, a87, a88 = np.asarray(c74, dtype=np.float32), np.asarray(c87, dtype=np.float32), np.asarray(c88, dtype=np.float32)
    diff88_87 = Image.fromarray(np.clip(np.abs(a88 - a87) * 8.0, 0, 255).astype(np.uint8))
    cw, ch = 640, int(640 * c74.size[1] / max(1, c74.size[0]))
    out = Image.new('RGB', (cw * 4 + 24, ch + 36), (20, 22, 26))
    draw = ImageDraw.Draw(out)
    m87 = float(np.abs(a88 - a87).mean())
    m74 = float(np.abs(a88 - a74).mean())
    p99_87 = float(np.percentile(np.abs(a88 - a87).mean(axis=2), 99))
    for idx, (im, lbl) in enumerate([
        (c74, f'c74 ({v})'),
        (c87, f'c87 ({v})'),
        (c88, f'c88 (vs c74 MAE={m74:.2f})'),
        (diff88_87, f'|c88 - c87| x8 (MAE={m87:.2f}, p99={p99_87:.2f})')
    ]):
        out.paste(im.resize((cw, ch), Image.Resampling.LANCZOS), (idx * (cw + 8), 36))
        draw.text((idx * (cw + 8) + 10, 10), lbl, fill=(240, 244, 248))
    out.save(os.path.join(crop_dir, f'shadow_crop_{v}.png'))

with open(os.path.join(OUT, 'visual_parity_c88.json'), 'w') as f:
    json.dump(report, f, indent=2)
print(f'\nSaved c88 triptychs to {strip_dir} and shadow crops to {crop_dir}')
