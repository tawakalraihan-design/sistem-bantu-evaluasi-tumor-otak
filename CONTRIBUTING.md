# Panduan Kontribusi

Terima kasih ingin membantu. Proyek ini adalah prototipe penelitian mata kuliah Pembelajaran Mesin untuk Data Medis.

## Menyiapkan lingkungan
```bash
git clone https://github.com/tawakalraihan-design/sistem-bantu-evaluasi-tumor-otak.git
cd sistem-bantu-evaluasi-tumor-otak
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
pytest -q
python -m evaltumor
```

## Alur kerja Git
1. Buat issue dulu untuk bug atau fitur yang ingin dikerjakan.
2. Buat branch dari `main`, misalnya `fitur/registrasi-atlas` atau `perbaikan/edema-kosong`.
3. Commit kecil dengan pesan yang jelas, misalnya `Tambah fitur jarak ke ventrikel`.
4. Pastikan `pytest -q` lulus, lalu buka pull request ke `main`.
5. Minta minimal satu anggota tim meninjau sebelum merge.

## Gaya kode
- Python mengikuti PEP 8, nama fungsi dan variabel boleh berbahasa Indonesia agar konsisten dengan istilah klinis di proposal.
- Antarmuka di `web/` memakai token warna dan komponen dari `web/styles.css`. Jangan menambah warna baru di luar token.
- Setiap fitur klinis baru harus ditambahkan ke `FEATURES` dan `FEATURE_INFO` di `evaltumor/features.py`, lalu diuji.

## Hal yang tidak boleh di-commit
- Citra MRI nyata, DICOM, atau data pasien apa pun.
- Model terlatih berukuran besar. Bagikan lewat GitHub Releases.
- Folder `data/` dan `.venv/`.
