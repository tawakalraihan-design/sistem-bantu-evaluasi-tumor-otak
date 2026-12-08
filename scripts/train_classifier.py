"""Latih model klasifikasi dua tahap dari CSV fitur, lalu simpan ke models/model.joblib.

CSV harus berisi kolom: kelas, sumber (opsional), dan semua kolom fitur
(lihat evaltumor/features.py). CSV dapat dibuat dengan scripts/extract_features.py.

Contoh:
    python scripts/train_classifier.py --csv fitur.csv
    python scripts/train_classifier.py --demo        # latih dari data sintetis (untuk uji coba)
"""
import argparse
import csv
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from evaltumor import classifier, features  # noqa: E402


def load_csv(path):
    X, y, src = [], [], []
    with open(path, newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            if row["kelas"] not in classifier.KELAS:
                continue  # kelas "lainnya" tidak dipakai untuk melatih
            X.append([float(row[k]) if row.get(k) not in (None, "", "nan") else np.nan for k in features.FEATURES])
            y.append(row["kelas"])
            src.append(row.get("sumber", ""))
    return np.array(X, float), np.array(y), np.array(src)


def evaluasi(X, y, groups, judul):
    from sklearn.metrics import classification_report, confusion_matrix
    pred = np.empty(len(y), dtype=object)
    for g in np.unique(groups):
        uji = groups == g
        latih = ~uji
        if len(np.unique(y[latih][y[latih] != "metastasis"])) < 2 or (y[latih] == "metastasis").sum() == 0:
            print(f"  lipatan {g!r} dilewati: kelas di data latih tidak lengkap")
            pred[uji] = "-"
            continue
        m = classifier.TwoStageModel.fit(X[latih], y[latih])
        for i in np.where(uji)[0]:
            p = m.proba(X[i])["akhir"]
            pred[i] = max(p, key=p.get)
    ok = pred != "-"
    print(f"\n=== {judul} ===")
    print(classification_report(y[ok], pred[ok].astype(str), digits=3, zero_division=0))
    print("Confusion matrix (baris = asli, kolom = prediksi):", classifier.KELAS)
    print(confusion_matrix(y[ok], pred[ok].astype(str), labels=classifier.KELAS))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--csv", help="CSV fitur hasil extract_features.py")
    ap.add_argument("--demo", action="store_true", help="Pakai data fitur sintetis")
    ap.add_argument("--output", default=str(ROOT / "models" / "model.joblib"))
    ap.add_argument("--folds", type=int, default=5)
    a = ap.parse_args()
    if not a.csv and not a.demo:
        ap.error("Isi --csv atau pakai --demo")

    if a.demo:
        X, y = classifier.synthetic_features()
        src = np.array([""] * len(y))
        sumber, ket = "demo-sintetis", "Model demo dari fitur sintetis (dilatih ulang dengan train_classifier.py --demo)."
    else:
        X, y, src = load_csv(a.csv)
        sumber = "terlatih:" + Path(a.csv).name
        ket = f"Model dilatih dari {len(y)} pasien pada {Path(a.csv).name}. Kelas: " + \
              ", ".join(f"{k} {int((y == k).sum())}" for k in classifier.KELAS)
    print(f"Data: {len(y)} baris. " + ", ".join(f"{k}={int((y == k).sum())}" for k in classifier.KELAS))

    from sklearn.model_selection import StratifiedKFold
    folds = np.zeros(len(y), int)
    for i, (_, uji) in enumerate(StratifiedKFold(a.folds, shuffle=True, random_state=0).split(X, y)):
        folds[uji] = i
    evaluasi(X, y, folds, f"Validasi silang {a.folds}-lipatan (stratified)")
    if len(set(src) - {""}) > 1:
        evaluasi(X, y, src, "Leave-one-source-out (satu dataset sebagai data uji)")

    import joblib
    model = classifier.TwoStageModel.fit(X, y, sumber, ket)
    Path(a.output).parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, a.output)
    print(f"\nModel disimpan ke {a.output}. Jalankan ulang aplikasi agar model ini dipakai.")


if __name__ == "__main__":
    main()
