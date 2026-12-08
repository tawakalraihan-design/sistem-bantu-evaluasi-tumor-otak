import math

from evaltumor import classifier
from evaltumor.features import FEATURES


def test_model_demo_dan_kelas_lainnya(tmp_path):
    classifier.reset_model()
    m = classifier.load_model(tmp_path)
    f = {k: math.nan for k in FEATURES}
    f.update(jumlah_lesi=4, volume_tumor_ml=6, diameter_maks_mm=14, volume_edema_ml=25, rasio_edema=4,
             kedalaman_min_mm=3, kedalaman_rerata_mm=9, jarak_sella=0.5, jarak_garis_tengah=0.6, heterogenitas_t1c=0.3)
    p = m.predict(f, threshold=0.5)
    assert p["kandidat"] == "metastasis"
    assert abs(sum(p["probabilitas"]["akhir"].values()) - 1) < 1e-6
    assert m.predict(f, threshold=0.999)["kelas"] == "lainnya"


def test_tanpa_lesi(tmp_path):
    m = classifier.load_model(tmp_path)
    f = {k: math.nan for k in FEATURES}
    f["jumlah_lesi"] = 0
    assert m.predict(f)["kelas"] == "tidak-ada-tumor"
