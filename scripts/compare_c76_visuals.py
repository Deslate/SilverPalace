import os
import json
import numpy as np
from PIL import Image, ImageDraw

PREV66 = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c69_5way'
PREV74 = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c74_eval'
PREV75 = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c75_eval'
OUT = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c76_eval'
VIEWS = ['arcade', 'hero_pavilion', 'mirror_cloister', 'imperial_hall', 'imperial_interior', 'sky_bridge', 'aerial_realm', 'eave_closeup', 'tour_mid', 'tour_north']
STRIPS = ['arcade', 'mirror_cloister', 'sky_bridge', 'imperial_hall', 'aerial_realm', 'eave_closeup', 'tour_mid', 'tour_north']

SHADOW_CROPS = {
    'arcade': (0.12, 0.45, 0.88, 0.98),
    'mirror_cloister': (0.08, 0.42, 0.92, 0.98),
    'eave_closeup': (0.08, 0.05, 0.92, 0.88),
    'imperial_hall': (0.12, 0.42, 0.88, 0.95),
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
    report[dev] = {'c75_vs_c74': {}, 'c76_vs_c74': {}, 'c76_vs_c66': {}}
    print(f'\n=== Visual Parity ({dev}) ===')
    for v in VIEWS:
        p66 = os.path.join(PREV66, dev, 'c66_default', f'{v}.png')
        p74 = os.path.join(PREV74, dev, 'c74_default', f'{v}.png')
        p75 = os.path.join(PREV75, dev, 'c75_default', f'{v}.png')
        p76 = os.path.join(OUT, dev, 'c76_default', f'{v}.png')
        m54 = metrics(p74, p75)
        m64 = metrics(p74, p76)
        m66 = metrics(p66, p76)
        report[dev]['c75_vs_c74'][v] = {'mae': m54[0], 'psnr': m54[1], 'p99': m54[2]}
        report[dev]['c76_vs_c74'][v] = {'mae': m64[0], 'psnr': m64[1], 'p99': m64[2]}
        report[dev]['c76_vs_c66'][v] = {'mae': m66[0], 'psnr': m66[1], 'p99': m66[2]}
        print(f'  {v:18s} | c75 vs c74: MAE={m54[0]:5.2f} p99={m54[2]:5.2f} | c76 vs c74: MAE={m64[0]:5.2f} p99={m64[2]:5.2f} PSNR={m64[1]:5.2f}dB | c76 vs c66: MAE={m66[0]:5.2f}')
    for k in ['c75_vs_c74', 'c76_vs_c74', 'c76_vs_c66']:
        maes = [report[dev][k][v]['mae'] for v in VIEWS[:7]]
        psnrs = [report[dev][k][v]['psnr'] for v in VIEWS[:7]]
        print(f'  --> 7-view AVG {k}: MAE={np.mean(maes):.2f}, PSNR={np.mean(psnrs):.2f} dB')

strip_dir = os.path.join(OUT, 'strips_retina')
os.makedirs(strip_dir, exist_ok=True)
for v in STRIPS:
    paths = [
        os.path.join(PREV74, 'retina', 'c74_default', f'{v}.png'),
        os.path.join(PREV75, 'retina', 'c75_default', f'{v}.png'),
        os.path.join(OUT, 'retina', 'c76_default', f'{v}.png')
    ]
    imgs = [Image.open(p).convert('RGB') for p in paths]
    tw, th = 960, 573
    out = Image.new('RGB', (tw * 3 + 16, th + 36), (24, 26, 30))
    draw = ImageDraw.Draw(out)
    labels = [
        f'c74 LOD0 shadows ({v})',
        f'c75 LOD1 shadows (vs c74 MAE={report["retina"]["c75_vs_c74"][v]["mae"]} p99={report["retina"]["c75_vs_c74"][v]["p99"]})',
        f'c76 Hybrid shadows (vs c74 MAE={report["retina"]["c76_vs_c74"][v]["mae"]} p99={report["retina"]["c76_vs_c74"][v]["p99"]})'
    ]
    for idx, im in enumerate(imgs):
        out.paste(im.resize((tw, th), Image.Resampling.LANCZOS), (idx * (tw + 8), 36))
        draw.text((idx * (tw + 8) + 12, 10), labels[idx], fill=(235, 240, 245))
    out.save(os.path.join(strip_dir, f'compare_{v}.png'))

crop_dir = os.path.join(OUT, 'shadow_crops_retina')
os.makedirs(crop_dir, exist_ok=True)
for v, (fx0, fy0, fx1, fy1) in SHADOW_CROPS.items():
    im74 = Image.open(os.path.join(PREV74, 'retina', 'c74_default', f'{v}.png')).convert('RGB')
    im75 = Image.open(os.path.join(PREV75, 'retina', 'c75_default', f'{v}.png')).convert('RGB')
    im76 = Image.open(os.path.join(OUT, 'retina', 'c76_default', f'{v}.png')).convert('RGB')
    W, H = im74.size
    box = (int(W * fx0), int(H * fy0), int(W * fx1), int(H * fy1))
    c74, c75, c76 = im74.crop(box), im75.crop(box), im76.crop(box)
    a74, a75, a76 = np.asarray(c74, dtype=np.float32), np.asarray(c75, dtype=np.float32), np.asarray(c76, dtype=np.float32)
    diff76_74 = Image.fromarray(np.clip(np.abs(a76 - a74) * 8.0, 0, 255).astype(np.uint8))
    cw, ch = 640, int(640 * c74.size[1] / max(1, c74.size[0]))
    out = Image.new('RGB', (cw * 4 + 24, ch + 36), (20, 22, 26))
    draw = ImageDraw.Draw(out)
    m75 = float(np.abs(a75 - a74).mean())
    m76 = float(np.abs(a76 - a74).mean())
    p99_76 = float(np.percentile(np.abs(a76 - a74).mean(axis=2), 99))
    for idx, (im, lbl) in enumerate([
        (c74, f'c74 LOD0 ({v})'),
        (c75, f'c75 LOD1 (crop MAE={m75:.2f})'),
        (c76, f'c76 Hybrid (crop MAE={m76:.2f})'),
        (diff76_74, f'|c76 - c74| x8 (p99={p99_76:.2f})')
    ]):
        out.paste(im.resize((cw, ch), Image.Resampling.LANCZOS), (idx * (cw + 8), 36))
        draw.text((idx * (cw + 8) + 10, 10), lbl, fill=(240, 244, 248))
    out.save(os.path.join(crop_dir, f'shadow_crop_{v}.png'))

with open(os.path.join(OUT, 'visual_parity_c76.json'), 'w') as f:
    json.dump(report, f, indent=2)
print(f'\nSaved c76 triptychs to {strip_dir} and 4-way shadow crops to {crop_dir}')
