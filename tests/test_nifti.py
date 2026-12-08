import numpy as np

from evaltumor import nifti


def test_simpan_dan_muat_ulang(tmp_path):
    data = np.random.default_rng(0).random((5, 6, 7)).astype(np.float32)
    aff = np.diag([1.5, 2.0, 2.5, 1.0])
    for name in ("a.nii", "b.nii.gz"):
        nifti.save(tmp_path / name, data, aff)
        vol = nifti.load(tmp_path / name)
        assert vol.data.shape == (5, 6, 7)
        assert np.allclose(vol.data, data)
        assert np.allclose(vol.spacing, (1.5, 2.0, 2.5))


def test_reorientasi_ke_ras():
    data = np.arange(24, dtype=np.float32).reshape(2, 3, 4)
    # sumbu voxel 0 menghadap ke kiri (-x), jadi harus dibalik
    aff = np.diag([-1.0, 1.0, 1.0, 1.0])
    out, spacing, new = nifti.to_ras(data, aff)
    assert np.array_equal(out, data[::-1])
    assert new[0, 0] > 0
    # sumbu tertukar: voxel 0 -> y, voxel 1 -> x
    aff2 = np.array([[0, 2.0, 0, 0], [3.0, 0, 0, 0], [0, 0, 1.0, 0], [0, 0, 0, 1]])
    out2, sp2, _ = nifti.to_ras(data, aff2)
    assert out2.shape == (3, 2, 4)
    assert np.allclose(sp2, (2.0, 3.0, 1.0))
