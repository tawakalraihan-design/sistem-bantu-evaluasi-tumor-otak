"""Pembuat MRI otak sintetis (phantom) untuk data contoh dan pengujian.

Phantom ini BUKAN citra pasien. Bentuknya sengaja sederhana: otak elips yang
sudah skull-stripped, ventrikel, falx, tumor, dan edema, dengan noise.
"""
from __future__ import annotations

import numpy as np
from scipy import ndimage as ndi

SHAPE = (96, 116, 84)     # x (kiri-kanan), y (belakang-depan), z (bawah-atas)
SPACING = (2.0, 2.0, 2.0)

CASES = {
    "contoh-glioblastoma": "Satu lesi besar intra-aksial dengan inti nekrotik dan edema luas",
    "contoh-meningioma": "Satu lesi berbatas tegas menempel pada selaput otak, edema ringan",
    "contoh-metastasis": "Tiga lesi kecil di daerah perifer dengan edema yang luas",
    "contoh-hipofisis": "Lesi kecil di daerah sella, tanpa sekuens FLAIR",
}


def _grid():
    x, y, z = np.meshgrid(*[np.arange(s, dtype=np.float32) for s in SHAPE], indexing="ij")
    return x, y, z


def _ellipsoid(c, r):
    x, y, z = _grid()
    return ((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2 <= 1.0


def make(name: str, seed: int = 0):
    """Kembalikan (t1c, flair_atau_None, label_brats, affine, keterangan)."""
    rng = np.random.default_rng(seed + sum(map(ord, name)))
    cx, cy, cz = SHAPE[0] / 2, SHAPE[1] / 2, SHAPE[2] / 2
    brain = _ellipsoid((cx, cy, cz), (40, 52, 36))
    t1 = np.where(brain, 420.0, 0.0)
    fl = np.where(brain, 300.0, 0.0)
    # substansia grisea di tepi lebih gelap pada T1
    depth = ndi.distance_transform_edt(brain)
    cortex = brain & (depth < 3)
    t1[cortex] = 360
    fl[cortex] = 305

    label = np.zeros(SHAPE, np.uint8)
    shift_vox = 0.0
    if name == "contoh-glioblastoma":
        c = (cx + 15, cy + 10, cz + 6)
        core = _ellipsoid(c, (7, 8, 7))
        ring = _ellipsoid(c, (11, 12, 10)) & ~core
        edema = _ellipsoid(c, (19, 22, 16)) & ~ring & ~core & brain
        label[edema] = 2; label[ring] = 3; label[core] = 1
        shift_vox = 4.0
    elif name == "contoh-meningioma":
        c = (cx - 36, cy + 22, cz + 8)
        tum = _ellipsoid(c, (8, 9, 8)) & brain
        edema = _ellipsoid(c, (11, 12, 11)) & brain & ~tum
        label[edema] = 2; label[tum] = 3
        shift_vox = 1.5
    elif name == "contoh-metastasis":
        for c, r in [((cx + 30, cy + 25, cz + 12), 3.2), ((cx - 28, cy - 20, cz + 14), 2.8),
                     ((cx + 18, cy - 36, cz - 4), 2.5)]:
            tum = _ellipsoid(c, (r, r, r))
            edema = _ellipsoid(c, (r * 2.4, r * 2.6, r * 2.3)) & brain & ~tum
            label[edema & (label == 0)] = 2
            label[tum] = 3
        shift_vox = 0.5
    elif name == "contoh-hipofisis":
        c = (cx, cy + 0.06 * 104, cz - 0.20 * 72)
        tum = _ellipsoid(c, (4.5, 4.5, 5.0)) & brain
        label[tum] = 3
        shift_vox = 0.0
    else:
        raise ValueError(f"Data contoh tidak dikenal: {name}")

    # ventrikel lateral dan septum pellucidum, bergeser menjauhi massa
    sx = cx - shift_vox
    for side in (-1, 1):
        v = _ellipsoid((sx + side * 5, cy + 4, cz + 6), (3.5, 16, 5)) & (label == 0)
        t1[v] = 120
        fl[v] = 60
    # falx cerebri: bidang tipis di garis tengah pada bagian atas otak
    x, y, z = _grid()
    falx = brain & (np.abs(x - cx) < 0.6) & (z > cz + 10)
    t1[falx] = 520

    t1[label == 2] = 400
    fl[label == 2] = 520
    t1[label == 3] = 820
    fl[label == 3] = 560
    t1[label == 1] = 180
    fl[label == 1] = 480
    noise = rng.normal(0, 18, SHAPE).astype(np.float32)
    t1 = np.where(brain | (label > 0), t1 + noise, 0)
    fl = np.where(brain | (label > 0), fl + rng.normal(0, 14, SHAPE), 0)
    t1 = ndi.gaussian_filter(t1, 0.6).astype(np.float32)
    fl = ndi.gaussian_filter(fl, 0.6).astype(np.float32)

    affine = np.diag([*SPACING, 1.0])
    affine[:3, 3] = [-(SHAPE[i] - 1) * SPACING[i] / 2 for i in range(3)]
    flair = None if name == "contoh-hipofisis" else fl
    return t1, flair, label, affine, CASES[name]
