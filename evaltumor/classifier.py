"""Klasifikasi dua tahap.

Tahap 1: tumor primer atau sekunder (metastasis).
Tahap 2: bila primer, glioblastoma, meningioma, atau hipofisis.
Prediksi dengan keyakinan di bawah ambang masuk kelas "Lainnya".

Bila ada berkas ``models/model.joblib`` (hasil scripts/train_classifier.py pada
fitur dari data nyata), model itu yang dipakai. Bila tidak, aplikasi melatih
MODEL DEMO dari data fitur sintetis yang dibangkitkan dari kecenderungan klinis
pada proposal. Model demo tidak boleh dipakai untuk menilai kasus nyata.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier

from .features import FEATURES, FEATURE_INFO

PRIMER = ["glioblastoma", "meningioma", "hipofisis"]
KELAS = ["glioblastoma", "meningioma", "hipofisis", "metastasis"]
NAMA_KELAS = {
    "glioblastoma": "Glioblastoma",
    "meningioma": "Meningioma",
    "hipofisis": "Adenoma hipofisis",
    "metastasis": "Metastasis",
    "lainnya": "Lainnya / perlu telaah",
}


def synthetic_features(n_per_class: int = 400, seed: int = 7, label_noise: float = 0.12):
    """Bangkitkan fitur sintetis per kelas. Nilai tengah adalah asumsi kasar dari
    ciri umum di proposal (Bab 2.1), BUKAN statistik dari data pasien."""
    rng = np.random.default_rng(seed)
    rows, labels = [], []

    def ln(mean, sigma):
        return float(rng.lognormal(math.log(mean), sigma))

    for kelas in KELAS:
        for _ in range(n_per_class):
            if kelas == "glioblastoma":
                n = 1 if rng.random() < 0.9 else 2
                vol = ln(30, 0.6); diam = ln(48, 0.3); ratio = ln(1.4, 0.5)
                dmin = ln(7, 0.7); drer = ln(18, 0.4); sella = rng.uniform(0.2, 0.7)
                mid = rng.uniform(0.1, 0.9); het = rng.normal(0.45, 0.1); shift = ln(5, 0.7)
            elif kelas == "meningioma":
                n = 1 if rng.random() < 0.95 else 2
                vol = ln(15, 0.8); diam = ln(32, 0.35); ratio = ln(0.6, 0.9)
                dmin = ln(0.8, 0.6); drer = ln(8, 0.5); sella = rng.uniform(0.15, 0.7)
                mid = rng.uniform(0.0, 1.0); het = rng.normal(0.15, 0.06); shift = ln(2, 0.9)
            elif kelas == "hipofisis":
                n = 1
                vol = ln(3, 0.7); diam = ln(18, 0.3); ratio = ln(0.08, 0.8)
                dmin = ln(2, 0.8); drer = ln(6, 0.5); sella = abs(rng.normal(0.0, 0.05))
                mid = abs(rng.normal(0.0, 0.08)); het = rng.normal(0.2, 0.07); shift = ln(0.4, 0.8)
            else:  # metastasis
                n = 1 + int(rng.poisson(1.8))
                vol = ln(4, 0.8) * n ** 0.5; diam = ln(15, 0.4); ratio = ln(3.5, 0.5)
                dmin = ln(3, 0.6); drer = ln(9, 0.4); sella = rng.uniform(0.2, 0.7)
                mid = rng.uniform(0.1, 1.0); het = rng.normal(0.3, 0.1); shift = ln(1.5, 0.9)
            edema = vol * ratio
            # data hilang, mengikuti keterbatasan dataset (hipofisis tanpa FLAIR/T2)
            miss_edema = rng.random() < (0.8 if kelas == "hipofisis" else 0.2)
            if miss_edema:
                edema, ratio = float("nan"), float("nan")
            if rng.random() < 0.5:
                shift = float("nan")
            rows.append([n, vol, diam, edema, ratio, dmin, drer, sella, min(mid, 1.0),
                         max(het, 0.01), shift])
            labels.append(kelas)
    labels = np.array(labels)
    # derau label: kasus nyata sering tidak khas, jadi sebagian label sengaja ditukar
    # agar model demo tidak terlalu yakin (probabilitas tidak menempel di 100%)
    flip = rng.random(len(labels)) < label_noise
    labels[flip] = rng.choice(KELAS, flip.sum())
    return np.array(rows, float), labels


def class_stats(X, y) -> dict:
    """Persentil 10/25/50/75/90 tiap fitur per kelas, untuk grafik sebaran di mode presentasi."""
    out = {}
    for k in KELAS:
        sub = X[np.asarray(y) == k]
        out[k] = {}
        for i, f in enumerate(FEATURES):
            v = sub[:, i][np.isfinite(sub[:, i])]
            out[k][f] = [float(q) for q in np.percentile(v, [10, 25, 50, 75, 90])] if v.size else None
    return out


@dataclass
class TwoStageModel:
    stage1: HistGradientBoostingClassifier
    stage2: HistGradientBoostingClassifier
    medians: np.ndarray
    source: str = "demo-sintetis"
    description: str = ""
    features: list = field(default_factory=lambda: list(FEATURES))

    @classmethod
    def fit(cls, X, y, source="demo-sintetis", description=""):
        y = np.asarray(y)
        y1 = np.where(y == "metastasis", "sekunder", "primer")
        s1 = HistGradientBoostingClassifier(max_iter=120, learning_rate=0.06, max_depth=3,
                                            min_samples_leaf=30, l2_regularization=1.0,
                                            class_weight="balanced", random_state=0).fit(X, y1)
        prim = y != "metastasis"
        s2 = HistGradientBoostingClassifier(max_iter=120, learning_rate=0.06, max_depth=3,
                                            min_samples_leaf=30, l2_regularization=1.0,
                                            class_weight="balanced", random_state=0).fit(X[prim], y[prim])
        med = np.nanmedian(X, axis=0)
        m = cls(s1, s2, med, source, description)
        m.class_stats = class_stats(X, y)
        return m

    def proba(self, x: np.ndarray) -> dict:
        x = np.asarray(x, float).reshape(1, -1)
        p1 = dict(zip(self.stage1.classes_, self.stage1.predict_proba(x)[0]))
        p2 = dict(zip(self.stage2.classes_, self.stage2.predict_proba(x)[0]))
        out = {"metastasis": float(p1.get("sekunder", 0.0))}
        for k in PRIMER:
            out[k] = float(p1.get("primer", 0.0) * p2.get(k, 0.0))
        return {"tahap1": {k: float(v) for k, v in p1.items()},
                "tahap2": {k: float(v) for k, v in p2.items()},
                "akhir": out}

    def predict(self, feat: dict, threshold: float = 0.6) -> dict:
        x = np.array([feat.get(k, float("nan")) for k in self.features], float)
        if not np.isfinite(x[0]) or x[0] < 1:
            return {"kelas": "tidak-ada-tumor", "nama": "Tidak ada tumor terdeteksi",
                    "keyakinan": None, "probabilitas": None, "kontribusi": [], "alasan": "Segmentasi tidak menemukan lesi."}
        pr = self.proba(x)
        akhir = pr["akhir"]
        best = max(akhir, key=akhir.get)
        conf = akhir[best]
        kelas = best if conf >= threshold else "lainnya"
        alasan = "" if kelas != "lainnya" else (
            f"Keyakinan tertinggi ({NAMA_KELAS[best]}, {conf:.0%}) di bawah ambang {threshold:.0%}.")
        return {
            "kelas": kelas,
            "nama": NAMA_KELAS[kelas],
            "kandidat": best,
            "keyakinan": conf,
            "probabilitas": pr,
            "kontribusi": self.explain(x, best),
            "alasan": alasan,
        }

    def explain(self, x: np.ndarray, target: str) -> list:
        """Kontribusi tiap fitur: perubahan probabilitas kelas target bila fitur itu
        diganti nilai tengah data latih (occlusion sederhana)."""
        base = self.proba(x)["akhir"][target]
        res = []
        for i, name in enumerate(self.features):
            if not np.isfinite(x[i]):
                res.append({"fitur": name, "nilai": None, "delta": 0.0, "kosong": True})
                continue
            x2 = x.copy()
            x2[i] = self.medians[i]
            d = base - self.proba(x2)["akhir"][target]
            res.append({"fitur": name, "nilai": float(x[i]), "delta": float(d), "kosong": False})
        res.sort(key=lambda r: -abs(r["delta"]))
        for r in res:
            label, unit, desc = FEATURE_INFO[r["fitur"]]
            r.update(label=label, satuan=unit, penjelasan=desc)
        return res


_MODEL = None


def load_model(models_dir: Path) -> TwoStageModel:
    global _MODEL
    if _MODEL is not None:
        return _MODEL
    custom = Path(models_dir) / "model.joblib"
    if custom.exists():
        import joblib
        _MODEL = joblib.load(custom)
        return _MODEL
    X, y = synthetic_features()
    _MODEL = TwoStageModel.fit(
        X, y, "demo-sintetis",
        "Model demo dilatih dari 1.600 baris fitur sintetis yang dibangkitkan dari ciri umum "
        "tiap jenis tumor pada proposal. Belum dilatih pada data pasien, jadi hasilnya bukan prediksi klinis.")
    return _MODEL


def reset_model():
    global _MODEL
    _MODEL = None
