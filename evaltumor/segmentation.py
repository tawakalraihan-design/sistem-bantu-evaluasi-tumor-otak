"""Segmentasi otak, tumor, dan edema.

Tersedia tiga cara:
1. ``baseline``: segmentasi klasik berbasis ambang intensitas. Hanya untuk
   mendemonstrasikan alur; hasilnya tidak akurat pada MRI nyata.
2. ``mask``: memakai mask yang sudah ada (misalnya label BraTS atau hasil 3D Slicer).
3. ``nnunet``: memanggil model nnU-Net v2 yang sudah dilatih (eksperimental,
   butuh paket nnunetv2 dan folder model, lihat docs/MENGGANTI-MODEL.md).
"""
from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import numpy as np
from scipy import ndimage as ndi

from . import nifti


@dataclass
class Segmentation:
    brain: np.ndarray            # bool
    tumor: np.ndarray            # bool (inti nekrotik + bagian menyerap kontras)
    edema: Optional[np.ndarray]  # bool, None bila tidak dapat ditentukan
    method: str
    note: str = ""
    ambang: Optional[dict] = None  # ambang z-score yang dipakai (hanya baseline)


def _largest_component(mask: np.ndarray) -> np.ndarray:
    lab, n = ndi.label(mask)
    if n == 0:
        return mask
    sizes = ndi.sum(mask, lab, index=range(1, n + 1))
    return lab == (int(np.argmax(sizes)) + 1)


def _otsu(values: np.ndarray) -> float:
    hist, edges = np.histogram(values, bins=256)
    hist = hist.astype(float)
    centers = (edges[:-1] + edges[1:]) / 2
    w0 = np.cumsum(hist)
    w1 = w0[-1] - w0
    m0 = np.cumsum(hist * centers) / np.maximum(w0, 1e-9)
    mt = (hist * centers).sum()
    m1 = (mt - np.cumsum(hist * centers)) / np.maximum(w1, 1e-9)
    between = w0 * w1 * (m0 - m1) ** 2
    return float(centers[int(np.argmax(between[:-1]))])


def brain_mask(img: np.ndarray) -> np.ndarray:
    """Mask otak. Mengasumsikan data sudah skull-stripped seperti BraTS;
    untuk data dengan tengkorak hasilnya hanya perkiraan kasar."""
    nz = img[img > 0]
    if nz.size == 0:
        return np.zeros(img.shape, bool)
    background_zero = (img <= 0).mean() > 0.2
    thr = 0.05 * np.percentile(nz, 99) if background_zero else _otsu(img.ravel())
    m = img > thr
    m = ndi.binary_opening(m, iterations=1)
    m = _largest_component(m)
    m = ndi.binary_closing(m, iterations=2)
    return ndi.binary_fill_holes(m)


def _zscore(img: np.ndarray, brain: np.ndarray) -> np.ndarray:
    v = img[brain]
    med = np.median(v)
    q1, q3 = np.percentile(v, [25, 75])
    sd = max((q3 - q1) / 1.349, 1e-6)
    return (img - med) / sd


def _abnormal_region(zf: np.ndarray, brain: np.ndarray, z_edema: float, voxel_ml: float,
                     min_ml: float, frac: float) -> np.ndarray:
    """Wilayah hiperintens FLAIR/T2 (tumor + edema): ambang z, buang noise, simpan komponen
    besar (>= frac x komponen terbesar, >= min_ml) agar lesi multipel tetap terbaca, isi rongga."""
    w = ndi.binary_opening((zf > z_edema) & brain, iterations=1)
    lab, n = ndi.label(w)
    if n:
        sizes = ndi.sum(w, lab, index=range(1, n + 1))
        keep = [i + 1 for i, s in enumerate(sizes) if s >= frac * sizes.max() and s * voxel_ml >= min_ml]
        w = np.isin(lab, keep)
    return ndi.binary_fill_holes(w) & brain


