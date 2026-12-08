"""Ekstraksi fitur klinis dari hasil segmentasi.

Fitur mengikuti proposal: lokasi, jumlah tumor, ukuran, luas edema, dan midline shift.
Lokasi dihitung dari koordinat relatif terhadap kotak pembatas otak, bukan dari
registrasi atlas, sehingga label wilayah hanya perkiraan.
"""
from __future__ import annotations

import math

import numpy as np
from scipy import ndimage as ndi
from scipy.spatial.distance import pdist

from .segmentation import Segmentation

# Urutan fitur yang dipakai model klasifikasi
FEATURES = [
    "jumlah_lesi",
    "volume_tumor_ml",
    "diameter_maks_mm",
    "volume_edema_ml",
    "rasio_edema",
    "kedalaman_min_mm",
    "kedalaman_rerata_mm",
    "jarak_sella",
    "jarak_garis_tengah",
    "heterogenitas_t1c",
    "midline_shift_mm",
]

FEATURE_INFO = {
    "jumlah_lesi": ("Jumlah lesi", "", "Banyaknya tumor terpisah. Metastasis sering multipel."),
    "volume_tumor_ml": ("Volume tumor", "mL", "Total volume semua lesi (inti nekrotik + bagian menyerap kontras)."),
    "diameter_maks_mm": ("Diameter maksimum", "mm", "Jarak terpanjang pada lesi terbesar."),
    "volume_edema_ml": ("Volume edema", "mL", "Area hiperintens FLAIR/T2 di sekitar tumor."),
    "rasio_edema": ("Rasio edema/tumor", "", "Volume edema dibagi volume tumor. Hipotesis: lebih besar pada metastasis."),
    "kedalaman_min_mm": ("Jarak ke permukaan otak", "mm", "Jarak terdekat lesi terbesar ke tepi otak. Mendekati 0 berarti menempel pada selaput otak (ciri meningioma)."),
    "kedalaman_rerata_mm": ("Kedalaman rata-rata lesi", "mm", "Rata-rata kedalaman pusat tiap lesi. Lesi perifer (dekat korteks) sering pada metastasis."),
    "jarak_sella": ("Jarak ke daerah sella", "relatif", "Jarak pusat lesi terbesar ke perkiraan posisi sella (0 = tepat di sella)."),
    "jarak_garis_tengah": ("Jarak ke garis tengah", "relatif", "0 = di garis tengah, 1 = di tepi lateral otak."),
    "heterogenitas_t1c": ("Heterogenitas T1c", "", "Koefisien variasi intensitas T1c di dalam lesi. Tinggi bila ada nekrosis (ciri glioblastoma)."),
    "midline_shift_mm": ("Midline shift", "mm", "Jarak septum pellucidum ke garis falx anterior-posterior, diukur pada irisan aksial."),
}

# Perkiraan posisi sella dalam koordinat relatif kotak pembatas otak (x, y, z) RAS
SELLA_REL = np.array([0.5, 0.56, 0.30])


def _nan(v):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else v


def lesions(tumor: np.ndarray, voxel_ml: float, min_ml: float = 0.05):
    lab, n = ndi.label(tumor, structure=np.ones((3, 3, 3)))
    out = []
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        if sl is None:
            continue
        comp = lab == i
        vol = float(comp.sum()) * voxel_ml
        if vol < min_ml:
            continue
        out.append(comp)
    out.sort(key=lambda c: -c.sum())
    return out


def max_diameter(comp: np.ndarray, spacing) -> float:
    surf = comp & ~ndi.binary_erosion(comp)
    pts = np.argwhere(surf).astype(float) * np.asarray(spacing)
    if len(pts) < 2:
        return float(np.max(spacing))
    if len(pts) > 2500:
        rng = np.random.default_rng(0)
        pts = pts[rng.choice(len(pts), 2500, replace=False)]
    return float(pdist(pts).max())


def region_label(rel, jarak_sella: float) -> str:
    x, y, z = rel
    if jarak_sella < 0.12:
        return "Daerah sella / suprasellar"
    if z < 0.32 and y < 0.42:
        return "Infratentorial (fossa posterior)"
    side = "kanan" if x > 0.55 else "kiri" if x < 0.45 else "garis tengah"
    if y > 0.62:
        lobe = "frontal"
    elif y < 0.35:
        lobe = "oksipital"
    elif z < 0.45:
        lobe = "temporal"
    else:
        lobe = "parietal"
    return f"Supratentorial {side}, sekitar lobus {lobe}"


def extract(seg: Segmentation, t1c: np.ndarray, spacing, midline_mm=None) -> dict:
    spacing = tuple(float(s) for s in spacing)
    voxel_ml = float(np.prod(spacing)) / 1000.0
    les = lesions(seg.tumor, voxel_ml)
    f = {k: float("nan") for k in FEATURES}
    info = {"lesi": [], "wilayah": "Tidak ada tumor terdeteksi", "kontak_dura": False}
    f["jumlah_lesi"] = float(len(les))
    f["midline_shift_mm"] = float(midline_mm) if midline_mm is not None else float("nan")
    has_edema = seg.edema is not None
    if has_edema:
        f["volume_edema_ml"] = float(seg.edema.sum()) * voxel_ml
    if not les:
        return {"fitur": f, "info": info}

    tumor_all = np.zeros_like(seg.tumor)
    for c in les:
        tumor_all |= c
    f["volume_tumor_ml"] = float(tumor_all.sum()) * voxel_ml
    if has_edema and f["volume_tumor_ml"] > 0:
        f["rasio_edema"] = f["volume_edema_ml"] / f["volume_tumor_ml"]

    depth = ndi.distance_transform_edt(seg.brain | tumor_all, sampling=spacing)
    bb = np.argwhere(seg.brain)
    lo, hi = bb.min(0), bb.max(0)
    span = np.maximum(hi - lo, 1)

    depths = []
    for idx, c in enumerate(les):
        cen = np.array(ndi.center_of_mass(c))
        rel = (cen - lo) / span
        d_min = float(depth[c].min())
        d_cen = float(depth[tuple(np.clip(np.rint(cen).astype(int), 0, np.array(c.shape) - 1))])
        depths.append(d_cen)
        info["lesi"].append({
            "no": idx + 1,
            "volume_ml": round(float(c.sum()) * voxel_ml, 2),
            "pusat_voxel": [int(round(v)) for v in cen],
            "pusat_relatif": [round(float(v), 3) for v in rel],
            "jarak_permukaan_mm": round(d_min, 1),
        })
    big = les[0]
    cen = np.array(ndi.center_of_mass(big))
    rel = (cen - lo) / span
    f["diameter_maks_mm"] = max_diameter(big, spacing)
    f["kedalaman_min_mm"] = float(depth[big].min())
    f["kedalaman_rerata_mm"] = float(np.mean(depths))
    f["jarak_sella"] = float(np.linalg.norm(rel - SELLA_REL))
    f["jarak_garis_tengah"] = float(min(abs(rel[0] - 0.5) * 2, 1.0))
    vals = t1c[big]
    mu = float(vals.mean())
    f["heterogenitas_t1c"] = float(vals.std() / mu) if mu > 0 else float("nan")
    info["wilayah"] = region_label(rel, f["jarak_sella"])
    info["kontak_dura"] = bool(f["kedalaman_min_mm"] <= 2.0 * max(spacing))
    info["pusat_lesi_terbesar"] = [int(round(v)) for v in cen]
    return {"fitur": f, "info": info}


def to_jsonable(f: dict) -> dict:
    return {k: (None if (isinstance(v, float) and math.isnan(v)) else round(float(v), 4)) for k, v in f.items()}
