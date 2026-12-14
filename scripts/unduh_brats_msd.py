"""Unduh sebagian kasus BraTS dari Medical Segmentation Decathlon (Task01_BrainTumour).

Arsip aslinya satu berkas .tar ~7 GB. Skrip ini tidak mengunduh semuanya: ia membaca
header tar (512 byte) satu per satu dengan HTTP Range, lalu hanya mengambil kasus yang
dipilih. Setiap kasus disimpan sebagai folder berisi t1c/flair/t2/t1/label.nii.gz
(format yang sama dengan sample_data), dengan label diubah ke konvensi BraTS.

Konvensi MSD Task01:
  kanal  0 FLAIR, 1 T1w, 2 T1gd (T1c), 3 T2w
  label  1 edema, 2 tumor non-enhancing/nekrotik, 3 enhancing
Konvensi BraTS (dipakai aplikasi): 1 nekrotik/non-enhancing, 2 edema, 4 enhancing.

Lisensi data: CC-BY-SA 4.0. Hasil unduhan JANGAN di-commit (sudah di .gitignore: *.nii.gz).

Contoh:
  python scripts/unduh_brats_msd.py --keluar ../data-training/msd --jumlah 20 --seed 0
"""
from __future__ import annotations

import argparse
import gzip
import http.client
import io
import json
import random
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

import numpy as np

URL = "https://msd-for-monai.s3-us-west-2.amazonaws.com/Task01_BrainTumour.tar"
KANAL = {"flair": 0, "t1": 1, "t1c": 2, "t2": 3}
MSD_KE_BRATS = {0: 0, 1: 2, 2: 1, 3: 4}


class RangeReader:
    def __init__(self, url: str):
        u = urlparse(url)
        self.host, self.path = u.netloc, u.path
        self.conn = http.client.HTTPSConnection(self.host, timeout=120)

    def get(self, start: int, length: int) -> bytes:
        for _ in range(3):
            try:
                self.conn.request("GET", self.path, headers={"Range": f"bytes={start}-{start + length - 1}"})
                r = self.conn.getresponse()
                data = r.read()
                if r.status not in (200, 206):
                    raise RuntimeError(f"HTTP {r.status}")
                return data
            except (http.client.HTTPException, OSError):
                self.conn.close()
                self.conn = http.client.HTTPSConnection(self.host, timeout=120)
        raise RuntimeError(f"Gagal mengambil byte {start}")


def _octal(b: bytes) -> int:
    s = b.split(b"\0", 1)[0].strip()
    return int(s, 8) if s else 0


def indeks_tar(rd: RangeReader, simpan: Path) -> dict:
    """Peta nama berkas -> (offset data, ukuran). Disimpan agar tidak perlu diulang."""
    if simpan.exists():
        return json.loads(simpan.read_text())
    idx, pos, n = {}, 0, 0
    while True:
        h = rd.get(pos, 512)
        if len(h) < 512 or h == b"\0" * 512:
            break
        name = h[0:100].split(b"\0", 1)[0].decode()
        prefix = h[345:500].split(b"\0", 1)[0].decode()
        if prefix:
            name = prefix + "/" + name
        size = _octal(h[124:136])
        idx[name] = [pos + 512, size]
        pos += 512 + (size + 511) // 512 * 512
        n += 1
        if n % 100 == 0:
            print(f"  indeks: {n} entri", file=sys.stderr)
    simpan.write_text(json.dumps(idx))
    return idx


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--keluar", required=True, type=Path, help="folder tujuan (di luar repo)")
    ap.add_argument("--jumlah", type=int, default=20)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--kasus", nargs="*", help="nama kasus tertentu, mis. BRATS_001")
    a = ap.parse_args(argv)

    import nibabel as nib

    a.keluar.mkdir(parents=True, exist_ok=True)
    rd = RangeReader(URL)
    idx = indeks_tar(rd, a.keluar / "indeks-tar.json")
    pola = re.compile(r"Task01_BrainTumour/imagesTr/(BRATS_\d+)\.nii\.gz$")
    ada = sorted(m.group(1) for k in idx if (m := pola.search(k))
                 and f"Task01_BrainTumour/labelsTr/{m.group(1)}.nii.gz" in idx)
    print(f"{len(ada)} kasus berlabel di arsip", file=sys.stderr)
    pilih = a.kasus or sorted(random.Random(a.seed).sample(ada, a.jumlah))

    for c in pilih:
        d = a.keluar / c
        if (d / "label.nii.gz").exists():
            print(f"{c}: sudah ada", file=sys.stderr)
            continue
        d.mkdir(exist_ok=True)
        vols = {}
        for jenis in ("imagesTr", "labelsTr"):
            off, size = idx[f"Task01_BrainTumour/{jenis}/{c}.nii.gz"]
            raw = gzip.decompress(rd.get(off, size))
            vols[jenis] = nib.Nifti1Image.from_bytes(raw)
        img, lab = vols["imagesTr"], vols["labelsTr"]
        data = np.asanyarray(img.dataobj)
        for nama, k in KANAL.items():
            hdr = img.header.copy()
            hdr.set_data_shape(data.shape[:3])
            nib.save(nib.Nifti1Image(data[..., k], img.affine, hdr), d / f"{nama}.nii.gz")
        lm = np.asanyarray(lab.dataobj).astype(np.int16)
        out = np.zeros_like(lm)
        for s, t in MSD_KE_BRATS.items():
            out[lm == s] = t
        nib.save(nib.Nifti1Image(out.astype(np.uint8), lab.affine), d / "label.nii.gz")
        print(f"{c}: tersimpan", file=sys.stderr)
    (a.keluar / "BACA-SAYA.txt").write_text(
        "Kasus BraTS dari Medical Segmentation Decathlon Task01_BrainTumour (CC-BY-SA 4.0).\n"
        f"Sumber: {URL}\nDiunduh dengan scripts/unduh_brats_msd.py (seed {a.seed}).\n"
        "Label sudah diubah ke konvensi BraTS: 1 nekrotik, 2 edema, 4 enhancing.\n"
        "JANGAN di-commit ke GitHub.\n", encoding="utf-8")


if __name__ == "__main__":
    main()