def baseline(t1c: np.ndarray, flair: Optional[np.ndarray] = None, spacing=(1, 1, 1),
             z_tumor: Optional[float] = None, z_edema: float = 1.5, min_ml: float = 0.05,
             min_region_ml: float = 1.0, region_frac: float = 0.25) -> Segmentation:
    """Segmentasi klasik berbasis ambang z-score robust (median, IQR/1,349) di dalam otak.

    Dengan FLAIR/T2: wilayah abnormal = FLAIR z > z_edema; tumor = T1c z > z_tumor (bawaan 1,25)
    hanya di dalam/dekat wilayah itu, rongga nekrotik diisi; edema = wilayah abnormal - tumor.
    Tanpa FLAIR/T2: tumor = T1c z > z_tumor (bawaan 3) di seluruh otak, edema tidak diukur.
    Ambang dipilih pada 10 kasus tuning MSD/BraTS (lihat docs/evaluasi/)."""
    brain = brain_mask(t1c)
    voxel_ml = float(np.prod(spacing)) / 1000.0
    if z_tumor is None:
        z_tumor = 1.25 if flair is not None else 3.0
    region = None
    if flair is not None:
        region = _abnormal_region(_zscore(flair, brain), brain, z_edema, voxel_ml, min_region_ml, region_frac)
    z = _zscore(t1c, brain)
    enh = (z > z_tumor) & brain
    if region is not None:
        enh &= ndi.binary_dilation(region, iterations=2)
    enh = ndi.binary_opening(enh, iterations=1)
    lab, n = ndi.label(enh, structure=np.ones((3, 3, 3)))
    tumor = np.zeros_like(brain)
    pad = 3
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        if sl is None:
            continue
        sl = tuple(slice(max(s.start - pad, 0), min(s.stop + pad, n)) for s, n in zip(sl, lab.shape))
        comp = lab[sl] == i
        if comp.sum() * voxel_ml < min_ml:
            continue
        # isi rongga agar inti nekrotik ikut terhitung sebagai tumor
        filled = ndi.binary_fill_holes(ndi.binary_closing(comp, iterations=2))
        tumor[sl] |= filled
    tumor &= brain

    edema = None
    note = ("Segmentasi baseline klasik (ambang intensitas). Perkiraan kasar, bukan pengganti "
            "segmentasi ahli atau model terlatih.")
    if region is not None:
        edema = region & ~tumor
    else:
        note += " Edema tidak diukur karena FLAIR/T2 tidak tersedia."
    return Segmentation(brain, tumor, edema, "baseline", note,
                        {"tumor_z": z_tumor, "edema_z": z_edema if flair is not None else None})


def from_mask(mask: np.ndarray, t1c: np.ndarray, convention: str = "brats") -> Segmentation:
    """Mask label. Konvensi BraTS: 1 = inti nekrotik, 2 = edema, 3/4 = menyerap kontras.
    Konvensi 'biner': >0 = tumor, tanpa edema."""
    m = np.rint(mask).astype(np.int16)
    if m.shape != t1c.shape:
        raise ValueError(f"Ukuran mask {m.shape} tidak sama dengan T1c {t1c.shape}.")
    if convention == "brats":
        tumor = np.isin(m, (1, 3, 4))
        edema = (m == 2) if (m == 2).any() else None
    else:
        tumor = m > 0
        edema = None
    brain = brain_mask(t1c) | tumor | (edema if edema is not None else False)
    note = "Mask dari berkas yang diunggah (konvensi %s)." % ("BraTS" if convention == "brats" else "biner")
    if edema is None:
        note += " Label edema tidak ditemukan pada mask."
    return Segmentation(brain, tumor, edema, "mask", note)


def nnunet_available() -> bool:
    return bool(os.environ.get("EVALTUMOR_NNUNET_MODEL")) and shutil.which("nnUNetv2_predict_from_modelfolder") is not None


def nnunet(paths: dict, t1c: np.ndarray, convention: str = "brats") -> Segmentation:  # pragma: no cover
    """Eksperimental: jalankan nnU-Net v2 dari folder model terlatih.

    Variabel lingkungan:
      EVALTUMOR_NNUNET_MODEL   folder model (berisi dataset.json, plans.json, fold_x)
      EVALTUMOR_NNUNET_CHANNELS urutan kanal, misalnya "t1c,flair" (bawaan: "t1c,flair")
    """
    model = os.environ.get("EVALTUMOR_NNUNET_MODEL")
    if not nnunet_available():
        raise RuntimeError("nnU-Net belum dikonfigurasi. Lihat docs/MENGGANTI-MODEL.md.")
    channels = os.environ.get("EVALTUMOR_NNUNET_CHANNELS", "t1c,flair").split(",")
    with tempfile.TemporaryDirectory() as tmp:
        inp, out = Path(tmp, "in"), Path(tmp, "out")
        inp.mkdir()
        out.mkdir()
        for i, ch in enumerate(channels):
            src = paths.get(ch.strip())
            if src is None:
                raise RuntimeError(f"Model nnU-Net butuh sekuens '{ch}'.")
            # nnU-Net membaca semua kanal dengan ekstensi yang sama, jadi tulis ulang sebagai .nii.gz
            vol = nifti.load(src)
            nifti.save(inp / f"case_{i:04d}.nii.gz", vol.data.astype(np.float32), vol.affine)
        subprocess.run(["nnUNetv2_predict_from_modelfolder", "-i", str(inp), "-o", str(out),
                        "-m", model], check=True)
        pred = nifti.load(out / "case.nii.gz").data
    seg = from_mask(pred, t1c, convention)
    seg.method = "nnunet"
    seg.note = "Segmentasi nnU-Net dari " + model
    return seg
