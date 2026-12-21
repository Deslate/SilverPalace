import os
import sys
import json
import numpy as np
from PIL import Image, ImageDraw

ROOT = r'D:\Projects\SilverPalace_Celestial_c67_20261220'
LABEL = sys.argv[1] if len(sys.argv) > 1 else 'c93'
BASE = os.path.join(ROOT, '_captures', f'sync_tearing_{LABEL}')
OUT_PROOF = os.path.join(BASE, 'sync_proofs')
os.makedirs(OUT_PROOF, exist_ok=True)

with open(os.path.join(BASE, 'sync_telemetry.json'), 'r', encoding='utf-8') as f:
    tel = json.load(f)

summary = {}
print(f'\n=== Frame-by-Frame Sync & TAA Drag Analysis ({LABEL}) ===')
print('  (Metric: |mode(f) - oracle_0lag_noTaa(f)| in reflective ground/water ROI + left/right 12% edges)')

for sc_id, data in tel.items():
    sc_dir = os.path.join(BASE, sc_id)
    n = len(data['modes']['oracle'])
    def_roi_maes, def_roi_p99s, def_edge_p99s = [], [], []
    notaa_roi_maes, notaa_roi_p99s, notaa_edge_p99s = [], [], []
    has_nb = 'default_noBypass' in data['modes']
    nb_roi_maes, nb_roi_p99s = [], []
    worst_def = (-1.0, 0)
    worst_notaa = (-1.0, 0)

    for i in range(n):
        fn = f'f_{i:02d}.png'
        im_ora = np.array(Image.open(os.path.join(sc_dir, 'oracle', fn)).convert('RGB'), dtype=np.float32)
        im_def = np.array(Image.open(os.path.join(sc_dir, 'default', fn)).convert('RGB'), dtype=np.float32)
        im_nt  = np.array(Image.open(os.path.join(sc_dir, 'default_noTaa', fn)).convert('RGB'), dtype=np.float32)

        H, W, _ = im_ora.shape
        # Lower reflective ground/water ROI (y: 56%..95%)
        y0, y1 = int(H * 0.56), int(H * 0.95)
        edge_w = max(16, int(W * 0.14))

        d_def = np.abs(im_def[y0:y1] - im_ora[y0:y1]).mean(axis=2)
        d_nt  = np.abs(im_nt[y0:y1]  - im_ora[y0:y1]).mean(axis=2)
        if has_nb:
            im_nb = np.array(Image.open(os.path.join(sc_dir, 'default_noBypass', fn)).convert('RGB'), dtype=np.float32)
            d_nb = np.abs(im_nb[y0:y1] - im_ora[y0:y1]).mean(axis=2)
            nb_roi_maes.append(float(d_nb.mean()))
            nb_roi_p99s.append(float(np.percentile(d_nb, 99)))

        edge_def = np.concatenate([d_def[:, :edge_w], d_def[:, -edge_w:]], axis=1)
        edge_nt  = np.concatenate([d_nt[:, :edge_w],  d_nt[:, -edge_w:]],  axis=1)

        m_def, p99_def, ep99_def = float(d_def.mean()), float(np.percentile(d_def, 99)), float(np.percentile(edge_def, 99))
        m_nt,  p99_nt,  ep99_nt  = float(d_nt.mean()),  float(np.percentile(d_nt, 99)),  float(np.percentile(edge_nt, 99))

        def_roi_maes.append(m_def); def_roi_p99s.append(p99_def); def_edge_p99s.append(ep99_def)
        notaa_roi_maes.append(m_nt); notaa_roi_p99s.append(p99_nt); notaa_edge_p99s.append(ep99_nt)

        if p99_def > worst_def[0]: worst_def = (p99_def, i)
        if p99_nt  > worst_notaa[0]: worst_notaa = (p99_nt, i)

    # Save visual side-by-side proof for worst default frame: [Oracle 0-lag | Default | Default(NoTAA) | |Def-Ora|x6 | |NoTAA-Ora|x6]
    wi = worst_def[1]
    fn = f'f_{wi:02d}.png'
    ora = Image.open(os.path.join(sc_dir, 'oracle', fn)).convert('RGB')
    df  = Image.open(os.path.join(sc_dir, 'default', fn)).convert('RGB')
    nt  = Image.open(os.path.join(sc_dir, 'default_noTaa', fn)).convert('RGB')
    W, H = ora.size
    y0, y1 = int(H * 0.50), H
    cw, ch = min(W, 640), int((y1 - y0) * min(W, 640) / W)
    def crop_r(im):
        return im.crop((0, y0, W, y1)).resize((cw, ch), Image.Resampling.BILINEAR)
    c_ora, c_df, c_nt = crop_r(ora), crop_r(df), crop_r(nt)
    a_ora = np.array(c_ora, dtype=np.float32)
    a_df  = np.array(c_df,  dtype=np.float32)
    a_nt  = np.array(c_nt,  dtype=np.float32)
    vis_df = Image.fromarray(np.clip(np.abs(a_df - a_ora) * 6.0, 0, 255).astype(np.uint8))
    vis_nt = Image.fromarray(np.clip(np.abs(a_nt - a_ora) * 6.0, 0, 255).astype(np.uint8))

    bar = 26
    strip = Image.new('RGB', (cw * 5 + 8, ch + bar), (18, 20, 24))
    draw = ImageDraw.Draw(strip)
    panels = [
        (c_ora, f'{LABEL} {sc_id} f{wi:02d}: Oracle 0-lag'),
        (c_df,  f'Default (TAA ON) p99={def_roi_p99s[wi]:.1f}'),
        (c_nt,  f'NoTAA (Sync Only) p99={notaa_roi_p99s[wi]:.1f}'),
        (vis_df, f'|Default - Oracle| x6 (edge99={def_edge_p99s[wi]:.1f})'),
        (vis_nt, f'|NoTAA - Oracle| x6 (edge99={notaa_edge_p99s[wi]:.1f})')
    ]
    for idx, (im, txt) in enumerate(panels):
        x = idx * (cw + 2)
        strip.paste(im, (x, bar))
        draw.text((x + 6, 6), txt, fill=(235, 238, 245))
    strip.save(os.path.join(OUT_PROOF, f'proof_{sc_id}.png'))

    df_tel = data['modes']['default']
    sh_ages = [x['sheenAge'] for x in df_tel if x['sheenAge'] is not None]
    r0_ages = [x['r0Age'] for x in df_tel if x['r0Age'] is not None]
    sh_sync = f"{sum(1 for a in sh_ages if a == 0)}/{len(sh_ages)}" if sh_ages else 'n/a'
    r0_sync = f"{sum(1 for a in r0_ages if a == 0)}/{len(r0_ages)}" if r0_ages else 'n/a'

    summary[sc_id] = {
        'sheenSyncFrames': sh_sync,
        'sheenMaxAge': max(sh_ages) if sh_ages else None,
        'r0SyncFrames': r0_sync,
        'r0MaxAge': max(r0_ages) if r0_ages else None,
        'default_vs_oracle_mae': round(float(np.mean(def_roi_maes)), 2),
        'default_vs_oracle_maxP99': round(float(np.max(def_roi_p99s)), 2),
        'default_edge_maxP99': round(float(np.max(def_edge_p99s)), 2),
        'noTaa_vs_oracle_mae': round(float(np.mean(notaa_roi_maes)), 2),
        'noTaa_vs_oracle_maxP99': round(float(np.max(notaa_roi_p99s)), 2),
        'noTaa_edge_maxP99': round(float(np.max(notaa_edge_p99s)), 2),
        'noBypass_vs_oracle_mae': round(float(np.mean(nb_roi_maes)), 2) if has_nb else None,
        'noBypass_vs_oracle_maxP99': round(float(np.max(nb_roi_p99s)), 2) if has_nb else None,
        'taaDrag_extra_mae': round(float(np.mean(def_roi_maes) - np.mean(notaa_roi_maes)), 2),
        'worstFrame': wi
    }
    s = summary[sc_id]
    nb_str = f" | NoBypass: MAE={s['noBypass_vs_oracle_mae']:5.2f} maxP99={s['noBypass_vs_oracle_maxP99']:5.1f}" if has_nb else ''
    print(f"  {sc_id:24s} | sync(sh/r0)={sh_sync:5s}/{r0_sync:5s} | Def vs Oracle: MAE={s['default_vs_oracle_mae']:5.2f} maxP99={s['default_vs_oracle_maxP99']:5.1f} edge99={s['default_edge_maxP99']:5.1f} | NoTAA: MAE={s['noTaa_vs_oracle_mae']:5.2f} maxP99={s['noTaa_vs_oracle_maxP99']:5.1f} edge99={s['noTaa_edge_maxP99']:5.1f}{nb_str} | TAA_drag={s['taaDrag_extra_mae']:+5.2f}")

with open(os.path.join(BASE, 'sync_summary.json'), 'w', encoding='utf-8') as f:
    json.dump(summary, f, indent=2)
print(f'\nSaved proof strips to {OUT_PROOF}')
