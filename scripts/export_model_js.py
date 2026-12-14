"""Ekspor model klasifikasi dua tahap ke JSON untuk versi offline (tanpa Python).

Pohon HistGradientBoosting disalin apa adanya (fitur, ambang, arah nilai kosong,
nilai daun), sehingga versi offline memberi peluang yang sama dengan aplikasi Python.

Pemakaian:
    python scripts/export_model_js.py            # model aktif (models/model.joblib atau model demo)
    python scripts/export_model_js.py --keluar offline/model.json
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from evaltumor import classifier  # noqa: E402
from evaltumor.features import FEATURES  # noqa: E402


def _num(v):
    v = float(v)
    return None if not np.isfinite(v) else round(v, 10)


def export_hgb(est) -> dict:
    if getattr(est, "is_categorical_", None) is not None and np.any(est.is_categorical_):
        raise ValueError("Fitur kategorikal belum didukung oleh versi offline.")
    iters = []
    for per_iter in est._predictors:
        trees = []
        for pred in per_iter:
            n = pred.nodes
            trees.append({
                "f": n["feature_idx"].astype(int).tolist(),
                "t": [_num(x) for x in n["num_threshold"]],
                "m": n["missing_go_to_left"].astype(int).tolist(),
                "l": n["left"].astype(int).tolist(),
                "r": n["right"].astype(int).tolist(),
                "leaf": n["is_leaf"].astype(int).tolist(),
                "v": [round(float(x), 12) for x in n["value"]],
            })
        iters.append(trees)
    return {
        "kelas": [str(c) for c in est.classes_],
        "baseline": [float(x) for x in np.ravel(est._baseline_prediction)],
        "iterasi": iters,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--keluar", default=str(ROOT / "offline" / "model.json"))
    a = ap.parse_args()
    m = classifier.load_model(ROOT / "models")
    out = {
        "sumber": m.source,
        "keterangan": m.description,
        "fitur": list(m.features),
        "median": [_num(x) for x in m.medians],
        "persentil": getattr(m, "class_stats", None),
        "tahap1": export_hgb(m.stage1),
        "tahap2": export_hgb(m.stage2),
    }
    assert out["fitur"] == FEATURES
    p = Path(a.keluar)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(out, separators=(",", ":")), "utf-8")
    print(f"Model ({m.source}) diekspor ke {p} ({p.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
