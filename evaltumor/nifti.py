"""Membaca dan menulis berkas NIfTI (.nii / .nii.gz).

nibabel dipakai bila terpasang. Bila tidak, dipakai pembaca NIfTI-1 bawaan
yang cukup untuk data BraTS dan data contoh. Semua volume diubah ke orientasi
RAS (x: kiri->kanan, y: belakang->depan, z: bawah->atas) supaya perhitungan
lokasi dan tampilan konsisten.
"""
from __future__ import annotations

import gzip
import io
import struct
from dataclasses import dataclass
from pathlib import Path

import numpy as np

try:  # pragma: no cover - tergantung lingkungan
    import nibabel as _nib
except Exception:  # pragma: no cover
    _nib = None

_DTYPES = {
    2: np.uint8, 4: np.int16, 8: np.int32, 16: np.float32, 64: np.float64,
    256: np.int8, 512: np.uint16, 768: np.uint32, 1024: np.int64, 1280: np.uint64,
}
_DTYPE_CODES = {np.dtype(v): k for k, v in _DTYPES.items()}


@dataclass
class Volume:
    data: np.ndarray        # array 3D dalam orientasi RAS
    spacing: tuple          # ukuran voxel (mm) untuk sumbu x, y, z
    affine: np.ndarray      # affine 4x4 setelah reorientasi

    @property
    def voxel_ml(self) -> float:
        return float(np.prod(self.spacing)) / 1000.0


def _read_bytes(path: Path) -> bytes:
    raw = Path(path).read_bytes()
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    return raw


def _quat_affine(b, c, d, qfac, pixdim, offset):
    a = 1.0 - (b * b + c * c + d * d)
    a = np.sqrt(a) if a > 1e-7 else 0.0
    r = np.array([
        [a * a + b * b - c * c - d * d, 2 * (b * c - a * d), 2 * (b * d + a * c)],
        [2 * (b * c + a * d), a * a + c * c - b * b - d * d, 2 * (c * d - a * b)],
        [2 * (b * d - a * c), 2 * (c * d + a * b), a * a + d * d - c * c - b * b],
    ])
    zooms = np.array([pixdim[1], pixdim[2], pixdim[3] * qfac])
    aff = np.eye(4)
    aff[:3, :3] = r * zooms
    aff[:3, 3] = offset
    return aff


def _read_builtin(path: Path):
    raw = _read_bytes(path)
    if len(raw) < 348:
        raise ValueError("Berkas terlalu kecil untuk NIfTI.")
    endian = "<" if struct.unpack("<i", raw[:4])[0] == 348 else ">"
    if struct.unpack(endian + "i", raw[:4])[0] != 348:
        raise ValueError("Bukan berkas NIfTI-1 (sizeof_hdr bukan 348). Pasang nibabel untuk format lain.")
    dim = struct.unpack(endian + "8h", raw[40:56])
    datatype = struct.unpack(endian + "h", raw[70:72])[0]
    pixdim = struct.unpack(endian + "8f", raw[76:108])
    vox_offset = int(struct.unpack(endian + "f", raw[108:112])[0])
    slope, inter = struct.unpack(endian + "2f", raw[112:120])
    qcode, scode = struct.unpack(endian + "2h", raw[252:256])
    qb, qc, qd, qx, qy, qz = struct.unpack(endian + "6f", raw[256:280])
    srow = np.array(struct.unpack(endian + "12f", raw[280:328])).reshape(3, 4)
    if datatype not in _DTYPES:
        raise ValueError(f"Tipe data NIfTI {datatype} belum didukung.")
    ndim = dim[0]
    shape = tuple(int(s) for s in dim[1:1 + ndim])
    if ndim > 3:
        if any(s > 1 for s in shape[3:]):
            raise ValueError("Volume 4D belum didukung. Pilih satu sekuens per berkas.")
        shape = shape[:3]
    dt = np.dtype(_DTYPES[datatype]).newbyteorder(endian)
    n = int(np.prod(shape))
    data = np.frombuffer(raw, dtype=dt, count=n, offset=vox_offset).reshape(shape, order="F")
    data = data.astype(np.float32)
    if slope not in (0.0,) and np.isfinite(slope) and (slope != 1.0 or inter != 0.0):
        data = data * slope + inter
    if scode > 0:
        aff = np.eye(4)
        aff[:3, :] = srow
    elif qcode > 0:
        qfac = -1.0 if pixdim[0] < 0 else 1.0
        aff = _quat_affine(qb, qc, qd, qfac, pixdim, (qx, qy, qz))
    else:
        aff = np.diag([pixdim[1] or 1.0, pixdim[2] or 1.0, pixdim[3] or 1.0, 1.0])
    return data, aff


