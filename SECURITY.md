# Keamanan dan Privasi Data

## Data pasien
- Aplikasi berjalan lokal di `127.0.0.1` dan tidak mengirim data ke internet.
- Hasil analisis tersimpan di folder `data/`, yang tidak ikut di-commit (lihat `.gitignore`).
- Jangan pernah mengunggah citra MRI nyata, berkas DICOM, atau informasi pasien ke repositori ini, ke issue, atau ke pull request.
- Pakai kode kasus anonim, bukan nama pasien.
- Header DICOM dapat memuat identitas pasien. Lakukan anonimisasi sebelum konversi ke NIfTI.

## Menjalankan di jaringan
Secara bawaan server hanya dapat diakses dari komputer yang sama. Opsi `--host 0.0.0.0` membuka akses dari jaringan dan tidak disarankan karena aplikasi belum memiliki autentikasi.

## Melaporkan celah keamanan
Laporkan secara pribadi ke pengelola repositori melalui fitur *Private vulnerability reporting* di tab **Security** GitHub, bukan lewat issue publik.
