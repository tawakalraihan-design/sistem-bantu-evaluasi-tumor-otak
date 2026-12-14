"""Ekstrak fitur klinis dari folder dataset berlabel (misalnya BraTS) ke CSV.

Dua susunan folder dikenali:
- satu subfolder per pasien (BraTS 2021 dan 2023), atau
- semua berkas dalam satu folder dengan awalan ID pasien, misalnya
  dataset hipofisis Pandit dkk. 2025: <id>_T1.nii.gz, <id>_T2.nii.gz, <id>_tumour.nii.gz.
Setiap pasien harus punya T1c dan mask; FLAIR atau T2 dipakai untuk edema bila ada.

Cek dulu tanpa menghitung fitur:
    python scripts/extract_features.py --input D:/data/hipofisis --kelas hipofisis --cek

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

# Akhiran nama berkas (huruf besar/kecil diabaikan)
POLA = {
    "t1c": ["-t1c", "_t1ce", "_t1c", "_t1gd", "_t1", "t1c"],
    "flair": ["-t2f", "_flair", "flair"],
    "t2": ["-t2w", "_t2", "t2"],
    "mask": ["-seg", "_seg", "_tumour", "_tumor", "label", "seg"],
}
EKST = (".nii.gz", ".nii")


def _stem(p: Path) -> str:
    n = p.name.lower()
    for e in EKST:
        if n.endswith(e):
            return n[: -len(e)]
    return n


def cari(files, jenis: str):
    for akhiran in POLA[jenis]:
        for f in files:
            if _stem(f).endswith(akhiran):
                return f
    return None


def kelompok_pasien(root: Path):
    """Kembalikan daftar (id_pasien, [berkas NIfTI])."""
    subs = sorted(p for p in root.iterdir() if p.is_dir())
    if subs:
        return [(d.name, sorted(f for f in d.iterdir() if f.name.lower().endswith(EKST))) for d in subs]
    grup = {}
    for f in sorted(root.iterdir()):
        if f.is_file() and f.name.lower().endswith(EKST):
            pid = f.name.split("_")[0].split("-seg")[0]
            grup.setdefault(pid, []).append(f)
    return sorted(grup.items())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--input", required=True, help="Folder berisi subfolder per pasien")
    ap.add_argument("--kelas", required=True, choices=["glioblastoma", "meningioma", "hipofisis", "metastasis", "lainnya"])
    ap.add_argument("--sumber", default="", help="Nama dataset, untuk evaluasi leave-one-source-out")
    ap.add_argument("--konvensi", default="brats", choices=["brats", "biner"],
                    help="brats: label 1/2/3(4); biner: semua nilai > 0 = tumor (dataset hipofisis)")
    ap.add_argument("--output", default="fitur.csv")
    ap.add_argument("--batas", type=int, default=0, help="Batasi jumlah pasien (0 = semua)")
    ap.add_argument("--cek", action="store_true", help="Hanya cek berkas yang dikenali, tanpa menghitung fitur")
    a = ap.parse_args()

    out = Path(a.output)
    pasien = kelompok_pasien(Path(a.input))
    if a.batas:
        pasien = pasien[: a.batas]
    if a.cek:
        lengkap = 0
        for pid, files in pasien:
            t1c, mask = cari(files, "t1c"), cari(files, "mask")
            ed = cari(files, "flair") or cari(files, "t2")
            lengkap += bool(t1c and mask)
            print(f"{pid}: T1c={t1c.name if t1c else '-'} | mask={mask.name if mask else '-'} | edema={ed.name if ed else '-'}")
        print(f"\n{len(pasien)} pasien ditemukan, {lengkap} lengkap (T1c + mask).")
        return
    baru = not out.exists()
    n_ok = 0
    with out.open("a", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        if baru:
            w.writerow(["id", "kelas", "sumber", *features.FEATURES])
        n = len(pasien)
        for i, (pid, files) in enumerate(pasien, 1):
            t1c_p, mask_p = cari(files, "t1c"), cari(files, "mask")
            if not t1c_p or not mask_p:
                print(f"[{i}/{n}] {pid}: dilewati (T1c atau mask tidak ditemukan)")
                continue
            try:
                t1c = nifti.load(t1c_p)
                seg = segmentation.from_mask(nifti.load(mask_p).data, t1c.data, a.konvensi)
                f = features.extract(seg, t1c.data, t1c.spacing)["fitur"]
            except Exception as e:  # lanjutkan ke pasien berikutnya
                print(f"[{i}/{n}] {pid}: gagal ({e})")
                continue
            w.writerow([pid, a.kelas, a.sumber, *[f[k] for k in features.FEATURES]])
            n_ok += 1
            print(f"[{i}/{n}] {pid}: ok")
    print(f"\nSelesai: {n_ok} pasien ditulis ke {out}")


if __name__ == "__main__":
    main()
