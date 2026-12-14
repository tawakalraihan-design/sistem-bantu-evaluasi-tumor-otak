# Sistem Bantu Evaluasi Tumor Otak pada MRI

[![CI](https://github.com/tawakalraihan-design/sistem-bantu-evaluasi-tumor-otak/actions/workflows/ci.yml/badge.svg)](https://github.com/tawakalraihan-design/sistem-bantu-evaluasi-tumor-otak/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/python-3.10%2B-0b8a7d)
![Lisensi](https://img.shields.io/badge/lisensi-MIT-0b8a7d)
![Status](https://img.shields.io/badge/status-prototipe%20penelitian-d9480f)

Prototipe aplikasi untuk mengukur tumor dan edema dari MRI otak, lalu memperkirakan jenis tumor (glioblastoma, meningioma, adenoma hipofisis, metastasis, atau lainnya) berdasarkan fitur klinis yang dapat dijelaskan: **lokasi, jumlah lesi, ukuran, luas edema, dan midline shift**.

Dikembangkan untuk proyek kelompok mata kuliah Pembelajaran Mesin untuk Data Medis, Program Studi Teknologi Kedokteran, Fakultas Kedokteran dan Kesehatan, Institut Teknologi Sepuluh Nopember.

> **Bukan alat diagnosis.** Aplikasi ini adalah prototipe penelitian. Model klasifikasi bawaan dilatih dari **data sintetis**, sehingga hasilnya belum bermakna secara klinis. Keputusan klinis tetap pada dokter yang berwenang.

![Beranda](docs/screenshots/beranda.png)

## Fitur

- **Unggah MRI NIfTI**: T1 dengan kontras (wajib), FLAIR atau T2 (opsional), dan mask segmentasi (opsional).
- **Tiga metode segmentasi**: baseline klasik (demo), mask unggahan berlabel BraTS, atau model nnU-Net terlatih (eksperimental).
- **11 fitur klinis otomatis**: jumlah lesi, volume dan diameter tumor, volume dan rasio edema, jarak ke permukaan otak (kontak dengan selaput otak), lokasi relatif terhadap sella dan garis tengah, serta heterogenitas T1c.
- **Pengukuran midline shift** dengan tiga klik: falx anterior, falx posterior, septum pellucidum.
- **Klasifikasi dua tahap**: tumor primer atau sekunder, lalu jenis tumor primer. Kasus dengan keyakinan rendah masuk kelas "Lainnya / perlu telaah".
- **Penjelasan per kasus**: fitur mana yang paling menaikkan atau menurunkan peluang kelas teratas.
- **Penampil irisan** aksial, koronal, dan sagital dengan overlay tumor dan edema.
- **Riwayat kasus**, catatan telaah, ekspor JSON/CSV, dan cetak ke PDF.
- **Mode presentasi alur proses 1–10**: grafik tiap langkah (histogram, peta kedalaman, skema lokasi, diagram dua tahap, rentang fitur per kelas) dan naskah presenter.
- **Panduan bawaan**: kotak hijau langkah demi langkah di setiap halaman dan panduan lengkap per bab ([docs/PANDUAN-PENGGUNAAN.md](docs/PANDUAN-PENGGUNAAN.md)).
- Berjalan **lokal** di laptop, tanpa internet. Tema terang/gelap.

| Hasil kasus | Fitur dan prediksi |
|---|---|
| ![Hasil kasus](docs/screenshots/hasil-kasus.png) | ![Fitur dan prediksi](docs/screenshots/fitur-dan-prediksi.png) |

![Mode presentasi](docs/screenshots/mode-presentasi.png)

## Versi offline (tanpa Python)

Cara paling mudah, misalnya untuk laptop dokter: unduh satu berkas [`offline/Evaluasi-Tumor-Otak-offline.html`](offline/Evaluasi-Tumor-Otak-offline.html), lalu klik dua kali untuk membukanya di Chrome, Edge, atau Firefox. Tidak perlu Python, tidak perlu internet, dan data tidak dikirim ke mana pun. Semua langkah (unggah NIfTI, segmentasi baseline atau mask, 11 fitur, midline shift, klasifikasi dua tahap, penjelasan, riwayat, ekspor, mode presentasi) berjalan di browser dan memberi angka yang sama dengan versi Python. Kasus tersimpan di browser itu (IndexedDB). nnU-Net hanya tersedia di versi Python.

Untuk membuat ulang berkas ini setelah kode atau model berubah: `python scripts/export_model_js.py` lalu `python scripts/build_offline.py`.

## Memasang dan menjalankan

Panduan langkah demi langkah untuk pengguna awam: [docs/CARA-DOWNLOAD.md](docs/CARA-DOWNLOAD.md).

Di **Windows tidak perlu memasang Python sendiri**: bila Python 3.10+ belum ada, `run.bat` mengunduh Python ke folder `tools\` di dalam folder aplikasi (lewat [uv](https://docs.astral.sh/uv/)), tanpa mengubah pengaturan Windows. Di macOS/Linux butuh **Python 3.10 atau lebih baru** ([unduh](https://www.python.org/downloads/)).

### Cara cepat

1. Unduh repositori: tombol **Code › Download ZIP**, lalu ekstrak. Atau:
   ```bash
   git clone https://github.com/tawakalraihan-design/sistem-bantu-evaluasi-tumor-otak.git
   ```
2. Jalankan:
   - **Windows**: klik dua kali `run.bat`
   - **macOS/Linux**: `./run.sh`

   Pertama kali, skrip membuat virtual environment dan memasang paket (butuh internet, sekitar 1–3 menit). Browser akan terbuka di `http://127.0.0.1:8000`.

### Cara manual

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python -m evaltumor            # opsi: --port 8080, --no-browser
```

## Cara memakai

Panduan lengkap per bab ada di [docs/PANDUAN-PENGGUNAAN.md](docs/PANDUAN-PENGGUNAAN.md) dan di menu **Panduan** di dalam aplikasi. Ringkasnya:


1. Buka **Analisis Baru**, lalu pilih salah satu **data contoh** untuk mencoba.
2. Untuk data sendiri, isi kode kasus anonim dan unggah berkas `.nii`/`.nii.gz`. Semua sekuens harus sudah sejajar dan berukuran sama, seperti data BraTS. Data DICOM dapat dikonversi dulu dengan [dcm2niix](https://github.com/rordenlab/dcm2niix) atau [3D Slicer](https://www.slicer.org/).
3. Di halaman hasil:
   - geser irisan dengan slider atau roda tetikus;
   - klik **Ukur** pada panel Midline shift, lalu klik tiga landmark pada irisan aksial;
   - tulis catatan telaah, lalu ekspor atau cetak.

### Data contoh

Folder `sample_data/` berisi empat **MRI sintetis (phantom)**: bentuk otak sederhana dengan tumor dan edema buatan. Data ini bukan citra pasien dan hanya untuk mencoba alur aplikasi. Buat ulang dengan `python scripts/make_sample_data.py`.

## Struktur folder

```
├── evaltumor/            Kode Python (server, segmentasi, fitur, klasifikasi)
├── web/                  Antarmuka (HTML, CSS, JavaScript)
├── scripts/              Membuat data contoh, ekstraksi fitur, pelatihan model
├── sample_data/          MRI sintetis untuk uji coba
├── models/               Tempat model terlatih (model.joblib)
├── tests/                Pengujian otomatis (pytest)
├── docs/                 Arsitektur, cara mengganti model, standar repositori
├── .github/              Template issue/PR dan GitHub Actions (CI)
├── run.bat / run.sh      Menjalankan aplikasi satu langkah
└── data/                 Hasil analisis (dibuat otomatis, tidak di-commit)
```

## Model

| | Keterangan |
|---|---|
| Segmentasi bawaan | Ambang intensitas T1c (tumor) dan FLAIR (edema). Hanya untuk demo; tidak akurat pada MRI nyata. |
| Klasifikasi bawaan | Dua `HistGradientBoostingClassifier` dilatih dari 1.600 baris **fitur sintetis** yang dibangkitkan dari ciri umum tiap jenis tumor pada proposal. |
| Penjelasan | Perubahan peluang kelas teratas bila satu fitur diganti nilai tengah data latih. |
| Rencana | Fitur dari BraTS 2021, BraTS 2023 Meningioma, BraTS-METS 2023, dan dataset hipofisis Pandit dkk. 2025; evaluasi leave-one-source-out. |

Cara melatih model sendiri dan memasang nnU-Net ada di [docs/MENGGANTI-MODEL.md](docs/MENGGANTI-MODEL.md).

### Keterbatasan

- Lokasi dihitung dari posisi relatif dalam kotak pembatas otak, belum memakai registrasi atlas.
- Setiap kelas pada dataset rencana berasal dari sumber dan pemindai berbeda, sehingga model berisiko mengenali sumber data, bukan tumornya.
- Dataset hipofisis dan sebagian metastasis tidak memiliki T2/FLAIR, sehingga fitur edema kosong.
- Midline shift belum dianotasi di dataset publik; pengukuran saat ini manual.

## Pengembangan

```bash
pip install -r requirements-dev.txt
pytest -q
```

Dokumentasi teknis: [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md). Panduan kontribusi: [CONTRIBUTING.md](CONTRIBUTING.md). Daftar standar repositori yang dipakai: [docs/STANDAR-REPOSITORI.md](docs/STANDAR-REPOSITORI.md).

## Dataset rujukan

Dataset tidak disertakan di repositori. Unduh dari sumber resminya dan patuhi lisensinya.

1. Baid U, dkk. *The RSNA-ASNR-MICCAI BraTS 2021 Benchmark on Brain Tumor Segmentation and Radiogenomic Classification.* arXiv:2107.02314, 2021.
2. LaBella D, dkk. *The ASNR-MICCAI Brain Tumor Segmentation (BraTS) Challenge 2023: Intracranial Meningioma.* arXiv:2305.07642, 2023.
3. Moawad AW, dkk. *The Brain Tumor Segmentation - Metastases (BraTS-METS) Challenge 2023.* arXiv:2306.00838, 2023.
4. Pandit AS, dkk. *Mapping Pituitary Neuroendocrine Tumors: An Annotated MRI Dataset Profiling Tumor and Carotid Characteristics.* Scientific Data 12, 2025. doi:10.1038/s41597-024-04218-8.
5. Isensee F, dkk. *nnU-Net: a self-configuring method for deep learning-based biomedical image segmentation.* Nature Methods 18:203–211, 2021.

## Tim

- Raihan Achmad Tawakkal (5049241046)
- Tabina Rachmalia Anjani (5049241059)
- Raissa Omar Zhafif (5049241069)

Dokter narasumber: dr. Jovian Philip Swatan, Sp.N, M.Sc. Dosen pengampu: Alfandino Rasyid, S.Tr.T., M.Tr.T.

Antarmuka mengikuti sistem desain aplikasi *Teknologi Kedokteran* karya Raihan Achmad Tawakkal.

## Lisensi dan sitasi

Kode dirilis di bawah [lisensi MIT](LICENSE). Bila memakai proyek ini dalam penelitian, gunakan tombol **Cite this repository** di GitHub (dari [CITATION.cff](CITATION.cff)).
