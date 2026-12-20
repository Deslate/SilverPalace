import os
import json
import numpy as np
from PIL import Image, ImageDraw

BASE = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c69_5way'
VIEWS = ['arcade', 'hero_pavilion', 'mirror_cloister', 'imperial_hall', 'imperial_interior', 'sky_bridge', 'aerial_realm', 'eave_closeup', 'tour_mid', 'tour_north']
STRIPS = ['arcade', 'mirror_cloister', 'sky_bridge', 'imperial_hall', 'aerial_realm', 'eave_closeup']

def metrics(p_ref, p_cmp):
    a = np.asarray(Image.open(p_ref).convert('RGB'), dtype=np.float32)
    b = np.asarray(Image.open(p_cmp).convert('RGB'), dtype=np.float32)
    mae = float(np.abs(a - b).mean())
    mse = float(np.mean((a - b) ** 2))
    psnr = 99.0 if mse < 1e-8 else float(10.0 * np.log10((255.0 ** 2) / mse))
    return round(mae, 2), round(psnr, 2)

report = {}
for dev in ['mobile', 'retina']:
    report[dev] = {'c68_vs_c66': {}, 'c69_vs_c66': {}, 'c69_vs_c68': {}}
    print(f'\n=== Visual Parity ({dev}) ===')
    for v in VIEWS:
        p66 = os.path.join(BASE, dev, 'c66_default', f'{v}.png')
        p68 = os.path.join(BASE, dev, 'c68_default', f'{v}.png')
        p69 = os.path.join(BASE, dev, 'c69_default', f'{v}.png')
        m68 = metrics(p66, p68)
        m69 = metrics(p66, p69)
        m98 = metrics(p68, p69)
        report[dev]['c68_vs_c66'][v] = {'mae': m68[0], 'psnr': m68[1]}
        report[dev]['c69_vs_c66'][v] = {'mae': m69[0], 'psnr': m69[1]}
        report[dev]['c69_vs_c68'][v] = {'mae': m98[0], 'psnr': m98[1]}
        print(f'  {v:18s} | c68 vs c66: MAE={m68[0]:5.2f} PSNR={m68[1]:5.2f}dB | c69 vs c66: MAE={m69[0]:5.2f} PSNR={m69[1]:5.2f}dB | c69 vs c68: MAE={m98[0]:5.2f} PSNR={m98[1]:5.2f}dB')
    for k in ['c68_vs_c66', 'c69_vs_c66', 'c69_vs_c68']:
        maes = [report[dev][k][v]['mae'] for v in VIEWS[:7]]
        psnrs = [report[dev][k][v]['psnr'] for v in VIEWS[:7]]
        print(f'  --> 7-view AVG {k}: MAE={np.mean(maes):.2f}, PSNR={np.mean(psnrs):.2f} dB')

strip_dir = os.path.join(BASE, 'strips_retina')
os.makedirs(strip_dir, exist_ok=True)
for v in STRIPS:
    imgs = [Image.open(os.path.join(BASE, 'retina', ver, f'{v}.png')).convert('RGB') for ver in ['c66_default', 'c68_default', 'c69_default']]
    tw, th = 960, 573
    out = Image.new('RGB', (tw * 3 + 16, th + 36), (24, 26, 30))
    draw = ImageDraw.Draw(out)
    labels = [
        f'c66_default ({v})',
        f'c68_default (MAE={report["retina"]["c68_vs_c66"][v]["mae"]} / {report["retina"]["c68_vs_c66"][v]["psnr"]}dB)',
        f'c69_default (MAE={report["retina"]["c69_vs_c66"][v]["mae"]} / {report["retina"]["c69_vs_c66"][v]["psnr"]}dB)'
    ]
    for idx, im in enumerate(imgs):
        out.paste(im.resize((tw, th), Image.Resampling.LANCZOS), (idx * (tw + 8), 36))
        draw.text((idx * (tw + 8) + 12, 10), labels[idx], fill=(235, 240, 245))
    out.save(os.path.join(strip_dir, f'compare_{v}.png'))

with open(os.path.join(BASE, 'visual_parity_c69.json'), 'w') as f:
    json.dump(report, f, indent=2)
print(f'\nSaved c69 triptych strips to {strip_dir}')
