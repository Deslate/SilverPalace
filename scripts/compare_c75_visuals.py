import os
import json
import numpy as np
from PIL import Image, ImageDraw

PREV66 = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c69_5way'
PREV74 = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c74_eval'
OUT = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c75_eval'
VIEWS = ['arcade', 'hero_pavilion', 'mirror_cloister', 'imperial_hall', 'imperial_interior', 'sky_bridge', 'aerial_realm', 'eave_closeup', 'tour_mid', 'tour_north']
STRIPS = ['arcade', 'mirror_cloister', 'sky_bridge', 'imperial_hall', 'aerial_realm', 'eave_closeup', 'tour_mid', 'tour_north']

# Focused crop regions (fractional x0, y0, x1, y1) targeting floor shadows, balustrade shadows, eave shadows & sunbeams!
SHADOW_CROPS = {
    'arcade': (0.15, 0.45, 0.85, 0.98),
    'mirror_cloister': (0.10, 0.42, 0.90, 0.98),
    'eave_closeup': (0.10, 0.05, 0.90, 0.85),
    'imperial_hall': (0.15, 0.45, 0.85, 0.95),
    'sky_bridge': (0.12, 0.35, 0.88, 0.92),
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
    report[dev] = {'c74_vs_c66': {}, 'c75_vs_c66': {}, 'c75_vs_c74': {}}
    print(f'\n=== Visual Parity ({dev}) ===')
    for v in VIEWS:
        p66 = os.path.join(PREV66, dev, 'c66_default', f'{v}.png')
        p74 = os.path.join(PREV74, dev, 'c74_default', f'{v}.png')
        p75 = os.path.join(OUT, dev, 'c75_default', f'{v}.png')
        m74 = metrics(p66, p74)
        m75 = metrics(p66, p75)
        m54 = metrics(p74, p75)
        report[dev]['c74_vs_c66'][v] = {'mae': m74[0], 'psnr': m74[1], 'p99': m74[2]}
        report[dev]['c75_vs_c66'][v] = {'mae': m75[0], 'psnr': m75[1], 'p99': m75[2]}
        report[dev]['c75_vs_c74'][v] = {'mae': m54[0], 'psnr': m54[1], 'p99': m54[2]}
        print(f'  {v:18s} | c74 vs c66: MAE={m74[0]:5.2f} PSNR={m74[1]:5.2f}dB | c75 vs c66: MAE={m75[0]:5.2f} PSNR={m75[1]:5.2f}dB | c75 vs c74: MAE={m54[0]:5.2f} p99={m54[2]:5.2f} PSNR={m54[1]:5.2f}dB')
    for k in ['c74_vs_c66', 'c75_vs_c66', 'c75_vs_c74']:
        maes = [report[dev][k][v]['mae'] for v in VIEWS[:7]]
        psnrs = [report[dev][k][v]['psnr'] for v in VIEWS[:7]]
        print(f'  --> 7-view AVG {k}: MAE={np.mean(maes):.2f}, PSNR={np.mean(psnrs):.2f} dB')

strip_dir = os.path.join(OUT, 'strips_retina')
os.makedirs(strip_dir, exist_ok=True)
for v in STRIPS:
    paths = [
        os.path.join(PREV66, 'retina', 'c66_default', f'{v}.png'),
        os.path.join(PREV74, 'retina', 'c74_default', f'{v}.png'),
        os.path.join(OUT, 'retina', 'c75_default', f'{v}.png')
    ]
    imgs = [Image.open(p).convert('RGB') for p in paths]
    tw, th = 960, 573
    out = Image.new('RGB', (tw * 3 + 16, th + 36), (24, 26, 30))
    draw = ImageDraw.Draw(out)
    labels = [
        f'c66_default ({v})',
        f'c74_default (vs c66 MAE={report["retina"]["c74_vs_c66"][v]["mae"]} / {report["retina"]["c74_vs_c66"][v]["psnr"]}dB)',
        f'c75_default (vs c66 MAE={report["retina"]["c75_vs_c66"][v]["mae"]} | vs c74 MAE={report["retina"]["c75_vs_c74"][v]["mae"]} p99={report["retina"]["c75_vs_c74"][v]["p99"]})'
    ]
    for idx, im in enumerate(imgs):
        out.paste(im.resize((tw, th), Image.Resampling.LANCZOS), (idx * (tw + 8), 36))
        draw.text((idx * (tw + 8) + 12, 10), labels[idx], fill=(235, 240, 245))
    out.save(os.path.join(strip_dir, f'compare_{v}.png'))

# Cropped Shadow-Edge & Diff-Amplified (x8) Inspection Strips (c74 vs c75)
crop_dir = os.path.join(OUT, 'shadow_crops_retina')
os.makedirs(crop_dir, exist_ok=True)
for v, (fx0, fy0, fx1, fy1) in SHADOW_CROPS.items():
    im74 = Image.open(os.path.join(PREV74, 'retina', 'c74_default', f'{v}.png')).convert('RGB')
    im75 = Image.open(os.path.join(OUT, 'retina', 'c75_default', f'{v}.png')).convert('RGB')
    W, H = im74.size
    box = (int(W * fx0), int(H * fy0), int(W * fx1), int(H * fy1))
    c74 = im74.crop(box)
    c75 = im75.crop(box)
    a74 = np.asarray(c74, dtype=np.float32)
    a75 = np.asarray(c75, dtype=np.float32)
    diff8 = np.clip(np.abs(a75 - a74) * 8.0, 0, 255).astype(np.uint8)
    diff_im = Image.fromarray(diff8)
    cw, ch = 820, int(820 * c74.size[1] / max(1, c74.size[0]))
    out = Image.new('RGB', (cw * 3 + 16, ch + 36), (20, 22, 26))
    draw = ImageDraw.Draw(out)
    c_mae = float(np.abs(a75 - a74).mean())
    c_p99 = float(np.percentile(np.abs(a75 - a74).mean(axis=2), 99))
    for idx, (im, lbl) in enumerate([
        (c74, f'c74 LOD0 shadows ({v} crop)'),
        (c75, f'c75 LOD1 shadows ({v} crop)'),
        (diff_im, f'|c75 - c74| x8 diff (crop MAE={c_mae:.2f}, p99={c_p99:.2f})')
    ]):
        out.paste(im.resize((cw, ch), Image.Resampling.LANCZOS), (idx * (cw + 8), 36))
        draw.text((idx * (cw + 8) + 12, 10), lbl, fill=(240, 244, 248))
    out.save(os.path.join(crop_dir, f'shadow_crop_{v}.png'))

with open(os.path.join(OUT, 'visual_parity_c75.json'), 'w') as f:
    json.dump(report, f, indent=2)
print(f'\nSaved c75 triptych strips to {strip_dir} and shadow crops to {crop_dir}')
