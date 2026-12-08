"""Buat ulang data contoh (phantom sintetis) di folder sample_data/.

    python scripts/make_sample_data.py
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from evaltumor import nifti, phantom  # noqa: E402


def main():
    out = ROOT / "sample_data"
    for name in phantom.CASES:
        t1c, flair, label, affine, desc = phantom.make(name)
        d = out / name
        d.mkdir(parents=True, exist_ok=True)
        nifti.save(d / "t1c.nii.gz", t1c.round().astype("int16"), affine)
        if flair is not None:
            nifti.save(d / "flair.nii.gz", flair.round().astype("int16"), affine)
        nifti.save(d / "label.nii.gz", label.astype("uint8"), affine)
        print(f"{name}: {desc}")


if __name__ == "__main__":
    main()