def to_ras(data: np.ndarray, affine: np.ndarray):
    """Ubah urutan dan arah sumbu agar mendekati RAS (setara as_closest_canonical)."""
    rz = affine[:3, :3]
    used, perm, flips = set(), [0, 0, 0], [False] * 3
    # pilih sumbu dunia untuk tiap sumbu voxel, mulai dari komponen terbesar
    order = sorted(((abs(rz[w, v]), v, w) for v in range(3) for w in range(3)), reverse=True)
    assigned_v = set()
    for _, v, w in order:
        if v in assigned_v or w in used:
            continue
        perm[w] = v
        flips[w] = rz[w, v] < 0
        assigned_v.add(v)
        used.add(w)
    out = np.transpose(data, perm)
    new_aff = affine.copy()
    new_aff[:, :3] = affine[:, perm]
    for w in range(3):
        if flips[w]:
            out = np.flip(out, axis=w)
            n = out.shape[w]
            new_aff[:, 3] = new_aff[:, 3] + new_aff[:, w] * (n - 1)
            new_aff[:, w] = -new_aff[:, w]
    spacing = tuple(float(np.linalg.norm(new_aff[:3, i])) for i in range(3))
    return np.ascontiguousarray(out), spacing, new_aff


def load(path) -> Volume:
    path = Path(path)
    if _nib is not None:
        img = _nib.load(str(path))
        data = np.asarray(img.dataobj, dtype=np.float32)
        while data.ndim > 3 and data.shape[-1] == 1:
            data = data[..., 0]
        if data.ndim != 3:
            raise ValueError("Volume harus 3D (satu sekuens per berkas).")
        aff = np.asarray(img.affine, dtype=float)
    else:
        data, aff = _read_builtin(path)
    data = np.nan_to_num(data, nan=0.0, posinf=0.0, neginf=0.0)
    out, spacing, new_aff = to_ras(data, aff)
    return Volume(out, spacing, new_aff)


def save(path, data: np.ndarray, affine: np.ndarray) -> None:
    """Tulis NIfTI-1 sederhana (dipakai untuk membuat data contoh)."""
    data = np.asarray(data)
    if data.dtype not in _DTYPE_CODES:
        data = data.astype(np.float32)
    code = _DTYPE_CODES[data.dtype]
    hdr = bytearray(352)
    struct.pack_into("<i", hdr, 0, 348)
    dim = [3, *data.shape, 1, 1, 1, 1]
    struct.pack_into("<8h", hdr, 40, *dim)
    struct.pack_into("<h", hdr, 70, code)
    struct.pack_into("<h", hdr, 72, data.dtype.itemsize * 8)
    zooms = [float(np.linalg.norm(affine[:3, i])) for i in range(3)]
    struct.pack_into("<8f", hdr, 76, 1.0, *zooms, 0, 0, 0, 0)
    struct.pack_into("<f", hdr, 108, 352.0)
    struct.pack_into("<2f", hdr, 112, 1.0, 0.0)
    hdr[123] = 2  # xyzt_units: mm
    struct.pack_into("<2h", hdr, 252, 0, 1)  # qform_code, sform_code
    struct.pack_into("<12f", hdr, 280, *np.asarray(affine[:3, :], dtype=float).ravel())
    hdr[344:348] = b"n+1\x00"
    buf = io.BytesIO()
    buf.write(bytes(hdr))
    buf.write(np.asarray(data, order="F").astype(data.dtype.newbyteorder("<")).tobytes(order="F"))
    raw = buf.getvalue()
    path = Path(path)
    if path.name.endswith(".gz"):
        raw = gzip.compress(raw, compresslevel=6)
    path.write_bytes(raw)
