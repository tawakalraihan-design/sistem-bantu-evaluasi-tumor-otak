# Standar Repositori GitHub

Daftar ini adalah isi yang lazim ada pada repositori aplikasi open-source agar orang lain dapat memahami, memasang, memakai, dan ikut mengembangkan aplikasi. Kolom terakhir menunjukkan statusnya di repositori ini.

## 1. Berkas wajib

| Berkas | Fungsi | Status |
|---|---|---|
| `README.md` | Halaman depan: apa aplikasinya, tangkapan layar, cara pasang dan pakai, struktur folder, batasan, tim | Ada |
| `LICENSE` | Izin pakai. Tanpa lisensi, orang lain secara hukum tidak boleh memakai kode | Ada (MIT) |
| `.gitignore` | Mencegah berkas yang tidak boleh diunggah: data pasien, `.venv`, model besar | Ada |
| `requirements.txt` / `pyproject.toml` | Daftar paket yang harus dipasang | Ada |
| Cara menjalankan satu langkah | Skrip agar pengguna non-programmer bisa langsung mencoba | Ada (`run.bat`, `run.sh`) |
| Data contoh | Agar aplikasi bisa dicoba tanpa mencari dataset | Ada (`sample_data/`, phantom sintetis) |

## 2. Berkas komunitas (disarankan GitHub)

GitHub menampilkan berkas ini di tab **Insights › Community Standards**.

| Berkas | Fungsi | Status |
|---|---|---|
| `CONTRIBUTING.md` | Cara menyiapkan lingkungan, alur branch, dan aturan pull request | Ada |
| `CODE_OF_CONDUCT.md` | Aturan perilaku kontributor | Ada |
| `SECURITY.md` | Cara melaporkan celah keamanan; di proyek medis juga aturan data pasien | Ada |
| `.github/ISSUE_TEMPLATE/` | Formulir laporan bug dan usulan fitur | Ada |
| `.github/PULL_REQUEST_TEMPLATE.md` | Daftar periksa saat mengajukan perubahan | Ada |

## 3. Kualitas dan perawatan

| Berkas | Fungsi | Status |
|---|---|---|
| `tests/` | Pengujian otomatis (`pytest`) | Ada |
| `.github/workflows/ci.yml` | GitHub Actions menjalankan tes di Windows dan Linux setiap push | Ada |
| `CHANGELOG.md` | Catatan perubahan per versi | Ada |
| Penomoran versi | Semantic Versioning (`0.1.0`), juga di `evaltumor/__init__.py` | Ada |
| `docs/` | Dokumentasi teknis: arsitektur, cara mengganti model | Ada |
| `.gitattributes` | Menyeragamkan akhir baris Windows/Linux | Ada |

## 4. Khusus proyek riset dan medis

| Isi | Fungsi | Status |
|---|---|---|
| `CITATION.cff` | Tombol "Cite this repository" di GitHub | Ada |
| Disclaimer medis | Menegaskan bukan alat diagnosis (README, aplikasi, laporan) | Ada |
| Sumber dan lisensi dataset | Dataset BraTS dkk. tidak boleh disebarkan ulang; cantumkan tautan, bukan berkasnya | Ada di README |
| Kartu model (*model card*) | Data latih, metrik, batasan model | Ada di README bagian "Model"; perbarui setelah model terlatih tersedia |

## 5. Pengaturan di halaman GitHub (dilakukan setelah unggah)

1. **About** (ikon gerigi di kanan atas halaman repo): isi deskripsi singkat dan *topics*, misalnya `brain-tumor`, `mri`, `machine-learning`, `medical-imaging`, `brats`, `indonesia`.
2. **Releases**: buat rilis `v0.1.0`, lampirkan ZIP siap pakai dan, nanti, berkas `model.joblib`. GitHub otomatis menyediakan ZIP kode sumber.
3. **Branch protection** (Settings › Branches): wajibkan pull request dan CI lulus sebelum merge ke `main`.
4. **Private vulnerability reporting** (Settings › Security): aktifkan agar `SECURITY.md` berfungsi.
5. **Collaborators** (Settings › Collaborators): undang anggota tim.

## 6. Opsional untuk tahap berikutnya

- Badge status CI dan lisensi di bagian atas README.
- `Dockerfile` agar aplikasi dapat dijalankan dengan satu perintah di mesin mana pun.
- Berkas `.exe` Windows (misalnya dengan PyInstaller) yang dilampirkan di Releases.
- GitHub Pages untuk dokumentasi.
- Git LFS bila model perlu disimpan di repositori (batas berkas biasa 100 MB).
