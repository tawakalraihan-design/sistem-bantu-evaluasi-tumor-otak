# Evaluasi segmentasi baseline pada data BraTS

## Data
- 20 kasus acak (seed 0) dari Medical Segmentation Decathlon Task01_BrainTumour
  (BraTS 2016/2017, CC-BY-SA 4.0), diambil dengan `scripts/unduh_brats_msd.py`.
  Berkas MRI tidak disimpan di repo.
- Label ahli diubah ke konvensi BraTS: 1 nekrotik/non-enhancing, 2 edema, 4 enhancing.
- Pembagian: kasus diurutkan menurut nama, indeks genap = **tuning**, ganjil = **uji**.
  - Tuning: BRATS_021, 133, 184, 208, 245, 262, 389, 425, 456, 465
  - Uji: BRATS_112, 156, 198, 216, 249, 299, 402, 433, 457, 471
- BRATS_095 (kasus diagnosis awal) tidak termasuk.

## Metrik
Dice = 2|A∩B| / (|A|+|B|), dihitung oleh `scripts/evaluasi_segmentasi.py`:
- **tumor**: label 1+4 vs `Segmentation.tumor`
- **edema**: label 2 vs `Segmentation.edema`
- **total**: label 1+2+4 vs tumor ∪ edema (whole tumor)

## Perubahan metode
| | Sebelum (v0.3.1) | Sesudah (v0.4.0) |
|---|---|---|
| Tumor | T1c z > 3 di seluruh otak | T1c z > 1,25, hanya di dalam/dekat wilayah abnormal FLAIR |
| Edema | FLAIR z > 3 yang menempel pada tumor | wilayah abnormal FLAIR (z > 1,5, komponen ≥ 25% terbesar dan ≥ 1 mL, rongga diisi) dikurangi tumor |
| Tanpa FLAIR/T2 | T1c z > 3, tanpa edema | sama (tidak berubah) |

Ambang dipilih dengan grid search hanya pada 10 kasus tuning (kriteria: rerata ketiga Dice).
Kasus uji tidak dipakai saat memilih ambang.

## Hasil (rerata / median Dice)
| Bagian | Versi | Tumor | Edema | Total |
|---|---|---|---|---|
| Tuning (10) | sebelum | 0,287 / 0,223 | 0,372 / 0,402 | 0,542 / 0,680 |
| Tuning (10) | sesudah | 0,489 / 0,537 | 0,592 / 0,658 | 0,747 / 0,824 |
| **Uji (10)** | sebelum | 0,289 / 0,302 | 0,349 / 0,351 | 0,471 / 0,470 |
| **Uji (10)** | sesudah | **0,439 / 0,498** | **0,612 / 0,642** | **0,760 / 0,805** |

Angka per kasus: `baseline-sebelum.json` dan `baseline-sesudah.json`.

## Keterbatasan yang terlihat
- BRATS_021 gagal total (Dice 0) pada metode baru; BRATS_095 juga hampir gagal
  (tumor 0, edema 0,10). Pada kedua kasus kontras FLAIR wilayah tumor rendah.
- Tumor non-enhancing (mis. BRATS_112, BRATS_198) hampir seluruhnya terbaca sebagai edema,
  sehingga Dice tumor rendah walaupun Dice total tinggi.
- Hanya 10 kasus uji dari satu dataset yang sudah dipraproses (skull-stripped, sejajar,
  1 mm). Hasil pada MRI rumah sakit tanpa praproses yang sama belum diketahui.
- Baseline tetap perkiraan kasar; untuk data nyata gunakan mask berlabel atau model terlatih.

## Cara mengulang
```
python scripts/unduh_brats_msd.py --keluar ../data-training/msd-20 --jumlah 20 --seed 0
python scripts/evaluasi_segmentasi.py ../data-training/msd-20 --bagian uji
```
