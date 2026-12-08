"""Ekstrak fitur klinis dari folder dataset berlabel (misalnya BraTS) ke CSV.

Setiap subfolder dianggap satu pasien dan harus berisi T1c, mask segmentasi,
dan bila ada FLAIR. Pola nama berkas BraTS 2021 dan 2023 dikenali otomatis.

Contoh:
    python scripts/extract_features.py --input D:/data/BraTS-MEN --kelas meningioma \
        --sumber brats2023-men --output fitur.csv
    python scripts/extract_features.py --input D:/data/BraTS-METS --kelas metastasis \
        --sumber brats-mets --output fitur.csv      # baris ditambahkan ke CSV yang sama
"""
import argparse
import csv
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from evaltumor import features, nifti, segmentation  # noqa: E402

POLA = {
    "t1c": ["*-t1c.nii*", "*_t1ce.nii*", "*_t1c.nii*", "t1c.nii*"],
    "flair": ["*-t2f.nii*", "*_flair.nii*", "flair.nii*"],
    "mask": ["*-seg.nii*", "*_seg.nii*", "label.nii*", "seg.nii*"],
}


def cari(folder: Path, jenis: str):
    for pola in POLA[jenis]:
        hasil = sorted(folder.glob(pola))
        if hasil:
            return hasil[0]
    return None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--input", required=True, help="Folder berisi subfolder per pasien")
    ap.add_argument("--kelas", required=True, choices=["glioblastoma", "meningioma", "hipofisis", "metastasis", "lainnya"])
    ap.add_argument("--sumber", default="", help="Nama dataset, untuk evaluasi leave-one-source-out")
    ap.add_argument("--konvensi", default="brats", choices=["brats", "biner"])
    ap.add_argument("--output", default="fitur.csv")
    ap.add_argument("--batas", type=int, default=0, help="Batasi jumlah pasien (0 = semua)")
    a = ap.parse_args()

    out = Path(a.output)
    baru = not out.exists()
    folders = sorted(p for p in Path(a.input).iterdir() if p.is_dir())
    if a.batas:
        folders = folders[: a.batas]
    n_ok = 0
    with out.open("a", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        if baru:
            w.writerow(["id", "kelas", "sumber", *features.FEATURES])
        for i, d in enumerate(folders, 1):
            t1c_p, flair_p, mask_p = cari(d, "t1c"), cari(d, "flair"), cari(d, "mask")
            if not t1c_p or not mask_p:
                print(f"[{i}/{len(folders)}] {d.name}: dilewati (T1c atau mask tidak ditemukan)")
                continue
            try:
                t1c = nifti.load(t1c_p)
                seg = segmentation.from_mask(nifti.load(mask_p).data, t1c.data, a.konvensi)
                f = features.extract(seg, t1c.data, t1c.spacing)["fitur"]
            except Exception as e:  # lanjutkan ke pasien berikutnya
                print(f"[{i}/{len(folders)}] {d.name}: gagal ({e})")
                continue
            w.writerow([d.name, a.kelas, a.sumber, *[f[k] for k in features.FEATURES]])
            n_ok += 1
            print(f"[{i}/{len(folders)}] {d.name}: ok")
    print(f"\nSelesai: {n_ok} pasien ditulis ke {out}")


if __name__ == "__main__":
    main()
