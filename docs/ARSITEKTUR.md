# Arsitektur

```
Browser (web/)                      Server lokal (evaltumor/)
┌──────────────────────┐  HTTP     ┌───────────────────────────────────────────┐
│ index.html, app.js   │ ───────▶  │ server.py   Starlette, API /api/*          │
│ styles.css           │ ◀───────  │ pipeline.py alur analisis + penyimpanan    │
└──────────────────────┘  JSON/PNG │ nifti.py    baca/tulis NIfTI, orientasi RAS│
                                   │ segmentation.py  baseline / mask / nnU-Net │
                                   │ features.py fitur klinis                   │
                                   │ midline.py  midline shift dari 3 landmark  │
                                   │ classifier.py klasifikasi dua tahap        │
                                   │ render.py   PNG irisan + overlay           │
                                   └───────────────────────────────────────────┘
                                                      │
                                         data/cases/<id>/result.json, volumes.npz
```

## Alur satu kasus
1. **Masukan**: T1c wajib, FLAIR/T2 opsional, mask opsional. Semua diubah ke orientasi RAS (`nifti.to_ras`).
2. **Segmentasi** menghasilkan tiga mask: otak, tumor (inti nekrotik + bagian menyerap kontras), dan edema.
3. **Fitur** (`features.extract`):
   - Lesi dipisah dengan *connected components* 26-tetangga; lesi < 0,05 mL diabaikan.
   - Diameter maksimum = jarak terjauh antar-titik permukaan lesi terbesar.
   - Jarak ke permukaan otak = nilai *distance transform* mask otak pada voxel tumor terdekat ke tepi.
   - Lokasi relatif = posisi pusat lesi dibagi ukuran kotak pembatas otak; dipakai untuk jarak ke sella dan ke garis tengah.
   - Heterogenitas T1c = simpangan baku / rata-rata intensitas di dalam lesi.
4. **Klasifikasi** (`classifier.TwoStageModel`): dua `HistGradientBoostingClassifier` yang menerima nilai kosong (NaN), sehingga kasus tanpa FLAIR tetap dapat dinilai.
   - Peluang akhir: P(metastasis) = P(sekunder); P(jenis primer) = P(primer) × P(jenis | primer).
   - Bila peluang tertinggi < ambang, kelas = "Lainnya".
5. **Penjelasan**: untuk tiap fitur, nilai diganti median data latih, lalu dicatat perubahan peluang kelas teratas.
6. **Penyimpanan**: `result.json` (angka, prediksi, catatan) dan `volumes.npz` (citra 8-bit dan label untuk penampil). Berkas asli tidak disimpan.

## API
| Metode | Alamat | Fungsi |
|---|---|---|
| GET | `/api/info` | Versi, status model, daftar fitur, pengaturan |
| GET | `/api/samples` | Daftar data contoh |
| POST | `/api/analyze` | Multipart: `t1c`, `flair`, `t2`, `mask`, `mode`, `konvensi`, `nama`, `catatan` |
| POST | `/api/analyze-sample` | JSON `{id, mode}` |
| GET/DELETE | `/api/cases/{id}` | Ambil atau hapus kasus |
| GET | `/api/cases/{id}/slice?axis=aksial&i=40&layer=t1c` | PNG irisan (`layer=label` untuk overlay) |
| POST/DELETE | `/api/cases/{id}/midline` | JSON `{z, anterior:[x,y], posterior:[x,y], septum:[x,y]}` |
| POST | `/api/cases/{id}/notes` | Simpan catatan |
| GET | `/api/cases/{id}/export.json` / `.csv` | Ekspor |
| GET/POST | `/api/settings` | Ambang keyakinan |

## Konvensi tampilan
Tampilan radiologis: sisi kanan pasien di kiri gambar (label "Ka"), anterior di atas pada irisan aksial.
