import pytest

from evaltumor import midline


def test_jarak_tegak_lurus():
    # falx vertikal di x = 50, septum di x = 46 -> 4 voxel x 0.5 mm = 2 mm
    r = midline.shift_mm((50, 100), (50, 10), (46, 60), (0.5, 0.5))
    assert r["mm"] == pytest.approx(2.0)
    assert r["arah"] == "kiri"


def test_titik_sama_ditolak():
    with pytest.raises(ValueError):
        midline.shift_mm((1, 1), (1, 1), (2, 2), (1, 1))
