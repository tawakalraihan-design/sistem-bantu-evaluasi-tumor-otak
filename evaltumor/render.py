"""Membuat gambar PNG irisan MRI dan overlay segmentasi.

Konvensi tampilan radiologis: sisi kanan pasien tampil di kiri gambar,
anterior di atas (aksial), superior di atas (koronal dan sagital).
"""
from __future__ import annotations

import io

import numpy as np
from PIL import Image

# Warna mengikuti palet aplikasi: tumor = oranye (--alat), edema = biru (--penting)
COLORS = {1: (217, 72, 15), 2: (59, 111, 216)}
AXES = {"aksial": 2, "koronal": 1, "sagital": 0}


def plane(vol: np.ndarray, axis: str, index: int) -> np.ndarray:
    ax = AXES[axis]
    index = int(np.clip(index, 0, vol.shape[ax] - 1))
    if ax == 2:      # (x, y) -> baris = y terbalik, kolom = x terbalik
        sl = vol[:, :, index].T[::-1, ::-1]
    elif ax == 1:    # (x, z)
        sl = vol[:, index, :].T[::-1, ::-1]
    else:            # (y, z)
        sl = vol[index, :, :].T[::-1, ::-1]
    return np.ascontiguousarray(sl)


def png_gray(vol: np.ndarray, axis: str, index: int) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(plane(vol, axis, index), "L").save(buf, "PNG", optimize=False)
    return buf.getvalue()


# Peta warna sederhana (gelap -> teal -> kuning) untuk peta kedalaman
_STOPS = np.array([[20, 30, 60], [11, 138, 125], [130, 200, 120], [255, 220, 90]], float)


def _cmap(t: np.ndarray) -> np.ndarray:
    t = np.clip(t, 0, 1) * (len(_STOPS) - 1)
    i = np.minimum(t.astype(int), len(_STOPS) - 2)
    f = (t - i)[..., None]
    return (_STOPS[i] * (1 - f) + _STOPS[i + 1] * f).astype(np.uint8)


def png_mask(mask: np.ndarray, axis: str, index: int, color=(47, 193, 176)) -> bytes:
    sl = plane(mask, axis, index) > 0
    rgba = np.zeros(sl.shape + (4,), np.uint8)
    rgba[sl, :3] = color
    rgba[sl, 3] = 255
    buf = io.BytesIO()
    Image.fromarray(rgba, "RGBA").save(buf, "PNG")
    return buf.getvalue()


def png_depth(depth: np.ndarray, axis: str, index: int, vmax: float) -> bytes:
    sl = plane(depth, axis, index)
    rgba = np.zeros(sl.shape + (4,), np.uint8)
    inside = sl > 0
    rgba[inside, :3] = _cmap(sl[inside] / max(vmax, 1e-6))
    rgba[inside, 3] = 255
    buf = io.BytesIO()
    Image.fromarray(rgba, "RGBA").save(buf, "PNG")
    return buf.getvalue()


def png_label(label: np.ndarray, axis: str, index: int) -> bytes:
    sl = plane(label, axis, index)
    rgba = np.zeros(sl.shape + (4,), np.uint8)
    for k, c in COLORS.items():
        m = sl == k
        rgba[m, :3] = c
        rgba[m, 3] = 255
    buf = io.BytesIO()
    Image.fromarray(rgba, "RGBA").save(buf, "PNG")
    return buf.getvalue()
