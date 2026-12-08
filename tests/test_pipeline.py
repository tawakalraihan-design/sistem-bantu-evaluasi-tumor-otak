from pathlib import Path

import numpy as np
import pytest

from evaltumor import features, nifti, phantom, pipeline, segmentation


@pytest.fixture(scope="module")
def contoh(tmp_path_factory):
    d = tmp_path_factory.mktemp("contoh")
    out = {}
    for name in phantom.CASES:
        t1c, flair, label, aff, _ = phantom.make(name)
        sub = d / name
        sub.mkdir()
        nifti.save(sub / "t1c.nii.gz", t1c, aff)
        if flair is not None:
            nifti.save(sub / "flair.nii.gz", flair, aff)
        nifti.save(sub / "label.nii.gz", label, aff)
        out[name] = sub
    return out


def test_jumlah_lesi_dari_mask(contoh):
    vol = nifti.load(contoh["contoh-metastasis"] / "t1c.nii.gz")
    seg = segmentation.from_mask(nifti.load(contoh["contoh-metastasis"] / "label.nii.gz").data, vol.data)
    f = features.extract(seg, vol.data, vol.spacing)["fitur"]
    assert f["jumlah_lesi"] == 3
    assert f["rasio_edema"] > 2


def test_hipofisis_tanpa_flair_tidak_punya_edema(contoh):
    vol = nifti.load(contoh["contoh-hipofisis"] / "t1c.nii.gz")
    seg = segmentation.baseline(vol.data, None, vol.spacing)
    f = features.extract(seg, vol.data, vol.spacing)["fitur"]
    assert seg.edema is None and np.isnan(f["volume_edema_ml"])
    assert f["jarak_sella"] < 0.12


@pytest.mark.parametrize("name,kelas", [
    ("contoh-glioblastoma", "glioblastoma"),
    ("contoh-meningioma", "meningioma"),
    ("contoh-metastasis", "metastasis"),
    ("contoh-hipofisis", "hipofisis"),
])
@pytest.mark.parametrize("mode", ["baseline", "mask"])
def test_alur_lengkap_data_contoh(tmp_path, contoh, name, kelas, mode):
    store = pipeline.Store(tmp_path)
    d = contoh[name]
    flair = d / "flair.nii.gz"
    r = pipeline.analyze(store, tmp_path / "models", name=name, t1c_path=d / "t1c.nii.gz",
                         flair_path=flair if flair.exists() else None, mask_path=d / "label.nii.gz", mode=mode)
    assert r["prediksi"]["kandidat"] == kelas
    assert store.list()[0]["id"] == r["id"]
    r2 = pipeline.set_midline(store, tmp_path / "models", r["id"], 40, (48, 100), (48, 10), (45, 55))
    assert r2["fitur"]["midline_shift_mm"] == pytest.approx(6.0)


def test_ukuran_sekuens_berbeda_ditolak(tmp_path, contoh):
    d = contoh["contoh-glioblastoma"]
    small = tmp_path / "kecil.nii.gz"
    nifti.save(small, np.zeros((10, 10, 10), np.float32), np.eye(4))
    with pytest.raises(ValueError):
        pipeline.analyze(pipeline.Store(tmp_path), tmp_path, name="x", t1c_path=d / "t1c.nii.gz", flair_path=small)
