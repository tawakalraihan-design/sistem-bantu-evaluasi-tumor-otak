# Catatan Perubahan

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/) dan penomoran versi mengikuti [Semantic Versioning](https://semver.org/lang/id/).

## [Belum dirilis]

## [0.3.1] - 2026-12-14
### Ditambahkan
- Versi offline satu berkas `offline/Evaluasi-Tumor-Otak-offline.html`: seluruh alur berjalan di browser tanpa Python dan tanpa internet. Mesin analisis ditulis ulang di JavaScript (`offline/engine.js`) dan diuji memberi fitur serta peluang yang sama dengan versi Python (`tests/test_offline.py`).
- `scripts/export_model_js.py` (ekspor model ke JSON) dan `scripts/build_offline.py` (membuat berkas offline).
### Diperbaiki
- `run.bat` tidak lagi gagal di laptop tanpa Python (*'py' is not recognized* / *Python was not found*). Bila Python 3.10+ tidak ditemukan, `run.bat` memasang Python 3.12 dan paket aplikasi ke folder `tools\` di dalam folder aplikasi memakai uv, tanpa mengubah PATH atau pengaturan Windows.
- `run.bat` mengenali alias Microsoft Store sebagai "Python belum ada", menghapus `.venv` yang setengah jadi, dan menampilkan langkah perbaikan dalam bahasa Indonesia bila persiapan gagal.

## [0.3.0] - 2026-12-14
### Ditambahkan
- Mode presentasi alur proses 1–10 (diadaptasi dari pola EMG Squat Lab): tab per proses dengan presenter, panel PROSES N dengan sub-langkah, grafik per langkah, kartu penjelasan, kotak hijau "Yang saya jelaskan", navigasi Maju/Mundur dan tombol panah, Dasar teori, dan glosarium Istilah.
- Grafik baru: histogram intensitas mentah dan z-score per jaringan dengan garis ambang, mask otak, peta kedalaman (distance transform), skema lokasi lesi dan sella, diagram dua tahap, batang peluang, dan rentang fitur per kelas.
- Grafik "Posisi kasus dibanding tiap kelas" di halaman hasil.
- `extract_features.py` mengenali dataset hipofisis (folder datar) dan punya mode `--cek`.

## [0.2.0] - 2026-12-14
### Ditambahkan
- Kotak hijau panduan di setiap halaman (Beranda, Analisis Baru, Hasil kasus, Riwayat). Kotak ini menunjukkan langkah yang sedang dikerjakan, langkah yang sudah selesai, dan apa yang terjadi setelah setiap langkah.
- Panduan langkah demi langkah saat mengukur midline shift, termasuk letak tiap landmark.
- Panduan penggunaan lengkap per bab (BAB 1–9) di `docs/PANDUAN-PENGGUNAAN.md`, ditampilkan di halaman Panduan dengan daftar isi.
- Pengaturan untuk menampilkan atau menyembunyikan kotak panduan.

## [0.1.0] - 2026-12-08
### Ditambahkan
- Prototipe pertama: unggah MRI NIfTI (T1c wajib, FLAIR/T2 opsional).
- Segmentasi baseline klasik, mask unggahan (konvensi BraTS atau biner), dan jalur nnU-Net eksperimental.
- Ekstraksi 11 fitur klinis: jumlah lesi, volume dan diameter tumor, volume dan rasio edema, jarak ke permukaan otak, lokasi relatif, heterogenitas T1c, dan midline shift.
- Pengukuran midline shift dengan tiga landmark pada irisan aksial.
- Klasifikasi dua tahap (primer/sekunder, lalu jenis tumor primer) dengan kelas "Lainnya" berbasis ambang keyakinan.
- Penjelasan kontribusi fitur per kasus.
- Penampil irisan aksial, koronal, sagital dengan overlay segmentasi.
- Riwayat kasus, catatan telaah, ekspor JSON/CSV, dan cetak PDF.
- Empat data contoh MRI sintetis (phantom).
- Skrip ekstraksi fitur dari dataset berlabel dan pelatihan ulang model.
