import os
import json
import numpy as np
from PIL import Image, ImageDraw, ImageFont

BASE = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c68_3way'
VIEWS = ['arcade', 'hero_pavilion', 'mirror_cloister', 'imperial_hall', 'imperial_interior', 'sky_bridge', 'aerial_realm', 'eave_closeup', 'tour_mid', 'tour_north']
COMPARE_STRIPS = ['arcade', 'mirror_cloister', 'sky_bridge', 'imperial_hall', 'aerial_realm', 'eave_closeup']

def metrics(p_ref, p_cmp):
    a = np.asarray(Image.open(p_ref).convert('RGB'), dtype=np.float32)
    b = np.asarray(Image.open(p_cmp).convert('RGB'), dtype=np.float32)
    diff = np.abs(a - b)
    mae = float(diff.mean())
    mse = float(np.mean((a - b) ** 2))
    psnr = 99.0 if mse < 1e-8 else float(10.0 * np.log10((255.0 ** 2) / mse))
    return round(mae, 2), round(psnr, 2)

report = {}
for dev in ['mobile', 'retina']:
    report[dev] = {'c67_vs_c66': {}, 'c68_vs_c66': {}, 'c68_vs_c67': {}}
    print(f'\n=== Visual Parity ({dev}) ===')
    for v in VIEWS:
        p66 = os.path.join(BASE, dev, 'c66_default', f'{v}.png')
        p67 = os.path.join(BASE, dev, 'c67_default', f'{v}.png')
        p68 = os.path.join(BASE, dev, 'c68_default', f'{v}.png')
        m67 = metrics(p66, p67)
        m68 = metrics(p66, p68)
        m68_67 = metrics(p67, p68)
        report[dev]['c67_vs_c66'][v] = {'mae': m67[0], 'psnr': m67[1]}
        report[dev]['c68_vs_c66'][v] = {'mae': m68[0], 'psnr': m68[1]}
        report[dev]['c68_vs_c67'][v] = {'mae': m68_67[0], 'psnr': m68_67[1]}
        print(f'  {v:18s} | c67 vs c66: MAE={m67[0]:5.2f} PSNR={m67[1]:5.2f}dB | c68 vs c66: MAE={m68[0]:5.2f} PSNR={m68[1]:5.2f}dB | c68 vs c67: MAE={m68_67[0]:5.2f} PSNR={m68_67[1]:5.2f}dB')
    for k in ['c67_vs_c66', 'c68_vs_c66', 'c68_vs_c67']:
        maes = [report[dev][k][v]['mae'] for v in VIEWS[:7]]
        psnrs = [report[dev][k][v]['psnr'] for v in VIEWS[:7]]
        print(f'  --> 7-view AVG {k}: MAE={np.mean(maes):.2f}, PSNR={np.mean(psnrs):.2f} dB')

# Build side-by-side comparison strips (c66_default | c67_default | c68_default) for Retina visual inspection!
strip_dir = os.path.join(BASE, 'strips_retina')
os.makedirs(strip_dir, exist_ok=True)
for v in COMPARE_STRIPS:
    imgs = [Image.open(os.path.join(BASE, 'retina', ver, f'{v}.png')).convert('RGB') for ver in ['c66_default', 'c67_default', 'c68_default']]
    # Resize each panel to 960x573 for clean 2880x610 triptych
    tw, th = 960, 573
    out = Image.new('RGB', (tw * 3 + 16, th + 36), (24, 26, 30))
    draw = ImageDraw.Draw(out)
    labels = [
        f'c66_default ({v})',
        f'c67_default (MAE={report["retina"]["c67_vs_c66"][v]["mae"]} / {report["retina"]["c67_vs_c66"][v]["psnr"]}dB)',
        f'c68_default (MAE={report["retina"]["c68_vs_c66"][v]["mae"]} / {report["retina"]["c68_vs_c66"][v]["psnr"]}dB)'
    ]
    for idx, im in enumerate(imgs):
        resized = im.resize((tw, th), Image.Resampling.LANCZOS)
        x0 = idx * (tw + 8)
        out.paste(resized, (x0, 36))
        draw.text((x0 + 12, 10), labels[idx], fill=(235, 240, 245))
    out.save(os.path.join(strip_dir, f'compare_{v}.png'))

with open(os.path.join(BASE, 'visual_parity_c68.json'), 'w') as f:
    json.dump(report, f, indent=2)
print(f'\nSaved triptych strips to {strip_dir}')
