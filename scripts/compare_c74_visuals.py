import os
import json
import numpy as np
from PIL import Image, ImageDraw

PREV66 = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c69_5way'
PREV73 = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c73_eval'
OUT = r'D:\Projects\SilverPalace_Celestial_c67_20261220\_captures\c74_eval'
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
    report[dev] = {'c73_vs_c66': {}, 'c74_vs_c66': {}, 'c74_vs_c73': {}}
    print(f'\n=== Visual Parity ({dev}) ===')
    for v in VIEWS:
        p66 = os.path.join(PREV66, dev, 'c66_default', f'{v}.png')
        p73 = os.path.join(PREV73, dev, 'c73_default', f'{v}.png')
        p74 = os.path.join(OUT, dev, 'c74_default', f'{v}.png')
        m73 = metrics(p66, p73)
        m74 = metrics(p66, p74)
        m43 = metrics(p73, p74)
        report[dev]['c73_vs_c66'][v] = {'mae': m73[0], 'psnr': m73[1]}
        report[dev]['c74_vs_c66'][v] = {'mae': m74[0], 'psnr': m74[1]}
        report[dev]['c74_vs_c73'][v] = {'mae': m43[0], 'psnr': m43[1]}
        print(f'  {v:18s} | c73 vs c66: MAE={m73[0]:5.2f} PSNR={m73[1]:5.2f}dB | c74 vs c66: MAE={m74[0]:5.2f} PSNR={m74[1]:5.2f}dB | c74 vs c73: MAE={m43[0]:5.2f} PSNR={m43[1]:5.2f}dB')
    for k in ['c73_vs_c66', 'c74_vs_c66', 'c74_vs_c73']:
        maes = [report[dev][k][v]['mae'] for v in VIEWS[:7]]
        psnrs = [report[dev][k][v]['psnr'] for v in VIEWS[:7]]
        print(f'  --> 7-view AVG {k}: MAE={np.mean(maes):.2f}, PSNR={np.mean(psnrs):.2f} dB')

strip_dir = os.path.join(OUT, 'strips_retina')
os.makedirs(strip_dir, exist_ok=True)
for v in STRIPS:
    paths = [
        os.path.join(PREV66, 'retina', 'c66_default', f'{v}.png'),
        os.path.join(PREV73, 'retina', 'c73_default', f'{v}.png'),
        os.path.join(OUT, 'retina', 'c74_default', f'{v}.png')
    ]
    imgs = [Image.open(p).convert('RGB') for p in paths]
    tw, th = 960, 573
    out = Image.new('RGB', (tw * 3 + 16, th + 36), (24, 26, 30))
    draw = ImageDraw.Draw(out)
    labels = [
        f'c66_default ({v})',
        f'c73_default (MAE={report["retina"]["c73_vs_c66"][v]["mae"]} / {report["retina"]["c73_vs_c66"][v]["psnr"]}dB)',
        f'c74_default (MAE={report["retina"]["c74_vs_c66"][v]["mae"]} / {report["retina"]["c74_vs_c66"][v]["psnr"]}dB | vs c73: {report["retina"]["c74_vs_c73"][v]["mae"]})'
    ]
    for idx, im in enumerate(imgs):
        out.paste(im.resize((tw, th), Image.Resampling.LANCZOS), (idx * (tw + 8), 36))
        draw.text((idx * (tw + 8) + 12, 10), labels[idx], fill=(235, 240, 245))
    out.save(os.path.join(strip_dir, f'compare_{v}.png'))

with open(os.path.join(OUT, 'visual_parity_c74.json'), 'w') as f:
    json.dump(report, f, indent=2)
print(f'\nSaved c74 triptych strips to {strip_dir}')
