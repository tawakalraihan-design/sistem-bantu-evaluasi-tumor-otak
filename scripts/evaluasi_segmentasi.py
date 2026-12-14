"""Evaluasi segmentasi baseline terhadap label ahli (BraTS/MSD).

Setiap subfolder kasus harus berisi t1c.nii.gz dan label.nii.gz (konvensi BraTS:
1 nekrotik, 2 edema, 4 enhancing), serta flair.nii.gz atau t2.nii.gz bila ada.
Folder seperti ini dibuat oleh scripts/unduh_brats_msd.py.

Yang dihitung per kasus (Dice = 2|A∩B| / (|A|+|B|)):
  tumor  : label 1+4 vs Segmentation.tumor   (inti tumor, sesuai definisi aplikasi)
  edema  : label 2   vs Segmentation.edema
  total  : label 1+2+4 vs tumor ∪ edema       (whole tumor)

Pembagian kasus (agar ambang tidak dituning pada data uji):
  kasus diurutkan menurut nama; indeks genap = 'tuning', ganjil = 'uji'.

Contoh:
  python scripts/evaluasi_segmentasi.py ../data-training/msd-20 --bagian uji --simpan hasil.json
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from evaltumor import nifti, segmentation  # noqa: E402


def dice(a: np.ndarray, b: np.ndarray):
    s = int(a.sum()) + int(b.sum())
    return None if s == 0 else 2.0 * int((a & b).sum()) / s


def daftar_kasus(folder: Path, bagian: str) -> list:
    semua = sorted(p for p in folder.iterdir() if (p / "t1c.nii.gz").exists() and (p / "label.nii.gz").exists())
    if bagian == "tuning":
        return semua[0::2]
    if bagian == "uji":
        return semua[1::2]
    return semua


def evaluasi_kasus(d: Path, **kw) -> dict:
    t1c = nifti.load(d / "t1c.nii.gz")
    src = next((d / f for f in ("flair.nii.gz", "t2.nii.gz") if (d / f).exists()), None)
    edema_src = nifti.load(src).data if src else None
    lab = np.rint(nifti.load(d / "label.nii.gz").data).astype(np.int16)
    t0 = time.time()
    seg = segmentation.baseline(t1c.data, edema_src, t1c.spacing, **kw)
    dt = time.time() - t0
    gt_t, gt_e = np.isin(lab, (1, 3, 4)), lab == 2
    ed = seg.edema if seg.edema is not None else np.zeros_like(gt_e)
    return {
        "kasus": d.name,
        "dice_tumor": dice(seg.tumor, gt_t),
        "dice_edema": dice(ed, gt_e),
        "dice_total": dice(seg.tumor | ed, gt_t | gt_e),
        "voxel_tumor": [int(seg.tumor.sum()), int(gt_t.sum())],
        "voxel_edema": [int(ed.sum()), int(gt_e.sum())],
        "detik": round(dt, 1),
    }


def ringkas(rows: list) -> dict:
    out = {}
    for k in ("dice_tumor", "dice_edema", "dice_total"):
        v = np.array([r[k] for r in rows if r[k] is not None], float)
        out[k] = {"rerata": float(v.mean()), "median": float(np.median(v)), "min": float(v.min()),
                  "max": float(v.max()), "n": int(v.size)} if v.size else None
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("folder", type=Path)
    ap.add_argument("--bagian", choices=("tuning", "uji", "semua"), default="semua")
    ap.add_argument("--simpan", type=Path, help="tulis hasil ke JSON")
    ap.add_argument("--label", default="", help="keterangan versi (mis. 'sebelum')")
    a = ap.parse_args(argv)

    rows = []
    print(f"{'kasus':<12}{'tumor':>8}{'edema':>8}{'total':>8}   vox tumor (pred/ahli)   vox edema (pred/ahli)")
    for d in daftar_kasus(a.folder, a.bagian):
        r = evaluasi_kasus(d)
        rows.append(r)
        f = lambda x: "   -   " if x is None else f"{x:8.3f}"  # noqa: E731
        print(f"{r['kasus']:<12}{f(r['dice_tumor'])}{f(r['dice_edema'])}{f(r['dice_total'])}"
              f"   {r['voxel_tumor'][0]:>8}/{r['voxel_tumor'][1]:<8}      {r['voxel_edema'][0]:>8}/{r['voxel_edema'][1]:<8}",
              flush=True)
    s = ringkas(rows)
    print("\nRingkasan (rerata / median, n kasus):")
    for k, v in s.items():
        print(f"  {k:<11} " + ("-" if v is None else f"{v['rerata']:.3f} / {v['median']:.3f}  (n={v['n']})"))
    if a.simpan:
        a.simpan.write_text(json.dumps({"label": a.label, "bagian": a.bagian, "ringkasan": s, "kasus": rows},
                                       indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
