# Cara Mengunduh dan Memakai Aplikasi

Panduan ini untuk siapa saja yang ingin mencoba aplikasi, termasuk yang belum pernah memakai GitHub atau Python.

## Langkah 1. Pasang Python (sekali saja)

1. Buka https://www.python.org/downloads/ lalu unduh Python versi 3.10 atau lebih baru.
2. Jalankan pemasangnya. **Di Windows, centang kotak "Add Python to PATH"** di layar pertama, lalu klik *Install Now*.
3. Untuk mengecek, buka Command Prompt dan ketik `python --version`. Harus muncul `Python 3.x.x`.

## Langkah 2. Unduh aplikasi

Pilih salah satu cara.

### Cara A: unduh ZIP (paling mudah)
1. Buka https://github.com/tawakalraihan-design/sistem-bantu-evaluasi-tumor-otak
2. Klik tombol hijau **Code**, lalu **Download ZIP**.
   Bila tersedia rilis, Anda juga dapat membuka bagian **Releases** di kanan halaman, pilih versi terbaru, lalu unduh berkas ZIP-nya.
3. Klik kanan berkas ZIP, pilih **Extract All**, lalu simpan di folder biasa, misalnya `D:\Aplikasi\`. Jangan di dalam folder Program Files.

### Cara B: memakai Git (untuk yang ingin mengikuti pembaruan)
```bash
git clone https://github.com/tawakalraihan-design/sistem-bantu-evaluasi-tumor-otak.git
cd sistem-bantu-evaluasi-tumor-otak
```
Untuk mengambil versi terbaru di kemudian hari: `git pull`.

## Langkah 3. Jalankan

- **Windows:** buka folder hasil ekstrak, klik dua kali **`run.bat`**.
- **macOS / Linux:** buka Terminal di folder itu, lalu jalankan `./run.sh`.

Saat pertama kali, jendela hitam akan memasang paket yang dibutuhkan (butuh internet, sekitar 1–3 menit). Setelah itu browser terbuka otomatis di `http://127.0.0.1:8000`. Biarkan jendela hitam tetap terbuka selama aplikasi dipakai; tutup jendela itu untuk menghentikan aplikasi.

Jalankan berikutnya cukup klik `run.bat` lagi, dan tidak perlu internet.

## Langkah 4. Coba aplikasi

1. Klik **Analisis Baru** di menu kiri.
2. Gulir ke **Data contoh**, lalu klik **Analisis** pada salah satu contoh.
3. Di halaman hasil, geser irisan, lihat angka pengukuran dan prediksi, lalu coba **Ukur** midline shift.

Untuk data sendiri, siapkan MRI format `.nii` atau `.nii.gz` (minimal T1 dengan kontras). Data DICOM dapat diubah dulu dengan dcm2niix atau 3D Slicer.

## Masalah yang sering muncul

| Masalah | Solusi |
|---|---|
| `'python' is not recognized` | Python belum masuk PATH. Pasang ulang Python dan centang "Add Python to PATH". |
| Windows SmartScreen menahan `run.bat` | Klik **More info › Run anyway**. |
| Pemasangan paket gagal | Pastikan internet tersambung, hapus folder `.venv`, lalu jalankan `run.bat` lagi. |
| Browser tidak terbuka | Buka manual `http://127.0.0.1:8000`. |
| Port 8000 sudah dipakai | Jalankan `python -m evaltumor --port 8080` dari dalam virtual environment. |

> Aplikasi ini prototipe penelitian, bukan alat diagnosis. Data yang diunggah hanya diproses di komputer Anda.
