"""Pengukuran midline shift dari tiga landmark pada irisan aksial.

Mengikuti cara di proposal: pada irisan setinggi foramen Monro, midline shift
adalah jarak tegak lurus septum pellucidum terhadap garis yang menghubungkan
titik anterior dan posterior falx cerebri.
"""
from __future__ import annotations

import numpy as np


def shift_mm(anterior, posterior, septum, spacing_xy) -> dict:
    """Koordinat voxel (x, y) pada satu irisan aksial; spacing_xy dalam mm."""
    sx, sy = float(spacing_xy[0]), float(spacing_xy[1])
    a = np.array([anterior[0] * sx, anterior[1] * sy], float)
    p = np.array([posterior[0] * sx, posterior[1] * sy], float)
    s = np.array([septum[0] * sx, septum[1] * sy], float)
    ap = p - a
    length = float(np.linalg.norm(ap))
    if length < 1e-6:
        raise ValueError("Titik anterior dan posterior falx tidak boleh sama.")
    cross = ap[0] * (s - a)[1] - ap[1] * (s - a)[0]
    dist = abs(cross) / length
    # Pada RAS, x positif = kanan pasien. Tanda cross menunjukkan sisi pergeseran.
    t = float(np.dot(s - a, ap) / length**2)
    foot = a + t * ap
    side = "kanan" if s[0] > foot[0] else "kiri" if s[0] < foot[0] else "tidak bergeser"
    return {"mm": round(float(dist), 2), "arah": side, "panjang_falx_mm": round(length, 1)}
